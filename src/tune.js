'use strict';
/* SQL 튜닝 연습장 화면. 문제와 채점 규칙은 tune-data.js, SQL 실행은 engine.js가 한다.
   app.js보다 먼저 읽히지만 안에서 쓰는 h·put·store·header·page 등은 app.js의 전역이다 */

// 저장: cote.tune = { T01: { code, miss(원인을 틀린 횟수), found, hint, answer, pass: { t, sec, how } } }
const tuneOf = id => store.get('tune', {})[id] || {};
const setTune = (id, o) => store.set('tune', { ...store.get('tune', {}), [id]: { ...tuneOf(id), ...o } });
const tuneStatus = id => {
  const s = tuneOf(id);
  if (s.pass) return { k: 'pass', t: `통과${s.pass.how === '혼자' ? '' : ` (${s.pass.how})`}${s.pass.sec ? ' · ' + minutes(s.pass.sec) : ''}`, c: s.pass.how === '혼자' ? 'ok' : 'mid' };
  return s.found ? { k: 'doing', t: '원인 찾음', c: 'dim' } : null;
};
const planTime = s => { const c = Math.round(s * 100); return `00:${pad(Math.floor(c / 6000))}:${pad(Math.floor(c / 100) % 60)}.${pad(c % 100)}`; };

/* 실행계획 표. DBMS_XPLAN(ALLSTATS LAST)과 같은 순서다. hot: 색칠할 줄 번호 */
function planTable(rows, pred, hot = []) {
  const n = v => v === '' ? '' : typeof v === 'number' ? v.toLocaleString('en-US') : v, tmp = rows[0].length > 9;
  return h('div', {}, h('div.scroll', { tabindex: 0, role: 'region', 'aria-label': '실행계획' }, h('table.plan', {},
    h('thead', {}, h('tr', {}, ['Id', 'Operation', 'Name', 'Starts', 'E-Rows', 'A-Rows', 'A-Time', 'Buffers', ...(tmp ? ['Used-Tmp'] : [])].map(t => h('th', {}, t)))),
    h('tbody', {}, rows.map((r, i) => h('tr', { class: hot.includes(i) ? 'hot' : '' }, h('td.n', {}, (r[1] || '') + ' ' + i), h('td', { style: `padding-left:${8 + r[0] * 12}px` }, r[2]), h('td', {}, r[3]),
      r.slice(4, 7).map(v => h('td.n', {}, n(v))), h('td.n', {}, planTime(r[7])), r.slice(8).map(v => h('td.n', {}, n(v)))))))),
  pred.length > 0 && h('div.pred', {}, h('b', {}, 'Predicate Information'), pred.map(l => h('div', {}, l))));
}

// ---------------------------------------------------------------- 목록
function tunePage() {
  header('lab');
  const done = Tune.list.filter(p => tuneOf(p.id).pass).length;
  put(app, h('div.page', {}, labTabs('tune'),
    h('h1', {}, 'SQL 튜닝'),
    h('p.lead', {}, `느린 쿼리와 실행계획을 보고 원인을 찾아 고칩니다. ${Tune.list.length}문제 중 ${done}문제 통과.`),
    h('table.list', {}, h('thead', {}, h('tr', {}, ['번호', '제목', '난이도', '상태'].map(t => h('th', {}, t)))),
      h('tbody', {}, Tune.list.map(p => {
        const s = tuneStatus(p.id);   // 유형은 곧 원인이라 통과한 뒤에만 보여 준다
        return h('tr.row', { onclick: () => location.hash = '#/tune/' + p.id }, h('td.num.dim', {}, p.id),
          h('td', {}, h('a', { href: '#/tune/' + p.id }, p.title), tuneOf(p.id).pass && h('span.dim', {}, ' · ' + p.topic)), h('td', { class: 'lv' + p.level }, 'Lv.' + p.level), h('td', { class: s ? s.c : '' }, s ? s.t : ''));
      }))),
    h('h2', {}, '푸는 순서'),
    h('ol', {}, h('li', {}, '실행계획에서 시간과 읽은 양이 갑자기 커지는 줄을 찾습니다.'), h('li', {}, '원인을 네 개 중에서 고릅니다. 틀리면 왜 아닌지 알려 줍니다.'), h('li', {}, '편집기에서 쿼리를 고치거나 CREATE INDEX 문을 적고 제출합니다.')),
    h('h2', {}, '실행계획 읽는 법'),
    h('div.scroll', {}, h('table.list.guide', {}, h('tbody', {}, [
      ['순서', '안쪽(많이 들여쓴 줄)부터, 같은 깊이면 위에서 아래로 실행됩니다.'],
      ['Starts', '그 줄이 몇 번 실행됐나. 크면 같은 일을 되풀이하고 있습니다.'],
      ['E-Rows / A-Rows', '예상한 행 수 / 실제 행 수. 차이가 크면 오라클이 잘못 짐작한 것입니다.'],
      ['A-Time', '걸린 시간. 아래 줄의 시간이 포함된 값이라, 바로 아래 줄과의 차이가 그 줄이 쓴 시간입니다.'],
      ['Buffers', '읽은 블록 수. 역시 아래 줄이 포함됩니다. 튜닝은 대부분 이 숫자를 줄이는 일입니다.'],
      ['access / filter', 'access는 읽을 곳을 찾아가는 조건, filter는 읽은 뒤에 버리는 조건입니다.']].map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v)))))),
    h('p.dim', {}, '브라우저에서는 진짜 오라클 실행계획을 만들 수 없습니다. 여기 나오는 계획과 숫자는 이런 상황에서 흔히 나오는 모양으로 미리 적어 둔 것입니다. 제출하면 결과가 원래 쿼리와 같은지는 실제로 돌려 보고, 느린 원인을 없앴는지는 SQL의 모양으로 확인합니다.')));
}

