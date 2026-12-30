async (page) => {
  // 대비 카테고리 확인. python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], C = 'http://127.0.0.1:8399/cote-site/dist/company/index.html', W = 'http://127.0.0.1:8399/cote-site/dist/web/index.html';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const ids = () => page.locator('table.list tr.row td:first-child').allInnerTexts(), chips = () => page.locator('.sets .chip').allInnerTexts();
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  try {
    for (const [n, url] of [['web', W], ['company', C]]) {
      await page.setViewportSize({ width: 1280, height: 850 });
      await page.goto(url); await page.evaluate(() => localStorage.clear());
      await page.evaluate(() => localStorage.setItem('cote.filter', JSON.stringify({ kit: '해시', level: 0, todo: false })));   // 카테고리가 없던 때의 저장값
      await page.reload(); await page.waitForSelector('.sets');
      eq(n + ' 옛 필터 유지', (await ids()).length, 4);
      eq(n + ' 자바 칩', await chips(), ['모든 문제', '코테 기본 16', '코테 심화 16', '말하며 풀기 8', '결제·정산 7', 'ERP·집계 3']);
      await page.click('.sets >> text=코테 기본');
      eq(n + ' 푸는 순서', (await ids()).slice(0, 5), ['P3_02', 'P2_01', 'P3_03', 'P3_04', 'P2_02']); eq(n + ' 16개', (await ids()).length, 16); await shot('set-' + n);
      await page.click('.chip:text-is("Lv.1")'); eq(n + ' 난이도와 같이', await ids(), ['P3_02', 'P2_01', 'P3_03', 'P3_04']);
      await page.evaluate(async () => { await localApi('submit', { id: 'P3_02', code: (await localApi('answer?id=P3_02')).code }); });
      await page.reload(); await page.waitForSelector('.sets'); eq(n + ' 진도', (await page.locator('p.lead').allInnerTexts())[1].slice(-9), '(1/16 통과)');
      await page.evaluate(() => setLang('sql')); await page.waitForSelector('text=S13');
      eq(n + ' SQL 칩', await chips(), ['모든 문제', '코테 기본 7', '코테 심화 5', '결제·정산 5', 'ERP·집계 9']);
      await page.click('.sets >> text=ERP·집계'); eq(n + ' SQL 순서', await ids(), ['S13', 'S14', 'S15', 'S24', 'S20', 'S21', 'S22', 'S27', 'S25']); await shot('set-sql-' + n);
      await page.click('.sets >> text=모든 문제'); eq(n + ' 되돌리기', (await ids()).length, 30);
    }
    await page.setViewportSize({ width: 390, height: 800 }); await page.goto(W); await page.waitForSelector('.sets'); await shot('set-phone');
    eq('휴대폰 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.evaluate(() => localStorage.clear()); await page.setViewportSize({ width: 1280, height: 850 });
  } catch (e) { log.push('STOP ' + e.message); }
  return log.join('\n');
}
