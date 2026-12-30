'use strict';
/* 이클립스와 같은 편집 단축키. 일반 화면·이클립스·골든, 웹·회사용이 모두 같이 쓴다. app.js·tune.js·erp.js가 편집기를 만들 때 Keys.map을 넣는다.
   메뉴에 있는 단축키(Ctrl+D, Alt+↑ 등)는 IDE 화면에서는 ide.js가 먼저 받고, 일반 화면에서는 여기 것이 받는다.
   키를 더하려면 list에 [글쇠, 설명, 할 일]을 한 줄 적으면 된다. 안내 창에도 저절로 나온다 */
const Keys = (() => {
  const java = c => /java/.test(c.getOption('mode'));
  const rows = c => { const s = c.listSelections()[0]; return [s, s.from().line, s.to().line]; };
  const text = (c, a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(c.getLine(i)); return r; };

  function below(c) { c.operation(() => { c.execCommand('goLineEnd'); c.execCommand('newlineAndIndent'); }); }
  function above(c) {
    const n = c.getCursor().line, pad = c.getLine(n).match(/^\s*/)[0];
    c.operation(() => { c.replaceRange(pad + '\n', { line: n, ch: 0 }, undefined, '+input'); c.setCursor(n, pad.length); });
  }
  function move(c, d) {
    const [s, a, b] = rows(c);
    if (d < 0 ? a === 0 : b === c.lastLine()) return;
    const lines = text(c, a, b);
    c.operation(() => {
      if (d < 0) c.replaceRange([...lines, c.getLine(a - 1)].join('\n'), { line: a - 1, ch: 0 }, { line: b });
      else c.replaceRange([c.getLine(b + 1), ...lines].join('\n'), { line: a, ch: 0 }, { line: b + 1 });
      c.setSelection({ line: s.anchor.line + d, ch: s.anchor.ch }, { line: s.head.line + d, ch: s.head.ch });
    });
  }
  /* 줄 복사. 아래로 복사하면 커서가 새 줄로 가고, 위로 복사하면 위쪽 줄에 남는다 */
  function copy(c, d) {
    const [s, a, b] = rows(c), n = d > 0 ? b - a + 1 : 0;
    c.operation(() => {
      c.replaceRange('\n' + text(c, a, b).join('\n'), { line: b });
      c.setSelection({ line: s.anchor.line + n, ch: s.anchor.ch }, { line: s.head.line + n, ch: s.head.ch });
    });
  }
  const format = c => c.operation(() => { for (let i = 0; i < c.lineCount(); i++) c.indentLine(i, 'smart'); });
  function block(c) { if (c.somethingSelected()) c.replaceSelection('/*' + c.getSelection() + '*/', 'around'); }
  /* 커서나 고른 곳을 감싸는 블록 주석을 푼다 */
  function unblock(c) {
    const all = c.getValue(), from = c.indexFromPos(c.getCursor('from')), to = c.indexFromPos(c.getCursor('to'));
    const a = all.startsWith('/*', from) ? from : all.lastIndexOf('/*', from), b = a < 0 ? -1 : all.indexOf('*/', a + 2);
    if (b < 0 || b + 2 < to) return;
    c.operation(() => { c.replaceRange('', c.posFromIndex(b), c.posFromIndex(b + 2)); c.replaceRange('', c.posFromIndex(a), c.posFromIndex(a + 2)); });
  }
  const letters = f => c => { if (c.somethingSelected()) c.replaceSelections(c.getSelections().map(f), 'around'); };
  /* 고른 글자(없으면 커서 위치의 낱말)를 앞뒤로 찾는다. 끝까지 가면 처음부터 */
  function find(c, d) {
    let w = c.getSelection();
    if (!w) { const r = c.findWordAt(c.getCursor()); w = c.getRange(r.anchor, r.head); if (!w.trim()) return; c.setSelection(r.anchor, r.head); }
    const all = c.getValue(), at = c.indexFromPos(c.getCursor('from'));
    let i = d > 0 ? all.indexOf(w, at + 1) : at > 0 ? all.lastIndexOf(w, at - 1) : -1;
    if (i < 0) i = d > 0 ? all.indexOf(w) : all.lastIndexOf(w);
    c.setSelection(c.posFromIndex(i), c.posFromIndex(i + w.length));
    c.scrollIntoView(null, 60);
  }
  function bracket(c) { const m = c.findMatchingBracket(c.getCursor()); if (m?.match) c.setCursor({ line: m.to.line, ch: m.to.ch + (m.forward ? 1 : 0) }); }
  const edits = new WeakMap();
  CodeMirror.defineInitHook(c => c.on('change', (_, e) => { if (e.origin !== 'setValue') edits.set(c, CodeMirror.changeEnd(e)); }));
  function lastEdit(c) { const p = edits.get(c); if (p) { c.setCursor(p); c.scrollIntoView(null, 60); } }

  // | 는 커서 자리
  const TEMPLATE = {
    sysout: 'System.out.println(|);', syso: 'System.out.println(|);', syserr: 'System.err.println(|);',
    for: 'for (int i = 0; i < |; i++) {\n}', foreach: 'for (| : ) {\n}', while: 'while (|) {\n}',
    if: 'if (|) {\n}', ifelse: 'if (|) {\n} else {\n}', switch: 'switch (|) {\ncase :\nbreak;\ndefault:\nbreak;\n}', try_catch: 'try {\n|\n} catch (Exception e) {\n}'
  };
  function template(c) {
    const p = c.getCursor(), w = c.getLine(p.line).slice(0, p.ch).match(/[A-Za-z_]+$/)?.[0], t = java(c) && Object.hasOwn(TEMPLATE, w || '') && TEMPLATE[w];
    if (!t) return;
    const at = t.indexOf('|'), head = t.slice(0, at).split('\n'), row = p.line + head.length - 1;
    c.operation(() => {
      c.replaceRange(t.replace('|', ''), { line: p.line, ch: p.ch - w.length }, p, '+input');
      const mark = c.setBookmark({ line: row, ch: head.length > 1 ? head.at(-1).length : p.ch - w.length + at });
      for (let i = 1; i < t.split('\n').length; i++) c.indentLine(p.line + i, 'smart');
      const to = mark.find();
      mark.clear();
      c.setCursor(to);
    });
  }
  const PACK = {
    'java.util': 'ArrayDeque ArrayList Arrays BitSet Collection Collections Comparator Deque HashMap HashSet Iterator LinkedHashMap LinkedHashSet LinkedList List Map NavigableMap NavigableSet Objects Optional PriorityQueue Queue Set SortedMap SortedSet Stack StringJoiner StringTokenizer TreeMap TreeSet',
    'java.util.stream': 'Collectors IntStream LongStream Stream', 'java.util.function': 'BiFunction Function IntFunction Predicate Supplier', 'java.math': 'BigDecimal BigInteger'
  };
  /* 쓰고 있는데 import가 없는 클래스를 넣는다. 안 쓰는 import는 지우지 않는다 */
  function imports(c) {
    if (!java(c)) return;
    const all = c.getValue(), code = all.replace(/\/\*[\s\S]*?\*\/|\/\/.*|"(?:\\.|[^"\\\n])*"/g, ' '), add = [];
    for (const [pack, names] of Object.entries(PACK)) for (const n of names.split(' ')) {
      const have = code.includes(`import ${pack}.*;`) || new RegExp(`import\\s+[\\w.]+\\.${n}\\s*;`).test(code) || new RegExp(`\\b(class|interface|enum|record)\\s+${n}\\b`).test(code);
      if (!have && new RegExp(`(^|[^.\\w])${n}\\b`).test(code.replace(/^\s*import .*$/gm, ''))) add.push(`import ${pack}.${n};`);
    }
    if (!add.length) return;
    let row = 0;
    c.eachLine(l => { if (/^\s*(import|package)\s/.test(l.text)) row = c.getLineNumber(l) + 1; });
    c.replaceRange(add.join('\n') + '\n' + (row || !c.getLine(0).trim() ? '' : '\n'), { line: row, ch: 0 }, undefined, '+input');
  }

  const list = [
    ['Shift-Enter', '아래에 새 줄 (커서가 줄 가운데 있어도)', below],
    ['Shift-Ctrl-Enter', '위에 새 줄', above],
    ['Ctrl-D', '줄 지우기', c => c.execCommand('deleteLine')],
    ['Shift-Ctrl-Delete', '커서부터 줄 끝까지 지우기', c => c.execCommand('killLine')],
    ['Alt-Up', '줄 위로 옮기기', c => move(c, -1)],
    ['Alt-Down', '줄 아래로 옮기기', c => move(c, 1)],
    ['Ctrl-Alt-Up', '줄 위로 복사', c => copy(c, -1)],
    ['Ctrl-Alt-Down', '줄 아래로 복사', c => copy(c, 1)],
    ['Ctrl-/', '줄 주석 켜고 끄기', c => c.toggleComment()],
    ['Ctrl-7', '줄 주석 켜고 끄기', c => c.toggleComment()],
    ['Shift-Ctrl-/', '고른 곳을 블록 주석으로', block],
    ['Shift-Ctrl-\\', '블록 주석 풀기', unblock],
    ['Ctrl-I', '들여쓰기 맞추기', c => c.execCommand('indentAuto')],
    ['Shift-Ctrl-F', '전체 들여쓰기 정리', format],
    ['Shift-Ctrl-O', 'import 채우기 (Java)', imports],
    ['Ctrl-Space', '틀 넣기 (Java: sysout, for, foreach, while, if, ifelse, switch, try_catch)', template],
    ['Shift-Ctrl-X', '대문자로', letters(s => s.toUpperCase())],
    ['Shift-Ctrl-Y', '소문자로', letters(s => s.toLowerCase())],
    ['Ctrl-K', '고른 말 다음 찾기', c => find(c, 1)],
    ['Shift-Ctrl-K', '고른 말 이전 찾기', c => find(c, -1)],
    ['Shift-Ctrl-P', '짝이 되는 괄호로', bracket],
    ['Ctrl-Q', '마지막으로 고친 곳으로', lastEdit]
  ];
  const label = k => { const p = k.split(/-(?=.)/); return [...['Ctrl', 'Alt', 'Shift'].filter(m => p.includes(m)), p.at(-1).replace(/^Up$/, '↑').replace(/^Down$/, '↓')].join('+'); };
  const map = CodeMirror.normalizeKeyMap(Object.fromEntries(list.map(([k, , f]) => [k, f])));
  const table = (skip = []) => list.map(([k, t]) => [label(k), t]).filter(([k]) => !skip.includes(k));
  return { map, table, move, copy, format };
})();