// ---------------------------------------------------------------- 채점
const tuneProblem = p => p.run ||= { limit: 5000, tables: Tune.data(p, 0), hidden: Array.from({ length: Tune.SETS - 1 }, (_, i) => Object.fromEntries(Object.entries(Tune.data(p, i + 1)).map(([t, x]) => [t, x.rows]))) };
const TUNE_SLOW = '5초 안에 끝나지 않아 멈췄습니다. JOIN 조건이 빠졌는지 보세요.';
async function tuneJudge(p, code, submit) {
  let q;
  try { q = Tune.parse(p, code, Ora.split); } catch (e) { if (e.line == null) throw e; return { compile: [{ line: e.line, msg: e.message, ko: e.ko }] }; }
  if (!q.sql) return { fatal: 'SELECT 문이 없습니다. CREATE INDEX만 적었다면 아래에 원래 SELECT 문도 남겨 두세요.' };
  const sets = [];
  for (let k = 0; k < (submit ? Tune.SETS : 1); k++) {
    const r = await engine.sqlRun(tuneProblem(p), k, q.sql);
    if (r.timeout) return { fatal: TUNE_SLOW };
    if (r.error) return { compile: [r.error] };
    const got = r.results[0], want = (await engine.sqlRun(tuneProblem(p), k, p.slow)).results[0];
    sets.push({ set: k, got, want, why: got.desc ? '' : engine.differ(got, want) });
  }
  return { q, sets, rules: submit ? p.check(q) : [] };
}

