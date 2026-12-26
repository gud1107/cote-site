'use strict';
/* 풀이 시간 재기, 틀린 실행 이력, 오답노트. app.js보다 먼저 읽히지만 안에서 쓰는 h·store·page·records 등은 app.js의 전역이다 */

// ---------------------------------------------------------------- 풀이 시간. 문제마다 따로 쌓이고, 100점이면 멈춘다
/* 자동: 문제를 열면 재기 시작한다. 수동: ▶를 누를 때만 잰다 */
const autoWatch = () => store.get('watch.auto', true);
const watch = {
  id: null, ms: 0, last: 0, on: false, done: false, draw: null,
  open(id) {
    const t = store.get('time', {})[id];
    Object.assign(this, { id, ms: t && !t.done ? t.ms : 0, on: false, done: false });   // 다 푼 문제를 다시 열면 0부터
    if (autoWatch()) this.start();
  },
  start() { this.on = true; this.done = false; this.last = Date.now(); this.draw?.(); },
  /* 잰 시간을 더한다. 2분 30초 넘게 비면 컴퓨터가 잠든 것으로 보고 세지 않는다 */
  add() {
    if (!this.on) return;
    const now = Date.now(), d = now - this.last;
    this.last = now;
    if (d > 0 && d < 150000) this.ms += d;
  },
  save() {
    if (!this.id) return;
    this.add();
    store.set('time', { ...store.get('time', {}), [this.id]: { ms: this.ms, done: this.done } });
  },
  stop(done) { this.add(); this.on = false; if (done) this.done = true; this.save(); this.draw?.(); },
  toggle() { this.on ? this.stop() : this.start(); },
  close() { if (this.id) { this.stop(this.done); this.id = this.draw = null; } },
  sec() { this.add(); return this.ms ? Math.max(1, Math.round(this.ms / 1000)) : 0; }
};
async function resetWatch() {
  if (await ask('시간을 0으로 되돌릴까요?', '이 문제에서 지금까지 잰 시간이 지워집니다. 이미 제출한 기록은 그대로입니다.', '되돌리기')) {
    Object.assign(watch, { ms: 0, on: false, done: false });
    if (autoWatch()) watch.start();
    watch.save();
    watch.draw?.();
  }
}
/* 시간 고치기 창. save(초, 고쳤는지)가 저장한다 */
function timeBox(title, sec, text, save, extra) {
  const num = (v, max, name) => h('input', { type: 'number', min: 0, max, value: v, inputmode: 'numeric', 'aria-label': name });
  const m = num(Math.floor(sec / 60), 999, '분'), s = num(sec % 60, 59, '초');
  const f = h('form.time', { onsubmit: e => {
    e.preventDefault();   // 범위를 벗어난 값은 브라우저가 먼저 막는다
    const v = (+m.value || 0) * 60 + (+s.value || 0);
    d.close();
    save(v, v !== sec);
  } }, h('p', {}, text), h('div', {}, m, '분 ', s, '초'), extra, h('div.foot', {}, h('button', { type: 'button', onclick: () => d.close() }, '취소'), h('button.main', { type: 'submit' }, '저장')));
  const d = dialog(title, f);
  m.focus();
  m.select();
}
/* 제출 기록 하나의 걸린 시간을 바꾼다 */
async function setSec(r, sec) {
  store.set('records', store.get('records', []).map(x => x.type === 'submit' && x.id === r.id && x.t === r.t ? { ...x, sec } : x));
  records = await api('records');
}
function editWatch() {
  const id = watch.id, rec = watch.done && records.filter(r => r.type === 'submit' && r.id === id && r.score === 100 && !r.exam).pop();
  const mode = h('select', { 'aria-label': '재는 방법' }, h('option', { value: 'auto' }, '자동: 문제를 열면 시작'), h('option', { value: 'hand' }, '수동: ▶를 누르면 시작'));
  mode.value = autoWatch() ? 'auto' : 'hand';
  timeBox('풀이 시간', watch.sec(), rec ? '방금 통과한 기록의 걸린 시간도 함께 바뀝니다.' : '고친 시간부터 이어서 잽니다.', async (v, changed) => {
    const auto = mode.value === 'auto', turned = auto !== autoWatch();
    store.set('watch.auto', auto);
    if (watch.id !== id) return;
    if (changed) { watch.ms = v * 1000; watch.last = Date.now(); if (rec) await setSec(rec, v); }
    if (turned && auto && !watch.on && !watch.done) watch.start();
    watch.save();
    watch.draw?.();
  }, h('p', {}, h('label', {}, '재는 방법 ', mode)));
}
function watchBox() {
  const c = h('button.clock', { title: '눌러서 시간 고치기, 자동·수동 바꾸기', onclick: editWatch }), b = h('button', { onclick: () => watch.toggle() });
  watch.draw = () => {
    c.textContent = clock(Math.floor(watch.ms / 1000));
    c.setAttribute('aria-label', '풀이 시간 ' + c.textContent + ', 눌러서 고치기');
    c.classList.toggle('paused', !watch.on);
    const t = watch.on ? '시간 멈추기' : '시간 재기';
    if (b.title !== t) { b.textContent = watch.on ? '❚❚' : '▶'; b.title = t; b.setAttribute('aria-label', t); }
  };
  watch.draw();
  return h('span.watch', {}, c, b, h('button', { title: '시간 0으로', 'aria-label': '시간 0으로', onclick: resetWatch }, '↺'));
}
addEventListener('pagehide', () => watch.save());

