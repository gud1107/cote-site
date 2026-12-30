'use strict';
/*
 * 서버 없이 브라우저 안에서 자바를 컴파일·실행·채점한다.
 *   compile 워커: javac + TeaVM(자바 -> WebAssembly). 한 번 켜 두고 계속 쓴다.
 *   run 워커: 만들어진 WebAssembly를 실행. 무한 반복이면 워커를 통째로 끄고 다음 테스트부터 새로 띄운다.
 *   SQL 워커: SQLite(sql.js) + 오라클 문법 층(ora.js). SQL 문제를 열 때만 켠다.
 * window.COTE = { problems, sets, shared, runtime } 와 COTE_BIN(name) 은 build.mjs가 넣는다.
 */
(() => {
  const { problems, shared, runtime } = window.COTE;
  const byId = Object.fromEntries(problems.map(p => [p.id, p]));

  // ------------------------------------------------------------ 저장소(이 브라우저 안)
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('cote.' + k)) ?? d; } catch { return d; } };
  const set = (k, v) => { localStorage.setItem('cote.' + k, JSON.stringify(v)); window.account?.saved(k); };
  const now = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
  /* 값이 바뀌었는지 보는 53비트 표시(cyrb53) */
  const mark = v => { const s = typeof v === 'string' ? v : JSON.stringify(v); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  const gzip = async s => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const gunzip = async b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const b64 = z => { let s = ''; for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const record = r => set('records', [...get('records', []), { t: now(), ...r }]);

  // ------------------------------------------------------------ 워커
  const COMPILE = `
    let C, diag = [];
    onmessage = async ({ data }) => {
      try {
        if (data.init) {
          C = (await load(data.init.compiler)).exports.createCompiler();
          C.setSdk(new Int8Array(data.init.sdk.buffer));
          C.setTeaVMClasslib(new Int8Array(data.init.lib.buffer));
          C.onDiagnostic(d => diag.push({ type: d.type, severity: d.severity, file: d.fileName, line: d.lineNumber, msg: d.message }));
          postMessage({ ready: true });
          return;
        }
        diag = [];
        C.clearSourceFiles();
        C.clearOutputFiles();
        for (const [name, text] of Object.entries(data.files)) C.addSourceFile(name, text);
        const ok = C.compile() && await C.generateWebAssembly({ outputName: 'app', mainClass: 'Main', asyncEnabled: false });
        postMessage({ wasm: ok ? C.getWebAssemblyOutputFile('app.wasm') : null, diag: diag.filter(d => d.severity === 'error') });
      } catch (e) { postMessage({ crash: String(e && e.message || e) }); }
    };`;
  const RUN = `
    onmessage = async ({ data }) => {
      let buf = '';
      try {
        const m = await load(data.wasm, { installImports(o) {
          o.teavmConsole.putcharStdout = c => { if (c === 10) { postMessage({ line: buf }); buf = ''; } else buf += String.fromCharCode(c); };
          o.teavmConsole.putcharStderr = () => {};
        } });
        m.exports.main(data.args);
        postMessage({ done: true });
      } catch (e) { postMessage({ crash: String(e && (e.name + ': ' + e.message) || e) }); }
    };`;
  const url = code => URL.createObjectURL(new Blob([runtime, '\n', code], { type: 'text/javascript' }));
  let runUrl, ready, compiler;

  /* 아주 작은 WebAssembly GC 모듈이 통과하는지로 브라우저 지원 여부를 본다 */
  const supported = () => typeof WebAssembly === 'object' && typeof DecompressionStream === 'function'
    && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 95, 1, 120, 0]));

  function prepare() {
    if (ready) return ready;
    ready = (async () => {
      if (!supported()) throw new Error('이 브라우저에서는 채점할 수 없습니다. 크롬이나 엣지를 최신 버전으로 올려 주세요. (119 이상)');
      const [code, sdk, lib] = await Promise.all(['compiler', 'sdk', 'lib'].map(window.COTE_BIN));
      runUrl = url(RUN);
      const w = compiler = new Worker(url(COMPILE));
      const call = msg => new Promise((ok, no) => {
        w.onmessage = e => e.data.crash ? no(new Error('컴파일러 오류: ' + e.data.crash)) : ok(e.data);
        w.onerror = e => no(new Error('컴파일러를 켜지 못했습니다: ' + e.message));
        w.postMessage(msg);
      });
      await call({ init: { compiler: code, sdk, lib } });
      return files => call({ files });
    })();
    ready.catch(() => { ready = null; });   // 실패하면 다음에 다시 시도
    return ready;
  }

  /* 컴파일러는 오래 켜 두면 드물게 안에서 죽고, 그 뒤로는 계속 오류만 낸다. 새로 켜서 한 번 더 해 본다 */
  async function compileFiles(files) {
    const run = await prepare();
    try { return await run(files); }
    catch {
      compiler.terminate();
      ready = null;
      return (await prepare())(files);
    }
  }

  // ------------------------------------------------------------ 채점
  const KO = [
    [/cannot find symbol/, '없는 이름입니다. 오타·대소문자, 변수 선언, import를 보세요.'],
    [/missing return statement/, 'return이 없는 길이 있습니다. 마지막에 return을 넣으세요.'],
    [/incompatible types/, '타입이 맞지 않습니다. (예: long을 int에 넣기, String과 int 섞기)'],
    [/reached end of file/, '닫는 중괄호 }가 부족합니다.'],
    [/might not have been initialized/, '값을 넣지 않은 변수를 사용했습니다.'],
    [/already defined/, '같은 이름의 변수가 이미 있습니다.'],
    [/unreachable statement/, '실행될 수 없는 줄입니다. (return·break 뒤의 코드)'],
    [/not a statement/, '문장이 완성되지 않았습니다.'],
    [/cannot be dereferenced/, 'int 같은 기본 타입에는 .메서드()를 쓸 수 없습니다.'],
    [/effectively final/, '람다 안에서는 값이 바뀌는 바깥 변수를 쓸 수 없습니다.'],
    [/bad operand/, '이 연산자를 쓸 수 없는 타입입니다.'],
    [/cannot be applied to given types|no suitable/, '메서드에 넣은 값의 개수나 타입이 다릅니다.'],
    [/unclosed/, '따옴표가 닫히지 않았습니다.']
  ];
  const korean = m => {
    const q = m.match(/^(.*'.*') expected/s);
    return q ? '빠진 기호가 있습니다: ' + q[1] : (KO.find(([re]) => re.test(m)) || [, ''])[1];
  };

  function crashText(m) {
    if (/call stack|stack overflow|recursion/i.test(m)) return 'StackOverflowError\n→ 재귀가 끝나지 않거나 너무 깊습니다. 멈추는 조건을 보세요.';
    if (/null pointer|null reference/i.test(m)) return 'NullPointerException\n→ 값이 null인데 사용했습니다. map.get()이 없는 키를 돌려줬는지 보세요.';
    if (/exit code/i.test(m)) return '프로그램이 중간에 끝났습니다. System.exit()은 쓰지 않습니다.';
    if (/memory|allocation|array length|too large/i.test(m)) return '메모리 초과입니다. 배열이나 목록이 너무 커졌습니다.';
    return '실행 중 멈췄습니다: ' + m;
  }

  function runFrom(wasm, args, tests) {
    return new Promise(done => {
      const w = new Worker(runUrl);
      let cur = null, timer;
      const end = r => { clearTimeout(timer); w.terminate(); done(r); };
      const arm = ms => { clearTimeout(timer); timer = setTimeout(late, ms); };
      const late = () => {
        if (!cur) return end({ fatal: '테스트를 준비하는 데 너무 오래 걸립니다. 다른 창을 닫고 다시 해 보세요.' });
        tests.push({ ...cur, status: 'timeout', ms: cur.limit });
        end({});
      };
      const crash = m => {
        if (!cur) return end({ fatal: crashText(m) });
        tests.push({ ...cur, status: 'error', error: crashText(m), ms: 0 });
        end({});
      };
      w.onerror = e => crash(e.message || 'memory');
      w.onmessage = ({ data }) => {
        if (data.crash) return crash(data.crash);
        if (data.done) return end({ done: true });
        const r = JSON.parse(data.line);
        if (r.start) { cur = r.start; arm(cur.limit + 200); }
        else if (r.status) { tests.push({ ...cur, ...r }); cur = null; arm(60000); }
      };
      arm(60000);
      w.postMessage({ wasm, args });
    });
  }

  let last = {};   // 같은 코드를 실행한 뒤 제출하면 다시 컴파일하지 않는다
  async function build(p, code) {
    if (last.id !== p.id || last.code !== code) {
      last = { id: p.id, code, out: await compileFiles({ ...shared, ...p.java, 'Solution.java': code }) };
    }
    return last.out;
  }

  async function judge(p, code, submit, custom) {
    const zero = submit ? { score: 0, passed: 0, total: 0 } : {};
    if (!/\bclass\s+Solution\b/.test(code)) return { ...zero, fatal: 'class Solution이 없습니다. 클래스 이름은 Solution이어야 합니다.' };
    const { wasm, diag } = await build(p, code);
    if (!wasm) {
      const mine = diag.filter(d => /Solution\.java$/.test(d.file || '') && d.type === 'javac');
      if (mine.length) return { ...zero, compile: mine.map(d => ({ line: d.line, msg: d.msg, ko: korean(d.msg) })) };
      if (diag.some(d => d.type === 'javac')) return { ...zero, fatal: 'class Solution의 solution 함수 모양이 처음 코드와 다릅니다. 이름·매개변수·반환 타입을 [초기화]로 확인하세요.' };
      return { ...zero, fatal: '이 사이트의 자바에 없는 기능을 썼습니다. 다른 방법으로 바꿔 보세요.\n' + diag.map(d => d.msg).slice(0, 3).join('\n') };
    }
    // static 변수가 있으면 테스트마다 새로 띄워 값이 다음 테스트로 새지 않게 한다
    const alone = /\bstatic\s+[^;(){}=]*[=;]/.test(code);
    const input = JSON.stringify({ samples: p.samples, custom: custom || [] });
    const tests = [];
    let r;
    do {
      const before = tests.length;
      r = await runFrom(wasm, [submit ? 'submit' : 'run', String(before), String(p.limit), input, alone ? '1' : '0'], tests);
      if (r.fatal) return { ...zero, fatal: r.fatal };
      if (r.done && (!alone || tests.length === before)) break;
    } while (true);
    if (!submit) return { tests };
    const passed = tests.filter(t => t.status === 'pass').length;
    return { tests, passed, total: tests.length, score: Math.floor(passed * 100 / tests.length) };
  }

  /* 직접 넣은 테스트의 모양을 먼저 확인한다 */
  function check(v, t) {
    if (t.endsWith('[]')) {
      if (!Array.isArray(v)) throw new Error('[ ] 배열이 필요합니다');
      v.forEach(x => check(x, t.slice(0, -2)));
    } else if (t === 'String') { if (typeof v !== 'string') throw new Error('"문자열"이 필요합니다 (큰따옴표)'); }
    else if (!Number.isInteger(v) || Math.abs(v) > 2147483647) throw new Error('int 범위의 정수가 필요합니다');
  }

  // ------------------------------------------------------------ SQL
  const SQLW = `
    let db;
    onmessage = async ({ data: { n, wasm, tables, sql } }) => {
      try {
        if (wasm) { db = Ora.open(await initSqlJs({ wasmBinary: wasm, useOldExtensionFunctions: false })); return postMessage({ n }); }
        if (tables) db.load(tables);
        const results = [];
        let total = 0;
        try {
          const list = Ora.split(sql);
          total = list.length;
          for (const s of list) { const t = performance.now(), r = db.run(s.toks); results.push({ ...r, ms: Math.round(performance.now() - t), line: s.line }); }
        } catch (e) {
          if (!(e instanceof Ora.OraError)) throw e;
          return postMessage({ n, results, total, error: { line: e.line, msg: e.message, ko: e.ko } });
        }
        postMessage({ n, results, total });
      } catch (e) { postMessage({ n, crash: String(e && e.message || e) }); }
    };`;
  let sqlOn = null;
  function sqlWorker() {
    return sqlOn ||= (async () => {
      const [code, wasm] = await Promise.all([COTE_BIN('sqljs'), COTE_BIN('sqlwasm')]);
      const w = new Worker(URL.createObjectURL(new Blob([code, SQLW], { type: 'text/javascript' })));
      const wait = new Map();
      let n = 0;
      w.onmessage = ({ data }) => { wait.get(data.n)?.(data); wait.delete(data.n); };
      w.onerror = e => { wait.forEach(f => f({ crash: e.message })); wait.clear(); };
      const ask = (msg, ms) => new Promise(res => {
        const id = ++n, t = ms && setTimeout(() => { wait.delete(id); w.terminate(); sqlOn = null; res({ timeout: true }); }, ms);
        wait.set(id, d => { clearTimeout(t); res(d); });
        w.postMessage({ n: id, ...msg });
      });
      const r = await ask({ wasm });
      if (r.crash) throw new Error('SQL 채점기를 켜지 못했습니다: ' + r.crash);
      return ask;
    })().catch(e => { sqlOn = null; throw e; });
  }
  async function sqlRun(p, set, sql) {   // set: 0은 샘플, 1부터 숨은 데이터
    const ask = await sqlWorker();
    const rows = set ? p.hidden[set - 1] : null;
    const r = await ask({ sql, tables: Object.fromEntries(Object.entries(p.tables).map(([t, x]) => [t, { cols: x.cols, rows: rows ? rows[t] : x.rows }])) }, p.limit);
    if (r.crash) throw new Error('SQL을 실행하지 못했습니다: ' + r.crash);
    return r;
  }
  const near = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)) : a === b;
  const cell = v => v == null ? 'NULL' : typeof v === 'string' ? "'" + v + "'" : String(v);
  /* 다르면 이유를, 같으면 ''를 준다 */
  function differ(got, want) {
    if (got.columns.length !== want.columns.length) return `컬럼 수가 다릅니다. 기대 ${want.columns.length}개(${want.columns.join(', ')}), 결과 ${got.columns.length}개(${got.columns.join(', ')})`;
    const c = want.columns.findIndex((n, i) => n.toUpperCase() !== got.columns[i].toUpperCase());
    if (c >= 0) return `${c + 1}번째 컬럼 이름이 다릅니다. 기대 ${want.columns[c]}, 결과 ${got.columns[c]}. 별칭(AS)을 확인하세요.`;
    if (got.rows.length !== want.rows.length) return `행 수가 다릅니다. 기대 ${want.rows.length}행, 결과 ${got.rows.length}행`;
    const same = (a, b) => a.every((v, i) => near(v, b[i])), r = want.rows.findIndex((x, i) => !same(x, got.rows[i]));
    if (r < 0) return '';
    const key = x => JSON.stringify(x.map(v => typeof v === 'number' ? +v.toPrecision(10) : v));
    if (got.rows.map(key).sort().join() === want.rows.map(key).sort().join()) return '행은 모두 맞지만 정렬 순서가 다릅니다. ORDER BY를 확인하세요.';
    const k = want.rows[r].findIndex((v, i) => !near(v, got.rows[r][i])), a = want.rows[r][k], b = got.rows[r][k];
    return `${r + 1}번째 행의 ${want.columns[k]}이(가) 다릅니다. 기대 ${cell(a)}, 결과 ${cell(b)}` + (a != null && b != null && typeof a !== typeof b && Number(a) === Number(b) ? `. 값은 같지만 ${typeof a === 'number' ? '숫자' : '글자'}여야 합니다.` : '');
  }
  const blank = s => s.replace(/[^\n]/g, ' ');
  async function judgeSql(p, code, submit) {
    const zero = submit ? { score: 0, passed: 0, total: 0 } : {};
    let list;
    try { list = Ora.split(code); } catch (e) { return { ...zero, compile: [{ line: e.line, msg: e.message, ko: e.ko }], sql: true }; }
    if (!list.length) return { ...zero, fatal: '실행할 SQL이 없습니다. 쿼리를 적고 다시 실행하세요.' };
    if (!submit) {
      const r = await sqlRun(p, 0, code);
      if (r.timeout) return { fatal: `${p.limit / 1000}초 안에 끝나지 않아 멈췄습니다. JOIN 조건이 빠졌거나 끝나지 않는 재귀인지 보세요.` };
      if (r.error) return { sql: true, results: r.results, total: r.total, compile: [r.error] };
      const want = (await sqlRun(p, 0, p.answer.code)).results[0];
      return { sql: true, results: r.results, total: r.total, want, why: differ(r.results[r.results.length - 1], want) };
    }
    const one = list[list.length - 1], mine = blank(code.slice(0, one.from)) + code.slice(one.from, one.to);   // 줄 번호가 그대로이게 앞은 비운다
    const tests = [];
    for (let k = 0; k <= p.hidden.length; k++) {
      const t = { kind: k ? 'hidden' : 'sample', set: k };
      const r = await sqlRun(p, k, mine);
      if (r.error && k === 0) return { ...zero, sql: true, compile: [r.error] };
      const want = (await sqlRun(p, k, p.answer.code)).results[0];
      if (r.timeout) Object.assign(t, { status: 'timeout' });
      else if (r.error) Object.assign(t, { status: 'error', ms: 0, error: [r.error.msg, r.error.ko].filter(Boolean).join('\n'), line: r.error.line, want });
      else { const got = r.results[0], why = differ(got, want); Object.assign(t, { status: why ? 'fail' : 'pass', ms: got.ms, why, got, want }); }
      tests.push(t);
    }
    const passed = tests.filter(t => t.status === 'pass').length;
    return { sql: true, tests, passed, total: tests.length, score: Math.floor(passed * 100 / tests.length), many: list.length > 1 };
  }

  // ------------------------------------------------------------ 화면(app.js)이 부르는 곳
  window.localApi = async (path, body) => {
    const [name, q] = path.split('?id=');
    const p = byId[q || (body && body.id)];
    if (name === 'problems') return problems;
    if (name === 'records') return get('records', []);
    if (name === 'answer') return p.answer;
    if (name === 'expected') return (await sqlRun(p, 0, p.answer.code)).results[0];
    if (name === 'code') {
      if (body) { set('code.' + p.id, body.code); return {}; }
      return { code: get('code.' + p.id, p.starter) };
    }
    if (name === 'run') {
      if (p.lang === 'sql') return judgeSql(p, body.code, false);
      (body.custom || []).forEach((c, n) => c.args.forEach((a, i) => {
        try { check(a, p.types[i]); } catch (e) { throw new Error(`직접 넣은 테스트 ${n + 1}의 ${p.params[i]}: ${e.message}`); }
      }));
      return judge(p, body.code, false, body.custom);
    }
    if (name === 'submit') {
      const r = await (p.lang === 'sql' ? judgeSql : judge)(p, body.code, true);
      const { exam, sec, hint, answer } = body;
      record({ type: 'submit', id: p.id, exam, score: r.score, passed: r.passed, total: r.total, sec, hint, answer });
      return r;
    }
    if (name === 'exam') { record({ type: 'exam', ...body }); return {}; }
    throw new Error('없는 기능입니다: ' + name);
  };

  window.engine = {
    sqlRun, differ, judge,   // 실습(튜닝, ERP 조회, 자바 문법)도 같은 채점기를 쓴다
    prepare: lang => lang === 'sql' ? sqlWorker() : prepare(),
    /* 다른 기기로 옮기기: 기록과 문제별 코드를 파일 하나로 */
    dump() {
      const codes = {};
      problems.forEach(p => { const c = get('code.' + p.id, null); if (c) codes[p.id] = c; });
      return JSON.stringify({ app: 'cote', at: now(), records: get('records', []), codes, fails: get('fails', []), wrong: get('wrong', {}), memo: get('memo', get('ide.memo', {})), labs: Labs.dump() });
    },
    /* 복사해서 옮기는 글: 사람이 읽을 한 줄 + COTE1.(gzip을 base64로).END. 잘리면 gzip 검사값이 안 맞아 풀리지 않는다 */
    async pack() {
      return `코테 기록 ${now().slice(0, 16)}\nCOTE1.${b64(await gzip(this.dump()))}.END\n`;
    },
    /* QR로 보낼 것. 마지막으로 보낸 뒤 새로 생겼거나 바뀐 것만 담는다(all이면 전부). marks는 다 보낸 뒤 markSent에 넘긴다 */
    async packNew(all) {
      const d = JSON.parse(this.dump()), sent = new Set(all ? [] : get('qr.sent', [])), marks = [];
      const fresh = (...k) => { const m = mark(k.map(x => typeof x === 'string' ? x : JSON.stringify(x) ?? '').join('|')); marks.push(m); return !sent.has(m); };
      const some = (name, o) => Object.fromEntries(Object.entries(o || {}).filter(([id, v]) => fresh(name, id, v)));
      d.records = d.records.filter(r => fresh('r', r.t, r.type, r.id, r.exam));
      d.fails = d.fails.filter(f => fresh('f', f.t, f.id, f.code));
      // 문제를 열어 보기만 한 처음 코드는 보내지 않는다
      d.codes = some('c', Object.fromEntries(Object.entries(d.codes).filter(([id, c]) => c !== byId[id].starter)));
      d.wrong = some('w', d.wrong);
      d.memo = some('m', d.memo);
      d.labs = some('l', d.labs);
      const count = o => Object.keys(o).length, any = d.records.length + d.fails.length + count(d.codes) + count(d.wrong) + count(d.memo) + count(d.labs);
      return { marks, records: d.records.filter(r => r.type === 'submit').length, codes: count(d.codes), fails: d.fails.length, z: any ? await gzip(JSON.stringify(d)) : null };
    },
    markSent: marks => set('qr.sent', marks),
    async unpackQr(z) {
      try { return await gunzip(z); } catch { throw new Error('QR을 잘못 읽었습니다. 1번 QR부터 다시 찍어 주세요.'); }
    },
    async unpack(text) {
      if (!text.includes('COTE1.')) return text.trim();   // 파일로 내보낸 것은 그대로 JSON이다
      try {
        return await gunzip(unb64(text.match(/COTE1\.([\w+/=\s>]+)\.END/)[1].replace(/[\s>]/g, '')));   // 옵시디언의 접힌 상자(>) 안에서 복사해도 된다
      } catch { throw new Error('기록이 중간에 잘렸습니다. COTE1.부터 .END까지 통째로 다시 붙여 넣으세요.'); }
    },
    /* 기록은 합친다. 코드·메모·오답 원인은 이 기기에 없거나, 전에 받은 뒤 여기서 고치지 않은 것만 새것으로 바꾼다 */
    restore(text) {
      let d;
      try { d = JSON.parse(text); } catch { d = {}; }
      if (d.app !== 'cote' || !Array.isArray(d.records)) throw new Error('이 사이트에서 내보낸 기록이 아닙니다.');
      const mine = get('records', []), key = r => [r.t, r.type, r.id, r.exam].join('|'), have = new Set(mine.map(key));
      const add = d.records.filter(r => r && typeof r.t === 'string' && (r.type === 'exam' ? Array.isArray(r.results) && r.results.every(x => byId[x.id]) : byId[r.id]) && !have.has(key(r)));
      set('records', [...mine, ...add].sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
      const at = typeof d.at === 'string' ? d.at : '', came = get('came', {});   // came: 다른 기기에서 받은 값의 표시와 그때
      const take = (k, have, v, empty) => {
        const same = !empty && mark(have) === mark(v), c = came[k], ok = !same && (empty || (!!c && c.h === mark(have) && at > c.at));
        if (ok || (same && !(c && c.at > at))) came[k] = { h: mark(v), at };
        return ok ? 'new' : same ? 'same' : 'kept';
      };
      let codes = 0, kept = 0;
      for (const [id, c] of Object.entries(d.codes || {})) if (byId[id] && typeof c === 'string') { const have = get('code.' + id, null), r = take('c|' + id, have, c, have == null || have === byId[id].starter); if (r === 'new') { set('code.' + id, c); codes++; } else if (r === 'kept') kept++; }
      // 틀린 이력은 합친다
      const fk = f => [f.t, f.id, f.code].join('|'), old = get('fails', []), seen = new Set(old.map(fk));
      const fails = (Array.isArray(d.fails) ? d.fails : []).filter(f => f && byId[f.id] && ['t', 'code', 'kind', 'text', 'detail'].every(k => typeof f[k] === 'string') && !seen.has(fk(f)));
      if (fails.length) set('fails', [...old, ...fails].sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0).slice(-300));
      const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).filter(([id]) => byId[id]) : [];
      const memo = get('memo', get('ide.memo', {})), wrong = get('wrong', {});
      for (const [id, v] of obj(d.memo)) if (typeof v === 'string' && take('m|' + id, memo[id], v, !(memo[id] || '').trim()) === 'new') memo[id] = v;
      for (const [id, v] of obj(d.wrong)) if (v && (!v.causes || Array.isArray(v.causes)) && take('w|' + id, wrong[id], v, !wrong[id]) === 'new') wrong[id] = v;
      Labs.restore(d.labs || { tune: d.tune });   // 12/26 낮에 내보낸 파일에는 tune만 따로 있다
      set('memo', memo);
      set('wrong', wrong);
      set('came', came);
      return { records: add.length, codes, kept, fails: fails.length };
    }
  };
})();
