'use strict';
/* ERP 자연어 조회 화면: 질문하기, 지식사전, 정답률. 데이터·사전 종류·엔진·평가 문제는 erp-data.js */
/* 저장: cote.erp.dict = { v: 1, items: [사전 항목] }, erp.off = [끈 기본 항목 번호], erp.eval = [{ id, type, q, sql }],
         erp.runs = [{ t, engine, words(켜진 말 수), ok, total, no: [틀린 번호], skip: [답 안 한 번호] }], erp.engine = 엔진 이름 */
const erpMine = () => { const d = store.get('erp.dict', {}); return (Array.isArray(d.items) ? d.items : []).map(Erp.clean).filter(Boolean); };
const setMine = items => store.set('erp.dict', { v: 1, items });
const erpDict = () => Erp.dictOf(erpMine(), store.get('erp.off', []));
const erpItems = () => [...Erp.EVAL, ...store.get('erp.eval', [])];
const erpEngine = () => Erp.ENGINES.find(e => e.key === store.get('erp.engine', '')) || Erp.ENGINES[0];
const newId = (letter, used) => { let n = 1; while (used.some(e => e.id === letter + String(n).padStart(2, '0'))) n++; return letter + String(n).padStart(2, '0'); };
const erpNow = { q: '', last: {} };   // 새로고침하기 전까지만 남는 것: 마지막 질문과 엔진별 채점 결과

/* { columns, rows } 또는 { err } */
async function erpRun(sql) {
  try { const no = Erp.guard(sql, Ora.split); if (no) return { err: no }; } catch (e) { return { err: [e.message, e.ko].filter(Boolean).join('\n') }; }
  const r = await engine.sqlRun(Erp.problem, 0, Erp.ready(sql));
  return r.timeout ? { err: '5초 안에 끝나지 않아 멈췄습니다. JOIN 조건이 빠졌는지 보세요.' } : r.error ? { err: [r.error.msg, r.error.ko].filter(Boolean).join('\n') } : r.results[0];
}
/* 결과 표. 숫자에 쉼표를 넣는다(복사할 때 쓰는 원래 값은 그대로) */
function erpGrid(r) { const g = grid(r); g.querySelectorAll('td.n').forEach(td => { td.textContent = Number(td.textContent).toLocaleString('en-US'); }); return g; }
const erpTop = on => [labTabs('erp'), h('h1', {}, 'ERP 조회'), h('div.filters.sets', { role: 'group', 'aria-label': 'ERP 조회 메뉴' }, [['', '질문하기'], ['dict', '지식사전'], ['eval', '정답률']].map(([k, t]) => h('button.chip', { class: on === k ? 'on' : '', 'aria-pressed': String(on === k), onclick: () => location.hash = '#/erp' + (k && '/' + k) }, t)))];
const enginePick = then => h('div', {}, h('div.filters', { role: 'group', 'aria-label': 'SQL로 바꾸는 방법' }, h('span.dim', {}, '바꾸는 방법'), Erp.ENGINES.map(e => h('button.chip', { class: e === erpEngine() ? 'on' : '', 'aria-pressed': String(e === erpEngine()), onclick: () => { store.set('erp.engine', e.key); then(); } }, e.name))), h('p.dim', {}, erpEngine().help));

/* 외부 AI: 질문을 복사하고 받은 답을 붙인다. done({ 번호: SQL }) */
function pasteBox(items, yes, done) {
  const t = h('textarea.sqltext', { rows: 6, placeholder: 'AI가 준 SQL을 여기에 붙여넣으세요', 'aria-label': 'AI가 준 SQL' }), err = h('p.no'), text = Erp.prompt(items, erpDict());
  return h('div.box', {}, h('ol', {}, h('li', {}, '질문과 사전을 복사해 쓰는 AI에 붙여넣습니다. ', h('button', { onclick: async e => { await copyText(text); e.target.textContent = '복사됨'; } }, `질문 ${items.length}개 복사`)), h('li', {}, 'AI가 준 답을 통째로 아래에 붙여넣습니다.')),
    h('details', {}, h('summary', {}, '복사할 글 보기'), h('pre.sql', {}, text)), t,
    h('p.dim', {}, '복사할 글에는 연습용 테이블 구조와 지식사전이 들어 있습니다. 회사에서 쓰는 실제 이름이나 숫자를 사전에 적었다면 외부 AI에 붙여넣지 마세요.'), err,
    h('button.main', { onclick: () => { const a = Erp.answers(t.value, items.length === 1 ? items[0].id : null); if (Object.keys(a).length) done(a); else err.textContent = '답에서 SQL을 찾지 못했습니다. "-- Q01" 같은 번호 줄까지 함께 붙여넣으세요.'; } }, yes));
}

