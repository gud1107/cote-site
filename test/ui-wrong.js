async (page) => {
  // 풀이 시간, 오답노트, 틀린 실행 이력 확인. python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], B = 'http://127.0.0.1:8399/cote-site/dist/';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000);
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' }), wait = ms => page.waitForTimeout(ms);
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await wait(500); };
  const S = k => page.evaluate(k => JSON.parse(localStorage.getItem('cote.' + k)), k), clock = () => page.locator('.watch .clock').innerText();
  const code = c => page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), c), answer = id => page.evaluate(async id => (await localApi('answer?id=' + id)).code, id);
  const key = async (k, n) => { await page.focus('.CodeMirror textarea'); await page.keyboard.press(k); await page.waitForFunction(n => (JSON.parse(localStorage.getItem('cote.fails')) || []).length === n, n); await wait(300); };
  const submit = async () => { const n = (await S('records') || []).length; await page.focus('.CodeMirror textarea'); await page.evaluate(() => page.submit()); await page.waitForFunction(n => (JSON.parse(localStorage.getItem('cote.records')) || []).length > n, n); await wait(500); };
  const edit = async (m, s, mode) => { await page.click('.watch .clock'); await page.fill('dialog [aria-label="분"]', String(m)); await page.fill('dialog [aria-label="초"]', String(s)); if (mode) await page.selectOption('dialog select', mode); await page.click('dialog .main'); await wait(200); };
  try {
    for (const n of ['web', 'company']) {
      await page.setViewportSize({ width: 1280, height: 850 });
      await page.goto(B + n + '/index.html'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('tr.grp');
      await go('#/p/P2_06'); await page.waitForSelector('.CodeMirror'); await wait(2300);
      eq(n + ' 자동으로 재기 시작', (await clock()) >= '00:02', true);
      await page.click('.watch button[title="시간 멈추기"]'); const a = await clock(); await wait(1500); eq(n + ' 멈추기', await clock(), a);
      await edit(12, 30); eq(n + ' 멈춘 채 고치기', await clock(), '12:30');
      await page.click('.watch button[title="시간 재기"]'); await wait(1500); await page.reload(); await page.waitForSelector('.watch'); const b = await clock(); eq(n + ' 새로고침 뒤 이어서', b >= '12:31' && b < '12:40', true); await shot('w-solve-' + n);
      const good = await answer('P2_06');
      await code('class Solution { x }'); await key('Control+Enter', 1);
      await code(good.replace('order++', 'order += 2')); await submit();
      eq(n + ' 틀린 이력 종류', (await S('fails')).map(f => [f.kind, f.submit])[0], ['compile', false]); eq(n + ' 이력 2건', (await S('fails')).map(f => f.kind), ['compile', 'fail']);
      eq(n + ' 담았다는 안내', await page.locator('.result >> text=오답노트에 담았습니다').count(), 1);
      await page.click('text=원인 적기'); await page.click('dialog .chip >> text=예외·경계값'); await page.fill('dialog textarea', '널 처리'); await page.click('dialog .fail summary >> nth=0'); await wait(200); await page.click('dialog >> text=지금 코드와 비교'); await wait(200); eq(n + ' 같은 코드 비교', await page.locator('dialog .fail[open] pre >> nth=1').innerText(), '지금 코드와 같습니다.');
      await shot('w-note-' + n);
      await page.click('dialog .fail summary >> nth=1'); await wait(200); await page.locator('dialog .fail >> nth=1').locator('text=이 코드로 되돌리기').click(); await page.locator('dialog').last().locator('.main').click(); await wait(400);
      eq(n + ' 그때 코드로 되돌리기', await page.evaluate(() => document.querySelector('.CodeMirror').CodeMirror.getValue()), 'class Solution { x }');
      await go('#/wrong'); eq(n + ' 오답노트에 있음', [await page.locator('.wrong').count(), await page.locator('.wrong .tag').innerText(), await page.locator('.wrong .memo').innerText()], [1, '예외·경계값', '널 처리']); await shot('w-page-' + n);
      if (n === 'company') { await page.keyboard.press('Control+Alt+s'); await wait(400); const t = await page.locator('dialog pre').first().innerText(); eq('공유: 다시 풀 것', [/오답노트/.test(t), t.includes('- 원인: 예외·경계값'), t.includes('- 상태: 다시 풀 것 (오답 1번)'), /제출 오답: 0점/.test(t), t.includes('널 처리')], [true, true, true, true, true]); await page.keyboard.press('Escape'); await wait(200); }
      await go('#/wrong/log'); eq(n + ' 전체 이력', await page.locator('.fail').count(), 2); await page.click('.fail summary >> nth=0'); await wait(200); await shot('w-log-' + n);
      await go('#/p/P2_06'); await wait(500); await code(good); await submit(); const r = (await S('records')).pop();
      eq(n + ' 통과, 잰 시간 기록', [r.score, r.sec > 750 && r.sec < 800], [100, true]); const c = await clock(); await wait(1300); eq(n + ' 통과하면 멈춤', await clock(), c); await shot('w-pass-' + n);
      await edit(10, 5); eq(n + ' 통과 뒤 고치면 기록도', (await S('records')).pop().sec, 605);
      await go('#/wrong'); eq(n + ' 고친 것으로', await page.locator('.chip >> text=고친 것').innerText(), '고친 것 1');
      await go('#/records'); await page.click('td .mini >> nth=0'); await page.fill('dialog [aria-label="초"]', '99'); await page.click('dialog .main'); eq(n + ' 99초는 막음', await page.locator('dialog').count(), 1); await page.fill('dialog [aria-label="초"]', '20'); await page.keyboard.press('Enter'); await wait(300); eq(n + ' 기록에서 고치기', (await S('records')).pop().sec, 620); await shot('w-rec-' + n);
      await go('#/p/P2_06'); eq(n + ' 다시 열면 0부터', (await clock()) < '00:03', true); await edit(0, 0, 'hand'); await go('#/'); await go('#/p/S13'); await wait(1500); eq(n + ' 수동은 저절로 안 잼', await clock(), '00:00');
      await code('select * from no_such'); await key('Control+Enter', 3); eq(n + ' SQL 에러 이력', (await S('fails')).pop().kind, 'compile');
      await page.click('.watch button[title="시간 재기"]'); await wait(1500); eq(n + ' 수동 시작', (await clock()) >= '00:01', true);
      const d = await page.evaluate(() => engine.dump()); await page.evaluate(() => localStorage.clear()); const back = await page.evaluate(d => engine.restore(d), d); eq(n + ' 내보내고 가져오기', [back.fails, (await S('memo')).P2_06, (await S('wrong')).P2_06.causes], [3, '널 처리', ['예외·경계값']]);
      if (n === 'company') { await go('#/p/P2_06'); await page.keyboard.press('F8'); const p = await clock(); await wait(1300); eq('F8로 멈춤', await clock(), p); await page.keyboard.press('Control+Alt+w'); await wait(300); eq('단축키로 오답노트', await page.locator('dialog h3').innerText(), '오답노트 · P2_06 ' + await page.evaluate(() => byId.P2_06.title)); await page.keyboard.press('Escape'); }
      // 시험 중 결과는 숨긴다
      await go('#/'); await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('cote.fails')); l.push({ ...l[0], t: '2099-01-01 00:00:00', exam: 'E1' }); localStorage.setItem('cote.fails', JSON.stringify(l)); });
      eq(n + ' 모의고사 중 숨김', await page.evaluate(() => { const g = exam.get; exam.get = () => ({ id: 'E1', kind: 'mock' }); const a = failsOf().length; exam.get = g; return [a, failsOf().length]; }), [3, 4]);
      await page.setViewportSize({ width: 390, height: 800 }); await go('#/wrong/log'); await shot('w-m1-' + n); await go('#/p/P2_06'); await shot('w-m2-' + n); if (n === 'web') eq('휴대폰 메뉴 한 줄', await page.evaluate(() => { const t = document.querySelector('#top'); return [t.scrollWidth <= innerWidth, document.querySelector('#top nav').offsetHeight < 45]; }), [true, true]);
      eq(n + ' 휴대폰 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await page.evaluate(() => localStorage.clear()); await page.setViewportSize({ width: 1280, height: 850 });
  } catch (e) { log.push('STOP ' + e.message); await shot('w-stop'); }
  return log.join('\n');
}
