async (page) => {
  // 왼쪽 탐색기 여닫기와 옵시디언 공유(회사용). python -m http.server 8399 --bind 127.0.0.1 --directory C:/project/옵시디언관리대상
  const log = [], U = 'http://127.0.0.1:8399/cote-site/dist/company/index.html';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.setDefaultTimeout(20000);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const eq = (n, a, b) => log.push((JSON.stringify(a) === JSON.stringify(b) ? 'OK   ' : 'FAIL ' + JSON.stringify(a) + ' ') + n);
  const has = (n, s, ...x) => { const no = x.filter(t => !s.includes(t)); log.push((no.length ? 'FAIL 없음 ' + JSON.stringify(no) + ' ' : 'OK   ') + n); };
  const vis = s => page.locator(s).isVisible(), key = k => page.keyboard.press(k), shot = n => page.screenshot({ path: '.playwright-mcp/' + n + '.png' });
  const wide = s => page.evaluate(s => Math.round(document.querySelector(s).getBoundingClientRect().width), s), text = () => page.innerText('dialog pre');
  const code = id => page.evaluate(async id => (await localApi('answer?id=' + id)).code, id);
  const solve = async (id, sql) => { await page.evaluate(id => { location.hash = '#/p/' + id; }, id); await page.waitForFunction(id => document.querySelector('.tab.on .name')?.textContent.includes(id) && document.querySelector('.CodeMirror'), id); await page.waitForTimeout(200); await page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), await code(id)); await key(sql ? 'Control+F9' : 'Control+Shift+F11'); await page.waitForSelector('.result .sum.p'); };
  try {
    await page.setViewportSize({ width: 1280, height: 850 }); await page.goto(U); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('.node');
    eq('처음엔 공유할 것 없음', await page.isDisabled('[data-cmd=share]'), true);
    const w = await wide('#center'); await key('Control+b'); eq('Ctrl+B로 닫기', [await vis('.nodes'), await vis('.untree'), await wide('#center') > w + 200], [false, true, true]); await shot('s-shut');
    await page.reload(); await page.waitForSelector('.untree'); eq('새로고침 뒤에도 닫힘', await vis('.nodes'), false);
    await page.click('.untree'); eq('눌러서 열기', [await vis('.nodes'), await vis('.untree'), await wide('#center')], [true, false, w]);
    await page.click('#tree .fold'); eq('×로 닫기', await vis('.nodes'), false); await key('Control+b'); eq('Ctrl+B로 열기', await vis('.nodes'), true);
    await solve('P2_06');
    await key('Control+b'); await key('F2'); eq('양쪽 다 닫기', [await vis('.nodes'), await vis('.left'), await wide('.right-pane') > 1180], [false, false, true]); await shot('s-both'); await key('Control+b'); await key('F2');
    await key('Control+m'); eq('크게 보기에서 숨김', [await vis('#tree'), await vis('.untree')], [false, false]); await key('Control+m');
    await key('Control+Alt+s'); await page.waitForSelector('dialog'); await page.fill('dialog textarea', '우선순위 큐로도 풀어 보기');
    await page.waitForFunction(() => document.querySelector('dialog pre').textContent.includes('우선순위 큐로도')); const t = await text(); await shot('s-share');
    has('노트 내용', t, 'problem: P2_06', 'score: 100', 'how: 혼자', '# P2_06 프로세스', '**100점** (12/12 통과) · 혼자', '## 메모', '```java', 'ArrayDeque', '> [!note]- 문제 보기', '예 1: `[2,1,3,2], 2` → `1`', '코테 P2_06 프로세스 // 통과 (혼자)'); log.push(t);
    await page.uncheck('dialog input[type=checkbox]'); await page.waitForFunction(() => !document.querySelector('dialog pre').textContent.includes('[!note]')); eq('문제 설명 빼기', (await text()).includes('문제 보기'), false); await page.check('dialog input[type=checkbox]');
    await page.waitForFunction(() => document.querySelector('dialog pre').textContent.includes('[!note]'));
    await page.click('dialog >> text="복사"'); await page.waitForSelector('text=복사했습니다'); eq('복사', (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === await page.evaluate(() => document.querySelector('dialog pre').textContent), true);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=.md 파일로 저장')]); eq('파일 이름', /^\d{4}-\d\d-\d\d P2_06 프로세스\.md$/.test(dl.suggestedFilename()), true); await dl.delete().catch(() => {});
    await page.evaluate(() => { window.sent = []; HTMLAnchorElement.prototype.click = function () { sent.push(this.href); }; });
    await page.click('text=옵시디언으로 보내기'); await page.waitForSelector('text=여는 중'); const u = (await page.evaluate(() => sent))[0];
    has('보내는 주소', decodeURIComponent(u), 'obsidian://new?file=20. 코딩테스트/풀이 기록/', ' P2_06 프로세스&clipboard=true'); eq('2048자 안', u.length < 2048, true); log.push('길이 ' + u.length);
    await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(); }); await page.click('dialog >> text="복사"'); await page.waitForTimeout(200); log.push('옛 방법 복사: ' + await page.innerText('dialog [role=status]'));
    await key('Escape');
    await solve('S13', true); await page.click('[data-cmd=share]'); await page.waitForSelector('dialog'); eq('메모는 문제마다', await page.inputValue('dialog textarea'), '');
    has('SQL 노트', await text(), '```sql', 'problem: S13', '출력 컬럼: DEPT_ID, CNT, TOTAL', '- TX(');
    await page.selectOption('dialog select', 'day'); await page.waitForFunction(() => document.querySelector('dialog pre').textContent.includes('코테 풀이')); const a = await text(); has('오늘 전체', a, 'solved: 2', '## P2_06 프로세스', '우선순위 큐로도', '## S13', '  - SQL', '  - 자바'); eq('전체에서는 메모 칸 없음', await vis('dialog textarea'), false); await shot('s-day'); await key('Escape');
    await page.evaluate(() => { location.hash = '#/'; }); await page.waitForSelector('tr.grp'); await key('Control+Alt+s'); await page.waitForSelector('dialog'); eq('목록에서는 오늘 전체만', await page.locator('dialog option').count(), 1); await key('Escape');
    await page.evaluate(() => { location.hash = '#/exam'; }); await page.waitForSelector('.card'); await page.click('.card:has-text("모의고사 A") >> button'); await page.click('dialog .foot >> text=시작'); await page.waitForSelector('#clock'); eq('시험 중에는 막힘', await page.isDisabled('[data-cmd=share]'), true);
    await page.evaluate(() => localStorage.clear());
  } catch (e) { log.push('STOP ' + e.message); await shot('s-stop'); }
  return log.join('\n');
}
