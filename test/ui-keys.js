async (page) => {
  // 단축키와 기록 복사·붙여넣기 확인(회사용과 웹 일반 화면). python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], B = 'http://127.0.0.1:8399/cote-site/dist/';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000); await page.setViewportSize({ width: 1400, height: 900 });
  const cm = (f, a) => page.evaluate(([f, a]) => { const c = document.querySelector('.CodeMirror').CodeMirror; return (0, eval)('(' + f + ')')(c, a); }, [f.toString(), a]);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ') + n + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' → ' + JSON.stringify(a)));
  // 글을 넣고 커서(또는 고른 곳)를 놓은 뒤 글쇠를 누르고 [글, 커서]를 본다
  const hit = async (n, text, from, to, key, want, at) => {
    await cm((c, [t, f, o]) => { c.setValue(t); c.setSelection({ line: f[0], ch: f[1] }, { line: (o || f)[0], ch: (o || f)[1] }); c.focus(); }, [text, from, to]);
    await page.keyboard.press(key);
    const got = await cm(c => [c.getValue(), c.getCursor().line, c.getCursor().ch]);
    eq(n, at ? got : got[0], at ? [want, ...at] : want);
  };
  try {
    for (const [name, url] of [['회사용', B + 'company/index.html'], ['웹', B + 'web/index.html']]) {
      log.push('--- ' + name);
      await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.goto(url + '#/p/P2_01'); await page.reload(); await page.waitForSelector('.CodeMirror');
      await hit('Shift+Enter', 'class A {\n    int a = 1;\n}', [1, 6], null, 'Shift+Enter', 'class A {\n    int a = 1;\n    \n}', [2, 4]);
      await hit('Ctrl+Shift+Enter', 'a\n    int b;', [1, 7], null, 'Control+Shift+Enter', 'a\n    \n    int b;', [1, 4]);
      await hit('Ctrl+D', 'a\nb\nc', [1, 0], null, 'Control+d', 'a\nc');
      await hit('Ctrl+Shift+Delete', 'abc def', [0, 3], null, 'Control+Shift+Delete', 'abc');
      await hit('Alt+↑', 'a\nb', [1, 0], null, 'Alt+ArrowUp', 'b\na', [0, 0]);
      await hit('Alt+↓', 'a\nb', [0, 0], null, 'Alt+ArrowDown', 'b\na', [1, 0]);
      await hit('Ctrl+Alt+↑', 'a\nb', [0, 0], null, 'Control+Alt+ArrowUp', 'a\na\nb', [0, 0]);
      await hit('Ctrl+Alt+↓', 'a\nb', [0, 0], null, 'Control+Alt+ArrowDown', 'a\na\nb', [1, 0]);
      await hit('Ctrl+/', 'a', [0, 0], null, 'Control+/', '// a');
      await hit('Ctrl+7', 'a', [0, 0], null, 'Control+7', '// a');
      await hit('블록 주석', 'a b c', [0, 2], [0, 3], 'Control+Shift+/', 'a /*b*/ c');
      await hit('블록 주석 풀기', 'a /*b*/ c', [0, 5], null, 'Control+Shift+\\', 'a b c');
      await hit('대문자', 'abc', [0, 0], [0, 2], 'Control+Shift+x', 'ABc');
      await hit('소문자', 'ABC', [0, 0], [0, 2], 'Control+Shift+y', 'abC');
      await hit('sysout', '    sysout', [0, 10], null, 'Control+Space', '    System.out.println();', [0, 23]);
      await hit('for', 'class A {\n    void a() {\n        for\n    }\n}', [2, 11], null, 'Control+Space', 'class A {\n    void a() {\n        for (int i = 0; i < ; i++) {\n        }\n    }\n}', [2, 28]);
      await hit('다음 찾기', 'ab x ab', [0, 0], [0, 2], 'Control+k', 'ab x ab', [0, 7]);
      await hit('짝 괄호', '(a)', [0, 0], null, 'Control+Shift+p', '(a)', [0, 3]);
      await hit('import', 'class S { Map<String, List<Integer>> m = new HashMap<>(); }', [0, 0], null, 'Control+Shift+o', 'import java.util.HashMap;\nimport java.util.List;\nimport java.util.Map;\n\nclass S { Map<String, List<Integer>> m = new HashMap<>(); }');
      await hit('import 있음', 'import java.util.*;\nclass S { Map m; }', [0, 0], null, 'Control+Shift+o', 'import java.util.*;\nclass S { Map m; }');
      await hit('전체 정리', 'class S {\nint a;\n}', [0, 0], null, 'Control+Shift+f', 'class S {\n    int a;\n}');
      // 기록 복사 → 다른 기기(빈 저장소) → 붙여넣기. 실제 클립보드는 건드리지 않는다
      await page.evaluate(async () => { const a = (await localApi('answer?id=P2_01')).code; await localApi('code', { id: 'P2_01', code: a }); document.querySelector('.CodeMirror').CodeMirror.setValue(a); });
      await page.keyboard.press('Control+Shift+F11'); await page.waitForSelector('.result .sum.p');
      const text = await page.evaluate(() => engine.pack());
      log.push('기록 글자 수 ' + text.length);
      await page.evaluate(() => localStorage.clear()); await page.goto(url + '#/records'); await page.reload(); await page.waitForSelector('[data-records]');
      const paste = async t => { await page.click('[data-records] >> text=기록 붙여넣기'); await page.fill('dialog textarea', t); await page.click('dialog >> text=합치기'); await page.waitForFunction(() => document.querySelector('dialog [role=status]').textContent); const s = await page.innerText('dialog [role=status]'); await page.keyboard.press('Escape'); return s; };
      eq('잘린 기록', (await paste(text.slice(0, 200) + '.END')).startsWith('기록이 중간에 잘렸습니다'), true);
      eq('엉뚱한 글', await paste('안녕'), '이 사이트에서 내보낸 기록이 아닙니다.');
      eq('붙여넣기', await paste('앞글\n> ' + text.replace(/\n/g, '\n> ') + '뒷글'), '기록 1건, 코드 1개, 틀린 이력 0건을 가져왔습니다.');
      eq('두 번 붙여넣기', await paste(text), '문제 풀이는 이미 모두 들어 있습니다.');
      await page.evaluate(() => localApi('code', { id: 'P2_01', code: 'x' }));
      eq('코드가 다르면', await paste(text), '문제 풀이는 이미 모두 들어 있습니다. 양쪽 코드가 다른 문제 1개는 이 기기의 코드를 그대로 두었습니다.');
      eq('기록 줄', await page.locator('table.list tbody tr').count(), 1);
      if (name === '회사용') {
        await page.click('.node:has-text("P2_01.java")'); await page.waitForSelector('.CodeMirror');
        await page.click('.menubar >> text=File'); await page.click('.menu >> text=Paste Records'); await page.waitForSelector('dialog textarea'); await page.waitForTimeout(400);
        eq('메뉴로 붙여넣기 창', await page.locator('dialog textarea').count(), 1); await page.keyboard.press('Escape');
        await page.keyboard.press('Control+Shift+l'); await page.waitForSelector('dialog');
        eq('단축키 안내', (await page.innerText('dialog')).includes('Shift+Enter'), true); await page.screenshot({ path: '.playwright-mcp/keys.png' }); await page.keyboard.press('Escape');
      } else { await page.goto(url + '#/p/P2_01'); await page.click('.bar >> text=단축키'); eq('단축키 안내', (await page.innerText('dialog')).includes('Shift+Enter'), true); await page.screenshot({ path: '.playwright-mcp/keys-web.png' }); }
    }
  } catch (e) { log.push('STOP ' + e.message.slice(0, 300)); }
  return log.join('\n');
}
