'use strict';
/* 카드 공부 화면. 개념 카드를 익히고, 문제를 보고 답을 떠올린다. 카드는 card-data.js, 문제는 COTE.problems
   저장: cote.cards = { 카드 id 또는 문제 id: { b: 외운 단계 0~5, t: 마지막에 본 때, due: 다시 볼 때 } }, cote.cards.modes = 고른 방식들 */
const CARD_DAYS = [0, 1, 3, 7, 14, 30], DAY_MS = 86400000, CARD_NEW = 8;
const CARD_MODES = [['flip', '카드 넘기기'], ['code', '자바 고르기'], ['want', '뜻 고르기'], ['type', '직접 쓰기']];
const cardOf = id => store.get('cards', {})[id];
const cardModes = () => store.get('cards.modes', []).filter(m => CARD_MODES.some(([k]) => k === m));
const setCard = (id, ok) => {
  const b = ok ? Math.min((cardOf(id)?.b ?? 0) + 1, 5) : 0, now = Date.now(), day = new Date(now + CARD_DAYS[b] * DAY_MS).setHours(0, 0, 0, 0);
  store.set('cards', { ...store.get('cards', {}), [id]: { b, t: now, due: b ? day : now } });
};
const cardStatus = id => { const c = cardOf(id); return !c ? null : c.b >= 3 ? { k: 'pass', t: '외움', c: 'ok' } : c.b ? { k: 'doing', t: '익히는 중', c: 'mid' } : { k: 'doing', t: '다시 보기', c: 'no' }; };
const cardDue = id => { const c = cardOf(id); return !!c && c.due <= Date.now(); };
const cardsOf = t => Cards.all.filter(c => c.form ? t.forms.includes(c.id) : t.cards.includes(c.group.key));
const quizOf = t => problems.filter(p => t.id === 'sql' ? p.lang === 'sql' : p.lang === 'java' && t.kits.includes(p.kit)).sort((a, b) => a.level - b.level);
const known = list => list.filter(x => cardOf(x.id)?.b >= 3).length;
const mix = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [r[i], r[k]] = [r[k], r[i]]; } return r; };
/* 다시 볼 때가 된 것 먼저, 그다음 처음 보는 것 */
const cardPick = (list, n) => [...mix(list.filter(x => cardDue(x.id))), ...list.filter(x => !cardOf(x.id))].slice(0, n);

/* 복습은 약한 것일수록 기본부터: 처음·틀린 것은 카드, 조금 익은 것은 고르기, 외운 것은 직접 쓰기. 방식을 골랐으면 고른 것 안에서만 */
function cardMode(c) {
  const picked = cardModes(), b = cardOf(c.id)?.b ?? 0;
  const can = m => m === 'flip' || (!c.form && (m !== 'type' || !c.code.includes('\n')));
  const wish = picked.length ? picked : b === 0 ? ['flip'] : b < 3 ? ['code', 'want'] : ['type', 'want'];
  const list = wish.filter(can);
  return list.length ? list[Math.floor(Math.random() * list.length)] : 'flip';
}
const modeChips = again => h('div.filters', { role: 'group', 'aria-label': '공부 방식' },
  h('button.chip', { class: cardModes().length ? '' : 'on', 'aria-pressed': String(!cardModes().length), onclick: () => { store.set('cards.modes', []); again(); } }, '알아서 섞기'),
  CARD_MODES.map(([k, t]) => { const on = cardModes().includes(k); return h('button.chip', { class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { store.set('cards.modes', on ? cardModes().filter(x => x !== k) : [...cardModes(), k]); again(); } }, t); }));