// ---------------------------------------------------------------- 틀린 실행 이력
const KIND = { compile: '컴파일 에러', fail: '오답', error: '런타임 에러', timeout: '시간 초과', fatal: '실행 안 됨' };
const kindOf = f => f.kind === 'compile' && byId[f.id].lang === 'sql' ? 'SQL 에러' : KIND[f.kind];
const cut = (s, n) => s == null ? '' : String(s).length > n ? String(s).slice(0, n) + ' …(줄임)' : String(s);
/* 실행·채점 결과에서 틀린 내용을 뽑는다. 틀린 것이 없으면 null */
function failOf(p, r, submit) {
  if (r.compile) return { kind: 'compile', text: r.compile.map(e => (e.line > 0 ? e.line + '번째 줄 ' : '') + (e.ko || e.msg)).slice(0, 2).join(' / '), detail: r.compile.map(e => (e.line > 0 ? e.line + '번째 줄\n' : '') + [e.ko, e.msg].filter(Boolean).join('\n')).join('\n\n') };
  if (r.fatal) return { kind: /안에 끝나지 않아/.test(r.fatal) ? 'timeout' : 'fatal', text: r.fatal.split('\n')[0], detail: r.fatal };
  const bad = (r.tests || []).filter(t => KIND[t.status]), t = bad[0];
  if (!t) return null;   // SQL 실행의 '기대 결과와 다름'은 남기지 않는다. 데이터를 살펴보는 쿼리까지 쌓이기 때문이다
  const where = p.lang === 'sql' ? (t.set ? '숨은 데이터 ' + t.set : '샘플 데이터') : '테스트 ' + (r.tests.indexOf(t) + 1);
  const row = (k, v) => v != null && v !== '' && `${k}: ${cut(v, 500)}`;
  return { kind: t.status, text: `${submit ? r.score + '점 · ' : ''}${where}${bad.length > 1 ? ` 외 ${bad.length - 1}개` : ''} ${KIND[t.status]}`,
    detail: [where, row('이유', t.why), row('입력값', t.input && t.input.map((v, i) => p.params[i] + ' = ' + cut(v, 200)).join(', ')), !t.set && t.set !== 0 && row('기댓값', t.expected), row('실행 결과', typeof t.got === 'string' ? t.got : ''), row('에러', (t.line ? t.line + '번째 줄 ' : '') + (t.error || ''))].filter(Boolean).join('\n') };
}
const MAX_FAILS = 300;
function logFail(id, r, { submit, code, sec, exam }) {
  const f = failOf(byId[id], r, submit);
  if (!f) return;
  const all = store.get('fails', []), i = all.findLastIndex(x => x.id === id), was = all[i], t = new Date().toLocaleString('sv');
  if (was && was.code === code && was.kind === f.kind && !!was.submit === !!submit) { all.splice(i, 1); all.push({ ...was, ...f, t, sec, n: (was.n || 1) + 1 }); }   // 같은 코드를 또 돌린 것은 횟수만 센다
  else all.push({ t, id, submit, exam, sec, code, ...f, detail: cut(f.detail, 1500) });
  for (let keep = MAX_FAILS; keep > 10; keep = keep >> 1) try { store.set('fails', all.slice(-keep)); return; } catch { /* 저장 공간이 모자라면 오래된 것부터 줄인다 */ }
}
/* 모의고사 중에는 그 시험의 결과를 숨긴다 */
const secret = r => { const x = exam.get(); return !!x && x.kind !== 'rank' && r.exam === x.id; };
const failsOf = id => store.get('fails', []).filter(f => byId[f.id] && (!id || f.id === id) && !secret(f)).reverse();
const dropFails = test => store.set('fails', store.get('fails', []).filter(f => !test(f)));

