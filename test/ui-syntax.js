async (page) => {
  // 자바 문법 연습 화면 확인(웹판·회사용). python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], B = 'http://127.0.0.1:8399/cote-site/dist/';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(30000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  const set = c => page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), c);
  const get = () => page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue());
  const of = (id, k) => page.evaluate(([id, k]) => window.eval('Syntax').byId[id][k], [id, k]);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('cote.syntax') || '{}'));
  const open = async id => { await page.evaluate(id => { location.hash = '#/syntax/' + id; }, id); await page.waitForFunction(id => window.eval('page')?.id === id && document.querySelector('.CodeMirror'), id); };
  const run = async () => { await page.evaluate(() => { window.eval('page').run(); }); await page.waitForFunction(() => !window.eval('page').busy()); return page.innerText('.result .sum'); };
  const wide = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.querySelector('#top').scrollWidth - document.querySelector('#top').clientWidth + document.querySelector('#app').scrollWidth - document.querySelector('#app').clientWidth]);
  try {
    for (const n of ['web', 'company']) {
      await page.setViewportSize({ width: 1366, height: 850 });
      await page.goto(B + n + '/index.html'); await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(B + n + '/index.html'); await page.waitForSelector('table.list');
      await page.click('.lead a[href="#/syntax"]'); await page.waitForSelector('table.syn'); eq(n + ' 목록', await page.locator('table.syn tr.row').count(), 10); await shot('y-list-' + n);
      await page.click('table.syn >> text=배열을 처음부터 끝까지'); await page.waitForSelector('.CodeMirror'); eq(n + ' 예시 보임', await page.locator('.left pre.sql').count(), 1); await shot('y-see-' + n);
      eq(n + ' 빈칸 그대로', await run(), '입출력 예 3개 중 1개 통과'); await shot('y-fail-' + n);
      await set((await of('J01', 'code')).replace('i++)', 'i++')); eq(n + ' 컴파일 에러', (await run()).startsWith('컴파일 에러'), true); await shot('y-err-' + n);
      await set((await of('J01', 'starter')).replace('int sum = 0;', 'int sum = 0; for (int n : arr) sum += n;')); eq(n + ' 다른 문법', (await run()).startsWith('결과는 맞지만'), true);
      await set(await of('J01', 'code')); eq(n + ' 보고 통과', await run(), '통과!'); eq(n + ' 보고 통과 저장', [!!(await saved()).J01.see, !!(await saved()).J01.blind], [true, false]); await shot('y-pass-' + n);
      await page.click('.result button:has-text("다음")'); await page.waitForFunction(() => window.eval('page')?.id === 'J02'); eq(n + ' 다음 문법', await page.innerText('.left h1'), '값만 하나씩 꺼내기');
      // 직접 쳐서 저장되고, 방법을 바꿔도 남는가
      await page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.focus()); await page.keyboard.type('int zz = 1;'); await page.click('.left button:has-text("안 보고 치기")'); await page.waitForSelector('.left:has-text("예시는 가려져")');
      eq(n + ' 안 보고: 예시 없음, 빈칸부터', [await page.locator('.left pre.sql').count(), (await get()) === await of('J02', 'starter')], [0, true]); await shot('y-blind-' + n);
      await set(await of('J02', 'code')); eq(n + ' 안 보고 통과', await run(), '통과!'); eq(n + ' 안 보고 저장', !!(await saved()).J02.blind, true);
      await open('J03'); await page.evaluate(() => window.eval('page').hint()); await page.waitForSelector('dialog pre'); await page.click('dialog button:has-text("닫기")'); await set(await of('J03', 'code')); await run(); eq(n + ' 힌트를 보면 보고 통과', [!!(await saved()).J03.see, !!(await saved()).J03.blind], [true, false]);
      await page.click('.result button:has-text("다시 치기")'); await set(await of('J03', 'code')); await run(); eq(n + ' 다시 치면 안 보고 통과', !!(await saved()).J03.blind, true);
      await open('J01'); await open('J03'); eq(n + ' 통과 뒤 다시 열면 빈칸부터', (await get()) === await of('J03', 'starter'), true);
      for (const id of ['J04', 'J05', 'J06', 'J07', 'J08', 'J09', 'J10']) { await open(id); await set(await of(id, 'code')); const s = await run(); if (s !== '통과!') eq(`${n} ${id}`, s, '통과!'); }
      eq(n + ' 문제로 가기', await page.locator('.result button:has-text("모의고사")').count(), 1);
      await page.click('.result button:has-text("모의고사")'); await page.waitForFunction(() => location.hash === '#/p/P3_03' && window.eval('page')?.id === 'P3_03');
      await page.evaluate(() => { location.hash = '#/syntax'; }); await page.waitForSelector('table.syn'); eq(n + ' 안 보고 목록은 가림', [await page.locator('table.syn code').count(), await page.locator('table.syn td.ok').count()], [0, 9]); await shot('y-list2-' + n);
      // 기록 옮기기: 회사에서 안 보고 통과한 것이 집의 보고 통과와 합쳐진다
      eq(n + ' 기록 합치기', await page.evaluate(async () => { const t = await engine.pack(); localStorage.setItem('cote.syntax', JSON.stringify({ J01: { blind: { t: 'x' } }, J02: { see: { t: 'y' } } })); engine.restore(await engine.unpack(t)); const s = JSON.parse(localStorage.getItem('cote.syntax')); return [s.J01.blind.t, !!s.J01.see, s.J02.see.t, !!s.J02.blind, Object.keys(s).length]; }), ['x', true, 'y', true, 10]);
      eq(n + ' 틀린 기록은 버린다', await page.evaluate(() => { const b = localStorage.getItem('cote.syntax'); engine.restore(JSON.stringify({ app: 'cote', records: [], labs: { syntax: { J99: { see: { t: 'a' } }, J04: 3, J05: { code: { see: 5 } } } } })); return Object.keys(JSON.parse(localStorage.getItem('cote.syntax'))).length === Object.keys(JSON.parse(b)).length; }), true);
      if (n === 'company') {
        await open('J05'); await page.evaluate(() => { const c = document.querySelector('.CodeMirror').CodeMirror; c.setValue(window.eval('Syntax').byId.J05.code); c.focus(); }); await page.keyboard.press('Control+F11'); await page.waitForSelector('.result .sum.p'); eq('이클립스 Ctrl+F11', [await page.innerText('.conline').then(t => t.includes('J05')), await page.locator('.node.on').innerText().then(t => t.includes('J05'))], [true, true]); await shot('y-ide');
        await page.click('.menubar >> text=Navigate'); await page.click('.menu >> text=Next'); await page.waitForFunction(() => location.hash === '#/syntax/J06'); eq('다음(메뉴)', true, true);
      } else {
        for (const w of [390, 360]) { await page.setViewportSize({ width: w, height: 780 }); await page.evaluate(() => { location.hash = '#/syntax'; }); await page.waitForSelector('table.syn'); await page.evaluate(() => { localStorage.setItem('cote.syntax.mode', '"see"'); window.eval('route()'); }); await page.waitForSelector('table.syn code'); eq(w + ' 목록 가로 넘침', await wide(), [0, 0]); await shot('y-phone-list-' + w); await open('J08'); await page.waitForTimeout(200); eq(w + ' 문제 가로 넘침', await wide(), [0, 0]); await shot('y-phone-' + w); }
        await page.click('.mtabs >> text=코드'); await page.waitForTimeout(200); await shot('y-phone-code'); await set(await of('J08', 'code')); eq('휴대폰 통과', await run(), '통과!'); eq('흰 버튼 글자가 보임', await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.result .filters button:not(.main)')); return c.color !== c.backgroundColor && c.color === 'rgb(28, 35, 48)'; }), true); await shot('y-phone-result');
      }
    }
    await page.evaluate(() => localStorage.clear());
  } catch (e) { log.push('STOP ' + e.message.slice(0, 500)); await shot('y-stop'); }
  return log.join('\n');
}