// ---------------------------------------------------------------- 질문하기
function erpAsk() {
  const input = h('input', { type: 'text', value: erpNow.q, placeholder: '예: 3분기 미지급금 거래처별로', 'aria-label': '질문', autocomplete: 'off' }), out = h('div', { 'aria-live': 'polite' });
  let turn = 0;
  put(app, h('div.page.erp', {}, erpTop(''),
    h('p.lead', {}, `말로 물으면 SQL로 바꿔 답합니다. 연습용으로 지어낸 데이터이고, 오늘은 ${Erp.TODAY}입니다.`),
    h('form.askline', { onsubmit: e => { e.preventDefault(); go(); } }, input, h('button.main', { type: 'submit' }, '조회')),
    h('div.filters', { role: 'group', 'aria-label': '예시 질문' }, ['총 미지급금은 얼마야?', '3분기 미지급금 거래처별로', '미수금이 가장 많은 거래처는?', '올해 월별 매출', '외상값이 제일 많은 업체는?', '미지급금이 뭐야?'].map(q => h('button.chip', { onclick: () => { input.value = q; go(); } }, q))),
    enginePick(() => { erpNow.q = input.value; erpAsk(); }), out,
    h('h2', {}, '물어볼 수 있는 데이터'), Object.entries(Erp.TABLES).map(([t, x]) => h('details', {}, h('summary', {}, `${x.name} (${t}) ${Erp.problem.tables[t].rows.length}행`),
      h('div.scroll', {}, h('table.io', {}, h('tbody', {}, x.cols.map(c => h('tr', {}, h('td', {}, c[0]), h('td', {}, c[1]), h('td', {}, c[3])))))), grid({ columns: x.cols.map(c => c[0]), rows: Erp.problem.tables[t].rows }, 20)))));
  if (erpNow.q) go();

  async function go() {
    const q = erpNow.q = input.value.trim(), me = ++turn, e = erpEngine();
    if (!q) { put(out, h('p.no', {}, '질문을 적어 주세요.')); return; }
    if (!e.auto) { put(out, h('h2', {}, '외부 AI에 묻기'), pasteBox([{ id: 'Q1', q }], '실행', a => draw({ sql: Object.values(a)[0], read: [], unknown: [], limits: [] }, q))); return; }
    put(out, h('p.dim', {}, '찾는 중입니다…'));
    try { const a = await e.ask(q, erpDict()); if (me === turn) draw(a, q); } catch (x) { if (me === turn) put(out, h('p.no', {}, x.message)); }
  }
  function draw(a, q) {
    const again = () => { if (input.isConnected) go(); };
    put(out, h('h2', {}, '답'),
      a.define && a.define.map(e => h('div.box', {}, h('b', {}, e.term), h('span.dim', {}, ' ' + Erp.KINDS[e.kind].name), h('p', {}, e.say || '설명이 없습니다.'), e.kind !== 'note' && h('code', {}, Erp.describe(e).replace(/^- /, '')))),
      a.unknown.length > 0 && h('div.box.warnbox', {}, h('b', {}, `모르는 말이 있습니다: ${a.unknown.join(', ')}`), a.sql && h('p', {}, '이 말을 빼고 계산했으니 아래 숫자를 그대로 믿지 마세요. 사전에 등록하면 다시 계산합니다.'),
        h('div.filters', {}, a.unknown.map(w => h('button', { onclick: () => entryBox({ term: w }, again) }, `'${w}' 사전에 등록`)))),
      a.error && h('div.box.warnbox', {}, h('b', {}, '답하지 않았습니다. '), a.error, a.limits.length > 0 && ' 틀린 숫자를 내는 것보다 낫기 때문입니다. 외부 AI로 바꿔 물어볼 수 있습니다.'));
    if (!a.sql) return;
    const rows = h('div', { 'aria-live': 'polite' }), ed = h('div.sqlbox');
    add(out, [rows, a.read.length > 0 && [h('h3', {}, '이렇게 읽었습니다'), h('table.io', {}, h('tbody', {}, a.read.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v)))))],
      h('h3', {}, '만든 SQL'), ed, h('div.filters', {}, h('button', { onclick: () => show() }, '고친 SQL 실행'), h('button', { onclick: () => keep() }, '이 질문을 평가에 추가'))]);
    const cm = CodeMirror(ed, { value: a.sql, mode: 'text/x-plsql', lineNumbers: true, viewportMargin: Infinity, matchBrackets: true, extraKeys: { ...Keys.map, 'Ctrl-Enter': () => show(), Tab: false, 'Shift-Tab': false } });
    show();
    async function show() {
      put(rows, h('p.dim', {}, '조회하는 중입니다…'));
      let r;
      try { r = await erpRun(cm.getValue()); } catch (e) { r = { err: e.message }; }
      if (r.err) put(rows, h('div.box.warnbox', { style: 'white-space:pre-wrap' }, r.err));
      else if (r.rows.length === 1 && r.rows[0].length === 1) put(rows, h('p.bignum', {}, h('span', {}, r.columns[0]), h('b.num', {}, r.rows[0][0] == null ? '해당하는 자료가 없습니다' : typeof r.rows[0][0] === 'number' ? r.rows[0][0].toLocaleString('en-US') : r.rows[0][0])));
      else put(rows, h('p', {}, r.rows.length ? `${r.rows.length}건입니다.` : '해당하는 자료가 없습니다.'), r.rows.length > 0 && erpGrid(r));
    }
    async function keep() {
      const sql = cm.getValue(), r = await erpRun(sql);
      if (r.err) { put(rows, h('div.box.warnbox', {}, '에러가 나는 SQL은 정답으로 쓸 수 없습니다. ' + r.err)); return; }
      if (!await ask('이 SQL을 정답으로 저장할까요?', `질문: ${q}\n\n앞으로 정답률을 잴 때 지금 편집기에 있는 SQL의 결과를 정답으로 봅니다. 숫자가 맞는지 먼저 확인하세요.`, '정답으로 저장')) return;
      const all = store.get('erp.eval', []), old = all.find(e => e.q === q);
      store.set('erp.eval', old ? all.map(e => e === old ? { ...e, sql } : e) : [...all, { id: newId('M', all), type: '내것', q, sql }]);
      location.hash = '#/erp/eval';
    }
  }
}