/* 줄 단위 비교: [' ' | '-' | '+', 줄] */
function lineDiff(a, b) {
  a = a.trimEnd().split('\n'); b = b.trimEnd().split('\n');
  if (a.length * b.length > 400000) return [...a.map(l => ['-', l]), ...b.map(l => ['+', l])];
  const m = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)), out = [];
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) m[i][j] = a[i] === b[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push([' ', a[i++]]); j++; }
    else if (i < a.length && (j >= b.length || m[i + 1][j] >= m[i][j + 1])) out.push(['-', a[i++]]);
    else out.push(['+', b[j++]]);
  }
  return out;
}
const codeNow = async id => page?.id === id ? page.cm.getValue() : (await api('code?id=' + id)).code;
async function putBack(f) {
  if (!await ask('이 코드로 되돌릴까요?', '지금 편집기의 코드가 이때의 코드로 바뀝니다.', '되돌리기')) return;
  if (page?.id === f.id) { page.cm.setValue(f.code); document.querySelectorAll('dialog').forEach(d => d.close()); }
  else { await api('code', { id: f.id, code: f.code }); location.hash = '#/p/' + f.id; }
}
/* 이력 한 줄. 누르면 그때의 결과와 코드가 펼쳐진다 */
function failItem(f, withTitle, changed) {
  const body = h('div'), d = h('details.fail', {}, h('summary', {}, h('span.num.dim', {}, f.t.slice(5, 16)), h('b', { class: 'k-' + f.kind }, kindOf(f)), withTitle && h('span', {}, `${f.id} ${byId[f.id].title}`),
    h('span.t', {}, f.text), h('span.dim', {}, (f.submit ? '제출' : '실행') + (f.n > 1 ? ` ${f.n}번` : ''))), body);
  d.addEventListener('toggle', () => {
    if (!d.open || body.firstChild) return;
    const code = h('pre', {}, f.code), cmp = h('button', { onclick: async () => {
      const on = cmp.classList.toggle('on');
      cmp.textContent = on ? '그때 코드만 보기' : '지금 코드와 비교';
      if (!on) { put(code, f.code); return; }
      const df = lineDiff(f.code, await codeNow(f.id));
      put(code, df.some(x => x[0] !== ' ') ? df.map(([k, l]) => h('span', { class: k === '-' ? 'del' : k === '+' ? 'ins' : '' }, `${k} ${l}\n`)) : '지금 코드와 같습니다.');
    } }, '지금 코드와 비교');
    put(body, h('pre.why', {}, f.detail), code, h('div.foot', {}, h('button', { onclick: () => { dropFails(x => x.t === f.t && x.id === f.id && x.code === f.code); changed(); } }, '이 이력 지우기'), cmp, h('button', { onclick: () => putBack(f) }, '이 코드로 되돌리기')));
  });
  return d;
}

