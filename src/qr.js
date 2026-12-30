'use strict';
/* QR로 기록 넘기기. 보내는 쪽은 인터넷이 없어도 된다: 기록을 줄여서 웹 주소의 # 뒤에 통째로 넣고 QR로 그린다.
   휴대폰 카메라로 찍으면 웹판이 열리고 receiveQr가 합친다. # 뒤는 서버로 가지 않는다.
     주소  HOME#/in/<묶음>.<몇 번째>.<모두 몇 장>.<조각>   조각을 이으면 gzip한 기록
     묶음  gzip 끝 8바이트(내용의 CRC32와 길이). 다른 때 만든 QR이 섞이는 것을 막는다
     조각  바이트를 십진수로 쓴 것. QR은 숫자를 따로 작게 담아서 base64보다 점이 약 25% 적다 */
const Qr = (() => {
  const HOME = 'https://cote-practice-iota.vercel.app/', PIECE = 700, MANY = 10;   // PIECE: 한 장에 넣는 바이트. 늘리면 장수는 줄지만 점이 작아져 찍기 어렵다
  const digits = b => BigInt('0x01' + [...b].map(x => x.toString(16).padStart(2, '0')).join('')).toString();   // 맨 앞 01은 0으로 시작하는 조각을 지킨다
  const bytes = s => BigInt(s).toString(16).padStart(2, '0').replace(/^0?1/, '').match(/../g).map(x => parseInt(x, 16));

  /* 장마다 [주소 앞부분, 숫자] */
  function links(z) {
    const id = [...z.slice(-8)].map(x => x.toString(36).padStart(2, '0')).join(''), n = Math.ceil(z.length / PIECE), size = Math.ceil(z.length / n);   // 장마다 고르게
    return Array.from({ length: n }, (_, i) => [`${HOME}#/in/${id}.${i + 1}.${n}.`, digits(z.slice(i * size, (i + 1) * size))]);
  }
  function draw(canvas, [head, num]) {
    const q = qrcode(0, 'L');
    q.addData(head, 'Byte');
    q.addData(num, 'Numeric');
    q.make();
    const n = q.getModuleCount(), edge = 4, all = n + edge * 2, room = Math.min(innerWidth * .8, innerHeight * .68, 760) * (window.devicePixelRatio || 1), px = Math.max(2, Math.floor(room / all));
    canvas.width = canvas.height = all * px;
    canvas.style.width = canvas.style.height = all * px / (window.devicePixelRatio || 1) + 'px';   // 점 하나가 화면 점에 딱 맞아야 흐려지지 않는다
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + edge) * px, (y + edge) * px, px, px);
  }
  /* 받은 조각을 모은다. 다 모이면 { z }, 아니면 { have, n } */
  function take(part) {
    const m = /^([0-9a-z]+)\.(\d{1,3})\.(\d{1,3})\.(\d+)$/.exec(part || '');
    if (!m || +m[2] < 1 || +m[2] > +m[3]) throw new Error('QR을 끝까지 읽지 못했습니다. 다시 찍어 주세요.');
    const [, id, i, n, piece] = m, was = store.get('qr.in', null);
    const box = was?.id === id && was.n === +n ? was : { id, n: +n, parts: {} };
    box.parts[i] = piece;
    const have = Object.keys(box.parts).map(Number).sort((a, b) => a - b);
    if (have.length < box.n) { store.set('qr.in', box); return { have, n: box.n }; }
    store.del('qr.in');
    return { z: Uint8Array.from(have.flatMap(k => bytes(box.parts[k]))), n: box.n };
  }
  return { links, draw, take, MANY };
})();

