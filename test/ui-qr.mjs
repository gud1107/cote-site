// QR로 보내기 확인: 회사용 파일(인터넷 끊음, file://) 화면을 찍어 QR을 읽고, 웹판(휴대폰 크기)에서 연다.
// 사용: 아무 폴더에서 npm i playwright-core jsqr 한 뒤  node test/ui-qr.mjs <그 폴더>   (설치된 엣지를 새 프로필로 띄운다)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
const dir = path.resolve(process.argv[2]), req = createRequire(path.join(dir, 'x.js')), { chromium } = req('playwright-core'), jsqr = req.resolve('jsqr');
const root = fileURLToPath(new URL('../dist/', import.meta.url)), shots = path.join(dir, 'shots');
fs.mkdirSync(shots, { recursive: true });
let bad = 0;
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log((ok ? 'OK   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b))); };
const server = http.createServer((q, r) => { const f = path.join(root, 'web', q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(b); }); }).listen(0, '127.0.0.1');
await new Promise(r => server.on('listening', r));
const WEB = `http://127.0.0.1:${server.address().port}/`, HOME = 'https://cote-practice-iota.vercel.app/';
const br = await chromium.launch({ channel: 'msedge' });
try {
  const oc = await br.newContext({ viewport: { width: 1366, height: 768 }, offline: true }), pc = await oc.newPage(), errs = [], reqs = [];
  const mc = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }), ph = await mc.newPage();
  const reader = await (await br.newContext()).newPage(); await reader.addScriptTag({ path: jsqr });
  for (const p of [pc, ph]) p.on('pageerror', e => errs.push(e.message));
  pc.on('request', r => { if (/^https?:/.test(r.url())) reqs.push(r.url()); });
  await pc.goto(pathToFileURL(path.join(root, 'company/index.html')).href); await pc.waitForSelector('.node');
  const ls = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem('cote.' + k)), k);
  /* 문제를 푼 것처럼 저장한다 */
  const solve = (ids, t, fails = 1) => pc.evaluate(async ([ids, t, fails]) => {
    const g = k => JSON.parse(localStorage.getItem('cote.' + k)), s = (k, v) => localStorage.setItem('cote.' + k, JSON.stringify(v));
    for (const [i, id] of ids.entries()) {
      const code = (await localApi('answer?id=' + id)).code, at = `${t}:${String(i).padStart(2, '0')}`;
      s('code.' + id, code);
      s('records', [...(g('records') || []), { t: at, type: 'submit', id, score: 100, passed: 9, total: 9, sec: 300 }]);
      for (let k = 0; k < fails; k++) s('fails', [...(g('fails') || []), { t: at, id, code: code.slice(0, -20 - k * 9), kind: 'fail', text: '테스트 3 실패', detail: '기대 [1,2] / 내 답 [2,1]' }]);
    }
  }, [ids, t, fails]);
  /* 화면을 찍어 읽는다. tilt: 비스듬히, blur: 초점이 흐릴 때 */
  const read = async (name, tilt = 0, blur = 0) => {
    const b = await pc.screenshot({ path: path.join(shots, name + '.png') });
    return reader.evaluate(async ([src, tilt, blur]) => {
      const im = new Image(); im.src = src; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width * 1.5; c.height = im.height * 1.5;
      const g = c.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, c.width, c.height); g.filter = blur ? `blur(${blur}px)` : 'none';
      g.translate(c.width / 2, c.height / 2); g.rotate(tilt * Math.PI / 180); g.scale(1.4, 1.4); g.drawImage(im, -im.width / 2, -im.height / 2);
      const d = g.getImageData(0, 0, c.width, c.height); return jsQR(d.data, c.width, c.height)?.data ?? null;
    }, ['data:image/png;base64,' + b.toString('base64'), tilt, blur]);
  };
  const open = async kind => { await pc.evaluate(() => { location.hash = '#/records'; }); await pc.waitForSelector('[data-records]'); await pc.click('text="QR로 보내기"'); await pc.waitForSelector('dialog select'); if (kind) await pc.selectOption('dialog select', kind); await pc.waitForTimeout(300); };
  const pages = () => pc.innerText('.qrnav b').then(t => +t.match(/\/ (\d+)장/)[1]);
  const urls = async name => { const n = await pages(), out = []; for (let i = 0; i < n; i++) { out.push(await read(`${name}-${i + 1}`)); if (i < n - 1) await pc.click('button:text-is("다음 QR ▶")'); } return out; };
  const scan = async (u, p = ph) => { await p.goto('about:blank'); await p.goto(u.replace(HOME, WEB)); await p.waitForSelector('#app h1'); await p.waitForTimeout(150); return p.innerText('#app h1'); };
  const status = () => ph.innerText('#app [role=status]');

  await open(); eq('푼 것이 없으면', [await pc.locator('canvas.qr').isVisible(), (await pc.innerText('dialog')).includes('새로 보낼 것이 없습니다')], [false, true]); await pc.keyboard.press('Escape');

  await solve(['P2_06'], '2026-12-29 14:10'); await open();
  eq('한 문제는 한 장', [await pages(), await pc.locator('button:text-is("다음 QR ▶")').isVisible(), await pc.isDisabled('button:text-is("다 찍었어요")')], [1, false, false]);
  const [one] = await urls('one'); eq('주소로 읽힘', one?.startsWith(HOME + '#/in/'), true);
  eq('기울이고 흐려도 읽힘', [await read('t', 12, 0) === one, await read('t', -8, 1) === one], [true, true]);
  eq('휴대폰에서 합침', await scan(one), '합쳤습니다'); eq('개수', await status(), '기록 1건, 코드 1개, 틀린 이력 1건을 가져왔습니다.');
  await ph.screenshot({ path: path.join(shots, 'phone-done.png') });
  eq('코드가 같음', await ls(ph, 'code.P2_06') === await ls(pc, 'code.P2_06'), true); eq('주소에서 기록이 지워짐', new URL(ph.url()).hash, '#/in'); await ph.click('#top nav >> text="기록"'); await ph.waitForSelector('[data-records]'); eq('위 메뉴의 기록', new URL(ph.url()).hash, '#/records');
  await scan(one); eq('두 번 찍어도 그대로', [await status(), (await ls(ph, 'records')).length, (await ls(ph, 'fails')).length], ['문제 풀이는 이미 모두 들어 있습니다.', 1, 1]);
  await pc.click('button:text-is("다 찍었어요")'); await open(); eq('보낸 뒤에는 보낼 것 없음', await pc.locator('canvas.qr').isVisible(), false); await pc.keyboard.press('Escape');

  await solve(['P2_07', 'P2_08', 'P2_09', 'S13', 'S14'], '2026-12-30 14:10', 2); await open();
  const many = await urls('day'), n = many.length; console.log('     다섯 문제 + 오답 10건: ' + n + '장, 주소 길이 ' + many.map(u => u?.length)); eq('모두 읽힘', many.every(Boolean), true); eq('여러 장', n > 1, true);
  const order = [...many.slice(1), many[0]];   // 순서를 바꿔 찍는다
  for (const [i, u] of order.entries()) { const t = await scan(u, i % 2 ? await mc.newPage() : ph); if (i < n - 1) eq(`${i + 1}장째`, t, `${n}장 중 ${i + 1}장 받았습니다`); else eq('마지막 장(다른 탭)', t, '합쳤습니다'); if (!i) await ph.screenshot({ path: path.join(shots, 'phone-part.png') }); }
  eq('새 것만 들어 있었음', [(await ls(ph, 'records')).length, (await ls(ph, 'fails')).length], [6, 11]);
  await pc.click('button:text-is("다 찍었어요")');

  // 회사에서 코드를 고치면: 휴대폰에서 안 고친 것은 새것으로, 고친 것은 휴대폰 것을 남긴다
  const edit = (p, id, add) => p.evaluate(([id, add]) => localStorage.setItem('cote.code.' + id, JSON.stringify(JSON.parse(localStorage.getItem('cote.code.' + id)) + add)), [id, add]);
  await edit(ph, 'P2_07', '\n// 휴대폰에서 고침'); await pc.waitForTimeout(1100); await edit(pc, 'P2_06', '\n// 다시 풂'); await edit(pc, 'P2_07', '\n// 다시 풂');
  await open(); eq('바뀐 코드만', (await pc.innerText('dialog')).includes('제출 0건, 코드 2개, 틀린 이력 0건'), true);
  for (const u of await urls('edit')) await scan(u);
  eq('결과', await status(), '기록 0건, 코드 1개, 틀린 이력 0건을 가져왔습니다. 양쪽 코드가 다른 문제 1개는 이 기기의 코드를 그대로 두었습니다.');
  eq('안 고친 것은 새것, 고친 것은 그대로', [(await ls(ph, 'code.P2_06')).endsWith('다시 풂'), (await ls(ph, 'code.P2_07')).endsWith('휴대폰에서 고침')], [true, true]);
  await scan(one); eq('옛 QR을 다시 찍어도 새 코드가 남음', (await ls(ph, 'code.P2_06')).endsWith('다시 풂'), true);
  await pc.keyboard.press('Escape');

  await open('all'); const all = await pages(); eq('전부 보내기', (await pc.innerText('dialog')).includes('제출 6건'), true); await pc.keyboard.press('ArrowRight'); eq('화살표로 넘기기', await pc.innerText('.qrnav b'), `2 / ${all}장`); await pc.keyboard.press('Escape');
  const err = async u => { await scan(u); return ph.innerText('#app [role=alert]'); };
  eq('잘린 주소', await err(HOME + '#/in/abc.1.2.'), 'QR을 끝까지 읽지 못했습니다. 다시 찍어 주세요.');
  eq('내용이 틀린 QR', await err(one.slice(0, -3) + (one.endsWith('123') ? '456' : '123')), 'QR을 잘못 읽었습니다. 1번 QR부터 다시 찍어 주세요.');
  await solve(['P2_01', 'P2_02', 'P2_03', 'P2_04', 'P2_05', 'P2_10', 'P2_11', 'P2_12', 'P2_13', 'P2_14', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'P3_01', 'P3_02', 'P3_03', 'P3_04', 'P3_05', 'P3_06', 'P3_07'], '2026-12-31 14:10', 3); await open();
  console.log('     많이 밀렸을 때: ' + await pages() + '장'); eq('너무 많으면 알림', (await pc.innerText('dialog')).includes('기록 복사]로 옮기고'), (await pages()) > 10); await pc.screenshot({ path: path.join(shots, 'many.png') });
  eq('회사 쪽 인터넷 요청', reqs, []); eq('화면 오류', errs, []);
} catch (e) { bad++; console.log('멈춤: ' + e.stack); } finally { await br.close(); server.close(); }
console.log(bad ? `실패 ${bad}건` : '모두 통과'); process.exitCode = bad ? 1 : 0;
