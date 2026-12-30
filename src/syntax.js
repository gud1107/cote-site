'use strict';
/* 자바 문법 연습 화면. 문제는 syntax-data.js, 컴파일과 실행은 engine.js가 한다 */
// 저장: cote.syntax = { J01: { code: { see, blind }(쓰던 코드), see: { t }, blind: { t }, peek(안 보고 치다가 예시를 봤는가) } }, cote.syntax.mode = 'see' | 'blind'
const synOf = id => store.get('syntax', {})[id] || {};
const setSyn = (id, o) => store.set('syntax', { ...store.get('syntax', {}), [id]: { ...synOf(id), ...o } });
const synMode = () => store.get('syntax.mode', 'see') === 'blind' ? 'blind' : 'see';
const synCount = k => Syntax.list.filter(p => synOf(p.id)[k]).length;
const synStatus = id => { const s = synOf(id); return s.blind ? { k: 'pass', t: '안 보고 통과', c: 'ok' } : s.see ? { k: 'doing', t: '보고 통과', c: 'mid' } : null; };
/* 예시를 보고 칠지 안 보고 칠지. 고르면 그 화면을 다시 그린다 */
const synTabs = () => h('div.langs', { role: 'group', 'aria-label': '연습 방법' }, [['see', '보고 치기'], ['blind', '안 보고 치기']].map(([k, t]) =>
  h('button', { class: synMode() === k ? 'on' : '', 'aria-pressed': String(synMode() === k), onclick: async () => { await page?.flush(); store.set('syntax.mode', k); route(); } }, t)));

function synPage() {
  header('lab');
  const see = synMode() === 'see';
  put(app, h('div.page', {}, labTabs('syntax'), h('h1', {}, '자바 문법 10줄'),
    h('p.lead', {}, `코테에서 가장 먼저 쓰는 문법만 손으로 칩니다. 보고 통과 ${Syntax.list.filter(p => synOf(p.id).see || synOf(p.id).blind).length}/${Syntax.list.length}, 안 보고 통과 ${synCount('blind')}/${Syntax.list.length}.`),
    synTabs(),
    h('table.list.syn', {}, h('thead', {}, h('tr', {}, ['번호', '하고 싶은 것', '자바', '상태'].map(t => h('th', {}, t)))), h('tbody', {}, Syntax.list.map(p => {
      const s = synStatus(p.id);
      return h('tr.row', { onclick: () => location.hash = '#/syntax/' + p.id }, h('td.num.dim', {}, p.id), h('td', {}, h('a', { href: '#/syntax/' + p.id }, p.title)),
        h('td', {}, see ? h('code', {}, p.line) : h('span.dim', {}, '가림')), h('td', { class: s ? s.c : '' }, s ? s.t : ''));
    }))),
    h('h2', {}, '하는 법'), h('ol', {}, h('li', {}, '첫날은 보고 치기로 열 개를 칩니다. 복사하지 않고 손으로 칩니다.'), h('li', {}, '다음 날은 안 보고 치기로 합니다. 막히면 힌트에서 예시를 볼 수 있고, 그때는 보고 통과로 남습니다.'), h('li', {}, '통과하면 그 문법을 쓰는 코테 문제로 바로 갈 수 있습니다.')),
    h('p.dim', {}, '스택과 큐는 그 문제를 만나는 날 익히면 됩니다.')));
}

