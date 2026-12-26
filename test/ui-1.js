async (page) => {
  const log = [];
  const U = 'http://127.0.0.1:8399/index.html';
  page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
  page.on('crash', () => log.push('TAB CRASH'));
  page.setDefaultTimeout(45000);
  const set = c => page.evaluate(c => document.querySelector('.CodeMirror').CodeMirror.setValue(c), c);
  const code = id => page.evaluate(async id => (await localApi('answer?id=' + id)).code, id);
  const open = async (id, word) => {
    await page.goto(U + '#/p/' + id);
    await page.waitForFunction(w => document.querySelector('.left h1')?.textContent.includes(w), word);
  };
  const sub = async (name, src, btn = '제출 후 채점하기') => {
    await set(src);
    const t = Date.now();
    await page.click('.bar >> text=' + btn);
    await page.waitForSelector('.result .sum, .result > .f');
    log.push(name + ' ' + (Date.now() - t) + 'ms: ' + (await page.innerText('.result')).replace(/\s+/g, ' ').slice(0, 160));
  };
  const W = b => 'import java.util.*;\nclass Solution {\n' + b + '\n}\n';
  try {
    await open('P2_06', '프로세스');
    await sub('반환 타입', W('public long solution(int[] p,int l){return 1;}'), '코드 실행');
    await sub('클래스 이름', 'class Main2{}', '코드 실행');
    await open('P3_05', '타겟');
    await sub('static 변수', W('static int c=0;public int solution(int[] n,int t){d(n,0,0,t);return c;}void d(int[] n,int i,int s,int t){if(i==n.length){if(s==t)c++;return;}d(n,i+1,s+n[i],t);d(n,i+1,s-n[i],t);}'));
    await open('P2_02', '전화');
    await sub('이중 for', W('public boolean solution(String[] p){for(int i=0;i<p.length;i++)for(int j=0;j<p.length;j++)if(i!=j&&p[j].startsWith(p[i]))return false;return true;}'));
    await page.goto(U + '#/exam');
    await page.click('.card:has-text("모의고사 A") >> button');
    await page.click('dialog .foot >> text=시작');
    await page.waitForSelector('#clock');
    await page.waitForSelector('.CodeMirror');
    await set(await code('P3_10'));
    await page.click('.bar >> text=제출하기');
    await page.waitForSelector('text=제출했습니다.');
    await page.click('.tabs >> text=2번');
    await page.waitForFunction(() => document.querySelector('.left h1').textContent.includes('최단'));
    await set(await code('P3_06'));
    await page.waitForTimeout(1000);
    await page.evaluate(() => { const e = JSON.parse(localStorage['cote.exam']); e.start -= 90 * 60000 - 1500; localStorage['cote.exam'] = JSON.stringify(e); });
    await page.waitForSelector('.score');
    log.push('시험: ' + (await page.innerText('.page')).replace(/\s+/g, ' ').slice(0, 200));
    const dump = await page.evaluate(() => engine.dump());
    log.push('가져오기 ' + JSON.stringify(await page.evaluate(d => { const same = engine.restore(d); localStorage.clear(); return [same, engine.restore(d), engine.restore(d)]; }, dump)));
    log.push('이상한 파일: ' + await page.evaluate(() => { try { engine.restore('{}'); return '통과?'; } catch (e) { return e.message; } }));
  } catch (e) {
    log.push('STOP ' + e.message.slice(0, 200), await page.innerText('#app').then(t => t.slice(-300)).catch(() => ''));
  }
  return log;
}