// ---------------------------------------------------------------- 오답노트
const CAUSES = ['문제를 잘못 읽음', '풀이 방법을 모름', '예외·경계값', '문법·함수', '시간 초과', '실수·오타'];
const memos = () => store.get('memo', store.get('ide.memo', {}));
const setMemo = (id, v) => store.set('memo', { ...memos(), [id]: v });
const noteFor = id => store.get('wrong', {})[id] || {};
const setNote = (id, o) => store.set('wrong', { ...store.get('wrong', {}), [id]: { ...noteFor(id), ...o } });
/* 100점이 아닌 제출이나 답을 보고 낸 제출이 있으면 오답이다. 그 뒤에 힌트·정답 없이 통과하면 고친 것이 된다 */
function wrongOf(id) {
  const w = noteFor(id), rs = records.filter(r => r.type === 'submit' && r.id === id && !secret(r) && !(r.t <= w.out)), bad = rs.filter(r => r.score < 100 || r.answer), causes = w.causes || [];
  if (!bad.length && !causes.length) return null;
  const from = bad.length ? rs.indexOf(bad[bad.length - 1]) : -1;
  const ok = rs.slice(from + 1).filter(r => r.score === 100 && !r.answer && !r.hint && !(from < 0 && r.t <= w.t)).pop();
  return { id, count: bad.length, last: bad[bad.length - 1]?.t || w.t, causes, memo: (memos()[id] || '').trim(), fixed: ok && ok.t, sec: ok && ok.sec };
}
const wrongs = () => problems.map(p => wrongOf(p.id)).filter(Boolean).sort((a, b) => a.last < b.last ? 1 : -1);

/* 문제 하나의 오답노트: 원인, 메모, 틀린 이력 */
function wrongBox(id, changed) {
  const list = h('div'), memo = h('textarea', { rows: 3, 'aria-label': '메모', placeholder: '왜 틀렸고, 다음에는 무엇을 볼지' }), box = h('div.filters', { role: 'group', 'aria-label': '틀린 원인' });
  memo.value = memos()[id] || '';
  memo.addEventListener('input', () => setMemo(id, memo.value));
  const drawCauses = () => put(box, CAUSES.map(c => { const has = (noteFor(id).causes || []).includes(c); return h('button.chip', { class: has ? 'on' : '', 'aria-pressed': String(has), onclick: () => {
    const now = noteFor(id).causes || [];
    setNote(id, { causes: CAUSES.filter(x => x === c ? !has : now.includes(x)), t: new Date().toLocaleString('sv') });
    drawCauses();
    box.children[CAUSES.indexOf(c)].focus();
  } }, c); }));
  const draw = () => {
    const fs = failsOf(id);
    put(list, h('h4', {}, `틀린 실행 이력 ${fs.length}건`), fs.length ? fs.map(f => failItem(f, false, draw)) : h('p.dim', {}, '아직 없습니다. 실행이나 제출이 틀리면 그때의 코드와 함께 남습니다.'));
  };
  drawCauses();
  draw();
  const d = dialog(`오답노트 · ${id} ${byId[id].title}`, h('div.note', {}, h('h4', {}, '틀린 원인'), box, h('h4', {}, '메모'), memo, list), h('div.foot', {}, h('button.main', { onclick: () => d.close() }, '닫기')));
  d.addEventListener('close', () => { changed?.(); setTimeout(() => page?.cm.focus()); });
  return d;
}