function synSolve(id) {
  const p = Syntax.byId[id], mode = synMode(), see = mode === 'see', first = synOf(id).code?.[mode] ?? p.starter;
  let kept = first, busy = false, timer = null, errLines = [];
  const example = () => [h('pre.sql', {}, p.sample), h('p', {}, h('b', {}, 'SQL로 치면: '), p.sql), h('p', {}, h('b', {}, '자주 틀리는 곳: '), p.trap)];
  const left = h('section.left', { tabindex: 0, 'aria-label': '문제 설명' }, h('h1', {}, p.title), synTabs(),
    see ? [h('h2', {}, '이렇게 씁니다'), example()] : h('p.dim', {}, '예시는 가려져 있습니다. 막히면 힌트를 누르세요.'),
    h('h2', {}, '연습'), h('p', {}, p.task),
    h('div.scroll', {}, h('table.io', {}, h('thead', {}, h('tr', {}, p.params.map(n => h('th', {}, n)), h('th', {}, 'result'))),
      h('tbody', {}, p.samples.map(s => h('tr', {}, s.args.map(a => h('td', {}, JSON.stringify(a))), h('td', {}, JSON.stringify(s.expected))))))));

  // ---- 오른쪽: 편집기와 결과. 문제 화면(solvePage)과 같은 틀을 쓴다
  const editorBox = h('div.editor'), result = h('div.result', { 'aria-live': 'polite' }), saved = h('span.saved'), vbar = h('div.vbar'), hbar = h('div.hbar');
  const runBtn = h('button.main', { onclick: () => go(), title: 'Ctrl+Enter' }, '실행해서 확인');
  const right = h('section.right-pane', {}, h('div.pane-title', {}, h('span', {}, 'Solution.java'), h('span', {}, 'Java')), editorBox, hbar, h('div.pane-title', {}, '실행 결과'), result);
  const foldBtn = h('button.fold', { title: '문제 닫기', 'aria-label': '문제 닫기', onclick: () => fold(true) }, '×');
  left.prepend(foldBtn);
  const panes = h('div.panes', { 'data-tab': 'desc' }, left, h('button.unfold', { title: '문제 열기', 'aria-label': '문제 열기', onclick: () => fold(false) }, '문제 열기'), vbar, right);
  function fold(close = !panes.classList.contains('shut')) { panes.classList.toggle('shut', close); cm.refresh(); (close ? cm : foldBtn).focus(); }
  const tabs = [['desc', '문법'], ['code', '코드'], ['result', '결과']].map(([k, t]) => h('button', { 'data-k': k, onclick: () => show(k) }, t));
  function show(k) { panes.dataset.tab = k; tabs.forEach(b => b.classList.toggle('on', b.dataset.k === k)); if (k === 'code') setTimeout(() => cm.refresh()); }
  const keys = h('div.keys', {}, ['⇥', '{', '}', '(', ')', '[', ']', '<', '>', ';', '"', "'", '=', '+', '.', ':'].map(c =>
    h('button', { tabindex: -1, 'aria-label': c === '⇥' ? '들여쓰기' : c, onpointerdown: e => e.preventDefault(), onclick: () => { cm.replaceSelection(c === '⇥' ? '    ' : c, 'end'); cm.focus(); } }, c)));
  put(app, h('div.solve', {}, h('div.mtabs', {}, tabs), panes, keys, h('div.bar', {}, h('button', { onclick: reset }, '초기화'), h('button', { onclick: () => help('hint') }, '힌트'), h('button', { onclick: () => help('answer') }, '정답'), saved, h('span.gap'), runBtn)));
  const cm = CodeMirror(editorBox, {
    value: first, mode: 'text/x-java', lineNumbers: true, indentUnit: 4, smartIndent: true, matchBrackets: true, autoCloseBrackets: true,
    extraKeys: { ...Keys.map, 'Ctrl-F11': () => go(), 'Shift-Ctrl-F11': () => go(), Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end'), 'Shift-Tab': c => c.indentSelection('subtract'), 'Ctrl-Enter': () => go(), 'Ctrl-S': () => save() }
  });
  page = { flush: async () => save(), cm, id, reset, fold, addTest: null, run: () => go(), submit: () => go(), hint: () => help('hint'), answer: () => help('answer'), wrong: null, busy: () => busy, dirty: () => cm.getValue() !== kept };
  window.ide?.solve({ left, foldBtn, right, hbar, result, cm, id });
  cm.on('change', () => { clearErr(); clearTimeout(timer); saved.textContent = ''; timer = setTimeout(save, 800); });
  splitter(vbar, 'x', panes, left, 'w');
  splitter(hbar, 'y', right, result, 'h');
  cm.refresh();
  show('desc');
  /* 커서를 빈칸에 놓는다 */
  const gap = cm.getValue().split('\n').findIndex(l => l.includes('// 여기에 쓰기'));
  if (gap >= 0) cm.setCursor(gap + 1, 0);
  const wait = h('span.hint-text', {}, '채점기를 준비하는 중입니다…'), ready = '주석 아래 빈 줄에 쓰고 [실행해서 확인]을 누르세요.';
  put(result, wait);
  engine.prepare('java').then(() => { if (wait.isConnected) wait.textContent = ready; }, e => { if (wait.isConnected) wait.textContent = e.message; });

  const setCode = c => setSyn(id, { code: { ...synOf(id).code, [mode]: c } });
  function save() {
    clearTimeout(timer);
    if (cm.getValue() === kept) return;
    kept = cm.getValue();
    setCode(kept);
    saved.textContent = '저장됨';
    window.ide?.sync('저장됨');
  }
  function clearErr() { errLines.forEach(l => { cm.removeLineClass(l, 'background', 'errline'); cm.removeLineClass(l, 'gutter', 'errgut'); }); errLines = []; }
  async function reset() { if (await ask('처음 코드로 되돌릴까요?', '지금 편집기에 쓴 코드가 지워집니다.', '초기화')) cm.setValue(p.starter); }
  function help(kind) {
    if (!see) setSyn(id, { peek: true });
    const d = kind === 'hint' ? dialog('힌트', example()) : dialog('정답', h('p', {}, '빈칸에 들어갈 코드입니다. 창을 닫고 손으로 쳐 보세요.'), h('pre', {}, p.blank));
    d.append(h('div.foot', {}, h('button.main', { onclick: () => d.close() }, '닫기')));
  }
  async function go() {
    if (busy) return;
    busy = true;
    runBtn.disabled = true;
    show('result');
    clearErr();
    put(result, h('span.hint-text', {}, '실행 중입니다…'));
    window.ide?.running(id, false);
    try {
      save();
      const code = cm.getValue(), r = await engine.judge(p, code, false);
      if (page?.cm !== cm) return;   // 실행하는 사이 다른 화면으로 갔다
      draw(r, code);
    } catch (e) { if (page?.cm === cm) put(result, h('div.f', {}, e.message)); } finally {
      busy = false;
      runBtn.disabled = false;
      if (page?.cm === cm) window.ide?.done(id);
    }
  }
  function draw(r, code) {
    if (r.fatal) { put(result, h('div.f', {}, r.fatal)); return; }
    if (r.compile) {
      put(result, h('div.sum.f', {}, '컴파일 에러 ' + r.compile.length + '개'), r.compile.map(e => {
        if (e.line > 0 && e.line <= cm.lineCount()) { errLines.push(cm.addLineClass(e.line - 1, 'background', 'errline')); cm.addLineClass(e.line - 1, 'gutter', 'errgut'); }
        return h('div.case', {}, e.line > 0 && h('div', {}, h('span', {}, e.line + '번째 줄'), h('button.mini', { onclick: () => { show('code'); setTimeout(() => { cm.focus(); cm.setCursor(e.line - 1, 0); }, 30); } }, '그 줄로')),
          h('dl.kv', {}, e.ko && [h('dt', {}, '뜻'), h('dd', {}, e.ko)], h('dt', {}, '원문'), h('dd', {}, e.msg)));
      }));
      return;
    }
    const n = r.tests.filter(t => t.status === 'pass').length, all = n === p.samples.length, used = Syntax.used(p, code), ok = all && used;
    put(result, h('div.sum', { class: ok ? 'p' : all ? 'w' : 'f' }, ok ? '통과!' : all ? '결과는 맞지만 이번 문법을 쓰지 않았습니다. ' + p.must[1] : `입출력 예 ${p.samples.length}개 중 ${n}개 통과`),
      !ok && r.tests.filter(t => !all && t.status !== 'pass').map(t => h('div.case', {}, h('div', {}, h('span', {}, '입출력 예 ' + (t.i + 1)), h('span.f', {}, { fail: '실패', error: '런타임 에러', timeout: '시간 초과' }[t.status])),
        h('dl.kv', {}, h('dt', {}, '입력값'), h('dd', {}, t.input.map((v, i) => p.params[i] + ' = ' + v).join('\n')), h('dt', {}, '기댓값'), h('dd', {}, t.expected), t.got != null && [h('dt', {}, '실행 결과'), h('dd', {}, t.got)], t.error && [h('dt', {}, '에러'), h('dd', {}, t.error)], t.out && [h('dt', {}, '출력'), h('dd', {}, t.out)]))));
    if (!ok) return;
    const peek = !see && synOf(id).peek, how = see || peek ? 'see' : 'blind', word = how === 'blind' ? '안 보고' : '보고';
    setSyn(id, { [how]: { t: new Date().toLocaleString('sv') }, code: { ...synOf(id).code, [mode]: undefined }, ...(see ? {} : { peek: false }) });   // 다음에 열면 빈칸부터 다시 친다
    const at = Syntax.list.indexOf(p), next = Syntax.list[at + 1], q = byId[p.use];
    add(result, [peek && h('p.w', {}, '예시나 정답을 봐서 보고 통과로 남겼습니다. [다시 치기]로 한 번 더 해 보세요.'),
      h('div.filters', {}, next ? h('button.main', { onclick: () => location.hash = '#/syntax/' + next.id }, `다음: ${next.title}`) : h('button.main', { onclick: () => location.hash = '#/syntax' }, '목록으로'),
        h('button', { onclick: () => { cm.setValue(p.starter); show('code'); if (gap >= 0) cm.setCursor(gap + 1, 0); cm.focus(); } }, '다시 치기'),
        q && h('button', { onclick: () => location.hash = '#/p/' + q.id }, `이 문법을 쓰는 문제: ${q.title}`)),
      h('h4', {}, '시간표에 적을 한 줄'), copyLine(`자바 문법 ${id} ${p.title} // ${word} 통과 (안 보고 ${synCount('blind')}/${Syntax.list.length})`)]);
    result.scrollTop = 0;
  }
}
Labs.add({
  key: 'syntax', name: '자바 문법', short: '문법', desc: '코테에서 가장 먼저 쓰는 문법 10줄을 손으로 칩니다.', lang: 'java',
  items: () => Syntax.list, status: synStatus, progress: () => `안 보고 통과 ${synCount('blind')}/${Syntax.list.length}`,
  open: id => Syntax.byId[id] ? synSolve(id) : synPage(),
  /* 같은 문법을 두 기기에서 쳤으면 통과는 합치고, 쓰던 코드는 이 기기 것을 남긴다 */
  saves: { syntax: (now, got) => {
    const r = { ...(now || {}) }, pass = v => Labs.isObj(v) && typeof v.t === 'string' ? { t: v.t } : null;
    if (Labs.isObj(got)) for (const [id, v] of Object.entries(got)) if (Syntax.byId[id] && Labs.isObj(v)) {
      const a = r[id] || {}, code = Object.fromEntries(['see', 'blind'].map(k => [k, a.code?.[k] ?? v.code?.[k]]).filter(([, c]) => typeof c === 'string'));
      r[id] = { ...a, code, see: a.see || pass(v.see) || undefined, blind: a.blind || pass(v.blind) || undefined };
    }
    return r;
  } }
});
