'use strict';
/* 이 사이트의 기록을 계정과 맞춘다. 로그인과 합치기는 account.js가 하고, 여기는 무엇을 읽고 쓰는지만 정한다.
   올리는 것: 제출·시험 기록, 틀린 이력, 문제별 코드, 오답 원인, 메모, 실습 기록. 화면 설정과 진행 중인 시험은 이 브라우저에만 둔다 */
const account = (() => {
  const ITEMS = ['syntax', 'tune', 'incident', 'cards'];   // 문제마다 값이 하나씩인 실습. 문제별로 맞춘다
  const labKeys = () => Labs.list.flatMap(l => Object.keys(l.saves)), mergeLab = (k, a, b) => Labs.list.find(l => l.saves[k]).saves[k](a, b);
  const recKey = r => [r.t, r.type, r.id, r.exam].join('|'), failKey = f => [f.t, f.id, f.code].join('|');
  const dict = (list, key) => Object.fromEntries(list.map(x => [key(x), x])), byTime = d => Object.values(d || {}).sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
  const plain = v => JSON.parse(JSON.stringify(v));
  const starter = id => byId[id]?.starter;
  const codeIds = () => Object.keys(localStorage).filter(k => k.startsWith('cote.code.')).map(k => k.slice(10));
  function read() {
    const codes = {}, labs = {}, d = { records: dict(store.get('records', []), recKey), fails: dict(store.get('fails', []), failKey), codes, wrong: store.get('wrong', {}), memo: memos(), labs };
    for (const id of codeIds()) { const c = store.get('code.' + id, null); if (typeof c === 'string' && c !== starter(id)) codes[id] = c; }   // 열어 보기만 한 코드는 기록이 아니다
    for (const k of labKeys()) { const v = store.get(k, null); if (v != null) { if (ITEMS.includes(k)) d['labs.' + k] = v; else labs[k] = v; } }
    return plain(d);
  }
  function write(d) {
    try {
      store.set('records', byTime(d.records));
      store.set('fails', byTime(d.fails).slice(-MAX_FAILS));
      for (const id of codeIds()) if (!(id in (d.codes || {})) && store.get('code.' + id, null) !== starter(id)) store.del('code.' + id);
      for (const [id, c] of Object.entries(d.codes || {})) store.set('code.' + id, c);
      store.set('wrong', d.wrong || {});
      store.set('memo', d.memo || {});
      for (const k of labKeys()) { const v = ITEMS.includes(k) ? d['labs.' + k] : d.labs?.[k]; if (v == null || (ITEMS.includes(k) && !Object.keys(v).length)) store.del(k); else store.set(k, v); }
    } catch { return false; }
    refresh();
    return true;
  }
  /* 두 기기에서 다르게 고친 것(b)을 a에 합친다. 어느 쪽 글도 버리지 않는다 */
  function merge(a, b) {
    const each = (name, one) => { for (const [id, v] of Object.entries(b[name] || {})) (a[name] ||= {})[id] = one(a[name][id], v, id); };
    const both = (x, y) => x.includes(y.trim()) ? x : y.includes(x.trim()) ? y : `${x}\n${y}`;
    each('records', (x, y) => ({ ...y, ...x }));
    each('fails', x => x);
    each('memo', both);
    each('wrong', (x, y) => ({ ...y, ...x, ...(x.causes || y.causes ? { causes: [...new Set([...(x.causes || []), ...(y.causes || [])])] } : {}) }));
    each('codes', (x, y, id) => {
      const c = byId[id]?.lang === 'sql' ? '-- ' : '// ', other = y.trimEnd().split('\n').map(l => (c + l).trimEnd()).join('\n');
      return x.includes(other) ? x : `${x.trimEnd()}\n\n${c}다른 기기에서 쓴 코드\n${other}\n`;
    });
    each('labs', (x, y, k) => mergeLab(k, x, y));
    for (const k of ITEMS) each('labs.' + k, (x, y, id) => ({ ...plain(y), ...plain(mergeLab(k, { [id]: x }, { [id]: y })[id]) }));
    return a;
  }
  const made = createAccount({ app: 'cote', key: 'cote.account', read, write, merge, counted: ['records', 'codes', ...ITEMS.map(k => 'labs.' + k)], page: '#/records', wait: 4000 });
  const mine = k => /^(records|fails|wrong|memo|code\..+)$/.test(k) || labKeys().includes(k);
  return { ...made, data: read, saved: k => { if (mine(k)) made.changed(); } };
})();
window.account = account;
/* 위 메뉴의 로그인 표시. 인터넷 없이 여는 파일에는 나오지 않는다 */
const loginLink = () => account.online && h('a.login', { href: '#/records' }, account.get().name || '로그인');