let wrongView = 'open', failKind = '';
function wrongPage(log) {
  header('wrong');
  const all = wrongs(), again = () => wrongPage(log), fails = failsOf();
  const chip = (t, on, f) => h('button.chip', { class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { f(); again(); } }, t);
  const top = h('div.filters.sets', { role: 'group', 'aria-label': '보기' }, [['#/wrong', `오답노트 ${all.length}`, !log], ['#/wrong/log', `틀린 실행 이력 ${fails.length}`, !!log]].map(([to, t, on]) => h('button.chip', { class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { location.hash = to; } }, t)));
  if (log) {
    const kinds = Object.keys(KIND).filter(k => fails.some(f => f.kind === k)), kind = kinds.includes(failKind) ? failKind : '', shown = fails.filter(f => !kind || f.kind === kind);
    put(app, h('div.page', {}, h('h1', {}, '오답노트'), top, h('p.lead', {}, `실행이나 제출이 틀릴 때마다 그때의 코드와 함께 남습니다. 최근 ${MAX_FAILS}건까지 보관합니다.`),
      fails.length > 0 && h('div.filters', {}, chip(`전체 ${fails.length}`, !kind, () => { failKind = ''; }), kinds.map(k => chip(`${KIND[k]} ${fails.filter(f => f.kind === k).length}`, kind === k, () => { failKind = k; })),
        h('button.go', { onclick: async () => { if (await ask('보이는 이력을 지울까요?', `${shown.length}건을 지웁니다. 오답노트의 원인과 메모는 남습니다.`, '지우기')) { const keys = new Set(shown.map(f => f.t + f.id + f.code)); dropFails(f => keys.has(f.t + f.id + f.code)); again(); } } }, `${shown.length}건 지우기`)),
      shown.length ? h('div.fails', {}, shown.map(f => failItem(f, true, again))) : h('p.dim', {}, '아직 없습니다.')));
    return;
  }
  const open = all.filter(w => !w.fixed), done = all.filter(w => w.fixed), shown = { open, done, all }[wrongView];
  const count = CAUSES.map(c => [c, all.filter(w => w.causes.includes(c)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  put(app, h('div.page', {}, h('h1', {}, '오답노트'), top,
    h('p.lead', {}, '틀린 제출과 답을 보고 낸 제출이 저절로 담깁니다. 힌트와 정답 없이 다시 통과하면 고친 것으로 넘어갑니다.'),
    count.length > 0 && h('p', {}, '자주 틀리는 원인: ', count.slice(0, 3).map(([c, n], i) => [i > 0 && ', ', h('b', {}, `${c} ${n}`)])),
    h('div.filters', {}, chip(`다시 풀 것 ${open.length}`, wrongView === 'open', () => { wrongView = 'open'; }), chip(`고친 것 ${done.length}`, wrongView === 'done', () => { wrongView = 'done'; }), chip('전체', wrongView === 'all', () => { wrongView = 'all'; }),
      open.length > 0 && h('button.go', { onclick: () => { location.hash = '#/p/' + open[Math.floor(Math.random() * open.length)].id; } }, '다시 풀 것 1문제 뽑기')),
    shown.length ? shown.map(w => {
      const p = byId[w.id], f = failsOf(w.id);
      return h('section.wrong', {}, h('div.head', {}, h('a', { href: '#/p/' + w.id }, `${w.id} ${p.title}`), h('span.dim', {}, `Lv.${p.level} · ${p.kit}`), h('span', { class: w.fixed ? 'ok' : 'mid' }, w.fixed ? `고침 ${w.fixed.slice(5, 10)}${w.sec ? ' · ' + minutes(w.sec) : ''}` : '다시 풀 것')),
        h('p', {}, h('span.dim', {}, `오답 ${w.count}번 · ${(w.last || '').slice(5, 16)}`), f[0] && ` · 최근: ${kindOf(f[0])} (${f[0].text})`),
        w.causes.length > 0 && h('p', {}, w.causes.map(c => h('span.tag', {}, c))), w.memo && h('p.memo', {}, w.memo),
        h('div.foot', {}, h('button', { onclick: async () => { if (await ask('오답노트에서 뺄까요?', '다시 틀리면 또 담깁니다. 메모와 실행 이력은 남습니다.', '빼기')) { setNote(w.id, { out: new Date().toLocaleString('sv'), causes: [] }); again(); } } }, '빼기'),
          h('button', { onclick: () => wrongBox(w.id, again) }, `원인·메모·이력 ${f.length}`), h('button.main', { onclick: () => { location.hash = '#/p/' + w.id; } }, '다시 풀기')));
    }) : h('p.dim', {}, { open: '다시 풀 문제가 없습니다.', done: '아직 고친 문제가 없습니다.', all: '아직 틀린 문제가 없습니다.' }[wrongView])));
}
