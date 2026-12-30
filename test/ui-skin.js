async (page) => {
  // 웹의 화면 모양 고르기. python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], U = 'http://127.0.0.1:8399/cote-site/dist/web/index.html', reqs = [];
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message)); page.on('request', r => reqs.push(r.url()));
  page.setDefaultTimeout(20000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const body = () => page.evaluate(() => document.body.className), vis = s => page.locator(s).isVisible(), shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  const pick = async v => { await Promise.all([page.waitForNavigation(), page.selectOption('.skin', v)]); await page.waitForSelector('table.list, .CodeMirror'); await page.waitForTimeout(200); };
  try {
    await page.setViewportSize({ width: 1280, height: 850 }); await page.goto(U); await page.evaluate(() => localStorage.clear()); reqs.length = 0; await page.reload(); await page.waitForSelector('tr.grp');
    eq('기본은 일반 화면', [await body(), await page.inputValue('.skin'), await vis('.logo')], ['', 'plain', true]); eq('IDE 파일은 안 읽음', reqs.filter(u => /\/ide-/.test(u)).length, 0); await shot('k-plain');
    await pick('java'); eq('이클립스', [await body(), await page.inputValue('.skin'), await vis('#tree')], ['ide', 'java', true]); await shot('k-java');
    await page.reload(); await page.waitForSelector('.node'); eq('새로고침 뒤 유지', await body(), 'ide');
    await page.evaluate(() => { location.hash = '#/p/P2_06'; }); await page.waitForSelector('.CodeMirror'); await page.evaluate(async () => { document.querySelector('.CodeMirror').CodeMirror.setValue((await localApi('answer?id=P2_06')).code); }); await page.keyboard.press('Control+Shift+F11'); await page.waitForSelector('.result .sum.p'); eq('이클립스에서 채점', (await page.innerText('.result .sum')).slice(0, 4), '100점');
    await pick('plain'); eq('쓰던 문제와 코드 그대로', [await body(), await page.evaluate(() => location.hash), await page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue().includes('ArrayDeque'))], ['', '#/p/P2_06', true]); await shot('k-solve');
    await pick('sql'); eq('자바 문제에서 골든 → SQL 목록', [await body(), await page.evaluate(() => location.hash), await page.locator('tr.row').count()], ['ide golden', '#/', 30]); await shot('k-sql');
    await pick('java'); eq('골든 → 이클립스', [await body(), await page.locator('tr.row').count()], ['ide', 50]);
    await pick('plain'); await page.setViewportSize({ width: 390, height: 800 }); eq('휴대폰에서는 옵션 숨김', await vis('.skin'), false); eq('휴대폰 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.setViewportSize({ width: 1280, height: 850 }); await page.goto(U.replace('web', 'company')); await page.waitForSelector('.node'); eq('회사용은 그대로', [await page.locator('.skin').count(), await vis('button.mode')], [0, true]);
    await page.evaluate(() => localStorage.clear());
  } catch (e) { log.push('STOP ' + e.message); await shot('k-stop'); }
  return log.join('\n');
}
