'use strict';
/* 장애 대응 시뮬레이터 화면. 시나리오는 incident-data.js */
// 저장: cote.incident = { I01: { min(쓴 분), opened: [자료], tries: { 단계: [고른 번호] }, best: { t, min, miss } } }
const incOf = id => ({ min: 0, opened: [], tries: {}, ...(store.get('incident', {})[id] || {}) });
const setInc = (id, o) => store.set('incident', { ...store.get('incident', {}), [id]: { ...incOf(id), ...o } });
const incStatus = id => { const s = incOf(id); return s.best ? { k: 'pass', t: `해결 · ${s.best.min}분${s.best.miss ? ` · 헛디딤 ${s.best.miss}번` : ''}`, c: s.best.miss ? 'mid' : 'ok' } : s.opened.length ? { k: 'doing', t: '보는 중', c: 'dim' } : null; };
const NEED = 3, MISS = 10;   // 원인을 고르기 전에 열어야 하는 자료 수, 잘못 골랐을 때 더해지는 분
const clockAt = (start, min) => { const [H, M] = start.split(':').map(Number), t = H * 60 + M + min; return pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60); };

/* 자료를 보여 주는 방법. 종류를 늘리려면 여기에 더한다. (자료, 그릴 자리) */
const codeView = mode => (f, box) => {
  const cm = CodeMirror(box, { value: f.body, mode, lineNumbers: true, readOnly: true });
  setTimeout(() => cm.refresh());
  return cm;
};
const VIEW = {
  log(f, box) {   // 로그는 글자로 걸러 볼 수 있다(grep처럼)
    const q = h('input', { type: 'search', placeholder: '찾을 글자 (예: ERROR)', 'aria-label': '로그에서 찾기' }), n = h('span', {}), view = h('div.view');
    box.append(h('div.grep', {}, q, h('button', { onclick: () => { q.value = 'ERROR'; draw(); } }, 'ERROR'), h('button', { onclick: () => { q.value = 'WARN'; draw(); } }, 'WARN'), h('button', { onclick: () => { q.value = ''; draw(); } }, '전체'), n), view);
    const cm = codeView(null)(f, view), all = f.body.split('\n');
    const draw = () => { const k = q.value.toLowerCase(), l = k ? all.map((x, i) => [x, i + 1]).filter(([x]) => x.toLowerCase().includes(k)) : all.map((x, i) => [x, i + 1]); cm.setOption('lineNumberFormatter', i => String(l[i - 1]?.[1] ?? '')); cm.setValue(l.map(x => x[0]).join('\n')); n.textContent = `${l.length}/${all.length}줄`; };
    q.addEventListener('input', draw);
    draw();
  },
  text: codeView(null), java: codeView('text/x-java'), sql: codeView('text/x-plsql'),
  table: (f, box) => { box.classList.add('plain'); box.append(grid({ columns: f.columns, rows: f.rows })); }
};

function incPage() {
  header('lab');
  put(app, h('div.page', {}, labTabs('incident'), h('h1', {}, '장애 대응'),
    h('p.lead', {}, `알림 한 줄에서 시작해 로그와 DB를 열며 원인을 찾습니다. ${Incident.list.length}개 중 ${Incident.list.filter(p => incOf(p.id).best).length}개 해결.`),
    h('table.list', {}, h('thead', {}, h('tr', {}, ['번호', '상황', '난이도', '상태'].map(t => h('th', {}, t)))), h('tbody', {}, Incident.list.map(p => {
      const s = incStatus(p.id);
      return h('tr.row', { onclick: () => location.hash = '#/incident/' + p.id }, h('td.num.dim', {}, p.id), h('td', {}, h('a', { href: '#/incident/' + p.id }, p.title)), h('td', { class: 'lv' + p.level }, 'Lv.' + p.level), h('td', { class: s ? s.c : '' }, s ? s.t : ''));
    }))),
    h('h2', {}, '하는 법'), h('ol', {}, h('li', {}, '자료를 엽니다. 여는 데 드는 시간만큼 시계가 갑니다. 다 열 필요는 없습니다.'), h('li', {}, `자료를 ${NEED}개 이상 보면 원인을 고를 수 있습니다. 잘못 고르면 ${MISS}분이 더 지나갑니다.`), h('li', {}, '급한 조치와 재발 방지까지 고르면 장애 보고서 초안이 나옵니다.')),
    h('p.dim', {}, '모두 지어낸 상황입니다. 시계는 실제 시간이 아니라 고른 행동에 따라 갑니다.')));
}