function cardsPage() {
  header('lab');
  const row = t => {
    const c = cardsOf(t), q = quizOf(t), due = [...c, ...q].filter(x => cardDue(x.id)).length;
    return h('tr.row', { onclick: () => location.hash = '#/cards/' + t.id }, h('td', {}, h('a', { href: '#/cards/' + t.id }, t.title)),
      h('td.num', {}, c.length ? `${known(c)}/${c.length}` : '-'), h('td.num', {}, q.length ? `${known(q)}/${q.length}` : '-'), h('td.num', { class: due ? 'mid' : 'dim' }, due ? due + '장' : ''));
  };
  const all = [...Cards.all, ...problems], due = all.filter(x => cardDue(x.id)).length;
  put(app, h('div.page', {}, labTabs('cards'), h('h1', {}, '카드 공부'),
    h('p.lead', {}, '개념 카드를 익힌 다음, 문제만 보고 무엇으로 어떻게 풀지 떠올립니다. 틀린 것은 바로 다시 나오고, 맞힌 것은 1일, 3일, 7일 뒤에 다른 방식으로 나옵니다.'),
    h('div.filters', {}, h('button.main', { disabled: !due, onclick: () => cardRun(null, 'due') }, due ? `다시 볼 때가 된 ${Math.min(due, 20)}장 하기` : '다시 볼 카드가 없습니다')),
    h('table.list', {}, h('thead', {}, h('tr', {}, ['묶음', '외운 개념', '떠올린 문제', '다시 볼 때'].map(t => h('th', {}, t)))), h('tbody', {}, Cards.THEMES.map(row))),
    h('p.dim', {}, '위에서부터 차례로 하면 코테 기본 문제에 자주 나오는 순서와 비슷합니다.')));
}
function cardTheme(id) {
  header('lab');
  const t = Cards.THEMES.find(x => x.id === id), c = cardsOf(t), q = quizOf(t), again = () => { const y = app.scrollTop; cardTheme(id); app.scrollTop = y; };
  const state = x => { const s = cardStatus(x.id); return h('td', { class: s ? s.c : 'dim' }, s ? s.t : '아직'); };
  put(app, h('div.page', {}, labTabs('cards'), h('p', {}, h('a', { href: '#/cards' }, '← 묶음 목록')), h('h1', {}, t.title),
    c.length > 0 && [h('h2', {}, `1. 개념 ${known(c)}/${c.length}`), modeChips(again),
      h('div.filters', {}, h('button.main', { onclick: () => cardRun(t, 'learn') }, cardPick(c, CARD_NEW).length ? '개념 공부하기' : '처음부터 한 번 더 하기')),
      h('table.list', {}, h('thead', {}, h('tr', {}, ['하고 싶은 것', '자바', '상태'].map(x => h('th', {}, x)))), h('tbody', {}, c.map(x => h('tr', {}, h('td', {}, x.want), h('td', {}, x.form ? h('details', {}, h('summary', {}, '틀 보기'), h('pre.sql', {}, x.code)) : h('code.card-code', {}, x.code)), state(x)))))],
    q.length > 0 && [h('h2', {}, `${c.length ? '2. ' : ''}문제 보고 답 떠올리기 ${known(q)}/${q.length}`), h('p.dim', {}, '코드는 쓰지 않습니다. 문제를 읽고 무엇으로 어떤 순서로 풀지만 떠올린 뒤 풀이와 견줍니다.'),
      h('div.filters', {}, h('button.main', { onclick: () => cardRun(t, 'quiz') }, cardPick(q, 5).length ? '문제 보고 떠올리기' : '처음부터 한 번 더 하기')),
      h('table.list', {}, h('thead', {}, h('tr', {}, ['문제', '난이도', '상태', '코드로 풀기'].map(x => h('th', {}, x)))), h('tbody', {}, q.map(x => { const s = status(x.id); return h('tr', {}, h('td', {}, x.title), h('td.num', { class: 'lv' + x.level }, 'Lv.' + x.level), state(x), h('td', {}, h('a', { href: '#/p/' + x.id }, s ? s.t : '풀기'))); })))]));
}