// ---------------------------------------------------------------- 문제 화면
async function tuneSolve(id) {
  const p = Tune.byId[id], first = tuneOf(id).code ?? p.slow;
  let kept = first, busy = false, timer = null, errLines = [];

  // ---- 왼쪽: 상황, 실행계획, 원인 고르기
  const planBox = h('div'), causes = h('div.causes', { role: 'group', 'aria-label': '원인 고르기' }), told = h('div', { 'aria-live': 'polite' });
  const drawPlan = () => put(planBox, planTable(p.plan, p.pred, tuneOf(id).found ? p.hot : []));
  const drawCauses = pick => {
    const found = tuneOf(id).found;
    put(causes, p.causes.map(([t], i) => h('button', { class: found && i === p.cause ? 'yes' : i === pick ? 'nope' : '', 'aria-pressed': String(i === pick), onclick: () => choose(i) }, `${i + 1}. ${t}`)));
    const say = pick ?? (found ? p.cause : null);
    put(told, say != null && h('p.told', { class: say === p.cause ? 'yes' : 'nope' }, p.causes[say][1]), found && h('p.dim', {}, '색칠한 줄이 원인이 보이는 곳입니다.' + (tuneOf(id).pass ? '' : ' 이제 편집기에서 고치고 제출하세요.')));
  };
  function choose(i) {
    const s = tuneOf(id);
    if (i === p.cause) setTune(id, { found: true }); else if (!s.found) setTune(id, { miss: (s.miss || 0) + 1 });
    drawPlan();
    drawCauses(i);
    causes.children[i].focus();
    window.ide?.done(id);
  }
  const data = Tune.data(p, 0);
  const left = h('section.left.tune', { tabindex: 0, 'aria-label': '문제 설명' },
    h('h1', {}, p.title), h('div.meta', {}, h('span', { class: 'lv' + p.level }, 'Lv.' + p.level), h('span', {}, 'Oracle')),
    h('div.text', {}, p.story), h('p', {}, h('b', {}, '조건: '), p.limit),
    h('h2', {}, '느린 쿼리'), h('pre.sql', {}, p.slow.trim()),
    h('h2', {}, '실행계획'), planBox,
    h('h2', {}, '원인은 무엇인가요?'), causes, told,
    h('h2', {}, '테이블과 인덱스'),
    h('ul', {}, p.tables.map(t => h('li', {}, h('b', {}, t), ' ' + p.stats[t]))),
    h('div.scroll', {}, h('table.io', {}, h('thead', {}, h('tr', {}, ['인덱스', '테이블', '컬럼'].map(t => h('th', {}, t)))), h('tbody', {}, p.indexes.map(x => h('tr', {}, x.map(c => h('td', {}, c))))))),
    p.tables.map(t => h('details', {}, h('summary', {}, `${t} 컬럼과 연습용 데이터 ${data[t].rows.length}행`),
      h('div.scroll', {}, h('table.io', {}, h('tbody', {}, data[t].cols.map(c => h('tr', {}, h('td', {}, c[0]), h('td', {}, c[1]), h('td.note', {}, c[3])))))), grid({ columns: data[t].cols.map(c => c[0]), rows: data[t].rows }))));
  drawPlan();
  drawCauses();

  // ---- 오른쪽: 편집기와 결과. 문제 화면(solvePage)과 같은 틀을 쓴다
  const editorBox = h('div.editor'), result = h('div.result', { 'aria-live': 'polite' }), saved = h('span.saved'), vbar = h('div.vbar'), hbar = h('div.hbar');
  const runBtn = h('button', { onclick: () => go(false), title: 'Ctrl+Enter' }, '코드 실행'), subBtn = h('button.main', { onclick: () => go(true) }, '제출 후 채점하기');
  const right = h('section.right-pane', {}, h('div.pane-title', {}, h('span', {}, id + '.sql'), h('span', {}, 'Oracle SQL')), editorBox, hbar, h('div.pane-title', {}, '실행 결과'), result);
  const foldBtn = h('button.fold', { title: '문제 닫기', 'aria-label': '문제 닫기', onclick: () => fold(true) }, '×');
  left.prepend(foldBtn);
  const panes = h('div.panes', { 'data-tab': 'desc' }, left, h('button.unfold', { title: '문제 열기', 'aria-label': '문제 열기', onclick: () => fold(false) }, '문제 열기'), vbar, right);
  function fold(close = !panes.classList.contains('shut')) { panes.classList.toggle('shut', close); cm.refresh(); (close ? cm : foldBtn).focus(); }
  const tabs = [['desc', '문제'], ['code', '코드'], ['result', '결과']].map(([k, t]) => h('button', { 'data-k': k, onclick: () => show(k) }, t));
  function show(k) { panes.dataset.tab = k; tabs.forEach(b => b.classList.toggle('on', b.dataset.k === k)); if (k === 'code') setTimeout(() => cm.refresh()); }
  const keys = h('div.keys', {}, ['⇥', '(', ')', ',', "'", '*', '=', '<', '>', '.', '_', '/*+', '*/', '+', ';'].map(c =>
    h('button', { tabindex: -1, 'aria-label': c === '⇥' ? '들여쓰기' : c, onpointerdown: e => e.preventDefault(), onclick: () => { cm.replaceSelection(c === '⇥' ? '    ' : c, 'end'); cm.focus(); } }, c)));
  put(app, h('div.solve', {}, h('div.mtabs', {}, tabs), panes, keys, h('div.bar', {}, h('button', { onclick: reset }, '초기화'), h('button', { onclick: () => help('hint') }, '힌트'), h('button', { onclick: () => help('answer') }, '정답·해설'), saved, h('span.gap'), runBtn, subBtn)));
  const cm = CodeMirror(editorBox, {
    value: first, mode: 'text/x-plsql', lineNumbers: true, indentUnit: 4, smartIndent: true, matchBrackets: true, autoCloseBrackets: true,
    extraKeys: { ...Keys.map, 'Ctrl-F11': () => go(false), 'Shift-Ctrl-F11': () => go(true), Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end'), 'Shift-Tab': c => c.indentSelection('subtract'), 'Ctrl-Enter': () => go(false), 'Ctrl-S': () => save() }
  });
  page = { flush: async () => save(), cm, id, reset, fold, addTest: null, run: part => go(false, part), submit: () => go(true), hint: () => help('hint'), answer: () => help('answer'), wrong: null, busy: () => busy, dirty: () => cm.getValue() !== kept };
  left.style.width = '54%';   // 실행계획이 넓어서 다른 문제보다 넓게 시작한다
  window.ide?.solve({ left, foldBtn, right, hbar, result, cm, id });
  cm.on('change', () => { clearErr(); clearTimeout(timer); saved.textContent = ''; timer = setTimeout(save, 800); });
  splitter(vbar, 'x', panes, left, 'tune');
  splitter(hbar, 'y', right, result, 'h');
  cm.refresh();
  show('desc');
  put(result, h('span.hint-text', {}, '고친 SQL을 제출하면 결과가 원래 쿼리와 같은지, 느린 원인을 없앴는지 확인합니다.'));

  function save() {
    clearTimeout(timer);
    if (cm.getValue() === kept) return;
    kept = cm.getValue();
    setTune(id, { code: kept });
    saved.textContent = '저장됨';
    window.ide?.sync('저장됨');
  }
  function clearErr() { errLines.forEach(l => { cm.removeLineClass(l, 'background', 'errline'); cm.removeLineClass(l, 'gutter', 'errgut'); }); errLines = []; }
  async function reset() { if (await ask('처음 코드로 되돌릴까요?', '지금 편집기에 쓴 코드가 지워지고 느린 쿼리가 다시 나옵니다.', '초기화')) cm.setValue(p.slow); }
  const lesson = () => [h('h4', {}, '고친 뒤 실행계획'), planTable(p.after, p.afterPred),
    h('p', {}, `시간 ${p.plan[0][7]}초 → ${p.after[0][7]}초, Buffers ${p.plan[0][8].toLocaleString('en-US')} → ${p.after[0][8].toLocaleString('en-US')} (예시로 정한 숫자)`), h('div.text', {}, p.why), h('h4', {}, '면접에서 말할 한 줄'), h('p', {}, p.say)];
  function help(kind) {
    if (!tuneOf(id).pass) setTune(id, { [kind]: true });   // 통과한 뒤에 보는 것은 세지 않는다
    const d = kind === 'hint' ? dialog('힌트', h('p', {}, p.hint)) : dialog('정답·해설', h('p', {}, h('b', {}, '원인: '), p.causes[p.cause][0]), h('pre', {}, p.fix.trim()), h('div.lesson', {}, lesson()));
    d.append(h('div.foot', {}, h('button.main', { onclick: () => d.close() }, '닫기')));
  }

  async function go(submit, part) {   // part: 골든 화면에서 고른 문장만 실행할 때의 글자
    if (busy) return;
    busy = true;
    runBtn.disabled = subBtn.disabled = true;
    show('result');
    clearErr();
    put(result, h('span.hint-text', {}, submit ? '채점 중입니다…' : '실행 중입니다…'));
    window.ide?.running(id, submit);
    try {
      save();
      const r = await tuneJudge(p, part ?? cm.getValue(), submit);
      if (page?.cm !== cm) return;   // 채점하는 사이 다른 화면으로 갔다
      if (!submit) window.ide?.ran({ total: r.sets ? 1 : 0, results: r.sets ? [r.sets[0].got] : [], compile: r.compile });
      draw(r, submit);
    } catch (e) { put(result, h('div.f', {}, e.message)); } finally {
      busy = false;
      runBtn.disabled = subBtn.disabled = false;
      if (page?.cm === cm) window.ide?.done(id);
    }
  }
  function draw(r, submit) {
    if (r.fatal) { put(result, h('div.f', {}, r.fatal)); return; }
    if (r.compile) {
      put(result, h('div.sum.f', {}, 'SQL 에러'), r.compile.map(e => {
        if (e.line > 0 && e.line <= cm.lineCount()) { errLines.push(cm.addLineClass(e.line - 1, 'background', 'errline')); cm.addLineClass(e.line - 1, 'gutter', 'errgut'); }
        return h('div.case', {}, e.line > 0 && h('div', {}, h('span', {}, e.line + '번째 줄')), h('dl.kv', {}, e.ko && [h('dt', {}, '뜻'), h('dd', {}, e.ko)], h('dt', {}, '원문'), h('dd', {}, e.msg)));
      }));
      return;
    }
    const idx = r.q.idx.length > 0 && h('p.hint-text', {}, `CREATE INDEX 문 ${r.q.idx.length}개를 읽었습니다. 실제로 만들지는 않고 모양만 확인합니다.`), many = r.q.many && h('p.w', {}, 'SELECT 문이 여러 개라 마지막 문장만 봤습니다.');
    if (!submit) {
      const s = r.sets[0];
      put(result, !s.got.desc && h('div.sum', { class: s.why ? 'w' : 'p' }, s.why ? '원래 쿼리와 결과가 다릅니다. ' + s.why : '원래 쿼리와 결과가 같습니다. 제출하면 느린 원인을 없앴는지도 확인합니다.'), idx, many, grid(s.got));
      return;
    }
    const bad = r.sets.find(s => s.why), ok = !bad && r.rules.every(x => x.ok);
    const line = (good, name, more) => h('li', {}, h('span', { class: good ? 'p' : 'f' }, good ? '통과' : '실패'), '  ' + name, !good && h('div.why', {}, more));
    put(result, h('div.sum', { class: ok ? 'p' : 'f' }, ok ? '통과! 결과는 같고 느린 원인이 없어졌습니다.' : bad ? '원래 쿼리와 결과가 다릅니다.' : '결과는 같지만 느린 원인이 남아 있습니다.'), idx, many,
      h('ol', {}, line(!bad, `결과가 원래 쿼리와 같다 (데이터 ${r.sets.length}벌)`, bad && `${bad.set ? '숨은 데이터 ' + bad.set : '연습용 데이터'}: ${bad.why}`), r.rules.map(x => line(x.ok, x.name, x.say))),
      bad && h('div.sqlbad', {}, h('h4', {}, `내 결과 ${bad.got.rows.length}행`), grid(bad.got, 60), h('h4', {}, `원래 결과 ${bad.want.rows.length}행`), grid(bad.want, 60)));
    if (ok) {
      const s = tuneOf(id), how = s.answer ? '답 봄' : s.hint ? '힌트' : '혼자', sec = watch.sec(), rank = ['답 봄', '힌트', '혼자'];
      watch.stop(true);
      const now = { t: new Date().toLocaleString('sv'), sec, how };
      setTune(id, { found: true, hint: false, answer: false, pass: s.pass && rank.indexOf(s.pass.how) > rank.indexOf(how) ? s.pass : now });   // 혼자 푼 기록은 남긴다
      drawPlan();
      drawCauses();
      add(result, [h('div.lesson', {}, sec > 0 && h('p.dim', {}, `걸린 시간 ${minutes(sec)}`), lesson()), h('h4', {}, '시간표에 적을 한 줄'), copyLine(`SQL 튜닝 ${id} ${p.title} // 통과 (${how})`)]);
    }
    result.scrollTop = 0;
  }
}
Labs.add({
  key: 'tune', name: 'SQL 튜닝', short: '튜닝', desc: '느린 쿼리와 실행계획을 보고 원인을 찾아 고칩니다.', lang: 'sql', timed: true,
  items: () => Tune.list, status: tuneStatus, progress: () => `${Tune.list.filter(p => tuneOf(p.id).pass).length}/${Tune.list.length} 통과`,
  open: id => Tune.byId[id] ? tuneSolve(id) : tunePage(),
  saves: { tune: Labs.fill((v, id) => !!Tune.byId[id] && Labs.isObj(v) && (v.code == null || typeof v.code === 'string') && (v.pass == null || typeof v.pass.how === 'string')) }
});