/* 보내는 창 */
async function sendQr() {
  await page?.flush();
  let list = [], at = 0, job = null;
  const canvas = h('canvas.qr', { role: 'img', tabindex: -1 }), where = h('b', { role: 'status' }), info = h('p.dim', {}), note = h('p.no', {});
  const back = h('button', { onclick: () => show(at - 1) }, '◀ 앞 QR'), next = h('button', { onclick: () => show(at + 1) }, '다음 QR ▶');
  const done = h('button.main', { onclick: () => { engine.markSent(job.marks); d.close(); } }, '다 찍었어요');
  const pick = h('select', { 'aria-label': '보낼 기록', onchange: () => load() }, h('option', { value: 'new' }, '아직 안 보낸 것만'), h('option', { value: 'all' }, '처음부터 전부'));
  const show = i => {
    at = Math.max(0, Math.min(list.length - 1, i));
    Qr.draw(canvas, list[at]);
    canvas.setAttribute('aria-label', `QR ${at + 1}번`);
    where.textContent = `${at + 1} / ${list.length}장`;
    back.disabled = !at;
    next.disabled = at === list.length - 1;
    done.disabled = at < list.length - 1;   // 마지막 장까지 넘긴 뒤에만 보낸 것으로 적는다
    back.hidden = next.hidden = list.length < 2;
    canvas.focus();   // 고르기 칸에 머물면 화살표가 QR을 넘기지 않는다
  };
  const load = async () => {
    job = await engine.packNew(pick.value === 'all');
    const none = !job.z;
    canvas.hidden = where.hidden = done.hidden = none;
    note.textContent = '';
    if (none) { back.hidden = next.hidden = true; info.textContent = pick.value === 'all' ? '아직 기록이 없습니다.' : '새로 보낼 것이 없습니다. 휴대폰에 안 들어갔으면 위에서 [처음부터 전부]를 고르세요.'; return; }
    list = Qr.links(job.z);
    info.textContent = `제출 ${job.records}건, 코드 ${job.codes}개, 틀린 이력 ${job.fails}건입니다. 휴대폰 카메라로 찍고 뜨는 주소를 누르세요.` + (list.length > 1 ? ' 한 장 찍을 때마다 [다음 QR]을 누릅니다.' : '') + ' 휴대폰에 "합쳤습니다"가 나오면 [다 찍었어요]를 누르세요.';
    if (list.length > Qr.MANY) note.textContent = `${list.length}장이나 됩니다. 처음 한 번은 [기록 복사]로 옮기고, 다음부터 새로 푼 것만 QR로 보내는 편이 빠릅니다.`;
    show(0);
  };
  const d = dialog('QR로 보내기', h('div.qrbox', {}, canvas, h('div.qrside', {}, pick, info, note, h('div.qrnav', {}, back, where, next), h('div.foot', {}, h('button', { onclick: () => d.close() }, '닫기'), done))));
  d.classList.add('qrwin');
  d.addEventListener('keydown', e => { if (e.target !== pick && list.length > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); show(at + (e.key === 'ArrowRight' ? 1 : -1)); } });
  try { await load(); } catch (e) { note.textContent = e.message; }
}

/* 받는 화면(#/in/...). 처리한 뒤에는 주소에서 기록을 지워, 새로고침해도 다시 받지 않는다 */
async function receiveQr(part) {
  if (!part) return recordsPage();
  header('records');
  history.replaceState(null, '', '#/in');   // '#/records'로 두면 위 메뉴의 [기록]이 같은 주소라 눌리지 않는다
  const draw = (title, ...body) => put(app, h('div.page', {}, h('h1', {}, title), body));
  let got;
  try {
    got = Qr.take(part);
    if (got.z) {
      const r = engine.restore(await engine.unpackQr(got.z));
      records = await api('records');
      draw('합쳤습니다', h('p', { role: 'status' }, bringText(r)),
        h('p.dim', {}, `이 브라우저에 쌓인 제출은 모두 ${records.filter(x => x.type === 'submit').length}건입니다. 늘 보던 수보다 훨씬 적으면 평소와 다른 브라우저로 열린 것입니다.`),
        h('p', {}, '회사 화면에서 [다 찍었어요]를 누르세요.'), h('button.main', { onclick: () => { location.hash = '#/records'; } }, '기록 보기'));
      return;
    }
    const left = Array.from({ length: got.n }, (_, i) => i + 1).filter(i => !got.have.includes(i));
    draw(`${got.n}장 중 ${got.have.length}장 받았습니다`, h('p', { role: 'status' }, `남은 QR: ${left.join(', ')}번. 회사 화면에서 [다음 QR]을 누르고 이어서 찍으세요.`), h('p.dim', {}, '모두 받아야 기록에 들어갑니다. 새 창으로 열려도 이어집니다.'));
  } catch (e) { draw('다시 찍어 주세요', h('p.no', { role: 'alert' }, e.message)); }
}
