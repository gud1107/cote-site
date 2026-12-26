async (page) => {
  // 문제 설명·목록 묶음 열고 닫기 확인. python -m http.server 8399 --bind 127.0.0.1 --directory C:/project
  const log = [], B = 'http://127.0.0.1:8399/cote-site/dist/';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const rows = () => page.locator('table.list tr.row').count(), vis = s => page.locator(s).isVisible();
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' }), wide = s => page.evaluate(s => Math.round(document.querySelector(s).getBoundingClientRect().width), s);
  try {
    for (const n of ['web', 'company']) {
      await page.setViewportSize({ width: 1280, height: 850 });
      await page.goto(B + n + '/index.html'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('tr.grp');
      eq(n + ' 처음은 모두 열림', [await page.locator('tr.grp').count(), await rows()], [13, 50]);
      await page.click('tr.grp >> text=해시'); eq(n + ' 묶음 닫기', await rows(), 46); await shot('f-list-' + n);
      await page.reload(); await page.waitForSelector('tr.grp'); eq(n + ' 새로고침 뒤 유지', await rows(), 46);
      await page.keyboard.press('Tab'); await page.focus('[data-g="해시"]'); await page.keyboard.press('Enter'); eq(n + ' 키보드로 열기', [await rows(), await page.evaluate(() => document.activeElement.dataset.g)], [50, '해시']);
      await page.click('text=모두 닫기'); eq(n + ' 모두 닫기', await rows(), 0); await page.click('text=모두 열기'); eq(n + ' 모두 열기', await rows(), 50);
      await page.click('.sets >> text=코테 기본'); eq(n + ' 카테고리는 묶지 않음', [await page.locator('tr.grp').count(), await rows()], [0, 16]); await page.click('.sets >> text=모든 문제');
      await page.evaluate(() => { location.hash = '#/p/P2_06'; }); await page.waitForSelector('.CodeMirror'); await page.waitForTimeout(300);
      const w = await wide('.right-pane'); await page.click('.left .fold'); eq(n + ' 문제 닫기', [await vis('.left'), await vis('.unfold'), await wide('.right-pane') > w + 200], [false, true, true]); await shot('f-shut-' + n);
      await page.evaluate(async () => { document.querySelector('.CodeMirror').CodeMirror.setValue((await localApi('answer?id=P2_06')).code); }); await page.keyboard.press('Control+Enter'); await page.waitForSelector('.result .p'); eq(n + ' 닫은 채 실행', await vis('.left'), false);
      await page.click('.unfold'); eq(n + ' 문제 열기', [await vis('.left'), await vis('.unfold'), await wide('.right-pane')], [true, false, w]); await shot('f-open-' + n);
      if (n === 'company') { await page.keyboard.press('F2'); eq('F2로 닫기', await vis('.left'), false); await page.keyboard.press('F2'); eq('F2로 열기', await vis('.left'), true); }
      await page.click('.left .fold'); await page.evaluate(() => { location.hash = '#/p/S13'; }); await page.waitForSelector('text=이 데이터로 나와야'); eq(n + ' 다음 문제는 열린 채', await vis('.left'), true);
      await page.click('.left .fold'); await page.waitForTimeout(100); await shot('f-sql-' + n);
      await page.setViewportSize({ width: 390, height: 800 }); eq(n + ' 휴대폰은 탭 그대로', [await vis('.left'), await vis('.unfold'), await vis('.left .fold')], [true, false, false]);
    }
    await page.evaluate(() => localStorage.clear()); await page.setViewportSize({ width: 1280, height: 850 });
  } catch (e) { log.push('STOP ' + e.message); }
  return log.join('\n');
}
