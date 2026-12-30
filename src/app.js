'use strict';
/* 코테 연습장 화면. 채점과 저장은 engine.js가 한다.
   window.ide(src/ide.js)가 있으면 IDE 모양으로 틀을 바꿔 그린다. 회사용은 늘 있고, 웹은 화면 모양에서 고른 때만 있다. */

const $ = s => document.querySelector(s);
const app = $('#app'), topbar = $('#top');
let problems = [], byId = {}, records = [];

/* h('div.a', {onclick}, 자식...) — 글자는 항상 텍스트로 들어가서 코드가 태그로 해석되지 않는다 */
function h(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const e = document.createElement(name);
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className += ' ' + v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids);
  return e;
}
function add(e, kids) { for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c); }
function put(e, ...kids) { e.textContent = ''; add(e, kids); }

const api = window.localApi;   // engine.js. 서버 없이 이 브라우저 안에서 처리한다

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('cote.' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('cote.' + k, JSON.stringify(v)); window.account?.saved(k); },
  del(k) { localStorage.removeItem('cote.' + k); }
};
/* 자바와 SQL 중 지금 보고 있는 쪽. 목록·탐색기·화면 모양이 이 값을 따른다 */
const lang = () => store.get('lang', 'java') === 'sql' ? 'sql' : 'java';
const mine = () => problems.filter(p => p.lang === lang());
function setLang(l) { store.set('lang', l); if (/^#\/(p\/|result)/.test(location.hash) || Labs.of(location.hash)) location.hash = '#/'; else route(); }
async function copyText(t) {   // 파일로 연 화면에서 클립보드 기능이 막혀 있으면 옛 방법을 쓴다
  try { await navigator.clipboard.writeText(t); } catch {
    const a = h('textarea', { style: 'position:fixed;opacity:0' });
    a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
}
const pad = n => String(n).padStart(2, '0');
const clock = s => (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
const minutes = s => s < 60 ? s + '초' : Math.floor(s / 60) + '분 ' + (s % 60) + '초';

// ---------------------------------------------------------------- 시험 상태
const exam = {
  get() { return store.get('exam', null); },
  save(x) { store.set('exam', x); },
  left(x) { return Math.max(0, Math.ceil((x.start + x.minutes * 60000 - Date.now()) / 1000)); }
};
const lpTotal = () => Math.max(0, records.filter(r => r.type === 'exam' && r.kind === 'rank').reduce((s, r) => Math.max(0, s + (r.lp || 0)), 0));

// ---------------------------------------------------------------- 공통 화면
let tick = null, page = null;   // page: 지금 문제 화면의 편집기 등

/* 웹에서만 나오는 화면 모양 고르기. 고르면 새로 열면서 IDE 파일을 함께 읽는다(build.mjs) */
function skinSelect() {
  if (!window.COTE_SKIN) return null;
  const s = h('select.skin', { 'aria-label': '화면 모양', title: '화면 모양', onchange: async () => {
    const v = s.value, p = byId[location.hash.split('/')[2]];
    await page?.flush();
    store.set('ui', v === 'plain' ? 'plain' : 'ide');
    if (v !== 'plain') {
      store.set('lang', v);
      if ((p && p.lang !== v) || (Labs.of(location.hash) && Labs.of(location.hash).lang !== v)) history.replaceState(null, '', '#/');   // 자바 문제를 연 채 골든을 고르면 목록으로 간다
    }
    location.reload();
  } }, [['plain', '일반 화면'], ['java', '이클립스 (Java)'], ['sql', '골든 (SQL)']].map(([k, t]) => h('option', { value: k }, t)));
  s.value = window.ide ? lang() : 'plain';
  return s;
}

function header(on) {
  if (window.ide) return ide.header();
  const x = exam.get();
  put(topbar, 
    h('a.logo', { href: '#/' }, '코테 연습장'),
    h('nav', {}, [['', '문제'], ['lab', '실습'], ['exam', '시험'], ['wrong', '오답노트'], ['records', '기록']].map(([k, t]) => h('a', { href: '#/' + k, class: on === k ? 'on' : '' }, t))),
    h('div.right', {}, skinSelect(), lpTotal() > 0 && h('span.num', {}, '랭크전 ' + lpTotal() + ' LP'),
      x && h('button.main', { onclick: () => location.hash = '#/run' }, '진행 중인 시험으로'), loginLink())
  );
}

function dialog(title, ...body) {
  const d = h('dialog', {}, h('h3', {}, title), body);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
/* 일반 화면의 단축키 안내. 이클립스·골든 화면은 ide.js가 메뉴의 것까지 함께 보여 준다 */
function keysBox() {
  const d = dialog('단축키 (이클립스와 같음)', h('table.list', {}, h('tbody', {}, [['Ctrl+Enter, Ctrl+F11', '코드 실행'], ['Ctrl+Shift+F11', '제출'], ['Ctrl+S', '저장'], ...Keys.table()].map(([k, t]) => h('tr', {}, h('td', {}, t), h('td.num', {}, k))))), h('div.foot', {}, h('button.main', { onclick: () => d.close() }, '닫기')));
  d.addEventListener('close', () => setTimeout(() => page?.cm.focus()));
}
function ask(title, text, yes) {
  return new Promise(res => {
    const d = dialog(title, h('div', { style: 'white-space:pre-wrap' }, text), h('div.foot', {},
      h('button', { onclick: () => d.close() }, '취소'),
      h('button.main', { onclick: () => { res(true); d.close(); } }, yes)));
    d.addEventListener('close', () => res(false));
  });
}
function cover(text) { $('#cover').hidden = !text; $('#cover').textContent = text || ''; }
function copyLine(text) {
  const b = h('button', { onclick: async () => { await copyText(text); b.textContent = '복사됨'; } }, '복사');
  return h('div.copyline', {}, h('code', {}, text), b);
}

// ---------------------------------------------------------------- 문제 목록
function status(id) {
  const rs = records.filter(r => r.type === 'submit' && r.id === id);
  if (!rs.length) return null;
  const pass = rs.filter(r => r.score === 100);
  const own = pass.filter(r => !r.answer && !r.hint).pop();
  if (own) return { k: 'pass', t: '통과' + (own.sec && !own.exam ? ' · ' + minutes(own.sec) : ''), c: 'ok' };
  if (pass.length) return { k: 'pass', t: pass.some(r => !r.answer) ? '통과 (힌트)' : '통과 (답 봄)', c: 'mid' };
  return { k: 'doing', t: '최고 ' + Math.max(...rs.map(r => r.score)) + '점', c: 'dim' };
}

const filters = { java: store.get('filter', { kit: '전체', level: 0, todo: false }), sql: store.get('filter.sql', { kit: '전체', level: 0, todo: false }) };
function listPage() {
  header('');
  const sql = lang() === 'sql', all = mine(), filter = filters[lang()];
  const kits = sql ? [] : ['전체', ...new Set(all.map(p => p.kit))];   // SQL은 문제마다 유형이 달라 난이도로만 거른다
  const sets = COTE.sets.map(s => ({ ...s, list: s.ids.map(id => byId[id]).filter(p => p.lang === lang()) })).filter(s => s.list.length);   // 문제가 푸는 순서로 들어 있다
  const picked = sets.find(s => s.name === filter.set);
  const shown = (picked ? picked.list : all).filter(p => (filter.kit === '전체' || p.kit === filter.kit) && (!filter.level || p.level === filter.level)
    && (!filter.todo || status(p.id)?.k !== 'pass'));
  // 유형별(SQL은 난이도별) 묶음. 제목 줄을 눌러 열고 닫는다. 카테고리나 유형 하나를 고르면 묶지 않는다
  const by = p => sql ? 'Lv.' + p.level : p.kit, shut = new Set(store.get('list.shut', []));
  const groups = picked || filter.kit !== '전체' ? [] : [...new Set(shown.map(by))];
  const fold = (names, close) => { names.forEach(g => close ? shut.add(g) : shut.delete(g)); store.set('list.shut', [...shut]); const y = app.scrollTop; listPage(); app.scrollTop = y; };
  const anyOpen = groups.some(g => !shut.has(g));
  const line = p => {
    const s = status(p.id);
    return h('tr.row', { onclick: () => location.hash = '#/p/' + p.id },
      h('td.num.dim', {}, p.id), h('td', {}, h('a', { href: '#/p/' + p.id }, p.title)), h('td', {}, p.kit),
      h('td', { class: 'lv' + p.level }, 'Lv.' + p.level), h('td', { class: s ? s.c : '' }, s ? s.t : ''));
  };
  const group = g => {
    const list = shown.filter(p => by(p) === g), open = !shut.has(g), done = list.filter(p => status(p.id)?.k === 'pass').length;
    return h('tbody', {}, h('tr.grp', { onclick: () => { fold([g], open); app.querySelector(`[data-g="${g}"]`)?.focus(); } },
      h('td', { colspan: 5 }, h('button', { 'data-g': g, 'aria-expanded': String(open) }, h('span.tw', {}, open ? '▾' : '▸'), g, h('span.dim', {}, `${done}/${list.length} 통과`)))), open && list.map(line));
  };
  const set = o => { Object.assign(filter, o); store.set(sql ? 'filter.sql' : 'filter', filter); listPage(); };
  const chip = (t, on, o) => h('button.chip', { class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => set(o) }, t);
  put(app, h('div.page', {},
    h('h1', {}, '문제'),
    !window.ide && h('div.langs', { role: 'group', 'aria-label': '언어' }, [['java', 'Java'], ['sql', 'SQL']].map(([k, t]) => h('button', { class: lang() === k ? 'on' : '', 'aria-pressed': String(lang() === k), onclick: () => setLang(k) }, `${t} ${problems.filter(p => p.lang === k).length}`))),
    h('p.lead', {}, sql ? `Oracle SQL ${all.length}문제. 제출하면 데이터를 바꿔 가며 6번 채점합니다.` : `Java ${all.length}문제. 제출하면 숨은 테스트까지 채점합니다.`, !sql && [' ', h('a', { href: '#/syntax' }, '문법이 가물가물하면 문법 10줄부터')]),
    h('div.filters.sets', { role: 'group', 'aria-label': '대비 카테고리' }, chip('모든 문제', !picked, { set: '' }), sets.map(s => chip(`${s.name} ${s.list.length}`, s === picked, { set: s.name, kit: '전체', level: 0 }))),
    picked && h('p.lead', {}, `${picked.desc} (${picked.list.filter(p => status(p.id)?.k === 'pass').length}/${picked.list.length} 통과)`),
    !picked && kits.length > 0 && h('div.filters', {}, kits.map(k => chip(k, filter.kit === k, { kit: k }))),
    h('div.filters', {}, [0, ...new Set(all.map(p => p.level))].sort().map(l => chip(l ? 'Lv.' + l : '모든 난이도', filter.level === l, { level: l })),
      chip('안 푼 것만', filter.todo, { todo: !filter.todo }),
      groups.length > 1 && h('button.chip', { onclick: () => fold(groups, anyOpen) }, anyOpen ? '모두 닫기' : '모두 열기'),
      h('button.go', { disabled: !shown.length, onclick: () => location.hash = '#/p/' + shown[Math.floor(Math.random() * shown.length)].id }, '아무거나 1문제 뽑기')),
    shown.length ? h('table.list', {},
      h('thead', {}, h('tr', {}, ['번호', '제목', '유형', '난이도', '상태'].map(t => h('th', {}, t)))),
      groups.length ? groups.map(group) : h('tbody', {}, shown.map(line))) : h('p.dim', {}, '조건에 맞는 문제가 없습니다. 필터를 바꿔 보세요.')));
}

// ---------------------------------------------------------------- SQL 표
const cellText = v => v == null ? '' : typeof v === 'string' ? v.replace(/^(\d{4}-\d\d-\d\d) 00:00:00$/, '$1') : String(v);   // 시각이 0시인 날짜는 날짜만
/* 결과·데이터 표. 골든 화면은 e.data(원래 값)로 복사·정렬을 한다 */
function grid({ columns, rows, more }, max = 300) {
  const e = h('div.gridbox', {}, h('table.grid', {},
    h('thead', {}, h('tr', {}, h('th.no'), columns.map(c => h('th', {}, c)))),
    h('tbody', {}, rows.length ? rows.slice(0, max).map((r, i) => h('tr', {}, h('td.no', {}, i + 1), r.map(v => h('td', { class: v == null ? 'null' : typeof v === 'number' ? 'n' : '' }, v == null ? 'NULL' : cellText(v)))))
      : h('tr', {}, h('td.no'), h('td.none', { colspan: columns.length }, 'No Records')))),
    (rows.length > max || more) && h('p.dim', {}, `${rows.length}${more ? '행 넘게' : '행'} 중 ${Math.min(max, rows.length)}행만 보여 줍니다.`));
  e.data = { columns, rows, max };
  return e;
}
const tableRows = (p, t, set) => ({ columns: p.tables[t].cols.map(c => c[0]), rows: set ? p.hidden[set - 1][t] : p.tables[t].rows });
function sqlStatement(p) {
  const want = h('div', {}, h('span.dim', {}, '준비하는 중입니다…'));
  api('expected?id=' + p.id).then(r => put(want, grid(r)), e => put(want, h('span.no', {}, e.message)));
  return h('section.left', { tabindex: 0, 'aria-label': '문제 설명' },
    h('h1', {}, p.title),
    h('div.meta', {}, h('span', { class: 'lv' + p.level }, 'Lv.' + p.level), h('span', {}, 'Oracle')),
    h('h2', {}, '문제 설명'), h('div.text', {}, p.desc), h('p.cols', {}, '출력 컬럼: ', h('b', {}, p.columns)),
    h('h2', {}, '테이블'), Object.entries(p.tables).map(([t, x]) => [h('h3', {}, t),
      h('div.scroll', {}, h('table.io', {}, h('tbody', {}, x.cols.map(c => h('tr', {}, h('td', {}, c[0]), h('td', {}, c[1]), h('td', {}, c[2] ? '' : 'NOT NULL'), h('td.note', {}, c[3])))))),
      h('details', {}, h('summary', {}, `${t} 샘플 데이터 ${x.rows.length}행`), grid(tableRows(p, t, 0)))]),
    h('h2', {}, '이 데이터로 나와야 하는 결과'), want);
}

// ---------------------------------------------------------------- 문제 풀이 화면
function statement(p) {
  if (p.lang === 'sql') return sqlStatement(p);
  return h('section.left', { tabindex: 0, 'aria-label': '문제 설명' },
    h('h1', {}, p.title),
    h('div.meta', {}, h('span', { class: 'lv' + p.level }, 'Lv.' + p.level), h('span', {}, '제한 시간 ' + p.limit / 1000 + '초'),
      p.eff && h('span', {}, '효율성 테스트 있음')),
    h('h2', {}, '문제 설명'), h('div.text', {}, p.desc.replace(/([^.):\n])\n(?=\S)/g, '$1 ')),
    p.limits.length > 0 && [h('h2', {}, '제한사항'), h('ul', {}, p.limits.map(l => h('li', {}, l)))],
    h('h2', {}, '입출력 예'),
    h('div.scroll', {}, h('table.io', {},
      h('thead', {}, h('tr', {}, p.params.map(n => h('th', {}, n)), h('th', {}, 'result'))),
      h('tbody', {}, p.samples.map(s => h('tr', {}, s.args.map(a => h('td', {}, JSON.stringify(a))), h('td', {}, JSON.stringify(s.expected))))))),
    p.notes.length > 0 && [h('h2', {}, '입출력 예 설명'), h('div.text', {}, p.notes.join('\n'))]);
}

async function solvePage(id, x) {
  const p = byId[id];
  if (!p) { location.hash = '#/'; return; }
  const sql = p.lang === 'sql';
  const rank = x && x.kind === 'rank';
  const code = x ? (x.codes[id] ?? p.starter) : (await api('code?id=' + id)).code;
  const used = store.get('used', {});
  const mark = k => {
    if (x) { const e = exam.get(); e[k] = true; exam.save(e); }
    else { used[id] = { ...used[id], [k]: true }; store.set('used', used); }
  };
  let custom = [], busy = false, saveTimer = null, errLines = [], kept = code;

  const editorBox = h('div.editor'), result = h('div.result', { 'aria-live': 'polite' }, h('span.hint-text', {}, '실행 결과가 여기에 표시됩니다.'));
  const saved = h('span.saved', {});
  const runBtn = h('button', { onclick: () => go(false), title: 'Ctrl+Enter' }, '코드 실행');
  const subBtn = h('button.main', { onclick: () => go(true) }, x && !rank ? '제출하기' : '제출 후 채점하기');
  const addBtn = sql ? null : h('button', { onclick: addTest }, '테스트 추가');
  const left = statement(p);
  const vbar = h('div.vbar'), hbar = h('div.hbar');
  const right = h('section.right-pane', {}, h('div.pane-title', {}, h('span', {}, sql ? id + '.sql' : 'Solution.java'), h('span', {}, sql ? 'Oracle SQL' : 'Java')),
    editorBox, hbar, h('div.pane-title', {}, '실행 결과'), result);
  // 문제 설명 열고 닫기(넓은 화면). 다른 문제를 열면 다시 열린 채로 시작한다
  const foldBtn = h('button.fold', { title: '문제 닫기', 'aria-label': '문제 닫기', onclick: () => fold(true) }, '×');
  const openBtn = h('button.unfold', { title: '문제 열기', 'aria-label': '문제 열기', onclick: () => fold(false) }, '문제 열기');
  left.prepend(foldBtn);
  const panes = h('div.panes', { 'data-tab': 'desc' }, left, openBtn, vbar, right);
  function fold(close = !panes.classList.contains('shut')) {
    panes.classList.toggle('shut', close);
    cm.refresh();
    (close ? cm : foldBtn).focus();
  }
  // 좁은 화면(휴대폰)에서는 문제·코드·결과를 탭으로 하나씩 본다
  const tabs = [['desc', '문제'], ['code', '코드'], ['result', '결과']].map(([k, t]) => h('button', { 'data-k': k, onclick: () => show(k) }, t));
  function show(k) {
    panes.dataset.tab = k;
    tabs.forEach(b => b.classList.toggle('on', b.dataset.k === k));
    if (k === 'code') setTimeout(() => cm.refresh());
  }
  const keys = h('div.keys', {}, (sql ? ['⇥', '(', ')', ',', "'", '*', '=', '<', '>', '.', '_', '%', '||', '--', ';'] : ['⇥', '{', '}', '(', ')', '[', ']', '<', '>', ';', '"', '=', '+', '-', '&', '|', '!']).map(c =>
    h('button', { tabindex: -1, 'aria-label': c === '⇥' ? '들여쓰기' : c, onpointerdown: e => e.preventDefault(), onclick: () => { cm.replaceSelection(c === '⇥' ? '    ' : c, 'end'); cm.focus(); } }, c)));

  put(app, h('div.solve', {}, h('div.mtabs', {}, tabs), panes, keys, h('div.bar', {},
    h('button', { onclick: reset }, '초기화'), addBtn,
    (!x || rank) && h('button', { onclick: () => help('hint') }, '힌트'),
    (!x || rank) && h('button', { onclick: () => help('answer') }, '정답·해설'),
    !x && h('button', { onclick: () => wrongBox(id) }, '오답노트'),
    !window.ide && matchMedia('(pointer: fine)').matches && h('button', { onclick: keysBox }, '단축키'),
    saved, h('span.gap'), runBtn, subBtn)));

  const cm = CodeMirror(editorBox, {
    value: code, mode: sql ? 'text/x-plsql' : 'text/x-java', lineNumbers: true, indentUnit: 4, smartIndent: true, matchBrackets: true, autoCloseBrackets: true,
    extraKeys: {
      ...Keys.map, 'Ctrl-F11': () => go(false), 'Shift-Ctrl-F11': () => go(true),
      Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end'),
      'Shift-Tab': c => c.indentSelection('subtract'),
      'Ctrl-Enter': () => go(false), 'Ctrl-S': () => save()
    }
  });
  page = {
    flush: () => save(), cm, id, reset, fold, addTest: sql ? null : addTest, run: part => go(false, part), submit: () => go(true),
    hint: (!x || rank) && (() => help('hint')), answer: (!x || rank) && (() => help('answer')),
    wrong: !x && (() => wrongBox(id)), busy: () => busy, dirty: () => cm.getValue() !== kept
  };
  window.ide?.solve({ left, foldBtn, right, hbar, result, cm, id });
  cm.on('change', () => {
    clearErr();
    clearTimeout(saveTimer);
    saved.textContent = '';
    saveTimer = setTimeout(() => save(), 800);
  });
  splitter(vbar, 'x', panes, left, 'w');
  splitter(hbar, 'y', right, result, 'h');
  cm.refresh();
  show('desc');
  const wait = h('span.hint-text', {}, '채점기를 준비하는 중입니다…');
  put(result, wait);
  engine.prepare(p.lang).then(() => { if (wait.isConnected) wait.textContent = '실행 결과가 여기에 표시됩니다.'; }, e => { if (wait.isConnected) wait.textContent = e.message; });

  async function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (cm.getValue() === kept) return;
    if (x) {
      const e = exam.get();
      if (!e || e.id !== x.id) return;
      e.codes[id] = cm.getValue();
      exam.save(e);
      kept = cm.getValue();
      saved.textContent = '저장됨';
      window.ide?.sync();
    } else {
      const now = cm.getValue();
      try { await api('code', { id, code: now }); kept = now; saved.textContent = '저장됨'; }
      catch (e) { saved.textContent = '저장 안 됨: ' + e.message; }
      window.ide?.sync(saved.textContent);
    }
  }
  function clearErr() { errLines.forEach(l => { cm.removeLineClass(l, 'background', 'errline'); cm.removeLineClass(l, 'gutter', 'errgut'); }); errLines = []; }
  function markErr(n) {
    if (!(n > 0 && n <= cm.lineCount())) return;
    errLines.push(cm.addLineClass(n - 1, 'background', 'errline'));
    cm.addLineClass(n - 1, 'gutter', 'errgut');
  }

  async function reset() {
    if (await ask('처음 코드로 되돌릴까요?', '지금 편집기에 쓴 코드가 지워집니다.', '초기화')) cm.setValue(p.starter);
  }

  async function help(kind) {
    if (rank) {
      const lp = kind === 'hint' ? '힌트를 보면 통과해도 +10 LP가 됩니다.' : '정답을 보면 이 판은 −10 LP로 끝납니다.';
      if (!exam.get()[kind] && !await ask(kind === 'hint' ? '힌트를 볼까요?' : '정답을 볼까요?', lp, '보기')) return;
    }
    const a = await api('answer?id=' + id);
    mark(kind);
    const d = kind === 'hint' ? dialog('힌트', h('pre', {}, a.hint))
      : dialog('정답·해설', h('pre', {}, a.code), h('pre', {}, a.explain), p.url && h('p', {}, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, '원래 문제 페이지 열기 (인터넷 필요)')));
    d.append(h('div.foot', {}, h('button.main', { onclick: () => d.close() }, '닫기')));
    if (rank && kind === 'answer') d.addEventListener('close', () => finish('정답을 봤습니다'));
  }

  function addTest() {
    const rows = [];
    const box = h('div');
    const row = c => {
      const ins = p.params.map((n, i) => h('input', { value: c ? c.raw[i] : JSON.stringify(p.samples[0].args[i]), 'aria-label': n }));
      const exp = h('input', { value: c ? c.rawExp : '', placeholder: '비워 두면 결과만 보여 줍니다', 'aria-label': '기댓값' });
      const r = { ins, exp };
      const fs = h('fieldset', {}, h('div.grid', {}, p.params.map((n, i) => [h('span', {}, n + ' '), ins[i]]), h('span', {}, '기댓값'), exp),
        h('div.foot', {}, h('button', { onclick: () => { rows.splice(rows.indexOf(r), 1); fs.remove(); } }, '삭제')));
      rows.push(r);
      box.append(fs);
    };
    (custom.length ? custom : [null]).forEach(row);
    const err = h('p.no', {});
    const d = dialog('테스트 추가', h('p.dim', {}, '입출력 예와 같은 모양으로 적습니다. 문자열은 큰따옴표로 감쌉니다.'), box, err, h('div.foot', {},
      h('button', { onclick: () => row(null) }, '한 개 더'),
      h('button.main', {
        onclick: () => {
          try {
            custom = rows.map(r => {
              const val = (i, n) => { try { return JSON.parse(i.value); } catch { throw new Error(n + ' 칸을 읽을 수 없습니다: ' + i.value); } };
              const c = { raw: r.ins.map(i => i.value), rawExp: r.exp.value, args: r.ins.map((i, k) => val(i, p.params[k])) };
              if (r.exp.value.trim()) c.expected = val(r.exp, '기댓값');
              return c;
            });
            addBtn.textContent = custom.length ? `테스트 추가 (${custom.length})` : '테스트 추가';
            d.close();
          } catch (e) { err.textContent = e.message; }
        }
      }, '저장')));
  }

  async function go(submit, part) {   // part: SQL에서 고른 문장만 실행할 때의 글자
    if (busy) return;
    busy = true;
    runBtn.disabled = subBtn.disabled = true;
    show('result');
    clearErr();
    put(result, h('span.hint-text', {}, submit ? '채점 중입니다…' : '실행 중입니다…'));
    window.ide?.running(id, submit);
    try {
      await save();
      const src = cm.getValue();
      if (!submit) {
        const r = await api('run', { id, code: part ?? src, custom: custom.map(c => 'expected' in c ? { args: c.args, expected: c.expected } : { args: c.args }) });
        showRun(r);
        logFail(id, r, { submit: false, code: src, sec: x ? 0 : watch.sec(), exam: x ? x.id : null });
      } else {
        const e = x && exam.get();
        const u = x ? e : (used[id] || {}), sec = x ? Math.round((Date.now() - x.start) / 1000) : watch.sec();
        const before = x ? null : records.filter(q => q.type === 'submit' && q.id === id && q.score === 100 && !q.exam && q.sec).pop();
        const r = await api('submit', { id, code: src, exam: x ? x.id : null, sec, hint: !!u.hint, answer: !!u.answer });
        records = await api('records');
        logFail(id, r, { submit: true, code: src, sec, exam: x ? x.id : null });
        if (!x && r.score === 100) watch.stop(true);
        if (x) {
          const now = exam.get();
          if (!now || now.id !== x.id) return;   // 채점하는 사이 시험이 끝났다
          now.sent[id] = { code: src, score: r.score, passed: r.passed, total: r.total };
          exam.save(now);
          examHeader(now, id);
        }
        if (x && !rank && !r.compile && !r.fatal) {
          put(result, h('div.sum.p', {}, '제출했습니다.'), h('span.hint-text', {}, '채점 결과는 시험이 끝나면 공개됩니다. 시간이 남으면 고쳐서 다시 제출할 수 있습니다.'));
        } else {
          showSubmit(r);
          if (!x) result.append(r.score === 100 ? h('p.dim', {}, (sec ? `걸린 시간 ${minutes(sec)}` : '시간을 재지 않았습니다. 위의 시계를 눌러 적을 수 있습니다.') + (before ? ` (지난번 통과 ${minutes(before.sec)})` : ''))
            : h('p', {}, '오답노트에 담았습니다.', h('button.mini', { onclick: () => wrongBox(id) }, '원인 적기')));
        }
        if (rank && r.score === 100) { await ask('통과!', '숨은 테스트까지 모두 맞았습니다.', '결과 보기'); finish('통과'); }
        if (!x && r.score === 100) { delete used[id]; store.set('used', used); }
      }
    } catch (e) {
      put(result, h('div.f', {}, e.message));
    } finally {
      busy = false;
      runBtn.disabled = subBtn.disabled = false;
      window.ide?.done(id);
    }
  }

  function broken(r) {
    if (r.compile) {
      r.compile.forEach(e => markErr(e.line));
      put(result, sql ? h('div.sum.f', {}, r.results?.length ? `${r.results.length + 1}번째 문장에서 SQL 에러` : 'SQL 에러') : h('div.sum.f', {}, '컴파일 에러 ' + r.compile.length + '개'), r.compile.map(e => h('div.case', {},
        e.line > 0 && h('div', {}, h('span', {}, e.line + '번째 줄'), h('button.mini', { onclick: () => { show('code'); setTimeout(() => { cm.focus(); cm.setCursor(e.line - 1, 0); }, 30); } }, '그 줄로')),
        h('dl.kv', {}, e.ko && [h('dt', {}, '뜻'), h('dd', {}, e.ko)], h('dt', {}, '원문'), h('dd', {}, e.msg)))));
      return true;
    }
    if (r.fatal) { put(result, h('div.f', {}, r.fatal)); return true; }
    return false;
  }
  const word = t => ({ pass: ['통과', 'p'], fail: ['실패', 'f'], timeout: ['시간 초과', 'w'], error: ['런타임 에러', 'f'], done: ['실행됨', ''] })[t.status];
  const time = t => t.status === 'timeout' ? `${(t.limit || p.limit) / 1000}초 넘음` : t.ms + 'ms';
  function detail(t) {
    if (t.line) markErr(t.line);
    const row = (k, v) => v != null && v !== '' && [h('dt', {}, k), h('dd', {}, v)];
    return h('dl.kv', {},
      row('입력값', t.input && t.input.map((v, i) => p.params[i] + ' = ' + v).join('\n')),
      row('기댓값', t.expected), row('실행 결과', t.got),
      row('에러', t.error && (t.line ? t.line + '번째 줄\n' : '') + t.error), row('출력', t.out));
  }
  function showSql(r) {
    window.ide?.ran?.(r);
    if (broken(r)) return;
    const many = r.results.length > 1;
    put(result, !r.results[r.results.length - 1].desc && h('div.sum', { class: r.why ? 'w' : 'p' }, r.why ? '기대 결과와 다릅니다. ' + r.why : '기대 결과와 같습니다. 제출하면 다른 데이터로도 확인합니다.'),
      r.results.map((x, i) => [many && h('h4', {}, `문장 ${i + 1} (${x.line}번째 줄)`), grid(x)]));
  }
  /* 틀린 데이터: 내 결과, 기대 결과, 그때의 테이블 */
  function sqlDetail(t) {
    if (t.line) markErr(t.line);
    return h('div.sqlbad', {}, (t.why || t.error) && h('p.f', { style: 'white-space:pre-wrap' }, t.why || t.error),
      t.got && [h('h4', {}, `내 결과 ${t.got.rows.length}행`), grid(t.got, 60)], t.want && [h('h4', {}, `기대 결과 ${t.want.rows.length}행`), grid(t.want, 60)],
      Object.keys(p.tables).map(n => { const d = tableRows(p, n, t.set); return h('details', {}, h('summary', {}, `${n} ${d.rows.length}행 보기`), grid(d, 60)); }));
  }
  function showRun(r) {
    if (sql) { showSql(r); return; }
    if (broken(r)) return;
    const judged = r.tests.filter(t => t.status !== 'done'), ok = judged.filter(t => t.status === 'pass').length;
    put(result, 
      h('div.sum', { class: ok === judged.length ? 'p' : 'f' }, `테스트 ${judged.length}개 중 ${ok}개 통과`),
      r.tests.map((t, i) => {
        const [w, c] = word(t);
        return h('div.case', {}, h('div', {}, h('span', {}, '테스트 ' + (i + 1) + (t.kind === 'custom' ? ' (직접 추가)' : '')), h('span', { class: c }, `${w} (${time(t)})`)), detail(t));
      }));
  }
  function showSubmit(r) {
    if (broken(r)) return;
    const li = (t, i) => {
      const [w, c] = word(t);
      const el = h('li', {}, sql ? (t.set ? `숨은 데이터 ${t.set}  〉  ` : '샘플 데이터  〉  ') : `테스트 ${i + 1}  〉  `, h('span', { class: c }, `${w} (${time(t)})`));
      if (t.status !== 'pass') el.append(h('button', { onclick: ev => { ev.target.remove(); el.append(h('div.case', {}, sql ? sqlDetail(t) : detail(t))); } }, sql ? '왜 틀렸나 보기' : '틀린 입력 보기'));
      return el;
    };
    const eff = r.tests.filter(t => t.kind === 'eff'), acc = r.tests.filter(t => t.kind !== 'eff');
    const u = x ? exam.get() : (used[id] || {});
    put(result, 
      h('div.sum', { class: r.score === 100 ? 'p' : '' }, `${r.score}점 (${r.passed}/${r.total} 통과)`),
      r.many && h('p.w', {}, '문장이 여러 개라 마지막 문장으로 채점했습니다.'),
      h('h4', {}, sql ? '데이터를 바꿔 가며 채점' : '정확성 테스트'), h('ol', {}, acc.map(li)),
      eff.length > 0 && [h('h4', {}, '효율성 테스트'), h('ol', {}, eff.map(li))],
      r.score === 100 && !x && [h('h4', {}, '시간표에 적을 한 줄'), copyLine(`코테 ${id} ${p.title} // 통과${u.answer ? ' (답봄)' : u.hint ? ' (힌트)' : ' (혼자)'}`)]);
    result.scrollTop = 0;
  }
}

function splitter(bar, axis, box, target, key) {
  const size = v => { if (axis === 'x') target.style.width = v + '%'; else target.style.height = v + '%'; };
  const first = store.get('split.' + key, null);
  if (first) size(first);
  bar.addEventListener('pointerdown', e => {
    bar.setPointerCapture(e.pointerId);
    let v = null;
    const move = m => {
      const r = box.getBoundingClientRect();
      v = axis === 'x' ? (window.ide ? r.right - m.clientX : m.clientX - r.left) / r.width * 100 : (r.bottom - m.clientY) / r.height * 100;
      v = Math.min(75, Math.max(15, v));
      size(v);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', () => { bar.removeEventListener('pointermove', move); if (v) store.set('split.' + key, v); }, { once: true });
  });
}

// ---------------------------------------------------------------- 시험
const pick = (list, n) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n).map(p => p.id); };

function examPage() {
  header('exam');
  const sel = (o, v) => { const s = h('select', {}, o.map(([k, t]) => h('option', { value: k }, t))); s.value = v; return s; };
  const n = sel([[2, '2문제'], [3, '3문제'], [4, '4문제']], 2), lv = sel([['12', 'Lv.1~2'], ['2', 'Lv.2'], ['23', 'Lv.2~3']], '2'), min = sel([[60, '60분'], [90, '90분'], [120, '120분']], 90);
  const running = exam.get();
  put(app, h('div.page', {},
    h('h1', {}, '시험'),
    h('p.lead', {}, '시작하면 시간이 흐르고, 창을 닫아도 멈추지 않습니다. 시간이 끝나면 마지막 코드로 자동 채점합니다.'),
    running && h('div.banner', {}, `진행 중: ${running.title}`, h('button.main', { onclick: () => location.hash = '#/run' }, '이어서 하기')),
    h('div.cards', {},
      h('div.card', {}, h('h3', {}, '랭크전'), h('p', {}, 'Lv.2에서 무작위 1문제, 40분. 뭐가 나올지 모릅니다.'),
        h('p', {}, '혼자 통과 +20 / 힌트 보고 통과 +10 / 정답 봄 −10 LP'),
        h('button.main', { onclick: () => start('rank', '랭크전', 40, pick(problems.filter(p => p.lang === 'java' && p.level === 2), 1)) }, '한 판 시작')),
      h('div.card', {}, h('h3', {}, '모의고사 A'), h('p', {}, '2문제, 90분. 정산 대사 + 최단거리'),
        h('button.main', { onclick: () => start('mock', '모의고사 A', 90, ['P3_10', 'P3_06']) }, '시작')),
      h('div.card', {}, h('h3', {}, '모의고사 B'), h('p', {}, '3문제, 120분. 집계 + 네트워크 + 전화번호 목록'),
        h('button.main', { onclick: () => start('mock', '모의고사 B', 120, ['P3_12', 'P3_09', 'P2_02']) }, '시작')),
      h('div.card', {}, h('h3', {}, '모의고사 C'), h('p', {}, '3문제, 120분. 묶음 문자열 + 불량 구역 + 상품권'),
        h('button.main', { onclick: () => start('mock', '모의고사 C', 120, ['P4_03', 'P4_17', 'P4_12']) }, '시작')),
      h('div.card', {}, h('h3', {}, 'SQL 모의고사'), h('p', {}, '3문제, 60분. Lv.2, Lv.3, Lv.4에서 하나씩 무작위'),
        h('button.main', { onclick: () => start('mock', 'SQL 모의고사', 60, [2, 3, 4].flatMap(l => pick(problems.filter(p => p.lang === 'sql' && p.level === l), 1))) }, '시작')),
      h('div.card', {}, h('h3', {}, 'Java + SQL 모의고사'), h('p', {}, '3문제, 100분. Java Lv.2 두 문제 + SQL Lv.3 한 문제 무작위'),
        h('button.main', { onclick: () => start('mock', 'Java + SQL 모의고사', 100, [...pick(problems.filter(p => p.lang === 'java' && p.level === 2), 2), ...pick(problems.filter(p => p.lang === 'sql' && p.level === 3), 1)]) }, '시작')),
      h('div.card', {}, h('h3', {}, '무작위 모의고사'), h('div.form', {}, '문제 수', n, '난이도', lv, '시간', min),
        h('button.main', { onclick: () => start('mock', '무작위 모의고사', +min.value, pick(problems.filter(p => p.lang === 'java' && lv.value.includes(p.level)), +n.value)) }, '시작'))),
    h('h2', {}, '모의고사 규칙'),
    h('ul', {}, h('li', {}, '힌트와 정답은 끝날 때까지 볼 수 없습니다.'), h('li', {}, '제출 결과는 끝난 뒤에 공개됩니다. 그 전에는 입출력 예만 확인할 수 있습니다.'),
      h('li', {}, '다른 창으로 나간 횟수를 셉니다. 실제 시험의 화면 이탈 기록과 같은 연습입니다.'))));
}

async function start(kind, title, min, ids) {
  if (exam.get()) { location.hash = '#/run'; return; }
  if (!await ask(title + ' 시작', `${ids.length}문제, ${min}분입니다. 지금 시작할까요?`, '시작')) return;
  const d = new Date();
  const id = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${d.getMilliseconds()}`;
  exam.save({ id, kind, title, minutes: min, start: Date.now(), ids, cur: ids[0], codes: {}, sent: {}, leaves: 0 });
  location.hash = '#/run';
}

async function switchExam(id) {
  if (page) await page.flush();
  const e = exam.get();
  if (!e) return;
  e.cur = id;
  exam.save(e);
  runPage();
}
async function endExam() {
  const e = exam.get(), no = e.ids.filter(i => !e.sent[i]).length;
  const t = e.kind === 'rank' ? '통과하지 못하고 끝내면 LP는 그대로입니다.' : no ? `아직 제출하지 않은 문제가 ${no}개 있습니다. 지금 코드로 채점합니다.` : '모두 제출했습니다. 채점 결과를 공개합니다.';
  if (await ask('끝낼까요?', t, '끝내기')) finish('직접 종료');
}
function examHeader(x, cur) {
  if (window.ide) return ide.exam(x, cur);
  put(topbar, 
    h('span.crumb', {}, x.title),
    x.ids.length > 1 && h('div.tabs', {}, x.ids.map((id, i) => h('button', {
      class: (id === cur ? 'on ' : '') + (x.sent[id] ? 'sent' : ''),
      onclick: () => switchExam(id)
    }, (i + 1) + '번'))),
    h('div.right', {}, h('span.clock', { id: 'clock', role: 'timer' }, clock(exam.left(x))),
      h('button', { onclick: endExam }, x.kind === 'rank' ? '판 끝내기' : '시험 종료')));
}

async function runPage() {
  const x = exam.get();
  if (!x) { location.hash = '#/exam'; return; }
  if (exam.left(x) <= 0) { finish('시간 종료'); return; }
  examHeader(x, x.cur);
  await solvePage(x.cur, x);
}

let finishing = false, stuck = false;   // stuck: 채점기를 켜지 못함. 자동 재시도를 멈춘다
async function finish(why) {
  if (finishing || !exam.get()) return;
  finishing = true;
  try {
    if (page) await page.flush();
    page = null;
    cover('채점 중입니다…');
    const x = exam.get(), sec = Math.min(x.minutes * 60, Math.round((Date.now() - x.start) / 1000));
    const results = [];
    for (const id of x.ids) {
      const code = x.codes[id];
      let s = x.sent[id];
      if (code && code !== byId[id].starter && !(x.kind === 'rank' && x.answer) && (!s || s.code !== code)) {
        s = await api('submit', { id, code, exam: x.id, sec, hint: !!x.hint, answer: !!x.answer });
        logFail(id, s, { submit: true, code, sec, exam: x.id });
      }
      results.push({ id, score: s ? s.score : 0, passed: s ? s.passed : 0, total: s ? s.total : 0, sent: !!s });
    }
    const score = Math.round(results.reduce((a, r) => a + r.score, 0) / results.length);
    const lp = x.kind !== 'rank' ? null : x.answer ? -10 : score === 100 ? (x.hint ? 10 : 20) : 0;
    await api('exam', { exam: x.id, kind: x.kind, title: x.title, minutes: x.minutes, sec, leaves: x.leaves, score, lp, results });
    store.del('exam');
    records = await api('records');
    location.hash = '#/result/' + x.id;
  } catch (e) {
    stuck = true;
    dialog('채점하지 못했습니다', h('p', {}, e.message), h('p', {}, '코드는 남아 있습니다. 새로고침하면 다시 채점합니다.'));
  } finally {
    cover('');
    finishing = false;
  }
}

function resultPage(id) {
  const r = records.find(r => r.type === 'exam' && r.exam === id);
  if (!r) { location.hash = '#/records'; return; }
  header('exam');
  const ok = r.results.filter(q => q.score === 100).length;
  put(app, h('div.page', {},
    h('h1', {}, r.title + ' 결과'), h('p.lead', {}, r.t),
    h('div.score', {}, r.score, h('small', {}, ' / 100점')),
    h('div.facts', {},
      h('div', {}, h('span', {}, '통과한 문제'), `${ok} / ${r.results.length}`), h('div', {}, h('span', {}, '걸린 시간'), `${minutes(r.sec)} (제한 ${r.minutes}분)`),
      h('div', {}, h('span', {}, '창을 벗어난 횟수'), r.leaves + '번'),
      r.lp != null && h('div', {}, h('span', {}, 'LP'), `${r.lp >= 0 ? '+' : ''}${r.lp} → ${lpTotal()} LP`)),
    h('table.list', {}, h('thead', {}, h('tr', {}, ['문제', '유형', '점수', '테스트', ''].map(t => h('th', {}, t)))),
      h('tbody', {}, r.results.map(q => h('tr', {}, h('td', {}, byId[q.id].title), h('td', {}, byId[q.id].kit),
        h('td.num', { class: q.score === 100 ? 'ok' : '' }, q.sent ? q.score + '점' : '제출 없음'), h('td.num', {}, q.sent ? `${q.passed}/${q.total}` : ''),
        h('td', {}, h('button', { onclick: () => location.hash = '#/p/' + q.id }, '다시 풀기·해설')))))),
    h('h2', {}, '시간표에 적을 한 줄'),
    copyLine(r.kind === 'rank' ? `코테 랭크 ${lpTotal()}LP ${r.lp >= 0 ? '+' : ''}${r.lp} (${r.results[0].id})` : `코테 ${r.title} ${r.score}점 // ${ok}/${r.results.length}문제 통과`)));
}

/* 무엇이 언제부터 얼마나 남아 있나. 저장하는 것을 늘리면 여기의 설명도 맞춘다 */
function recordKinds() {
  const d = account.data(), vals = o => Object.values(o || {}), sent = records.filter(r => r.type === 'submit'), exams = records.filter(r => r.type === 'exam'), fails = failsOf();
  const labs = ['syntax', 'cards', 'tune', 'incident'].flatMap(k => vals(d['labs.' + k])), runs = d.labs['erp.runs'] || [];
  const notes = new Set([...Object.keys(d.memo).filter(id => d.memo[id].trim()), ...Object.keys(d.wrong)]);
  return [
    { name: '제출', count: sent.length + '번', times: sent.map(r => r.t), keep: '제출할 때마다 점수와 걸린 시간. 개수 제한이 없습니다' },
    { name: '시험', count: exams.length + '번', times: exams.map(r => r.t), keep: '모의고사와 랭크전이 끝날 때마다 결과와 LP' },
    { name: '틀린 이력', count: fails.length + '건', times: fails.map(f => f.t), keep: `실행이나 제출이 틀릴 때마다 그때의 코드. 최근 ${MAX_FAILS}건까지 남습니다` },
    { name: '내 코드', count: Object.keys(d.codes).length + '문제', keep: '문제마다 마지막에 쓴 코드 하나' },
    { name: '메모·오답 원인', count: notes.size + '문제', keep: '문제마다 하나. 고치면 새 글로 바뀝니다' },
    { name: '실습', count: labs.length + runs.length + '개', times: [...labs.flatMap(v => [v.t, v.see?.t, v.blind?.t, v.pass?.t, v.best?.t]), ...runs.map(r => r.t)].filter(Boolean), keep: '문법·카드·튜닝·장애 대응은 문제마다 마지막 상태, ERP는 최근 정답률 50번' }
  ];
}
/* 로그인 상태가 바뀌면 판만 다시 그린다 */
function recordScope() {
  const at = h('div', {});
  const draw = () => put(at, scopePanel({
    kinds: recordKinds(), place: { online: account.online, ...account.get() }, button: 'main', login: toLogin, move: sendQr,
    here: '화면 모양, 재고 있는 풀이 시간, 진행 중인 시험', never: '맞은 [코드 실행]. 제출해야 남습니다.'
  }));
  const stop = account.subscribe(() => at.isConnected ? draw() : stop());
  draw();
  return at;
}
function recordsPage() {
  header('records');
  const rs = [...records].reverse();
  const title = r => r.type === 'exam' ? h('a', { href: '#/result/' + r.exam }, r.title) : h('a', { href: '#/p/' + r.id }, byId[r.id] ? byId[r.id].title : r.id);
  put(app, h('div.page', {}, h('h1', {}, '기록'), recordScope(),
    account.box({ main: 'main', link: 'mini', note: 'dim' }),
    h('h2', {}, '기록 옮기기'), h('p.lead', {}, '로그인하지 않은 기기로 옮기려면 [QR로 보내기]를 누르고 휴대폰 카메라로 찍으세요. 이 PC에 인터넷이 없어도 됩니다. 글로 옮기려면 [기록 복사]를 누르고 다른 기기의 [기록 붙여넣기]에 넣으세요. 여러 번 해도 겹치지 않습니다.'),
    h('div.filters', { 'data-records': '' }, h('button.main', { onclick: sendQr }, 'QR로 보내기'), h('button', { onclick: copyRecords }, '기록 복사'), h('button', { onclick: pasteRecords }, '기록 붙여넣기'), h('button', { onclick: exportFile }, '파일로 내보내기'), h('button', { onclick: importFile }, '파일에서 가져오기')),
    h('h2', {}, '제출과 시험'), rs.length ? h('table.list', {}, h('thead', {}, h('tr', {}, ['시각', '내용', '구분', '결과', '걸린 시간'].map(t => h('th', {}, t)))),
      h('tbody', {}, rs.slice(0, 200).map(r => h('tr', {}, h('td.num.dim', {}, r.t.slice(0, 16)), h('td', {}, title(r)),
        h('td', {}, r.type === 'exam' ? (r.kind === 'rank' ? '랭크전' : '모의고사') : r.exam ? '시험 중 제출' : '연습'),
        h('td.num', { class: r.score === 100 ? 'ok' : '' }, r.score + '점' + (r.lp ? ` (${r.lp > 0 ? '+' : ''}${r.lp} LP)` : '') + (r.type === 'submit' && r.answer ? ' (답 봄)' : r.type === 'submit' && r.hint ? ' (힌트)' : '')),
        h('td.num', {}, r.type === 'submit' && !r.exam ? h('button.mini', { title: '걸린 시간 고치기', onclick: () => timeBox('걸린 시간 고치기', r.sec || 0, `${r.t.slice(0, 16)} 제출 기록입니다.`, async (v, changed) => { if (changed) { await setSec(r, v); recordsPage(); } }) }, r.sec ? minutes(r.sec) : '안 잼') : minutes(r.sec || 0)))))) : h('p.dim', {}, '문제를 제출하면 여기에 쌓입니다.')));
}

function exportFile() {
  const a = h('a', { href: URL.createObjectURL(new Blob([engine.dump()], { type: 'application/json' })), download: `코테기록_${new Date().toLocaleDateString('sv')}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const bringText = r => (r.records || r.codes || r.fails ? `기록 ${r.records}건, 코드 ${r.codes}개, 틀린 이력 ${r.fails}건을 가져왔습니다.` : '문제 풀이는 이미 모두 들어 있습니다.')
  + (r.kept ? ` 양쪽 코드가 다른 문제 ${r.kept}개는 이 기기의 코드를 그대로 두었습니다.` : '');
/* 기록을 합치고 결과를 한 줄로 알려 준다 */
async function bringIn(text) {
  try {
    const r = engine.restore(await engine.unpack(text));
    records = await api('records');
    recordsPage();
    return bringText(r);
  } catch (e) { return e.message; }
}
async function copyRecords() {
  await page?.flush();
  const text = await engine.pack(), n = records.filter(r => r.type === 'submit').length;
  const area = h('textarea.wide', { rows: 6, readonly: true, 'aria-label': '기록' }), say = h('p', { role: 'status' });
  area.value = text;
  /* 대화상자 바깥은 고를 수 없어서 옛 복사 방법도 이 칸으로 한다 */
  const copy = async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { area.select(); ok = document.execCommand('copy'); }
    say.textContent = ok ? `복사했습니다. 제출 ${n}건, 글자 ${text.length.toLocaleString()}개입니다. 옵시디언 노트에 붙여 두었다가 다른 기기의 [기록 붙여넣기]에 넣으세요.` : '복사가 막혀 있습니다. 위 칸을 누르고 Ctrl+A, Ctrl+C를 누르세요.';
  };
  const d = dialog('기록 복사', area, say, h('div.foot', {}, h('button', { onclick: () => d.close() }, '닫기'), h('button.main', { onclick: copy }, '다시 복사')));
  await copy();
}
function pasteRecords() {
  const area = h('textarea.wide', { rows: 6, 'aria-label': '복사해 온 기록', placeholder: 'COTE1. 로 시작하는 줄을 통째로 붙여 넣으세요. 앞뒤에 다른 글이 있어도 됩니다.' }), say = h('p', { role: 'status' });
  const d = dialog('기록 붙여넣기', area, say, h('div.foot', {}, h('button', { onclick: () => d.close() }, '닫기'), h('button.main', { onclick: async () => { say.textContent = await bringIn(area.value); } }, '합치기')));
  area.focus();
}
function importFile() {
  const f = h('input', { type: 'file', accept: '.json,application/json' });
  f.addEventListener('change', async () => {
    const msg = await bringIn(await f.files[0].text());
    const d = dialog('기록 가져오기', h('p', {}, msg), h('div.foot', {}, h('button.main', { onclick: () => d.close() }, '확인')));
  });
  f.click();
}

/* 계정에서 기록을 받은 뒤 화면을 맞춘다. 시험 중이거나 고치던 코드가 있으면 화면은 그대로 둔다 */
function refresh() {
  records = store.get('records', []);
  const at = location.hash.split('/')[1];
  if (at === 'run' || at === 'in' || document.querySelector('dialog, .card-run')) return;
  if (page && (page.dirty?.() || store.get('code.' + page.id, null) === page.cm?.getValue())) return;
  if (app.childElementCount) route();
}

// ---------------------------------------------------------------- 길 찾기
async function route() {
  if (page) { const p = page; page = null; await p.flush(); }
  watch.close();
  clearInterval(tick);
  document.querySelectorAll('dialog').forEach(d => d.close());
  const [, a, b] = location.hash.split('/');
  try {
    const lab = Labs.of(location.hash), item = Labs.item(location.hash), timed = lab?.timed && item;
    if (lab) store.set('lang', lab.lang);   // 실습마다 정해진 쪽 화면(이클립스·골든)을 쓴다
    if (lab && !timed) {
      header('lab');
      if (item && !window.ide) topbar.querySelector('nav').after(h('span.crumb', {}, item.title));
      await lab.open(b);
    } else if (a === 'p' || timed) {
      if (byId[b]) store.set('lang', byId[b].lang);   // 다른 언어의 문제를 열면 화면도 따라간다
      header(timed ? 'lab' : '');
      if (!window.ide) topbar.querySelector('nav').after(h('span.crumb', {}, (item || byId[b])?.title || ''));
      if (timed || byId[b]) {
        watch.open(b);
        topbar.querySelector('.right').prepend(watchBox());
        let n = 0;
        tick = setInterval(() => { watch.add(); watch.draw?.(); if (watch.on && ++n % 20 === 0) watch.save(); }, 250);
      }
      await (timed ? lab.open(b) : solvePage(b, null));
    } else if (a === 'run') await runPage();
    else if (a === 'lab') labPage();
    else if (a === 'exam') examPage();
    else if (a === 'result') resultPage(b);
    else if (a === 'in') await receiveQr(b);
    else if (a === 'records') recordsPage();
    else if (a === 'wrong') wrongPage(b === 'log');
    else listPage();
  } catch (e) { put(app, h('div.page', {}, h('p.no', {}, e.message))); }
}

/* 시험 시계: 어느 화면에 있든 시간이 끝나면 채점한다 */
setInterval(() => {
  const x = exam.get();
  if (!x || finishing) return;
  const s = exam.left(x), c = $('#clock');
  if (c) { c.textContent = clock(s); c.classList.toggle('hurry', s <= 300); }
  if (s <= 0 && !stuck) finish('시간 종료');
}, 500);
let leftAt = 0, closing = false;   // closing: 새로고침은 이탈로 세지 않는다
addEventListener('beforeunload', () => { closing = true; });
function leave() {   // 탭 전환과 다른 창 클릭. 한 번 나갈 때 두 신호가 같이 와도 1번만 센다
  const x = exam.get();
  if (!x || closing || location.hash !== '#/run' || Date.now() - leftAt < 1000) return;
  leftAt = Date.now();
  x.leaves++;
  exam.save(x);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
addEventListener('blur', leave);
addEventListener('hashchange', route);

window.startIde?.();   // 회사용 파일과, 웹에서 IDE 모양을 고른 때
(async () => {
  try {
    problems = await api('problems');
    byId = Object.fromEntries(problems.map(p => [p.id, p]));
    records = await api('records');
    route();
    account.start();
    account.subscribe(() => { const a = topbar.querySelector('.login'); if (a) a.textContent = account.get().name || '로그인'; });
  } catch (e) { put(app, h('div.page', {}, h('p.no', {}, e.message))); }
})();