function incSolve(id) {
  const p = Incident.byId[id];
  let cur = null;   // 지금 보는 자료
  const stepNow = s => p.steps.findIndex(t => !(s.tries[t.key] || []).some(i => t.options[i][1]));   // 아직 못 맞힌 첫 단계. 다 맞혔으면 -1
  const missOf = s => p.steps.reduce((n, t) => n + (s.tries[t.key] || []).filter(i => !t.options[i][1]).length, 0);
  const clockBox = h('b.num'), files = h('div'), steps = h('div'), end = h('div'), title = h('span', {}, '자료'), viewer = h('div.viewer', { 'aria-live': 'polite' });
  const left = h('section.left.inc', { tabindex: 0, 'aria-label': '장애 상황' });
  const vbar = h('div.vbar'), right = h('section.right-pane', {}, h('div.pane-title', {}, title), viewer), panes = h('div.panes', { 'data-tab': 'desc' }, left, vbar, right);
  const tabs = [['desc', '상황'], ['code', '자료']].map(([k, t]) => h('button', { 'data-k': k, onclick: () => show(k) }, t));
  function show(k) { panes.dataset.tab = k; tabs.forEach(b => b.classList.toggle('on', b.dataset.k === k)); viewer.querySelectorAll('.CodeMirror').forEach(e => setTimeout(() => e.CodeMirror.refresh())); }
  left.append(h('h1', {}, p.title), h('div.meta', {}, h('span', { class: 'lv' + p.level }, 'Lv.' + p.level), h('span', {}, '현재 시각 ', clockBox), h('span', {}, `목표 ${p.par}분 안에 해결`)),
    h('div.alert', { role: 'note' }, h('p', {}, p.alert), h('p', {}, h('b', {}, '영향: '), p.impact)), h('h2', {}, '자료 열기'), files, steps, end);
  put(app, h('div.solve', {}, h('div.mtabs', {}, tabs), panes));
  splitter(vbar, 'x', panes, left, 'inc');
  show('desc');

  function open(f) {
    const s = incOf(id);
    if (!s.opened.includes(f.key)) setInc(id, { opened: [...s.opened, f.key], min: s.min + (s.best && stepNow(s) < 0 ? 0 : f.min) });
    cur = f.key;
    title.textContent = `${f.group} · ${f.name}`;
    put(viewer);
    viewer.className = 'viewer';
    VIEW[f.kind](f, viewer);
    if (stepNow(incOf(id)) < 0) viewer.append(h('p.note-line', {}, f.note));
    show('code');
    draw();
  }
  function choose(t, i) {
    const s = incOf(id), was = s.tries[t.key] || [];
    if (was.includes(i)) return;
    const ok = t.options[i][1], next = { tries: { ...s.tries, [t.key]: [...was, i] }, min: s.min + (ok ? 2 : MISS) };
    setInc(id, next);
    const now = incOf(id);
    if (stepNow(now) < 0) { const miss = missOf(now), b = now.best; if (!b || miss < b.miss || (miss === b.miss && now.min < b.min)) setInc(id, { best: { t: new Date().toLocaleString('sv'), min: now.min, miss } }); }
    draw();
    window.ide?.done(id);
    if (stepNow(now) < 0) end.scrollIntoView({ block: 'nearest' });
  }
  function report(s) {
    const ans = k => p.steps.find(t => t.key === k)?.options.find(o => o[1])[0] || '';
    return [`[장애 보고] ${p.title}`, `- 인지: ${p.start} / 조치 완료: ${clockAt(p.start, s.min)} (${s.min}분)`, `- 증상: ${p.alert.replace(/^\[.*?\]\s*/, '')}`, `- 영향: ${p.impact}`, `- 원인: ${ans('cause')}`, `- 조치: ${ans('action')}`, `- 재발 방지: ${ans('prevent')}`].join('\n');
  }
  function draw() {
    const s = incOf(id), at = stepNow(s), done = at < 0, can = s.opened.length >= NEED;
    clockBox.textContent = `${clockAt(p.start, s.min)} (${s.min}분 지남)`;
    put(files, [...new Set(p.files.map(f => f.group))].map(g => h('div.files', {}, h('span.dim', {}, g), p.files.filter(f => f.group === g).map(f =>
      h('button', { class: (cur === f.key ? 'on ' : '') + (s.opened.includes(f.key) ? 'seen' : ''), 'aria-pressed': String(cur === f.key), onclick: () => open(f) }, f.name, h('span.dim', {}, s.opened.includes(f.key) ? '봄' : `${f.min}분`))))));
    put(steps, p.steps.slice(0, done ? undefined : at + 1).map(t => {
      const was = s.tries[t.key] || [], solved = was.some(i => t.options[i][1]), last = was[was.length - 1];
      return [h('h2', {}, t.ask), !can && h('p.dim', {}, `자료를 ${NEED - s.opened.length}개 더 보면 고를 수 있습니다.`),
        h('div.causes', { role: 'group', 'aria-label': t.ask }, t.options.map(([text, ok], i) => h('button', { disabled: !can || (solved && !ok), class: was.includes(i) ? ok ? 'yes' : 'nope' : '', onclick: () => choose(t, i) }, `${i + 1}. ${text}`))),
        last != null && h('p.told', { class: t.options[last][1] ? 'yes' : 'nope' }, t.options[last][2], !t.options[last][1] && ` (${MISS}분이 지났습니다)`)];
    }));
    put(end, done && h('div.lesson', {}, h('h2', {}, '해결했습니다'), h('p', {}, `${s.min}분 걸렸습니다. 목표는 ${p.par}분입니다. 잘못 고른 것 ${missOf(s)}번, 연 자료 ${s.opened.length}/${p.files.length}개.`),
      h('div.text', {}, p.why), h('h4', {}, '단서가 된 자료'), h('ul', {}, p.files.filter(f => f.clue).map(f => h('li', {}, h('b', {}, f.name), ' ' + f.note))),
      h('h4', {}, '면접에서 말할 한 줄'), h('p', {}, p.say), h('p.dim', {}, '연습 상황입니다. 실제로 겪은 일처럼 말하지 말고 "이런 상황이면 이렇게 하겠다"로 바꿔 말하세요.'),
      h('h4', {}, '장애 보고서 초안'), h('pre.sql', {}, report(s)), h('div.filters', {}, h('button', { onclick: async e => { await copyText(report(s)); e.target.textContent = '복사됨'; } }, '보고서 복사'),
        h('button', { onclick: () => { setInc(id, { min: 0, opened: [], tries: {} }); incSolve(id); window.ide?.done(id); } }, '처음부터 다시')),
      h('h4', {}, '시간표에 적을 한 줄'), copyLine(`장애 대응 ${id} ${p.title} // ${s.min}분, 헛디딤 ${missOf(s)}번`)));
  }
  put(viewer, h('p.empty', {}, '왼쪽에서 자료를 여세요. 무엇부터 볼지 고르는 것도 연습입니다.'));
  draw();
}
Labs.add({
  key: 'incident', name: '장애 대응', short: '장애', desc: '"배치가 멈췄다"에서 시작해 로그를 열며 원인을 찾습니다.', lang: 'java',
  items: () => Incident.list, status: incStatus, progress: () => `${Incident.list.filter(p => incOf(p.id).best).length}/${Incident.list.length} 해결`,
  open: id => Incident.byId[id] ? incSolve(id) : incPage(),
  saves: { incident: Labs.fill((v, id) => !!Incident.byId[id] && Labs.isObj(v) && Number.isFinite(v.min) && Array.isArray(v.opened) && Labs.isObj(v.tries) && Incident.byId[id].steps.every(t => (v.tries[t.key] || []).every(i => t.options[i])) && (v.best == null || Number.isFinite(v.best.min))) }
});
