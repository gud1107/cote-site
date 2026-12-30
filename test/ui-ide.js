async (page) => {
  // 회사용(IDE 모양) 확인. python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], U = 'http://127.0.0.1:8399/cote-site/dist/company/index.html';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(45000);
  const cm = f => page.evaluate(f => { const c = document.querySelector('.CodeMirror').CodeMirror; return (0, eval)('(' + f + ')')(c); }, f.toString());
  const set = c => page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), c);
  const code = id => page.evaluate(async id => (await localApi('answer?id=' + id)).code, id);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ') + n + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' → ' + JSON.stringify(a)));
  const key = k => page.keyboard.press(k);
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  try {
    await page.goto(U); await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.waitForSelector('.node');
    await shot('ide-list');
    await page.click('.node:has-text("P2_06.java")'); await page.waitForSelector('.CodeMirror');
    await set('a\nb\nc\n'); await page.click('.CodeMirror');
    await cm(c => { c.setCursor(1, 0); c.focus(); });
    await key('Alt+ArrowUp'); eq('Alt+↑', await cm(c => c.getValue()), 'b\na\nc\n');
    await key('Alt+ArrowDown'); eq('Alt+↓', await cm(c => c.getValue()), 'a\nb\nc\n');
    await key('Control+Alt+ArrowDown'); eq('줄 복사', await cm(c => c.getValue()), 'a\nb\nb\nc\n');
    await key('Control+d'); eq('Ctrl+D', await cm(c => c.getValue()), 'a\nb\nc\n');
    await key('Control+/'); eq('Ctrl+/', await cm(c => c.getValue()), 'a\nb\n// c\n');
    await key('Control+/'); eq('Ctrl+/ 해제', await cm(c => c.getValue()), 'a\nb\nc\n');
    await key('Control+z'); eq('Ctrl+Z', await cm(c => c.getValue()), 'a\nb\n// c\n');
    await key('Control+l'); await page.keyboard.type('2'); await key('Enter'); await page.waitForTimeout(100);
    eq('Ctrl+L', await cm(c => [c.getCursor().line, c.hasFocus()]), [1, true]);
    await key('Control+m'); eq('Ctrl+M', await page.isVisible('.left'), false); await key('Control+m');
    await set('class Solution{\npublic int solution(int[] p,int l){\nreturn 1;\n}\n}'); await key('Control+Shift+F');
    eq('Format', await cm(c => c.getLine(2)), '        return 1;');
    await key('Control+s'); await page.waitForTimeout(100);
    eq('저장', [await page.innerText('.msg'), await page.innerText('.tab.on .name')], ['저장됨', 'P2_06.java']);
    await page.keyboard.type('x'); await page.waitForTimeout(250); eq('* 표시', (await page.innerText('.tab.on .name'))[0], '*'); await key('Control+z');
    // 메뉴
    await page.click('.menubar >> text=Run'); await shot('ide-menu'); await key('ArrowRight');
    eq('메뉴 이동', await page.innerText('.menubar .on'), 'Window'); await key('Escape'); eq('메뉴 닫기', await page.locator('.menu').count(), 0);
    // 컴파일 에러, 제출
    await set('class Solution{\npublic int solution(int[] p,int l){\nreturn 1\n}\n}'); await key('Control+F11');
    await page.waitForSelector('.result .sum'); await shot('ide-error');
    log.push('컴파일 에러: ' + (await page.innerText('.result')).replace(/\s+/g, ' ').slice(0, 120));
    eq('에러 줄 표시', await page.locator('.errgut').count() > 0, true);
    await set(await code('P2_06')); await key('Control+Shift+F11'); await page.waitForSelector('.result .sum.p');
    log.push(await page.innerText('.conline') + ' / ' + await page.innerText('.result .sum'));
    eq('탐색기 통과 표시', await page.locator('.node.done').count(), 1);
    await page.click('[data-cmd=hint]'); await page.waitForSelector('dialog'); await shot('ide-dialog'); await key('Escape');
    await page.click('.con button'); eq('Clear', await page.innerText('.result'), '');
    // 탭
    await page.click('.node:has-text("P3_05.java")'); await page.waitForFunction(() => document.querySelector('.left h1')?.textContent === '타겟 넘버');
    eq('탭 3개', await page.locator('.tab').count(), 3);
    await page.click('.tab.on .x'); await page.waitForFunction(() => location.hash === '#/p/P2_06'); await page.waitForTimeout(400);
    eq('탭 닫기', await page.locator('.tab').count(), 2);
    // 시험
    await page.click('.node:has-text("시험")'); await page.waitForSelector('.card'); await shot('ide-exam-list');
    await page.click('.card:has-text("모의고사 A") >> button'); await page.click('dialog .foot >> text=시작');
    await page.waitForSelector('#clock'); await page.waitForSelector('.CodeMirror');
    eq('시험 중 힌트 막힘', await page.isDisabled('[data-cmd=hint]'), true);
    eq('시험 탐색기', await page.locator('.node:has-text(".java")').count(), 2);
    await set(await code('P3_10')); await page.click('[data-cmd=submit]'); await page.waitForSelector('text=제출했습니다.'); await shot('ide-exam');
    await page.click('.tab >> text=P3_06'); await page.waitForFunction(() => document.querySelector('.left h1').textContent.includes('최단'));
    await set(await code('P3_06')); await page.waitForTimeout(1000);
    eq('시험 두 번째 탭', await page.locator('.tab').allInnerTexts(), ['P3_10.java ✓', 'P3_06.java']);
    await page.click('text=시험 종료'); await page.click('dialog .foot >> text=끝내기');
    await page.waitForSelector('.score'); await shot('ide-result');
    log.push('시험: ' + (await page.innerText('.page')).replace(/\s+/g, ' ').slice(0, 110));
    await page.click('.menubar >> text=Navigate'); await page.click('.menu >> text=기록'); await page.waitForFunction(() => location.hash === '#/records'); await shot('ide-records');
    await page.reload(); await page.waitForSelector('table.list'); eq('새로고침 뒤 기록', await page.locator('table.list tbody tr').count() >= 3, true);
  } catch (e) { log.push('STOP ' + e.message.slice(0, 300)); await shot('ide-stop'); }
  return log;
}
