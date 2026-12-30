async (page) => {
  // 실습 메뉴, 장애 대응, ERP 조회 화면 확인(웹판·회사용). python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], B = 'http://127.0.0.1:8399/cote-site/dist/';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  const go = async (hash, wait) => { await page.evaluate(x => { location.hash = x; }, hash); await page.waitForSelector(wait); };
  const wide = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.querySelector('#top').scrollWidth - document.querySelector('#top').clientWidth]);
  const askQ = async q => { await page.fill('.askline input', q); await page.click('.askline button'); await page.waitForFunction(() => !/찾는 중|조회하는 중/.test(document.querySelector('.page').innerText)); };
  try {
    for (const n of ['web', 'company']) {
      await page.setViewportSize({ width: 1366, height: 850 });
      await page.goto(B + n + '/index.html'); await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(B + n + '/index.html'); await page.waitForSelector('table.list');
      if (n === 'web') { await page.click('nav a[href="#/lab"]'); await page.waitForSelector('.cards'); eq('실습 카드', await page.locator('.card').count(), 4); await shot('l-lab'); await page.click('.card:has-text("장애 대응") button'); }
      else await page.click('.node:has-text("장애 대응")');
      await page.waitForSelector('text=하는 법'); eq(n + ' 장애 목록', await page.locator('table.list tr.row').count(), 5); await shot('l-inc-list-' + n);
      // 장애 하나를 끝까지
      const ids = await page.evaluate(() => window.eval('Incident').list.map(p => p.id));
      await go('#/incident/' + ids[0], '.left.inc'); await shot('l-inc-start-' + n);
      eq(n + ' 처음엔 고를 수 없음', await page.locator('.causes button:not(:disabled)').count(), 0);
      for (let i = 0; i < 3; i++) { await page.locator('.files button').nth(i).click(); await page.waitForTimeout(100); }
      await page.waitForSelector('.viewer .CodeMirror, .viewer .gridbox'); await shot('l-inc-log-' + n);
      const wrong = await page.evaluate(id => window.eval('Incident').byId[id].steps[0].options.findIndex(o => !o[1]), ids[0]);
      const t0 = await page.innerText('.inc .meta b'); await page.locator('.causes button').nth(wrong).click(); eq(n + ' 틀리면 시간이 감', [t0 !== await page.innerText('.inc .meta b'), await page.locator('.told.nope').count()], [true, 1]);
      for (const id of ids) {
        await go('#/incident/' + id, '.left.inc h1'); await page.waitForFunction(id => document.querySelector('.inc h1').textContent === window.eval('Incident').byId[id].title, id);
        const p = await page.evaluate(id => { const p = window.eval('Incident').byId[id]; return { files: p.files.length, right: p.steps.map(s => s.options.findIndex(o => o[1])) }; }, id);
        for (let i = 0; i < p.files; i++) { await page.locator('.files button').nth(i).click(); if (!await page.locator('.viewer .CodeMirror, .viewer .gridbox').count()) log.push(`FAIL ${id} 자료 ${i} 안 보임`); }
        for (let s = 0; s < p.right.length; s++) await page.locator('.causes').nth(s).locator('button').nth(p.right[s]).click();
        if (!await page.locator('.inc .lesson').count()) log.push(`FAIL ${n} ${id} 해설 없음`);
      }
      await page.evaluate(() => { document.querySelector('.left').scrollTop = 99999; }); await shot('l-inc-end-' + n);
      await go('#/incident/' + ids[1], '.lesson'); await page.locator('.files button').first().click(); if (await page.locator('.grep').count()) { await page.fill('.grep input', 'zzz없음'); eq(n + ' 로그 거르기', /^0\//.test(await page.innerText('.grep span')), true); }
      await go('#/incident', 'text=하는 법'); eq(n + ' 모두 해결', (await page.innerText('.lead')).includes('5개 해결'), true);
      if (n === 'company') eq('이클립스 모양', await page.evaluate(() => document.body.classList.contains('golden')), false);
      // ERP 질문
      await go('#/erp', '.askline'); if (n === 'company') eq('골든 모양', await page.evaluate(() => document.body.classList.contains('golden')), true);
      await askQ('총 미지급금은 얼마야?'); eq(n + ' 숫자 하나', /^\d[\d,]+$/.test(await page.innerText('.bignum b')), true); await shot('l-erp-one-' + n);
      await askQ('3분기 미지급금 거래처별로'); eq(n + ' 표', await page.locator('.page table.grid').first().locator('tbody tr').count() > 3, true); await shot('l-erp-rows-' + n);
      await askQ('미지급금이 뭐야?'); eq(n + ' 뜻', (await page.innerText('.box')).includes('아직 주지 않은 돈'), true);
      await askQ('작년 대비 올해 매출 증감액'); eq(n + ' 못 하는 질문', [(await page.innerText('.warnbox')).includes('답하지 않았습니다'), await page.locator('.sqlbox').count()], [true, 0]);
      // 등록하면 바로 다시 계산
      await askQ('외상값이 제일 많은 거래처는?'); eq(n + ' 모르는 말', (await page.innerText('.warnbox')).includes('외상값'), true); await shot('l-erp-unknown-' + n);
      await page.click("text='외상값' 사전에 등록"); await page.waitForSelector('dialog[open]'); await page.fill('dialog [aria-label="원래 말"]', '없는말'); await page.click('dialog button.main'); await page.waitForFunction(() => document.querySelector('dialog .no').textContent); eq(n + ' 없는 말은 거절', (await page.innerText('dialog .no')).includes('찾지 못했습니다'), true);
      await page.fill('dialog [aria-label="원래 말"]', '미지급금'); await shot('l-erp-entry-' + n); await page.click('dialog button.main'); await page.waitForSelector('dialog', { state: 'detached' }); await page.waitForSelector('text=외상값 → 미지급금'); eq(n + ' 등록 후 경고 없음', await page.locator('.warnbox').count(), 0);
      await page.evaluate(() => document.querySelector('.sqlbox .CodeMirror').CodeMirror.setValue('DELETE FROM SLIP')); await page.click('text=고친 SQL 실행'); await page.waitForSelector('.warnbox'); eq(n + ' 조회만', (await page.innerText('.warnbox')).includes('SELECT'), true);
      await page.evaluate(() => document.querySelector('.sqlbox .CodeMirror').CodeMirror.setValue("SELECT COUNT(*) AS 건수 FROM SLIP")); await page.click('text=이 질문을 평가에 추가'); await page.click('dialog button.main'); await page.waitForSelector('text=내가 추가 1'); eq(n + ' 평가에 추가', true, true);
      // 사전 화면
      await go('#/erp/dict', 'table.dict'); await shot('l-erp-dict-' + n); await page.click('text=새로 등록');
      await page.click('dialog .chip:has-text("조건")'); await page.fill('dialog [aria-label="말"]', '법카'); await page.selectOption('dialog select', 'SLIP'); await page.fill('dialog [aria-label="조건"]', "PAY_KIND = '법인카드'"); await page.click('text=데이터에 돌려 보기'); await page.waitForFunction(() => document.querySelector('dialog .no').textContent); eq(n + ' 틀린 컬럼', (await page.innerText('dialog .no')).includes('ORA-'), true);
      await page.fill('dialog [aria-label="조건"]', "PAY_TYPE = '법인카드'"); await page.click('text=데이터에 돌려 보기'); await page.waitForFunction(() => /행이 맞습니다/.test(document.querySelector('dialog').innerText)); await shot('l-erp-filter-' + n); await page.click('dialog button.main'); await page.waitForSelector('dialog', { state: 'detached' });
      eq(n + ' 등록한 말 2개', (await page.innerText('.lead')).includes('등록한 말 2개'), true);
      await page.locator('table.dict tr:has(b:text-is("반려")) >> text=끄기').click(); eq(n + ' 끄기', await page.locator('tr.off').count(), 1); await page.locator('tr.off >> text=켜기').click();
      await page.fill('[type=search]', '외상'); eq(n + ' 찾기', await page.locator('table.dict tr').count(), 1); await page.click('table.dict >> text=수정'); await page.fill('dialog [aria-label="설명"]', '협력사에 줄 돈'); await page.click('dialog button.main'); await page.waitForSelector('text=협력사에 줄 돈'); eq(n + ' 수정', true, true);
      // 정답률: 내가 더한 1문제는 규칙으로는 틀린다
      await go('#/erp/eval', 'text=정답률 재기'); await page.click('text=정답률 재기'); await page.waitForSelector('.facts', { timeout: 60000 });
      eq(n + ' 정답률', await page.locator('.facts b').allInnerTexts(), ['74%', '23', '2', '6']); await shot('l-erp-eval-' + n);
      await page.click('.chip:has-text("외부 AI")'); await page.waitForSelector('.sqltext'); await page.fill('.sqltext', await page.evaluate(() => window.eval('Erp').EVAL.map(e => `-- ${e.id}\n${e.sql};`).join('\n'))); await page.click('text=채점 >> nth=-1'); await page.waitForSelector('.facts', { timeout: 60000 }); eq(n + ' 외부 AI 채점', (await page.locator('.facts b').allInnerTexts()).slice(1), ['30', '0', '1']); await shot('l-erp-paste-' + n);
      eq(n + ' 기록 옮기기', await page.evaluate(() => { const d = engine.dump(); ['incident', 'erp.dict', 'erp.eval', 'erp.runs', 'erp.off'].forEach(k => localStorage.removeItem('cote.' + k)); engine.restore(d); const g = k => JSON.parse(localStorage.getItem('cote.' + k)); return [Object.keys(g('incident')).length, g('erp.dict').items.length, g('erp.eval').length, g('erp.runs').length]; }), [5, 2, 1, 2]);
      if (n === 'web') {
        for (const w of [390, 360]) {
          await page.setViewportSize({ width: w, height: 780 });
          for (const [k, x, s] of [['lab', '#/lab', '.cards'], ['inc', '#/incident/I01', '.left.inc'], ['erp', '#/erp', '.askline'], ['dict', '#/erp/dict', 'table.dict'], ['eval', '#/erp/eval', '.erp']]) { await go(x, s); await page.waitForTimeout(150); const o = await wide(); if (o[0] > 0 || o[1] > 0) log.push(`FAIL ${w} ${k} 넘침 ${o}`); if (w === 390) await shot('l-ph-' + k); }
        }
        await page.setViewportSize({ width: 390, height: 780 }); await go('#/incident/I02', '.left.inc'); await page.locator('.files button').first().click(); await page.waitForTimeout(200); eq('휴대폰은 자료 탭으로 넘어감', await page.locator('.viewer').isVisible(), true); await shot('l-ph-log');
        await go('#/erp/dict', 'table.dict'); await page.click('text=새로 등록'); await shot('l-ph-entry');
      }
    }
    await page.evaluate(() => localStorage.clear());
  } catch (e) { log.push('STOP ' + e.message.slice(0, 700)); await shot('l-stop'); }
  return log.join('\n');
}
