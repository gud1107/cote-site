'use strict';
/* IDE 모양 틀(회사용 파일의 기본, 웹에서는 고를 때만). 메뉴·툴바·탐색기·편집기 탭·상태줄을 그리고 단축키를 받는다.
   자바 문제는 이클립스 모양, SQL 문제는 골든 모양(body.golden)이다. 어느 쪽인지는 app.js의 lang()이 정한다.
   문제 풀이·채점·기록은 app.js 것을 그대로 쓴다(h, put, page, exam, problems … 는 app.js의 전역).
   app.js가 준비된 뒤 startIde()를 부른다. */
window.startIde = () => {
  const svg = (body) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${body}</svg>`;
  const ICON = {
    bolt: '<path d="M9.500 1 3.500 9h3.700L6 15l6.500-8.500H8.700z" fill="#ffd21f" stroke="#a87900"/>',
    bolt1: '<path d="M7.500 1 1.500 9h3.700L4 15l6.500-8.500H6.700z" fill="#ffd21f" stroke="#a87900"/><path d="M12 8.500l1.500-1V14M11.800 14h3.400" fill="none" stroke="#1f3f7a" stroke-width="1.4"/>',
    note: '<path d="M3 1.500h10v13H3z" fill="#fff" stroke="#7a8699"/><path d="M5.500 5l5 5M10.500 5l-5 5" stroke="#c0392b" stroke-width="1.6"/><path d="M5 12.500h6" stroke="#9aa5b5"/>',
    share: '<path d="M5 6.500H2.500v7h11v-7H11" fill="#fff" stroke="#7a5bb5" stroke-width="1.3"/><path d="M8 10V2M5 4.800 8 1.800l3 3" fill="none" stroke="#7a5bb5" stroke-width="1.7"/>',
    undo: '<path d="M4 6h5.500a3.500 3.500 0 0 1 0 7H6" fill="none" stroke="#2457a5" stroke-width="1.8"/><path d="M6 2.500 2 6l4 3.500z" fill="#2457a5"/>',
    redo: '<path d="M12 6H6.500a3.500 3.500 0 0 0 0 7H10" fill="none" stroke="#2457a5" stroke-width="1.8"/><path d="M10 2.500 14 6l-4 3.500z" fill="#2457a5"/>',
    grid: '<path d="M1.500 2.500h13v11h-13z" fill="#fff" stroke="#5b7fb5"/><path d="M1.500 2.500h13v3h-13z" fill="#c9d8ee" stroke="#5b7fb5"/><path d="M6 2.500v11M10.500 2.500v11M1.500 9.500h13" stroke="#5b7fb5"/>',
    csv: '<path d="M1.500 2.500h13v11h-13z" fill="#eaf6ec" stroke="#2b7a3d"/><path d="M6 2.500v11M10.500 2.500v11M1.500 6h13M1.500 9.500h13" stroke="#2b7a3d"/>',
    sql: '<path d="M3 1.500h7l3 3v10H3z" fill="#fffdf0" stroke="#7a8699"/><path d="M5 6h6M5 8.500h6M5 11h4" stroke="#b7891f"/>',
    save: '<path d="M2 2h10l2 2v10H2z" fill="#5b7fb5" stroke="#3b5a8c"/><path d="M5 2h6v4H5z" fill="#fff"/><path d="M4 9h8v5H4z" fill="#e9eff8"/>',
    run: '<circle cx="8" cy="8" r="7" fill="#2f9e44" stroke="#1f7a32"/><path d="M6 4.5 11.5 8 6 11.5z" fill="#fff"/>',
    submit: '<circle cx="7" cy="6.5" r="5.8" fill="#2f9e44" stroke="#1f7a32"/><path d="M5.4 3.8 9.8 6.5 5.4 9.2z" fill="#fff"/><path d="M5 13h10v2H5z" fill="#c92a2a"/><path d="M5 13h7v2H5z" fill="#37b24d"/>',
    test: '<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#7a8699"/><path d="M8 6v6M5 9h6" stroke="#2f9e44" stroke-width="2"/>',
    reset: '<path d="M4 5h6a3.5 3.5 0 0 1 0 7H5" fill="none" stroke="#b7791f" stroke-width="2"/><path d="M6.5 1.5 2 5l4.5 3.5z" fill="#b7791f"/>',
    hint: '<path d="M8 1.5a4.5 4.5 0 0 0-2.5 8.2V12h5V9.700A4.5 4.5 0 0 0 8 1.500z" fill="#ffe08a" stroke="#b7891f"/><path d="M6 13.500h4" stroke="#6b7280" stroke-width="1.5"/>',
    answer: '<path d="M2 3c2.5-1 4.5-.5 6 1 1.5-1.5 3.5-2 6-1v10c-2.5-1-4.5-.5-6 1-1.5-1.5-3.5-2-6-1z" fill="#eef3fb" stroke="#5b7fb5"/><path d="M8 4v10" stroke="#5b7fb5"/>',
    project: '<path d="M1.5 4h5l1.5 2h6.500v8h-13z" fill="#f3cf7a" stroke="#b7891f"/><path d="M9 1h5v4H9z" fill="#7aa2dd" stroke="#3b5a8c"/>',
    src: '<path d="M1.5 4h5l1.5 2h6.500v8h-13z" fill="#f3cf7a" stroke="#b7891f"/><path d="M5 8h6v4H5zM8 8v4M5 10h6" fill="none" stroke="#8a5a14"/>',
    pkg: '<path d="M2.5 2.500h11v11h-11z" fill="#f7e3bd" stroke="#a8702a"/><path d="M8 2.500v11M2.5 8h11" stroke="#a8702a"/>',
    java: '<path d="M3 1.500h7l3 3v10H3z" fill="#fff" stroke="#7a8699"/><path d="M9 6v4.200a1.7 1.7 0 0 1-3.3.6" fill="none" stroke="#2457a5" stroke-width="1.6"/>',
    file: '<path d="M3 1.500h7l3 3v10H3z" fill="#fff" stroke="#7a8699"/><path d="M5 7h6M5 9.500h6M5 12h4" stroke="#9aa5b5"/>',
    explorer: '<path d="M2 2h5v3H2zM7 7h6v3H7zM7 11.500h6v3H7z" fill="#dbe6f7" stroke="#5b7fb5"/><path d="M4 5v8h3M4 8.500h3" fill="none" stroke="#5b7fb5"/>',
    console: '<path d="M1.5 2.500h13v9h-13z" fill="#fff" stroke="#5b7fb5"/><path d="M4 5l2 2-2 2M8 9h4" fill="none" stroke="#2457a5"/><path d="M5 14h6" stroke="#5b7fb5" stroke-width="1.5"/>',
    clear: '<path d="M3 1.500h7l3 3v10H3z" fill="#fff" stroke="#7a8699"/><path d="M5.5 7l5 5M10.5 7l-5 5" stroke="#c0392b" stroke-width="1.5"/>',
    doc: '<circle cx="8" cy="8" r="6.3" fill="none" stroke="#2457a5" stroke-width="1.3"/><circle cx="8" cy="8" r="2.3" fill="none" stroke="#2457a5" stroke-width="1.3"/><path d="M10.3 5.500v3.300c0 1.6 2.5 1.6 3-.5" fill="none" stroke="#2457a5" stroke-width="1.3"/>'
  };
  const ico = n => { const s = h('span.ico'); s.innerHTML = svg(ICON[n]); return s; };
  const PKG = { '해시': 'hash', '스택/큐': 'stackqueue', '힙': 'heap', '정렬': 'sort', '완전탐색': 'bruteforce', '탐욕법': 'greedy', 'DFS/BFS': 'dfsbfs', '실무형': 'practice',
    '구현': 'implementation', '투포인터/누적합': 'twopointer', '이분탐색': 'binarysearch', '동적계획법': 'dp', '그래프': 'graph' };
  const pkg = p => PKG[p.kit] || 'etc';
  const sqlOf = id => byId[id]?.lang === 'sql';
  const file = id => id + (sqlOf(id) ? '.sql' : '.java');
  let gold = false;   // 지금 골든 모양인가
  const go = to => { location.hash = to; };

  // ---------------------------------------------------------------- 명령: 메뉴·툴바·단축키가 같은 표를 쓴다
  const solving = () => !!page && !page.busy();
  const free = () => !exam.get() || location.hash !== '#/run';   // 시험 화면에서는 다른 화면으로 못 간다
  const edit = f => () => { f(page.cm); page.cm.focus(); };
  const near = d => () => { const t = Labs.of(location.hash), l = t ? t.items() : mine(), i = l.findIndex(p => p.id === location.hash.split('/')[2]); go((t ? `#/${t.key}/` : '#/p/') + l[(i + d + l.length) % l.length].id); };
  const hasGrid = () => !!gridNow();
  const cmds = {
    save: { t: 'Save', key: 'Ctrl+S', ico: 'save', on: () => !!page, run: () => page.flush() },
    exp: { t: 'Export… (기록 내보내기)', on: free, run: () => exportFile() },
    imp: { t: 'Import… (기록 가져오기)', on: free, run: () => { go('#/records'); importFile(); } },
    undo: { t: 'Undo', key: 'Ctrl+Z', on: () => !!page, run: edit(c => c.undo()), native: true },
    redo: { t: 'Redo', key: 'Ctrl+Y', on: () => !!page, run: edit(c => c.redo()), native: true },
    all: { t: 'Select All', key: 'Ctrl+A', on: () => !!page, run: edit(c => c.execCommand('selectAll')), native: true },
    del: { t: 'Delete Line', key: 'Ctrl+D', on: () => !!page, run: edit(c => c.execCommand('deleteLine')) },
    reset: { t: 'Restore… (처음 코드로)', ico: 'reset', on: solving, run: () => page.reset() },
    comment: { t: 'Toggle Comment', key: 'Ctrl+/', on: () => !!page, run: edit(c => c.toggleComment()) },
    indent: { t: 'Correct Indentation', key: 'Ctrl+I', on: () => !!page, run: edit(c => c.execCommand('indentAuto')) },
    format: { t: 'Format (들여쓰기 전체 정리)', key: 'Ctrl+Shift+F', on: () => !!page, run: edit(c => c.operation(() => { for (let i = 0; i < c.lineCount(); i++) c.indentLine(i, 'smart'); })) },
    up: { t: 'Move Lines Up', key: 'Alt+ArrowUp', on: () => !!page, run: edit(c => move(c, -1)) },
    down: { t: 'Move Lines Down', key: 'Alt+ArrowDown', on: () => !!page, run: edit(c => move(c, 1)) },
    copy: { t: 'Copy Lines Down', key: 'Ctrl+Alt+ArrowDown', on: () => !!page, run: edit(copyDown) },
    line: { t: 'Go to Line…', key: 'Ctrl+L', on: () => !!page, run: gotoLine },
    prev: { t: 'Previous (이전 문제)', on: free, run: near(-1) },
    next: { t: 'Next (다음 문제)', on: free, run: near(1) },
    list: { t: '문제 목록', on: free, run: () => go('#/') },
    lab: { t: '실습 (튜닝·장애·ERP)', on: free, run: () => go('#/lab') },
    exam: { t: '시험', on: free, run: () => go('#/exam') },
    wrong: { t: '오답노트', on: free, run: () => go('#/wrong') },
    note: { t: '이 문제의 오답노트·틀린 이력…', key: 'Ctrl+Alt+W', ico: 'note', on: () => !!page?.wrong, run: () => page.wrong() },
    timer: { t: '시간 멈추기/계속', key: 'F8', on: () => !!page && !!watch.id, run: () => watch.toggle() },
    timer1: { t: '시간 고치기, 자동·수동…', on: () => !!page && !!watch.id, run: editWatch },
    timer0: { t: '시간 0으로…', on: () => !!page && !!watch.id, run: resetWatch },
    records: { t: '기록', on: free, run: () => go('#/records') },
    run: { t: 'Run (입출력 예 실행)', key: 'Ctrl+F11', ico: 'run', on: solving, run: () => page.run() },
    submit: { t: 'Run All Tests (제출·채점)', key: 'Ctrl+Shift+F11', ico: 'submit', on: solving, run: () => page.submit() },
    test: { t: 'Add Test Case… (테스트 추가)', ico: 'test', on: () => solving() && !!page.addTest, run: () => page.addTest() },
    end: { t: '시험 끝내기', on: () => !free(), run: () => endExam() },
    max: { t: 'Maximize Editor', key: 'Ctrl+M', on: () => !!page, run: () => { document.body.classList.toggle('max'); page.cm.refresh(); } },
    fold: { t: '문제 설명 열기/닫기', key: 'F2', on: () => !!page, run: () => page.fold() },
    tree: { t: '왼쪽 탐색기 열기/닫기', key: 'Ctrl+B', on: () => true, run: foldTree },
    share: { t: '옵시디언으로 공유…', key: 'Ctrl+Alt+S', ico: 'share', on: () => free() && (!!byId[page?.id] || today().length > 0 || wrongs().some(w => !w.fixed)), run: shareBox },
    big: { t: 'Zoom In (글자 크게)', on: () => true, run: () => font(1) },
    small: { t: 'Zoom Out (글자 작게)', on: () => true, run: () => font(-1) },
    layout: { t: 'Reset Perspective (배치 되돌리기)', on: () => true, run: resetLayout },
    hint: { t: '힌트', ico: 'hint', on: () => solving() && !!page.hint, run: () => page.hint() },
    answer: { t: '정답·해설', ico: 'answer', on: () => solving() && !!page.answer, run: () => page.answer() },
    keys: { t: 'Show Active Keybindings… (단축키)', key: 'Ctrl+Shift+L', on: () => true, run: showKeys },
    find: { t: 'Find/Replace… (찾기·바꾸기)', key: 'Ctrl+F', gkey: 'Ctrl+H', on: () => !!page, run: findBox },
    toSql: { t: '골든 화면으로 (SQL 문제)', ico: 'bolt', on: free, run: () => setLang('sql') },
    // ---- 골든 화면에서만
    script: { t: 'Run script (전체 실행)', gkey: 'F5', ico: 'bolt', on: solving, run: () => page.run() },
    one: { t: 'Run current statement (현재 문장 실행)', gkey: 'F9', ico: 'bolt1', on: solving, run: () => page.run(here(page.cm)) },
    desc: { t: 'Describe table (커서 위치의 테이블 구조)', gkey: 'F4', on: solving, run: () => { const w = page.cm.findWordAt(page.cm.getCursor()); page.run('DESC ' + (page.cm.getSelection().trim() || page.cm.getRange(w.anchor, w.head)).replace(/[^\w$#가-힣]/g, '')); } },
    grade: { t: 'Submit (제출·채점)', gkey: 'Ctrl+F9', ico: 'submit', on: solving, run: () => page.submit() },
    titles: { t: 'Copy Titles Only (컬럼 이름 전체 복사)', on: hasGrid, run: () => copyGrid('titles') },
    withTitles: { t: 'Copy All with Titles (제목까지 전체 복사)', on: hasGrid, run: () => copyGrid('both') },
    rows: { t: 'Copy All (전체 복사)', on: hasGrid, run: () => copyGrid('rows') },
    csv: { t: 'Export results to Excel (CSV 파일로 저장)', ico: 'csv', on: hasGrid, run: saveCsv },
    toJava: { t: '이클립스 화면으로 (Java 문제)', ico: 'java', on: free, run: () => setLang('java') }
  };
  Object.assign(cmds.undo, { ico: 'undo' });
  Object.assign(cmds.redo, { ico: 'redo' });
  const keyOf = c => gold ? c.gkey ?? c.key : c.key;
  const JAVA_MENU = {
    File: ['save', 0, 'share', 0, 'imp', 'exp'],
    Edit: ['undo', 'redo', 0, 'all', 'del', 0, 'find', 0, 'reset'],
    Source: ['comment', 'indent', 'format', 0, 'up', 'down', 'copy'],
    Navigate: ['line', 0, 'prev', 'next', 0, 'list', 'lab', 'exam', 'wrong', 'records'],
    Run: ['run', 'submit', 0, 'test', 'note', 0, 'timer', 'timer1', 'timer0', 0, 'end'],
    Window: ['toSql', 0, 'max', 'fold', 'tree', 0, 'big', 'small', 0, 'layout'],
    Help: ['hint', 'answer', 0, 'keys']
  };
  const SQL_MENU = {
    File: ['save', 0, 'share', 0, 'imp', 'exp'],
    Edit: ['undo', 'redo', 0, 'all', 'del', 'comment', 0, 'find', 0, 'reset'],
    Script: ['script', 'one', 'desc', 0, 'grade', 'note', 0, 'timer', 'timer1', 'timer0', 0, 'end'],
    Results: ['titles', 'withTitles', 'rows', 0, 'csv'],
    View: ['list', 'lab', 'exam', 'wrong', 'records', 0, 'prev', 'next', 0, 'max', 'fold', 'tree', 0, 'big', 'small', 0, 'layout'],
    Tools: ['toJava'],
    Help: ['hint', 'answer', 0, 'keys']
  };
  const JAVA_TOOL = ['save', 0, 'run', 'submit', 0, 'test', 'reset', 0, 'hint', 'answer', 0, 'note', 'share'];
  const SQL_TOOL = ['save', 0, 'undo', 'redo', 'reset', 0, 'script', 'one', 0, 'grade', 0, 'csv', 0, 'hint', 'answer', 0, 'note', 'share'];
  const menus = () => gold ? SQL_MENU : JAVA_MENU;
  const keyText = k => k.replace('ArrowUp', '↑').replace('ArrowDown', '↓');
  function exec(k) { closeMenu(); if (cmds[k].on()) cmds[k].run(); }

  function move(c, d) {
    const s = c.listSelections()[0], a = s.from().line, b = s.to().line;
    if (d < 0 ? a === 0 : b === c.lastLine()) return;
    const lines = []; for (let i = a; i <= b; i++) lines.push(c.getLine(i));
    c.operation(() => {
      if (d < 0) c.replaceRange([...lines, c.getLine(a - 1)].join('\n'), { line: a - 1, ch: 0 }, { line: b });
      else c.replaceRange([c.getLine(b + 1), ...lines].join('\n'), { line: a, ch: 0 }, { line: b + 1 });
      c.setSelection({ line: s.anchor.line + d, ch: s.anchor.ch }, { line: s.head.line + d, ch: s.head.ch });
    });
  }
  function copyDown(c) {
    const s = c.listSelections()[0], a = s.from().line, b = s.to().line, n = b - a + 1;
    const lines = []; for (let i = a; i <= b; i++) lines.push(c.getLine(i));
    c.operation(() => {
      c.replaceRange('\n' + lines.join('\n'), { line: b });
      c.setSelection({ line: s.anchor.line + n, ch: s.anchor.ch }, { line: s.head.line + n, ch: s.head.ch });
    });
  }
  // ---------------------------------------------------------------- 골든: 현재 문장과 결과 표
  /* 고른 글자가 있으면 그것만, 없으면 커서가 있는 문장만. 앞을 빈칸으로 채워 에러 줄 번호를 맞춘다 */
  function here(c) {
    const all = c.getValue();
    let a, b;
    if (c.somethingSelected()) { a = c.indexFromPos(c.getCursor('from')); b = c.indexFromPos(c.getCursor('to')); }
    else {
      let list;
      try { list = Ora.split(all); } catch { return undefined; }   // 따옴표가 안 닫힌 경우 등은 전체를 실행해 에러를 보여 준다
      const at = c.indexFromPos(c.getCursor()), s = list.find(s => at <= s.to + 1) || list[list.length - 1];
      if (!s) return undefined;
      a = s.from; b = s.to;
    }
    return all.slice(0, a).replace(/[^\n]/g, ' ') + all.slice(a, b);
  }
  let picked = null;
  const gridNow = () => picked?.isConnected ? picked : [...document.querySelectorAll('.result .gridbox')].pop();
  const plain = v => v == null ? '' : cellText(v);
  function copyGrid(kind, row) {
    const d = gridNow().data, title = d.columns.join('\t'), rows = (row != null ? [d.rows[row]] : d.rows).map(r => r.map(plain).join('\t'));
    copyText(kind === 'titles' ? title : (kind === 'both' ? [title, ...rows] : rows).join('\n'));
    msg.textContent = kind === 'titles' ? `컬럼 이름 ${d.columns.length}개를 복사했습니다.` : `${rows.length}행을 복사했습니다.`;
  }
  function saveCsv() {
    const d = gridNow().data, q = v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + [d.columns, ...d.rows.map(r => r.map(plain))].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })), download: (page?.id || 'result') + '.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  document.addEventListener('contextmenu', e => {
    const box = gold && e.target.closest('.gridbox');
    if (!box) return;
    e.preventDefault();
    closeMenu();
    picked = box;
    const td = e.target.closest('td'), tr = td?.closest('tr'), none = !box.data.rows.length;
    pickCell(td);
    const item = (t, f, off) => h('button', { role: 'menuitem', disabled: !!off, onclick: () => { closeMenu(); f(); } }, h('span.ico'), h('span', {}, t));
    const menu = h('div.menu', { role: 'menu' }, item('Copy (칸)', () => copyText(td.classList.contains('null') ? '' : td.textContent), !td || none), item('Copy Row (줄)', () => copyGrid('rows', tr.sectionRowIndex), !td || none), h('hr'),
      item('Copy All (전체)', () => copyGrid('rows'), none), item('Copy All with Titles (제목까지)', () => copyGrid('both')), item('Copy Titles Only (컬럼 이름만)', () => copyGrid('titles')), h('hr'), item('Export results to Excel (CSV)', saveCsv));
    document.body.append(menu);
    menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth - 4) + 'px';
    menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight - 4) + 'px';
    openMenu = { name: '', box: menu, btn: null };
  });
  function pickCell(td) { document.querySelectorAll('.grid .cell-on').forEach(x => x.classList.remove('cell-on')); if (td && !td.classList.contains('none')) td.classList.add('cell-on'); }
  document.addEventListener('click', e => {
    const box = gold && e.target.closest('.gridbox');
    if (!box) return;
    picked = box;
    pickCell(e.target.closest('td'));
    const th = e.target.closest('th:not(.no)');
    if (!th) return;
    const i = th.cellIndex - 1, d = box.data, src = d.src || d.rows, dir = d.by === i ? (d.dir === 1 ? -1 : 0) : 1;   // 오름차순 → 내림차순 → 원래 순서
    const n = grid({ columns: d.columns, rows: dir ? [...src].sort((a, b) => (a[i] == null) - (b[i] == null) || (a[i] < b[i] ? -dir : a[i] > b[i] ? dir : 0)) : src }, d.max);
    Object.assign(n.data, { src, by: dir ? i : null, dir });
    if (dir) n.querySelectorAll('th')[i + 1].dataset.dir = dir > 0 ? '▲' : '▼';
    box.replaceWith(n);
    picked = n;
  });
  function findBox() {
    const c = page.cm, sel = c.getSelection(), part = sel.includes('\n');   // 여러 줄을 골라 두면 그 안에서만 모두 바꾼다
    const f = h('input', { 'aria-label': '찾을 내용', value: part ? '' : sel }), r = h('input', { 'aria-label': '바꿀 내용' }), note = h('p.dim', {}, part ? '모두 바꾸기는 고른 줄 안에서만 합니다.' : '');
    const low = s => gold ? s.toUpperCase() : s;   // SQL은 대소문자를 가리지 않는다
    const next = () => {
      if (!f.value) return false;
      const all = low(c.getValue()), at = c.indexFromPos(c.getCursor('to'));
      let i = all.indexOf(low(f.value), at);
      if (i < 0) i = all.indexOf(low(f.value));
      if (i < 0) { note.textContent = '찾는 내용이 없습니다.'; return false; }
      c.setSelection(c.posFromIndex(i), c.posFromIndex(i + f.value.length));
      c.scrollIntoView(null, 60);
      note.textContent = `${c.getCursor('from').line + 1}번째 줄에서 찾았습니다.`;
      return true;
    };
    const swap = () => { if (f.value && low(c.getSelection()) === low(f.value)) c.replaceSelection(r.value, 'end'); next(); };
    const every = () => {
      if (!f.value) return;
      const re = new RegExp(f.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), gold ? 'gi' : 'g');
      let n = 0;
      const out = (part ? sel : c.getValue()).replace(re, () => { n++; return r.value; });
      if (n) { if (part) c.replaceSelection(out, 'around'); else c.operation(() => { const p = c.getCursor(); c.setValue(out); c.setCursor(p); }); }
      note.textContent = n + '곳을 바꿨습니다.';
    };
    const d = dialog('Find/Replace', h('div.grid', {}, h('span', {}, '찾을 내용'), f, h('span', {}, '바꿀 내용'), r), note, h('div.foot', {}, h('button.main', { onclick: next }, '다음 찾기'), h('button', { onclick: swap }, '바꾸기'), h('button', { onclick: every }, '모두 바꾸기'), h('button', { onclick: () => d.close() }, '닫기')));
    d.classList.add('small');
    f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
    d.addEventListener('close', () => setTimeout(() => page?.cm.focus()));
    f.focus();
  }
  function gotoLine() {
    const c = page.cm, i = h('input', { inputmode: 'numeric', 'aria-label': '줄 번호' });
    const ok = () => {
      const n = parseInt(i.value, 10);
      d.close();
      if (n > 0) c.setCursor(Math.min(n, c.lineCount()) - 1, 0);
      setTimeout(() => c.focus());
    };
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    const d = dialog('Go to Line', h('p', {}, `줄 번호 (1..${c.lineCount()})`), i, h('div.foot', {}, h('button', { onclick: () => d.close() }, 'Cancel'), h('button.main', { onclick: ok }, 'OK')));
    d.classList.add('small');
    i.focus();
  }
  function showKeys() {
    const d = dialog('단축키', h('table.list', {}, h('tbody', {}, [...new Set(Object.values(menus()).flat())].filter(k => k && keyOf(cmds[k])).map(k => h('tr', {}, h('td', {}, cmds[k].t), h('td.num', {}, keyText(keyOf(cmds[k]))))),
      h('tr', {}, h('td', {}, '전체 화면 (브라우저 기능)'), h('td.num', {}, 'F11')))), h('div.foot', {}, h('button.main', { onclick: () => d.close() }, 'OK')));
    d.classList.add('small');
  }
  function font(d) {
    const n = Math.min(24, Math.max(10, store.get('ide.font', 14) + d));
    store.set('ide.font', n);
    document.body.style.setProperty('--edfont', n + 'px');
    page?.cm.refresh();
  }
  function foldTree() {
    const shut = document.body.classList.toggle('notree');
    store.set('ide.notree', shut);
    page?.cm.refresh();
    if (page) page.cm.focus(); else tree.querySelector(shut ? '.untree' : '.fold')?.focus();
  }

  // ---------------------------------------------------------------- 옵시디언으로 공유
  const day = () => new Date().toLocaleDateString('sv');
  const today = () => [...new Set(records.filter(r => r.type === 'submit' && r.t.startsWith(day())).map(r => r.id))].filter(id => byId[id]);
  const quote = s => s.split('\n').map(l => ('> ' + l).trimEnd()).join('\n');
  /* 문제 하나의 결과 요약. 제출한 적이 없으면 score가 없다 */
  function resultOf(id) {
    const rs = records.filter(r => r.type === 'submit' && r.id === id), r = rs[rs.length - 1];
    if (!r) return { text: '아직 제출 안 함', line: '푸는 중' };
    const how = r.answer ? '정답 봄' : r.hint ? '힌트 봄' : '혼자';
    return { score: r.score, how, text: `**${r.score}점** (${r.passed}/${r.total} 통과) · ${how}${r.sec ? ' · ' + minutes(r.sec) : ''} · 제출 ${rs.length}번 · ${r.t.slice(0, 16)}`, line: `${r.score === 100 ? '통과' : r.score + '점'} (${how})` };
  }
  function descOf(p) {
    if (p.lang === 'sql') return [p.desc, '', '출력 컬럼: ' + p.columns, '', ...Object.entries(p.tables).map(([t, x]) => `- ${t}(${x.cols.map(c => c[0]).join(', ')})`)].join('\n');
    return [p.desc, '', ...p.limits.map(l => '- ' + l), '', ...p.samples.map((s, i) => `예 ${i + 1}: \`${s.args.map(a => JSON.stringify(a)).join(', ')}\` → \`${JSON.stringify(s.expected)}\``)].join('\n');
  }
  async function section(id, desc, head) {
    const p = byId[id], r = resultOf(id), code = page?.id === id ? page.cm.getValue() : (await api('code?id=' + id)).code, memo = (memos()[id] || '').trim(), w = wrongOf(id), fs = failsOf(id);
    return [`${head} ${id} ${p.title}`, '', `Lv.${p.level} · ${p.kit} · ${r.text}`, '',
      `${head}# 메모`, '', memo || '- ', '',
      ...(w || fs.length ? [`${head}# 틀린 기록`, '', ...(w?.causes.length ? ['- 원인: ' + w.causes.join(', ')] : []), ...(w ? [`- 상태: ${w.fixed ? '고침' : '다시 풀 것'} (오답 ${w.count}번)`] : []), ...fs.slice(0, 5).map(f => `- ${f.t.slice(5, 16)} ${f.submit ? '제출' : '실행'} ${kindOf(f)}: ${f.text}${f.n > 1 ? ` (${f.n}번)` : ''}`), ''] : []),
      `${head}# 내 코드`, '', '```' + (p.lang === 'sql' ? 'sql' : 'java'), code.trimEnd(), '```', '',
      ...(desc ? ['> [!note]- 문제 보기', quote(descOf(p)), ''] : [])].join('\n');
  }
  async function noteOf(ids, desc, title) {   // title: 여러 문제를 묶을 때의 이름
    const one = !title, p = byId[ids[0]], r = resultOf(ids[0]), time = new Date().toLocaleTimeString('sv').slice(0, 5);
    const langs = [...new Set(ids.map(id => byId[id].lang))];
    const front = ['---', 'created: ' + day(), `modified: ${day()} ${time}`, 'tags:', '  - 코딩테스트', ...langs.map(l => '  - ' + (l === 'sql' ? 'SQL' : '자바')),
      ...(one ? [`problem: ${p.id}`, `level: ${p.level}`, `type: "${p.kit}"`, ...(r.score != null ? [`score: ${r.score}`, `how: ${r.how}`] : [])] : [`solved: ${ids.filter(id => resultOf(id).score === 100).length}`]), '---', ''];
    const lines = ids.map(id => `코테 ${id} ${byId[id].title} // ${resultOf(id).line}`);
    const parts = []; for (const id of ids) parts.push(await section(id, desc, one ? '#' : '##'));
    return { name: `${day()} ${one ? `${p.id} ${p.title}` : `${title} ${ids.length}문제`}`.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/ +/g, ' ').trim(),
      text: [...front, ...(one ? [] : [`# ${day()} ${title}`, '']), ...parts, '시간표에 적을 줄', '', '```', ...lines, '```', ''].join('\n') };
  }
  async function shareBox() {
    await page?.flush();
    const id = byId[page?.id] && page.id, done = today(), todo = wrongs().filter(w => !w.fixed).map(w => w.id), opt = (v, t) => h('option', { value: v }, t);
    const scope = h('select', { 'aria-label': '범위' }, id && opt('one', `이 문제 (${id} ${byId[id].title})`), done.length > 0 && opt('day', `오늘 제출한 문제 ${done.length}개`), todo.length > 0 && opt('wrong', `오답노트에서 다시 풀 것 ${todo.length}개`));
    const desc = h('input', { type: 'checkbox', checked: true }), dir = h('input', { 'aria-label': '볼트 안 폴더' }), memo = h('textarea', { rows: 3, placeholder: '막힌 곳, 배운 것 (안 적어도 됩니다)' });
    const pre = h('pre'), say = h('p.dim', { role: 'status' }, '');
    dir.value = store.get('ide.dir', '20. 코딩테스트/풀이 기록');
    memo.value = memos()[id] || '';
    const memoBox = h('label', {}, h('span', {}, '메모'), memo);
    let note, turn = 0;
    const draw = async () => {
      const n = ++turn, one = scope.value === 'one';
      memoBox.hidden = !one;
      const made = await (one ? noteOf([id], desc.checked) : scope.value === 'day' ? noteOf(done, desc.checked, '코테 풀이') : noteOf(todo, desc.checked, '오답노트'));
      if (n === turn) { note = made; pre.textContent = made.text; }
    };
    /* 대화상자가 떠 있는 동안에는 바깥 요소를 고를 수 없어서 옛 복사 방법도 이 안에서 한다 */
    const copy = async () => {
      try { await navigator.clipboard.writeText(note.text); return true; } catch {
        const a = h('textarea', { style: 'position:fixed;opacity:0' });
        a.value = note.text; d.append(a); a.select();
        const ok = document.execCommand('copy'); a.remove();
        return ok;
      }
    };
    const save = () => {
      const a = h('a', { href: URL.createObjectURL(new Blob([note.text], { type: 'text/markdown' })), download: note.name + '.md' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say.textContent = `${note.name}.md 파일을 받았습니다. 볼트 폴더에 넣으면 노트가 됩니다.`;
    };
    /* 윈도우는 앱을 여는 주소가 2,048자를 넘으면 버린다. 그래서 내용은 클립보드로 넘긴다 */
    const send = async () => {
      if (!await copy()) { say.textContent = '복사가 막혀 있어 보낼 수 없습니다. .md 파일로 저장해 주세요.'; return; }
      const path = dir.value.trim().replace(/^\/+|\/+$/g, '');
      store.set('ide.dir', path);
      h('a', { href: `obsidian://new?file=${encodeURIComponent((path ? path + '/' : '') + note.name)}&clipboard=true` }).click();
      say.textContent = '옵시디언을 여는 중입니다. 브라우저가 물으면 [열기]를 누르세요. 안 열리면 .md 파일로 저장하세요.';
    };
    if (todo.length && location.hash.startsWith('#/wrong')) scope.value = 'wrong';
    scope.addEventListener('change', draw);
    desc.addEventListener('change', draw);
    memo.addEventListener('input', () => { setMemo(id, memo.value); draw(); });
    await draw();
    const d = dialog('옵시디언으로 공유', h('div.share', {}, h('label', {}, h('span', {}, '범위'), scope), memoBox, h('label', {}, h('span', {}, '폴더'), dir), h('label.check', {}, desc, '문제 설명도 넣기')), pre, say,
      h('div.foot', {}, h('button', { onclick: () => d.close() }, '닫기'), h('button', { onclick: async () => { say.textContent = await copy() ? '복사했습니다. 옵시디언 노트에 붙여 넣으세요.' : '복사가 막혀 있습니다. .md 파일로 저장해 주세요.'; } }, '복사'),
        h('button', { onclick: save }, '.md 파일로 저장'), h('button.main', { onclick: send }, '옵시디언으로 보내기')));
    d.addEventListener('close', () => setTimeout(() => page?.cm.focus()));
    (id ? memo : scope).focus();
  }
  function resetLayout() {
    ['split.w', 'split.h', 'split.tune', 'split.inc', 'ide.tree', 'ide.font', 'ide.notree'].forEach(store.del);
    document.body.classList.remove('max', 'notree');
    document.querySelector('.panes')?.classList.remove('shut');
    document.body.style.removeProperty('--tree');
    document.body.style.removeProperty('--edfont');
    document.querySelectorAll('.left, .result').forEach(e => e.removeAttribute('style'));
    page?.cm.refresh();
  }

  // ---------------------------------------------------------------- 틀
  const tree = h('aside', { id: 'tree', 'aria-label': 'Package Explorer' }), grip = h('div', { id: 'grip' });
  const center = h('div', { id: 'center' }), etabs = h('div', { id: 'etabs' }), stat = h('footer', { id: 'stat' });
  const main = document.getElementById('app');
  document.body.classList.add('ide');
  main.before(tree, grip, center);
  center.append(etabs, main);
  center.after(stat);
  const pos = h('span.cell.num'), msg = h('span.msg'), lp = h('span.cell'), sel = h('span.cell.sel');
  const writable = h('span.cell', {}, 'Writable'), insert = h('span.cell', {}, 'Smart Insert');
  stat.append(msg, writable, insert, pos, sel, lp);
  for (const [k, v] of [['ide.tree', '--tree'], ['ide.font', '--edfont']]) if (store.get(k, 0)) document.body.style.setProperty(v, store.get(k, 0) + 'px');
  document.body.classList.toggle('notree', store.get('ide.notree', false));
  grip.addEventListener('pointerdown', e => {
    grip.setPointerCapture(e.pointerId);
    let w = 0;
    const mv = m => { w = Math.min(480, Math.max(140, m.clientX)); document.body.style.setProperty('--tree', w + 'px'); };
    grip.addEventListener('pointermove', mv);
    grip.addEventListener('pointerup', () => { grip.removeEventListener('pointermove', mv); if (w) store.set('ide.tree', w); page?.cm.refresh(); }, { once: true });
  });

  // ---- 메뉴
  let openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.box.remove(); openMenu.btn?.classList.remove('on'); openMenu = null; } }
  function showMenu(name, btn) {
    closeMenu();
    const box = h('div.menu', { role: 'menu' }, menus()[name].map(k => k === 0 ? h('hr') : h('button', { role: 'menuitem', disabled: !cmds[k].on(), onclick: () => exec(k) },
      cmds[k].ico ? ico(cmds[k].ico) : h('span.ico'), h('span', {}, cmds[k].t), h('kbd', {}, keyOf(cmds[k]) ? keyText(keyOf(cmds[k])) : ''))));
    const r = btn.getBoundingClientRect();
    box.style.left = r.left + 'px';
    box.style.top = r.bottom + 'px';
    document.body.append(box);
    btn.classList.add('on');
    openMenu = { name, box, btn };
  }
  addEventListener('pointerdown', e => { if (openMenu && !e.target.closest('.menu, .menubar')) closeMenu(); });
  function menuKey(e) {
    const items = [...openMenu.box.querySelectorAll('button:not(:disabled)')], i = items.indexOf(document.activeElement);
    const names = Object.keys(menus()), n = names.indexOf(openMenu.name);
    if (e.key === 'Escape') { const b = openMenu.btn; closeMenu(); b ? b.focus() : page?.cm.focus(); }
    else if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else if (openMenu.btn && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const b = topbar.querySelectorAll('.menubar button')[(n + (e.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length];
      showMenu(b.textContent, b);
      b.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---- 단축키. 한글 입력 상태에서도 되도록 글자가 아니라 자판 위치(code)로 본다
  const combo = e => (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.code === 'Slash' ? '/' : e.code.replace(/^Key/, ''));
  const keyMap = (menu, f, more) => Object.assign(Object.fromEntries(Object.values(menu).flat().filter(k => k && f(cmds[k]) && !cmds[k].native).map(k => [f(cmds[k]), k])), more);
  const javaKeys = keyMap(JAVA_MENU, c => c.key, { 'Ctrl+Enter': 'run' }), sqlKeys = keyMap(SQL_MENU, c => c.gkey ?? c.key, { 'Ctrl+Enter': 'one', 'Ctrl+F': 'find', 'Ctrl+S': 'save' });
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (openMenu) { menuKey(e); return; }
    const k = (gold ? sqlKeys : javaKeys)[combo(e)];
    if (!k) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat || ['del', 'up', 'down', 'copy'].includes(k)) exec(k);
  }, true);

  // ---- 위쪽 줄
  function frame(...right) {
    closeMenu();
    put(topbar,
      h('nav.menubar', { 'aria-label': '메뉴' }, Object.keys(menus()).map(n => {
        const b = h('button', { 'aria-haspopup': 'menu', onclick: () => openMenu?.name === n ? closeMenu() : showMenu(n, b), onpointerenter: () => { if (openMenu && openMenu.name !== n) showMenu(n, b); } }, n);
        return b;
      })),
      h('div.toolbar', {}, (gold ? SQL_TOOL : JAVA_TOOL).map(k => k === 0 ? h('i.sep') : h('button', { 'data-cmd': k, 'aria-label': cmds[k].t, title: cmds[k].t + (keyOf(cmds[k]) ? ` (${keyText(keyOf(cmds[k]))})` : ''), onclick: () => exec(k) }, ico(cmds[k].ico))),
        h('div.right', {}, right)));
  }

  // ---- 편집기 탭: 이번에 연 것들
  const opened = { java: [], sql: [] };
  let tabs = opened.java;
  /* 화면 모양을 언어에 맞춘다 */
  function skin(l) { gold = l === 'sql'; tabs = opened[l]; document.body.classList.toggle('golden', gold); tree.setAttribute('aria-label', gold ? 'SQL 문제' : 'Package Explorer'); }
  const label = to => {
    const [, a, b] = to.split('/');
    if (a === 'p') return byId[b] ? file(b) : b;
    const lab = Labs.by[a], item = Labs.item(to);
    if (lab) return item ? item.tab || item.id : lab.name;
    if (a === 'lab') return '실습';
    if (a === 'result') return (records.find(r => r.type === 'exam' && r.exam === b)?.title || '') + ' 결과';
    if (a === 'wrong') return b ? '틀린 실행 이력' : '오답노트';
    return { exam: '시험', records: '기록' }[a] || '문제 목록';
  };
  function drawTabs(list) {
    put(etabs, list.map(t => h('div.tab', { class: t.on ? 'on' : '', title: t.tip },
      h('button', { onclick: t.open }, ico(t.ico), h('span.name', {}, t.name)),
      t.close && h('button.x', { 'aria-label': t.name + ' 닫기', onclick: t.close }, '×'))));
    etabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function close(to) {
    const i = tabs.indexOf(to), here = to === now();
    tabs.splice(i, 1);
    if (here) go(tabs[Math.min(i, tabs.length - 1)] || '#/');
    else drawOpen();
  }
  const now = () => location.hash && location.hash !== '#' ? location.hash : '#/';
  function drawOpen() {
    drawTabs(tabs.map(to => {
      const p = byId[to.split('/')[2]];
      const t = Labs.item(to);
      return { name: label(to), tip: t ? t.title : p && to.startsWith('#/p/') ? p.title : label(to), ico: t ? (gold ? 'sql' : 'file') : !to.startsWith('#/p/') ? 'file' : gold ? 'sql' : 'java', on: to === now(), open: () => go(to), close: (tabs.length > 1 || to !== '#/') && (() => close(to)) };
    }));
  }

  // ---- 탐색기
  const row = (depth, icon, name, more, o = {}) => h('button.node', { style: `padding-left:${6 + depth * 16}px`, class: (o.on ? 'on ' : '') + (o.cls || ''), title: o.tip, onclick: o.click, 'aria-expanded': o.open == null ? null : String(o.open) },
    h('span.tw', {}, o.open == null ? '' : o.open ? '▾' : '▸'), ico(icon), h('span.name', {}, name), more && h('span.deco', {}, more));
  function drawTree(x) {
    const shut = new Set(store.get('ide.shut', [])), top = tree.querySelector('.nodes')?.scrollTop || 0;
    const fold = k => () => { shut.has(k) ? shut.delete(k) : shut.add(k); store.set('ide.shut', [...shut]); drawTree(x); };
    const nodes = [], here = now();
    const group = (d, k, icon, name, more, inner) => { nodes.push(row(d, icon, name, more, { open: !shut.has(k), click: fold(k) })); if (!shut.has(k)) inner(); };
    /* 실습은 지금 보고 있는 것만 펼친다. 누르면 그 실습의 첫 화면으로 간다 */
    const labNodes = () => Labs.list.forEach(l => {
      const open = Labs.of(here) === l;
      nodes.push(row(1, 'src', l.name, '', { open, on: here === '#/' + l.key, tip: l.desc, click: () => go('#/' + l.key) }));
      if (open) l.items().forEach(p => { const s = l.status(p.id), to = `#/${l.key}/${p.id}`; nodes.push(row(2, gold ? 'sql' : 'file', p.tab || p.id, p.tab ? '' : p.title, { on: here === to, cls: s ? (s.k === 'pass' ? 'done' : 'doing') : '', tip: (p.level ? `Lv.${p.level} ` : '') + p.title + (s ? ' · ' + s.t : ''), click: () => go(to) })); });
    });
    if (gold) group(0, 'sql', 'project', 'oracle-codingtest', '', () => {
      if (x) { x.ids.forEach((id, i) => nodes.push(row(1, sqlOf(id) ? 'sql' : 'java', file(id), `${i + 1}번 ${byId[id].title}${x.sent[id] ? ' · 제출함' : ''}`, { on: id === x.cur, cls: x.sent[id] ? 'done' : '', click: () => switchExam(id) }))); return; }
      [['#/', '문제 목록'], ['#/exam', '시험'], ['#/wrong', '오답노트'], ['#/records', '기록']].forEach(([to, t]) => nodes.push(row(1, 'file', t, '', { on: here === to, click: () => go(to) })));
      labNodes();
      for (const lv of new Set(mine().map(p => p.level))) group(1, 'lv' + lv, 'src', 'Lv.' + lv, '', () => mine().filter(p => p.level === lv).forEach(p => {
        const s = status(p.id);
        nodes.push(row(2, 'sql', p.id, p.title, { on: here === '#/p/' + p.id, cls: s ? (s.k === 'pass' ? 'done' : 'doing') : '', tip: `${p.title} · ${p.kit}${s ? ' · ' + s.t : ''}`, click: () => go('#/p/' + p.id) }));
      }));
    });
    else group(0, 'root', 'project', 'java-codingtest', '', () => {
      if (!x) [['#/', '문제 목록'], ['#/exam', '시험'], ['#/wrong', '오답노트'], ['#/records', '기록']].forEach(([to, t]) => nodes.push(row(1, 'file', t, '', { on: here === to, click: () => go(to) })));
      if (!x) labNodes();
      group(1, 'src', 'src', 'src', '', () => {
        if (x) {
          group(2, 'pkg.exam', 'pkg', 'exam', x.title, () => x.ids.forEach((id, i) => nodes.push(row(3, sqlOf(id) ? 'sql' : 'java', file(id), `${i + 1}번 ${byId[id].title}${x.sent[id] ? ' · 제출함' : ''}`,
            { on: id === x.cur, cls: x.sent[id] ? 'done' : '', click: () => switchExam(id) }))));
          return;
        }
        for (const kit of new Set(mine().map(p => p.kit))) {
          const list = mine().filter(p => p.kit === kit);
          group(2, 'pkg.' + kit, 'pkg', pkg(list[0]), kit, () => list.forEach(p => {
            const s = status(p.id);
            nodes.push(row(3, 'java', file(p.id), p.title, { on: here === '#/p/' + p.id, cls: s ? (s.k === 'pass' ? 'done' : 'doing') : '', tip: `Lv.${p.level} ${p.title}${s ? ' · ' + s.t : ''}`, click: () => go('#/p/' + p.id) }));
          }));
        }
      });
    });
    put(tree, h('div.viewtab', {}, h('span', {}, ico('explorer'), gold ? 'SQL 문제' : 'Package Explorer'), h('button.fold', { title: '탐색기 닫기 (Ctrl+B)', 'aria-label': '탐색기 닫기', onclick: foldTree }, '×')), h('div.nodes', {}, nodes),
      h('button.untree', { title: '탐색기 열기 (Ctrl+B)', 'aria-label': '탐색기 열기', onclick: foldTree }, '탐색기 열기'));
    tree.querySelector('.nodes').scrollTop = top;
    tree.querySelector('.node.on')?.scrollIntoView({ block: 'nearest' });
  }

  function title(path) { document.title = gold ? '연습@ORACLE - ' + path.split('/').pop() : 'workspace - java-codingtest' + path; }
  let con = null, cur = null;   // 지금 문제 화면의 콘솔 머리줄과 편집기

  window.ide = {
    header() {
      const x = exam.get(), to = now(), p = byId[to.split('/')[2]];
      skin(lang());
      frame(window.COTE_SKIN ? skinSelect() : !x && h('button.mode', { onclick: () => exec(gold ? 'toJava' : 'toSql') }, ico(gold ? 'java' : 'bolt'), gold ? '이클립스 (Java)' : '골든 (SQL)'), x && h('button.main', { onclick: () => go('#/run') }, '진행 중인 시험으로'));
      if (!tabs.includes(to)) { tabs.push(to); if (tabs.length > 10) tabs.shift(); }
      center.prepend(etabs);
      cur = con = null;
      drawOpen();
      drawTree(null);
      title(to.startsWith('#/p/') && p ? `/src/${pkg(p)}/${file(p.id)}` : '/' + label(to));
      this.sync();
    },
    exam(x, id) {
      skin(byId[id].lang);
      frame(h('span.crumb', {}, x.title), h('span.clock', { id: 'clock', role: 'timer' }, clock(exam.left(x))), h('button', { onclick: endExam }, x.kind === 'rank' ? '판 끝내기' : '시험 종료'));
      drawTabs(x.ids.map((q, i) => ({ name: file(q) + (x.sent[q] ? ' ✓' : ''), tip: `${i + 1}번 ${byId[q].title}`, ico: sqlOf(q) ? 'sql' : 'java', on: q === id, open: () => switchExam(q) })));
      drawTree(x);
      title(`/src/exam/${file(id)}`);
      this.sync();
    },
    /* 문제 화면이 만들어진 뒤: 편집기 위에 탭, 결과 위에 Console, 설명 위에 Javadoc 머리를 붙인다 */
    solve({ left, foldBtn, right, hbar, result, cm, id }) {
      right.querySelector('.pane-title').remove();
      right.prepend(etabs);
      sel.textContent = '';
      if (gold) { con = null; hbar.nextElementSibling.remove(); }
      else { con = h('div.conline'); hbar.nextElementSibling.replaceWith(h('div.viewtab.con', {}, h('span', {}, ico('console'), 'Console'),
        h('button', { title: 'Clear Console', 'aria-label': 'Clear Console', onclick: () => { put(result); con.textContent = ''; } }, ico('clear'))), con); }
      left.prepend(h('div.viewtab', {}, h('span', {}, ico('doc'), gold ? '문제' : 'Javadoc'), foldBtn));
      cur = { cm, id };
      cm.setOption('styleActiveLine', true);
      cm.on('cursorActivity', () => this.sync());
      cm.on('change', () => this.sync(''));
      this.sync('');
    },
    running(id, submit) {
      if (!con) { msg.textContent = submit ? 'Submitting…' : 'Running…'; sel.textContent = ''; this.sync(); return; }
      con.textContent = `${file(id).replace('.java', '')} [${submit ? 'All Tests' : 'Java Application'}]`;
      con.dataset.name = con.textContent;
      this.sync();
    },
    done() {
      if (!con && msg.textContent === 'Submitting…') msg.textContent = 'Done.';
      if (con) con.textContent = `<terminated> ${con.dataset.name} (${new Date().toLocaleString('ko-KR')})`;
      if (!exam.get()) drawTree(null);
      this.sync();
    },
    /* SQL을 실행한 뒤 상태줄: 골든과 같은 문구 */
    ran(r) {
      if (!gold) return;
      const n = r.results?.length || 0, last = r.results?.[n - 1];
      msg.textContent = r.total ? `Done, ran ${n} of ${r.total} statement${r.total > 1 ? 's' : ''}.` : r.compile?.[0]?.msg || '';
      sel.textContent = last ? `Selected ${last.rows.length} record${last.rows.length === 1 ? '' : 's'}` : '';
    },
    sync(text) {
      const c = cur && cur.cm;
      if (text != null || !c) msg.textContent = text || '';
      writable.hidden = insert.hidden = !c || gold;
      pos.hidden = !c;
      sel.hidden = !gold || !c;
      if (c) { const p = c.getCursor(); pos.textContent = `${p.line + 1} : ${p.ch + 1}` + (gold ? '' : ` : ${c.indexFromPos(p)}`); }
      lp.textContent = `랭크전 ${lpTotal()} LP`;
      lp.hidden = lpTotal() <= 0;
      topbar.querySelectorAll('[data-cmd]').forEach(b => { b.disabled = !cmds[b.dataset.cmd].on(); });
      const name = etabs.querySelector('.tab.on .name');
      if (name && c && page) name.textContent = (page.dirty() ? '*' : '') + name.textContent.replace(/^\*/, '');
    }
  };
};