// ---------------------------------------------------------------- 지식사전
/* 등록·수정 창. e에 id가 있으면 고치기. 칸은 Erp.KINDS의 fields가 정한다. then: 저장한 뒤 할 일 */
function entryBox(e, then) {
  const v = { kind: 'synonym', agg: 'SUM', ...e, also: (e.also || []).join(', ') }, others = erpMine().filter(x => x.id !== e.id);
  const form = h('div.form2'), err = h('p.no', { role: 'alert' }), saw = h('p.dim', { 'aria-live': 'polite' }), saveBtn = h('button.main', { onclick: () => save() }, '저장');
  let sure = '';   // 맞는 행이 없다는 안내를 보고 다시 누른 내용
  const field = (k, name, how, must, help) => {
    const set = x => { v[k] = x.target.value; };
    let el, list = null;
    if (how === 'table' || how === 'agg') {
      el = h('select', { onchange: x => { set(x); if (how === 'table') draw(); } }, (how === 'table' ? Object.entries(Erp.TABLES).map(([t, x]) => [t, `${x.name} (${t})`]) : Object.entries(Erp.AGG).map(([a, x]) => [a, x[0]])).map(([a, t]) => h('option', { value: a }, t)));
      v[k] ||= el.options[0].value;
      el.value = v[k];
    } else if (how === 'long') { el = h('textarea', { rows: 2, oninput: set }); el.value = v[k] || ''; } else {
      const words = how === 'term' ? [...new Set(erpDict().filter(x => x.kind !== 'note').map(x => x.term))] : k === 'expr' ? Erp.TABLES[v.table || 'VENDOR'].cols.map(c => c[0]) : [];
      if (words.length) list = h('datalist', { id: 'dl-' + k }, words.map(w => h('option', { value: w })));
      el = h('input', { type: 'text', value: v[k] || '', placeholder: help || '', list: list && 'dl-' + k, oninput: set, autocomplete: 'off' });
    }
    el.setAttribute('aria-label', name);
    return [h('span', {}, name, !must && h('span.dim', {}, ' (선택)')), h('div', {}, el, list)];
  };
  function draw() {
    const K = Erp.KINDS[v.kind], t = K.fields.some(f => f[2] === 'table');
    put(form, h('span', {}, '종류'), h('div.filters', { role: 'group', 'aria-label': '종류' }, Object.entries(Erp.KINDS).map(([k, x]) => h('button.chip', { class: v.kind === k ? 'on' : '', 'aria-pressed': String(v.kind === k), onclick: () => { v.kind = k; err.textContent = saw.textContent = ''; draw(); } }, x.name))),
      h('span'), h('span.dim', {}, K.help), field('term', '말', 'text', true, '예: 외상값'), K.fields.map(f => field(...f)), field('also', '함께 알아들을 말', 'text', false, '쉼표로 나눠 적습니다'), field('say', '설명', 'long', v.kind === 'note'),
      t && [h('span', {}, '컬럼'), h('span.dim', {}, Erp.TABLES[v.table].cols.map(c => `${c[0]} (${c[3]})`).join(', '))]);
  }
  /* 문제가 없으면 저장할 모양을 준다 */
  async function check() {
    err.textContent = saw.textContent = '';
    const raw = { ...v, id: e.id || newId('U', others), also: v.also.split(',') }, x = Erp.clean(raw) || { ...raw, term: (v.term || '').trim(), also: [] };
    const no = Erp.refuse(x, others, Erp.dictOf(others, store.get('erp.off', [])));
    if (no) { err.textContent = no; return null; }
    const probe = Erp.KINDS[x.kind].probe;
    if (!probe) return { x };
    let r;
    try { r = await erpRun(probe(x)); } catch (z) { r = { err: z.message }; }
    if (r.err) { err.textContent = '데이터에 돌려 보니 에러가 납니다. ' + r.err; return null; }
    const n = r.rows[0][0];
    saw.textContent = x.kind === 'metric' ? `데이터에 돌려 본 값: ${n == null ? '없음' : n.toLocaleString('en-US')}` : x.kind === 'dim' ? `데이터에 돌려 보니 ${n}가지로 나뉩니다.` : `데이터에 돌려 보니 ${n}행이 맞습니다.`;
    return { x, empty: !n };
  }
  async function save() {
    const r = await check();
    if (!r) return;
    const same = JSON.stringify(r.x);
    if (r.empty && sure !== same) { sure = same; err.textContent = '맞는 자료가 하나도 없습니다. 그래도 쓰려면 저장을 한 번 더 누르세요.'; return; }
    const all = erpMine();
    setMine(all.some(x => x.id === r.x.id) ? all.map(x => x.id === r.x.id ? r.x : x) : [r.x, ...all]);
    d.close();
    then?.();
  }
  draw();
  const d = dialog(e.id ? '사전 고치기' : '사전에 등록', form, saw, err, h('div.foot', {}, h('button', { onclick: () => d.close() }, '취소'), h('button', { onclick: () => check() }, '데이터에 돌려 보기'), saveBtn));
  d.classList.add('wide');
  form.querySelector('input').focus();
}
function erpDictPage() {
  const mine = erpMine(), off = store.get('erp.off', []), again = () => { const y = app.scrollTop; erpDictPage(); app.scrollTop = y; };
  const find = h('input', { type: 'search', placeholder: '사전에서 찾기', 'aria-label': '사전에서 찾기', oninput: () => list() }), box = h('div'), said = h('p.dim', { role: 'status' });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => load() });
  put(app, h('div.page.erp', {}, erpTop('dict'),
    h('p.lead', {}, `회사마다 다르게 쓰는 말을 등록하면 질문을 읽을 때 씁니다. 내가 등록한 말 ${mine.length}개, 기본 ${Erp.base.length - off.length}/${Erp.base.length}개 켜짐.`),
    h('div.filters', {}, h('button.main', { onclick: () => entryBox({}, again) }, '새로 등록'), find, h('button', { disabled: !mine.length, onclick: save }, '내보내기'), h('button', { onclick: () => file.click() }, '가져오기'), file), said, box,
    h('p.dim', {}, '같은 말이 둘이면 내가 등록한 뜻을 먼저 씁니다. 사전은 이 브라우저에만 저장됩니다. 회사의 실제 거래처 이름이나 금액은 적지 마세요.')));
  list();
  function list() {
    const k = find.value.trim().toLowerCase(), hit = e => !k || JSON.stringify([e.term, e.also, e.say, e.to, e.expr, e.where, e.table]).toLowerCase().includes(k);
    const groups = Object.entries(Erp.KINDS).map(([kind, K]) => [K, [...mine.map(e => [e, true]), ...Erp.base.map(e => [e, false])].filter(([e]) => e.kind === kind && hit(e))]).filter(g => g[1].length);
    put(box, groups.length ? groups.map(([K, es]) => [h('h2', {}, `${K.name} ${es.length}`), h('p.dim', {}, K.help), h('div.scroll', {}, h('table.list.dict', {}, h('tbody', {}, es.map(([e, own]) => h('tr', { class: off.includes(e.id) ? 'off' : '' },
      h('td', {}, h('b', {}, e.term), e.also?.length > 0 && h('div.dim', {}, e.also.join(', '))), h('td', {}, e.say, e.kind !== 'note' && h('div.def', {}, e.kind === 'synonym' ? '= ' + e.to : Erp.describe(e).replace(/^.*?\] /, '').replace(/ — .*$/s, ''))),
      h('td', { class: own ? 'ok' : 'dim' }, own ? '내가 등록' : off.includes(e.id) ? '기본 (꺼짐)' : '기본'),
      h('td.acts', {}, own ? [h('button', { onclick: () => entryBox(e, again) }, '수정'), h('button', { onclick: () => drop(e) }, '삭제')]
        : [h('button', { onclick: () => entryBox({ ...e, id: '' }, again) }, '내 뜻으로 등록'), h('button', { onclick: () => { store.set('erp.off', off.includes(e.id) ? off.filter(x => x !== e.id) : [...off, e.id]); again(); } }, off.includes(e.id) ? '켜기' : '끄기')]))))))]) : h('p.dim', {}, `'${find.value}'이(가) 들어간 말이 없습니다.`));
  }
  async function drop(e) { if (await ask(`'${e.term}'을(를) 지울까요?`, '이 말이 들어간 질문에 답하지 못하게 됩니다.', '삭제')) { setMine(erpMine().filter(x => x.id !== e.id)); again(); } }
  function save() {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'cote-erp', v: 1, items: mine }, null, 2)], { type: 'application/json' })), download: `ERP지식사전_${new Date().toLocaleDateString('sv')}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function load() {
    let d;
    try { d = JSON.parse(await file.files[0].text()); } catch { d = null; }
    file.value = '';
    if (d?.app !== 'cote-erp' || !Array.isArray(d.items)) { said.textContent = '이 화면에서 내보낸 사전 파일이 아닙니다.'; return; }
    const now = erpMine(), all = mergeDict(now, d.items);
    setMine(all);
    again();
    document.querySelector('.erp [role=status]').textContent = `${all.length - now.length}개를 가져왔습니다. 이미 있거나 모양이 틀린 ${d.items.length - all.length + now.length}개는 건너뛰었습니다.`;
  }
}
function mergeDict(now, items) {
  const all = [...now];
  for (const x of items.map(Erp.clean)) if (x && !all.some(e => e.term === x.term && e.kind === x.kind && e.table === x.table)) all.push({ ...x, id: newId('U', all) });
  return all;
}

// ---------------------------------------------------------------- 정답률
const MARK = { ok: ['맞음', 'ok'], no: ['틀림', 'no'], skip: ['답 안 함', 'mid'], bad: ['정답 SQL 에러', 'dim'] };
/* answer(문제) => { sql, unknown, error }. 결과가 같으면 맞음, 답을 내지 않으면 '답 안 함' */
async function erpScore(items, answer, step) {
  const res = [];
  for (const e of items) {
    step(res.length);
    const want = await erpRun(e.sql), a = await answer(e) || {}, got = a.sql ? await erpRun(a.sql) : null;
    res.push({ ...e, made: a.sql, error: a.error, unknown: a.unknown || [], want, got, k: want.err ? 'bad' : !got ? 'skip' : !got.err && Erp.same(got, want) ? 'ok' : 'no' });
  }
  return res;
}
function erpEval() {
  const e = erpEngine(), items = erpItems(), own = store.get('erp.eval', []), out = h('div', { 'aria-live': 'polite' }), hist = h('div'), start = h('div');
  put(app, h('div.page.erp', {}, erpTop('eval'), h('p.lead', {}, `답을 아는 질문 ${items.length}개(기본 ${Erp.EVAL.length}, 내가 추가 ${own.length})를 물어 결과가 같은지 셉니다.`), enginePick(erpEval), start, out, hist));
  if (e.auto) put(start, h('button.main', { onclick: () => go(x => e.ask(x.q, erpDict())) }, '정답률 재기'));
  else put(start, pasteBox(items, '채점', a => go(x => ({ sql: a[x.id] }))));
  if (erpNow.last[e.key]) draw(erpNow.last[e.key]);
  history();

  async function go(answer) {
    start.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      const res = await erpScore(items, answer, n => put(out, h('p.dim', {}, `${n}/${items.length} 채점하는 중입니다…`))), ids = k => res.filter(r => r.k === k).map(r => r.id);
      erpNow.last[e.key] = res;
      store.set('erp.runs', [...store.get('erp.runs', []), { t: new Date().toLocaleString('sv'), engine: e.key, words: erpDict().length, ok: ids('ok').length, total: res.length - ids('bad').length, no: ids('no'), skip: ids('skip') }].slice(-50));
      if (out.isConnected) { draw(res); history(); }
    } catch (x) { put(out, h('p.no', {}, x.message)); }
    start.querySelectorAll('button').forEach(b => { b.disabled = false; });
  }
  function draw(res) {
    const n = k => res.filter(r => r.k === k).length, total = res.length - n('bad'), types = [...new Set(res.map(r => r.type))];
    put(out, h('div.facts', {}, h('div', {}, h('span', {}, '정답률'), h('b.score', {}, Math.round(n('ok') * 100 / (total || 1)) + '%')), [['맞음', 'ok'], ['틀림', 'no'], ['답 안 함', 'skip']].map(([t, k]) => h('div', {}, h('span', {}, t), h('b.score', {}, n(k))))),
      h('p.dim', {}, '틀린 답은 그럴듯한 숫자가 나와서 "답 안 함"보다 위험합니다. 틀림부터 줄이세요.'),
      h('h2', {}, '유형별'), h('table.io', {}, h('tbody', {}, types.map(t => { const l = res.filter(r => r.type === t); return h('tr', {}, h('th', {}, Erp.TYPES[t] || t), h('td.num', {}, `${l.filter(r => r.k === 'ok').length}/${l.length}`)); }))),
      h('h2', {}, '질문별'), [...res].sort((a, b) => ['no', 'skip', 'bad', 'ok'].indexOf(a.k) - ['no', 'skip', 'bad', 'ok'].indexOf(b.k)).map(r => h('details.fail', {}, h('summary', {}, h('b.st', { class: MARK[r.k][1] }, MARK[r.k][0]), h('span.dim', {}, r.id), h('span.t', {}, r.q), r.unknown.length > 0 && h('span.dim', {}, '모르는 말: ' + r.unknown.join(', '))),
        h('div', {}, r.error && h('p', {}, r.error), r.unknown.length > 0 && h('div.filters', {}, r.unknown.map(w => h('button', { onclick: () => entryBox({ term: w }, () => { put(out, h('p.dim', {}, '사전에 등록했습니다. 정답률을 다시 재 보세요.')); delete erpNow.last[e.key]; }) }, `'${w}' 사전에 등록`))),
          r.made && [h('h4', {}, '만든 SQL'), h('pre', {}, r.made)], h('h4', {}, '정답 SQL'), h('pre', {}, r.sql),
          r.k === 'no' && [h('h4', {}, '나온 결과'), r.got.err ? h('p.no', {}, r.got.err) : erpGrid(r.got), h('h4', {}, '맞는 결과'), erpGrid(r.want)],
          h('div.filters', {}, h('button', { onclick: () => { erpNow.q = r.q; location.hash = '#/erp'; } }, '질문하기에서 열기'), r.type === '내것' && h('button', { onclick: async () => { if (await ask('이 질문을 평가에서 뺄까요?', r.q, '빼기')) { store.set('erp.eval', store.get('erp.eval', []).filter(x => x.id !== r.id)); delete erpNow.last[e.key]; erpEval(); } } }, '평가에서 빼기'))))),
      h('h4', {}, '시간표에 적을 한 줄'), copyLine(`ERP 조회 정답률 ${n('ok')}/${total} // ${e.name}, 틀림 ${n('no')} 답 안 함 ${n('skip')}`));
  }
  function history() {
    const all = store.get('erp.runs', []), before = (r, i) => all.slice(0, i).filter(x => x.engine === r.engine && x.total === r.total).pop();
    put(hist, all.length > 0 && [h('h2', {}, '지금까지 잰 기록'), h('div.scroll', {}, h('table.io', {}, h('thead', {}, h('tr', {}, ['시각', '방법', '켜진 말', '맞음', '틀림', '답 안 함', '정답률', '지난번보다'].map(t => h('th', {}, t)))),
      h('tbody', {}, all.map((r, i) => [r, before(r, i)]).reverse().slice(0, 15).map(([r, b]) => h('tr', {}, h('td', {}, r.t.slice(5, 16)), h('td', {}, Erp.ENGINES.find(x => x.key === r.engine)?.name || r.engine), [r.words, `${r.ok}/${r.total}`, r.no.length, r.skip.length, Math.round(r.ok * 100 / (r.total || 1)) + '%'].map(t => h('td.num', {}, t)), h('td.num', { class: b && r.ok > b.ok ? 'ok' : b && r.ok < b.ok ? 'no' : 'dim' }, b ? (r.ok > b.ok ? '+' : '') + (r.ok - b.ok) : ''))))))]);
  }
}
Labs.add({
  key: 'erp', name: 'ERP 조회', short: 'ERP', desc: '말로 물으면 SQL로 바꿔 답합니다. 업무 용어를 사전에 등록하고 정답률을 잽니다.', lang: 'sql',
  items: () => [{ id: 'dict', tab: '지식사전', title: 'ERP 지식사전' }, { id: 'eval', tab: '정답률', title: 'ERP 정답률' }], status: () => null,
  progress: () => { const r = store.get('erp.runs', []).pop(); return `등록한 말 ${erpMine().length}개` + (r ? ` · 최근 정답률 ${Math.round(r.ok * 100 / (r.total || 1))}%` : ''); },
  open: id => id === 'dict' ? erpDictPage() : id === 'eval' ? erpEval() : erpAsk(),
  saves: {
    'erp.dict': (now, got) => ({ v: 1, items: mergeDict(erpMine(), Array.isArray(got.items) ? got.items : []) }),
    'erp.off': (now, got) => now ?? got.filter(x => Erp.base.some(e => e.id === x)),
    'erp.eval': (now, got) => { const all = [...(now || [])]; for (const e of got) if (e && typeof e.q === 'string' && typeof e.sql === 'string' && !all.some(x => x.q === e.q)) all.push({ id: newId('M', all), type: '내것', q: e.q, sql: e.sql }); return all; },
    'erp.runs': (now, got) => [...(now || []), ...got.filter(r => r && typeof r.t === 'string' && Number.isFinite(r.ok) && Number.isFinite(r.total) && Array.isArray(r.no) && Array.isArray(r.skip) && !(now || []).some(x => x.t === r.t))].sort((a, b) => a.t < b.t ? -1 : 1).slice(-50)
  }
});
