async (page) => {
  // SQL 튜닝 화면 확인(웹판·회사용). python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], B = 'http://127.0.0.1:8399/cote-site/dist/';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  const set = c => page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), c);
  const open = async id => { await page.evaluate(id => { location.hash = '#/tune/' + id; }, id); await page.waitForSelector(`.left.tune`); await page.waitForFunction(id => window.eval('page')?.id === id, id); };
  const settled = () => page.waitForFunction(() => !window.eval('page').busy() && !/입니다…/.test(document.querySelector('.result').innerText));
  const submit = async () => { await page.evaluate(() => window.eval('page').submit()); await settled(); return page.innerText('.result .sum'); };
  const fix = id => page.evaluate(id => window.eval('Tune').byId[id].fix, id);
  try {
    for (const n of ['web', 'company']) {
      await page.setViewportSize({ width: 1366, height: 850 });
      await page.goto(B + n + '/index.html'); await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(B + n + '/index.html'); await page.waitForSelector('table.list');
      if (n === 'web') { await page.click('nav a[href="#/lab"]'); await page.click('.card:has-text("SQL 튜닝") button'); } else await page.click('.node:has-text("SQL 튜닝")');
      await page.waitForSelector('.guide'); eq(n + ' 목록 10문제', await page.locator('table.list tr.row').count(), 10); await shot('t-list-' + n);
      await page.click('table.list >> text=하루치 거래 조회'); await page.waitForSelector('.left.tune'); await page.waitForSelector('.CodeMirror');
      await page.click('.causes button >> nth=0'); eq(n + ' 틀린 원인', [await page.locator('.told.nope').count(), await page.locator('.hot').count()], [1, 0]);
      await page.click('.causes button >> nth=2'); eq(n + ' 맞은 원인', [await page.locator('.told.yes').count(), await page.locator('.hot').count()], [1, 1]); await shot('t-cause-' + n);
      eq(n + ' 원래 쿼리는 실패', await submit(), '결과는 같지만 느린 원인이 남아 있습니다.'); await shot('t-fail-' + n);
      await set('SELECT TX_ID FROM TX WHERE X = 1'); await page.evaluate(() => window.eval('page').run()); await settled(); eq(n + ' 에러', await page.locator('.errgut').count() > 0, true); await shot('t-err-' + n);
      await set(await fix('T01')); await page.evaluate(() => window.eval('page').run()); await settled(); eq(n + ' 실행', (await page.innerText('.result .sum')).startsWith('원래 쿼리와 결과가 같습니다'), true); await shot('t-run-' + n);
      eq(n + ' 정답 통과', await submit(), '통과! 결과는 같고 느린 원인이 없어졌습니다.'); await shot('t-pass-' + n);
      for (const id of ['T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10']) { await open(id); await set(await fix(id)); const s = await submit(); if (!s.startsWith('통과')) eq(`${n} ${id}`, s, '통과'); }
      await shot('t-t10-' + n);
      await page.evaluate(() => { location.hash = '#/tune'; }); await page.waitForSelector('.guide'); eq(n + ' 모두 통과 표시', (await page.innerText('.lead')).includes('10문제 통과'), true);
      // 내보내기·가져오기
      eq(n + ' 기록 옮기기', await page.evaluate(() => { const d = engine.dump(); localStorage.removeItem('cote.tune'); engine.restore(d); return Object.keys(JSON.parse(localStorage.getItem('cote.tune'))).length; }), 10);
      await page.goto('about:blank'); await page.goto(B + n + '/index.html#/tune/T07'); await page.waitForSelector('.CodeMirror'); eq(n + ' 다시 열면 코드 유지', (await page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue())).includes('CASE WHEN'), true);
      if (n === 'company') {
        eq('골든 화면', await page.evaluate(() => document.body.classList.contains('golden')), true);
        await set("SELECT * FROM TX;"); await page.keyboard.press('F5'); await settled(); await page.evaluate(() => { const c = document.querySelector('.CodeMirror').CodeMirror; c.focus(); c.setCursor(0, 15); }); await page.keyboard.press('F4'); await page.waitForSelector('.result td:has-text("거래 번호")'); eq('F4', true, true); await shot('t-desc');
        await page.click('.menubar >> text=View'); await page.click('.menu >> text=Next'); await page.waitForFunction(() => location.hash === '#/tune/T08'); eq('다음 문제', true, true);
        await page.click('button.mode'); await page.waitForFunction(() => location.hash === '#/' && !document.body.classList.contains('golden')); eq('이클립스로 나가기', true, true);
      } else {
        await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(300); await shot('t-phone'); eq('휴대폰 가로 넘침 없음', await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.querySelector('#top').scrollWidth - document.querySelector('#top').clientWidth]), [true, 0]);
        await page.click('.mtabs >> text=코드'); await page.waitForTimeout(200); await shot('t-phone-code'); await submit(); await shot('t-phone-result');
        await page.evaluate(() => { location.hash = '#/tune'; }); await page.waitForSelector('.guide'); await shot('t-phone-list'); await page.setViewportSize({ width: 360, height: 780 }); eq('360px 목록 위쪽 줄', await page.evaluate(() => document.querySelector('#top').scrollWidth - document.querySelector('#top').clientWidth), 0); await open('T05'); await page.waitForTimeout(200); eq('360px 문제 위쪽 줄', await page.evaluate(() => document.querySelector('#top').scrollWidth - document.querySelector('#top').clientWidth), 0); await shot('t-phone-360');
        await page.setViewportSize({ width: 1366, height: 850 }); await page.evaluate(() => { location.hash = '#/p/S13'; }); await page.waitForSelector('.left .grid >> nth=-1'); await page.evaluate(async () => { document.querySelector('.CodeMirror').CodeMirror.setValue((await localApi('answer?id=S13')).code); }); await page.click('text=제출 후 채점하기'); await page.waitForSelector('.result .sum.p'); eq('기존 SQL 문제 채점', await page.innerText('.result .sum'), '100점 (6/6 통과)');
      }
    }
    await page.evaluate(() => localStorage.clear());
  } catch (e) { log.push('STOP ' + e.message.slice(0, 500)); await shot('t-stop'); }
  return log.join('\n');
}