/* 한 판. what: learn(개념) quiz(문제) due(다시 볼 때가 된 것 모두) */
function cardRun(theme, what) {
  const pool = what === 'learn' ? cardsOf(theme) : what === 'quiz' ? quizOf(theme) : [...Cards.all, ...problems], size = what === 'quiz' ? 5 : what === 'due' ? 20 : CARD_NEW;
  let queue = what === 'due' ? mix(pool.filter(x => cardDue(x.id))).slice(0, size) : cardPick(pool, size);
  if (!queue.length) queue = mix(pool).slice(0, size);
  const total = queue.length, back = theme ? '#/cards/' + theme.id : '#/cards', fails = new Set(), done = new Set(), fresh = new Set(queue.filter(x => !cardOf(x.id)).map(x => x.id));
  header('lab');
  let keys = {};
  const box = h('div.page.card-run', { tabindex: -1 });
  put(app, box);
  const onKey = e => {
    if (!box.isConnected) { removeEventListener('keydown', onKey); return; }
    if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const f = keys[e.key === ' ' ? 'Enter' : e.key];
    if (f && !(e.target.tagName === 'BUTTON' && e.key === 'Enter')) { e.preventDefault(); f(); }
  };
  addEventListener('keydown', onKey);
  const top = kind => h('div.card-top', {}, h('a', { href: back, onclick: e => { if (location.hash === back) { e.preventDefault(); route(); } } }, '← 그만하기'), h('span.dim', {}, kind), h('span.num', {}, `${done.size}/${total}`));
  const next = (x, ok, first) => {   // first: 처음 보는 카드를 넘겨 본 것. 맞힌 것이 아니라서 조금 뒤에 다시 묻는다
    if (first) queue.splice(Math.min(3, queue.length), 0, x);
    else if (ok) { if (!fails.has(x.id) || cardOf(x.id)?.b === 0) setCard(x.id, true); done.add(x.id); }
    else { setCard(x.id, false); fails.add(x.id); queue.splice(Math.min(3, queue.length), 0, x); }
    step();
  };
  const show = (...kids) => { put(box, ...kids); app.scrollTop = 0; };
  function step() {
    keys = {};
    const x = queue.shift();
    if (!x) return end();
    x.lang ? quiz(x) : learn(x);
  }
  const tail = c => c.form ? h('p', {}, h('b', {}, '쓰는 문제: '), c.use) : [h('p', {}, h('b', {}, '결과: '), h('code', {}, c.out)), h('p.dim', {}, 'SQL로 치면: ' + c.group.sql)];
  const front = c => c.form ? null : h('div.card-setup', {}, h('small', {}, c.group.name), h('pre.sql', {}, c.group.setup));

  function learn(c) {
    let m = cardMode(c);
    const first = fresh.has(c.id) && m === 'flip' && !c.form;
    if (!first && m === 'flip' && !cardModes().length && !c.form) m = 'code';   // 방금 본 것을 다시 물을 때는 고르기로
    fresh.delete(c.id);
    if (m === 'flip') return flip(c, first);
    if (m === 'type') return type(c);
    const face = x => m === 'code' ? x.code : x.want, near = Cards.all.filter(x => !x.form && x.id !== c.id && face(x) !== face(c) && !Cards.same(x.code, c.code));
    const kin = mix(near.filter(x => x.group === c.group)), rest = mix(near.filter(x => x.group !== c.group)), picks = [];
    for (const x of [...kin, ...rest]) if (picks.length < 3 && !picks.some(y => face(y) === face(x))) picks.push(x);
    choose(c, m === 'code' ? '어떻게 쓸까요?' : '무엇을 하는 코드일까요?', m === 'code' ? h('p.card-ask', {}, c.want) : h('pre.card-ask', {}, c.code), mix([c, ...picks]), x => m === 'code' ? h('code.card-code', {}, x.code) : x.want, x => x === c, top(m === 'code' ? '자바 고르기' : '뜻 고르기'),
      ok => [h('pre.sql', {}, c.code), tail(c), !ok && c.group.trap.map(t => h('p', {}, '⚠️ ' + t))], ok => next(c, ok));
  }
  function flip(c, first) {
    const open = () => {
      show(top('카드'), front(c), h('p.card-ask', {}, c.want), h('div.card-back', { role: 'status' }, h('pre.sql', {}, c.code), tail(c)),
        h('div.filters', {}, first ? h('button.main', { onclick: () => next(c, true, true) }, '봤어요. 조금 뒤에 물어봐 주세요')
          : [h('button', { onclick: () => next(c, false) }, '1. 다시 볼래요'), h('button.main', { onclick: () => next(c, true) }, '2. 떠올랐어요')]));
      keys = first ? { Enter: () => next(c, true, true) } : { 1: () => next(c, false), 2: () => next(c, true) };
    };
    show(top('카드'), front(c), h('p.card-ask', {}, c.want), h('p.dim', {}, '자바로 어떻게 쓰는지 먼저 떠올려 보세요.'), h('button.main', { onclick: open }, '뒤집기 (Enter)'));
    keys = { Enter: open };
  }
  function choose(x, ask, body, picks, face, right, head, after, go) {
    const say = h('div', { role: 'status' });
    let over = false;
    const buttons = picks.map((p, i) => h('button.card-pick', { onclick: () => pick(i) }, h('span.dim', {}, i + 1 + '. '), face(p)));
    const pick = i => {
      if (over) return;
      over = true;
      const ok = right(picks[i]);
      buttons.forEach((b, k) => { b.disabled = true; if (right(picks[k])) b.classList.add('good'); else if (k === i) b.classList.add('bad'); });
      put(say, h('p', { class: ok ? 'ok' : 'no' }, ok ? '맞았습니다.' : '초록색이 답입니다. 조금 뒤에 다시 나옵니다.'), after(ok), h('button.main', { onclick: () => go(ok) }, '다음 (Enter)'));
      keys = { Enter: () => go(ok) };
      say.lastChild.scrollIntoView({ block: 'nearest' });
    };
    show(head, x.group && front(x), h('p.dim', {}, ask), body, h('div.card-picks', {}, buttons), say);
    keys = Object.fromEntries(picks.map((_, i) => [i + 1, () => pick(i)]));
  }
  function type(c) {
    const inp = h('input.wide', { 'aria-label': '자바 코드', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }), say = h('div', { role: 'status' });
    const f = h('form', { onsubmit: e => {
      e.preventDefault();
      if (!inp.value.trim() || inp.readOnly) return;
      inp.readOnly = true;
      const ok = Cards.same(inp.value, c.code);
      put(say, h('p', { class: ok ? 'ok' : 'mid' }, ok ? '맞았습니다.' : '적은 것과 견줘 보세요. 변수 이름만 다르면 맞은 것입니다.'), h('pre.sql', {}, c.code), tail(c),
        h('div.filters', {}, ok ? h('button.main', { onclick: () => next(c, true) }, '다음 (Enter)') : [h('button', { onclick: () => next(c, false) }, '1. 다시 볼래요'), h('button.main', { onclick: () => next(c, true) }, '2. 맞게 썼어요')]));
      keys = ok ? { Enter: () => next(c, true) } : { 1: () => next(c, false), 2: () => next(c, true) };
      box.focus();
    } }, inp, h('button.main', {}, '확인'));
    show(top('직접 쓰기'), front(c), h('p.card-ask', {}, c.want), f, say);
    inp.focus();
  }

  /* 문제 보고 답: 문제 → 무엇으로 풀까 → 순서 떠올리기 → 풀이와 견주기 */
  const text = p => [h('h1', {}, p.title), h('p.dim', {}, `Lv.${p.level}` + (p.lang === 'sql' ? ' · SQL' : '')), h('div.card-text', {}, p.desc),
    p.lang === 'sql' ? [h('p', {}, h('b', {}, '출력 컬럼: '), p.columns), h('p.dim', {}, '테이블: ' + Object.entries(p.tables).map(([t, v]) => `${t}(${v.cols.map(c => c.name || c).join(', ')})`).join(' / '))]
      : [p.limits.length > 0 && h('ul', {}, p.limits.map(l => h('li', {}, l))), p.samples[0] && h('p', {}, h('b', {}, '예: '), h('code', {}, p.params.map((n, i) => `${n} = ${JSON.stringify(p.samples[0].args[i])}`).join(', ') + ' → ' + JSON.stringify(p.samples[0].expected)))]];
  function quiz(p) {
    if (p.lang !== 'java' || !Cards.TOOLS[p.kit]) return recall(p, true);
    const bad = k => Cards.NEAR.some(pair => pair.includes(k) && pair.includes(p.kit)), picks = mix([p.kit, ...mix(Object.keys(Cards.TOOLS).filter(k => k !== p.kit && !bad(k))).slice(0, 3)]);
    choose(p, '무엇으로 풀까요?', h('div', {}, text(p)), picks, k => [h('b', {}, k), h('span.dim', {}, ' ' + Cards.TOOLS[k])], k => k === p.kit, top('문제 보고 답'),
      ok => h('p', {}, `이 문제의 대표 풀이는 ${p.kit}입니다. ${ok ? '' : '문제의 어떤 말이 그쪽을 가리키는지 풀이에서 찾아보세요.'}`), ok => recall(p, ok));
  }
  function recall(p, ok) {
    const open = () => {
      const a = p.answer, ex = a.explain, cut = ex.search(/^STEP [34]\b.*손 예제/m), code = h('div');
      show(top('문제 보고 답'), h('h1', {}, p.title), h('h2', {}, '풀이'), h('pre.sql.card-text', {}, (cut > 0 ? ex.slice(0, cut) : ex).trim()),
        h('div', {}, h('button', { onclick: e => { const u = store.get('used', {}); store.set('used', { ...u, [p.id]: { ...u[p.id], answer: true } }); put(code, h('pre.sql', {}, a.code)); e.target.disabled = true; } }, '정답 코드 보기'), h('span.dim', {}, ' 보면 다음 제출에 "답 봄"으로 남습니다.')), code,
        h('p', {}, '떠올린 순서와 같았나요?'),
        h('div.filters', {}, h('button', { onclick: () => next(p, false) }, '1. 다시 볼래요'), h('button.main', { disabled: !ok, onclick: () => next(p, true) }, '2. 비슷했어요'), h('button', { onclick: () => location.hash = '#/p/' + p.id }, '지금 코드로 풀기')),
        !ok && h('p.dim', {}, '도구를 다르게 골랐으니 조금 뒤에 한 번 더 봅니다.'));
      keys = { 1: () => next(p, false), ...(ok ? { 2: () => next(p, true) } : {}) };
    };
    show(top('문제 보고 답'), text(p), h('p.card-ask', {}, '어떤 순서로 풀까요?'), h('p.dim', {}, '코드 말고 우리말로 두세 단계만 떠올리세요. 소리 내어 말하면 라이브코딩 연습도 됩니다.'), h('button.main', { onclick: open }, '풀이와 견주기 (Enter)'));
    keys = { Enter: open };
  }
  function end() {
    const more = theme && cardPick(pool, 1).length, q = theme && what === 'learn' && quizOf(theme).length;
    show(h('h1', {}, '한 판 끝났습니다'), h('p.lead', {}, fails.size ? `${total}장 중 ${total - fails.size}장을 한 번에 맞혔습니다. 나머지 ${fails.size}장은 이번 판에서 다시 맞혔고, 1단계부터 다시 익힙니다.` : `${total}장을 모두 한 번에 맞혔습니다.`),
      h('div.filters', {}, more > 0 && h('button.main', { onclick: () => cardRun(theme, what) }, '이어서 한 판 더'), q > 0 && h('button', { class: more ? '' : 'main', onclick: () => cardRun(theme, 'quiz') }, '문제 보고 떠올리기로'), h('button', { onclick: () => { location.hash === back ? route() : location.hash = back; } }, '목록으로')),
      h('h2', {}, '시간표에 적을 한 줄'), copyLine(`코테 카드 ${theme ? theme.title : '복습'} ${total}장 // 한 번에 ${total - fails.size}장`));
  }
  step();
}
Labs.add({
  key: 'cards', name: '카드 공부', short: '카드', desc: '개념 카드를 익히고, 문제만 보고 풀이를 떠올립니다. 틀린 것은 다시 나옵니다.', lang: 'java',
  items: () => Cards.THEMES, progress: () => `외운 개념 ${known(Cards.all)}/${Cards.all.length} · 떠올린 문제 ${known(problems)}/${problems.length}`,
  status: id => { const t = Cards.THEMES.find(x => x.id === id), all = [...cardsOf(t), ...quizOf(t)], n = known(all); return n === all.length ? { k: 'pass', t: '모두 외움', c: 'ok' } : all.some(x => cardOf(x.id)) ? { k: 'doing', t: `${n}/${all.length}`, c: 'mid' } : null; },
  open: id => Cards.THEMES.some(t => t.id === id) ? cardTheme(id) : cardsPage(),
  /* 두 기기에서 본 카드는 나중에 본 쪽을 따른다 */
  saves: { cards: (now, got) => { const r = { ...(now || {}) }; if (Labs.isObj(got)) for (const [id, v] of Object.entries(got)) if (Labs.isObj(v) && ['b', 't', 'due'].every(k => Number.isFinite(v[k])) && v.b >= 0 && v.b <= 5 && !(r[id]?.t >= v.t)) r[id] = { b: v.b, t: v.t, due: v.due }; return r; } }
});
