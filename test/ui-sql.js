async (page) => {
  // SQL 문제와 골든 화면 확인. python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], C = 'http://127.0.0.1:8399/cote-site/dist/company/index.html', W = 'http://127.0.0.1:8399/cote-site/dist/web/index.html';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(30000);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ') + n + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' → ' + JSON.stringify(a)));
  const set = c => page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), c);
  const cur = (l, c) => page.evaluate(([l, c]) => { const m = document.querySelector('.CodeMirror').CodeMirror; m.focus(); m.setCursor(l, c); }, [l, c]);
  const code = id => page.evaluate(async id => (await localApi('answer?id=' + id)).code, id);
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  const key = k => page.keyboard.press(k), shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  const res = () => page.innerText('.result'), settled = () => page.waitForFunction(() => !/…$/.test(document.querySelector('#stat .msg')?.textContent || '') && !document.querySelector('.result .hint-text'));
  try {
    await page.goto(C); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('.node');
    eq('처음은 이클립스', await page.evaluate(() => document.body.classList.contains('golden')), false);
    await page.click('button.mode'); await page.waitForSelector('.golden'); await shot('g-list');
    eq('골든 메뉴', await page.locator('.menubar button').allInnerTexts(), ['File', 'Edit', 'Script', 'Results', 'View', 'Tools', 'Help']);
    eq('SQL 30문제', await page.locator('table.list tr.row').count(), 30);
    await page.click('.node:has-text("S13")'); await page.waitForSelector('.CodeMirror'); await page.waitForSelector('.left .grid >> nth=-1');
    await set("SELECT * FROM TX;\n\nSELECT DEPT_ID, COUNT(*) CNT\n  FROM TX\n GROUP BY DEPT_ID\n ORDER BY 1;"); await key('F5'); await settled(); await page.waitForSelector('.result .grid');
    eq('전체 실행 상태줄', [await page.innerText('#stat .msg'), await page.innerText('#stat .sel')], ['Done, ran 2 of 2 statements.', 'Selected 3 records']);
    eq('표 2개', await page.locator('.result .gridbox').count(), 2);
    await cur(0, 3); await key('F9'); await page.waitForFunction(() => document.querySelector('#stat .sel').textContent === 'Selected 10 records');
    eq('현재 문장', await page.innerText('#stat .msg'), 'Done, ran 1 of 1 statement.'); await shot('g-run');
    await page.click('.result td:has-text("50000")', { button: 'right' }); await shot('g-context'); await page.click('.menu >> text=Copy Titles Only');
    eq('컬럼명 복사', await clip(), 'TX_ID\tDEPT_ID\tTX_DATE\tAMOUNT\tSTATUS');
    await page.click('.result td:has-text("50000")', { button: 'right' }); await page.click('.menu >> text=Copy Row'); eq('줄 복사', await clip(), '102\tD111\t2026-01-01\t50000\t승인');
    await page.click('.result th:has-text("AMOUNT")'); await page.click('.result th:has-text("AMOUNT")'); eq('제목 눌러 정렬', await page.innerText('.result tbody tr:first-child td:nth-child(5)'), '200000');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-cmd=csv]')]); eq('CSV', dl.suggestedFilename(), 'S13.csv');
    await cur(0, 15); await key('F4'); await page.waitForSelector('.result td:has-text("NOT NULL")'); eq('DESC', await page.innerText('.result tbody tr:nth-child(3)'), '3\tTX_DATE\tNOT NULL\tDATE\t거래 일시 (시각까지 들어 있음)');
    await set('SELECT DEPT_ID,\n       MAX(AMOUNT),\n       STATUS\n  FROM TX\n GROUP BY DEPT_ID'); await key('F9'); await page.waitForSelector('.errgut'); await shot('g-error');
    log.push('에러: ' + (await res()).replace(/\s+/g, ' ')); eq('에러 줄', await page.locator('.CodeMirror-gutter-wrapper.errgut').innerText(), '3');
    await set("SELECT DEPT_ID, COUNT(*) AS CNT, SUM(AMOUNT) AS TOTAL FROM TX WHERE STATUS='승인' AND TX_DATE BETWEEN TO_DATE('2026-01-01','YYYY-MM-DD') AND TO_DATE('2026-01-31','YYYY-MM-DD') GROUP BY DEPT_ID ORDER BY TOTAL DESC, DEPT_ID"); await key('F5'); await page.waitForSelector('.result .sum.w'); log.push('다름: ' + await page.innerText('.result .sum'));
    await key('Control+F9'); await page.waitForSelector('.result ol'); await page.click('.result li button >> nth=0'); await shot('g-wrong'); log.push('오답 제출: ' + await page.innerText('.result .sum'));
    await key('Control+h'); await page.waitForSelector('dialog'); await page.fill('dialog input >> nth=0', 'between'); await page.fill('dialog input >> nth=1', 'XX'); await page.click('text=모두 바꾸기'); eq('모두 바꾸기', await page.innerText('dialog p'), '1곳을 바꿨습니다.'); await key('Escape');
    await set(await code('S13')); await page.click('[data-cmd=grade]'); await page.waitForSelector('.result .sum.p'); log.push('정답 제출: ' + await page.innerText('.result .sum')); await shot('g-pass');
    eq('통과 표시', await page.locator('.node.done').count(), 1);
    // 시간 초과 뒤 복구
    await set('SELECT COUNT(*) FROM TX A, TX B, TX C, TX D, TX E, TX F, TX G, TX H, TX I'); await key('F5'); await page.waitForSelector('text=안에 끝나지 않아'); await set('SELECT 1 A FROM DUAL'); await key('F5'); await page.waitForSelector('.result .grid'); eq('시간 초과 뒤 다시 실행', await page.innerText('#stat .sel'), 'Selected 1 record');
    // 전체 정답
    const all = await page.evaluate(async () => { const r = []; for (const p of problems.filter(p => p.lang === 'sql')) { const s = await localApi('submit', { id: p.id, code: (await localApi('answer?id=' + p.id)).code }); if (s.score !== 100) r.push(p.id + JSON.stringify(s).slice(0, 200)); } return r; });
    eq('SQL 정답 30개 만점', all, []);
    // 모드 오가기
    await page.click('button.mode'); await page.waitForFunction(() => !document.body.classList.contains('golden')); eq('자바 50문제', await page.locator('table.list tr.row').count(), 50);
    await page.click('.node:has-text("P2_06.java")'); await page.waitForSelector('.CodeMirror'); eq('자바 탭', await page.locator('.tab .name').allInnerTexts(), ['문제 목록', 'P2_06.java']);
    await page.evaluate(() => { location.hash = '#/p/S28'; }); await page.waitForSelector('.golden .CodeMirror'); await page.waitForTimeout(400); await set(await code('S28')); await key('F5'); await page.waitForSelector('.result .sum.p'); await shot('g-tree');
    await page.reload(); await page.waitForSelector('.golden .CodeMirror'); eq('새로고침 뒤 골든 유지', await page.innerText('.tab.on .name'), 'S28.sql');
    // SQL + 자바 시험
    await page.click('.node:has-text("시험")'); await page.waitForSelector('.card'); await page.click('.card:has-text("Java + SQL") >> button'); await page.click('dialog .foot >> text=시작'); await page.waitForSelector('#clock'); await page.waitForSelector('.CodeMirror');
    eq('시험 첫 문제는 자바 화면', await page.evaluate(() => document.body.classList.contains('golden')), false);
    await page.click('.tab >> nth=2'); await page.waitForSelector('.golden .CodeMirror'); await page.waitForTimeout(300); const id = (await page.innerText('.tab.on')).slice(0, 3); await set(await code(id)); await page.click('[data-cmd=grade]'); await page.waitForSelector('text=제출했습니다.'); await shot('g-exam');
    await page.click('text=시험 종료'); await page.click('dialog .foot >> text=끝내기'); await page.waitForSelector('.score'); log.push('시험: ' + (await page.innerText('.page')).replace(/\s+/g, ' ').slice(0, 160));
    // 웹판
    await page.goto(W); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('table.list'); await shot('w-java');
    await page.click('.langs >> text=SQL'); await page.waitForFunction(() => document.querySelectorAll('table.list tr.row').length === 30); await shot('w-sql-list');
    await page.click('table.list >> text=은행과 맞지 않는'); await page.waitForSelector('.CodeMirror'); await set(await code('S26')); await page.click('text=코드 실행'); await page.waitForSelector('.result .sum.p'); await shot('w-sql');
    await page.click('text=제출 후 채점하기'); await page.waitForSelector('.result ol'); log.push('웹 제출: ' + (await res()).replace(/\s+/g, ' ').slice(0, 200));
    await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(300); await shot('w-sql-phone-result'); await page.click('.mtabs >> text=문제'); await shot('w-sql-phone'); await page.click('.mtabs >> text=코드'); await page.waitForTimeout(200); await shot('w-sql-phone-code');
    eq('휴대폰 가로 넘침', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } catch (e) { log.push('STOP ' + e.message.slice(0, 400)); await shot('g-stop'); }
  return log;
}
