'use strict';
/* ERP 자연어 조회: 연습용 데이터, 기본 지식사전, 규칙 엔진, 평가 문제. 화면은 erp.js, 확인은 test/labs.mjs.
   늘리는 곳
     KINDS   사전에 등록할 수 있는 종류. 하나 더하면 등록 창의 칸과 확인 방법이 함께 생긴다(말을 읽는 방법은 read의 switch에 더한다)
     ENGINES 질문을 SQL로 바꾸는 방법. { key, name, auto, ask(질문, 사전) } 를 더하면 화면과 정답률 비교에 저절로 나온다. ask는 Promise여도 된다
     EVAL    평가 문제. 화면에서 직접 더한 것(M번호)과 합쳐서 잰다
   데이터는 모두 지어낸 것이다. 회사 실데이터는 넣지 않는다. */
const Erp = (() => {
  // ================================================================ 데이터
  const TODAY = '2026-12-26';   // 연습 데이터의 '오늘'. SYSDATE도 이 날로 본다
  const TABLES = {
    VENDOR: { name: '거래처', alias: 'V', pk: 'VENDOR_ID', cols: [['VENDOR_ID', 'VARCHAR2(4)', false, '거래처 코드 (PK)'], ['VENDOR_NAME', 'VARCHAR2(30)', false, '거래처 이름'], ['REGION', 'VARCHAR2(10)', false, '지역']] },
    DEPT: { name: '부서', alias: 'D', pk: 'DEPT_ID', cols: [['DEPT_ID', 'VARCHAR2(4)', false, '부서 코드 (PK)'], ['DEPT_NAME', 'VARCHAR2(30)', false, '부서 이름']] },
    ACCOUNT: { name: '계정과목', alias: 'A', pk: 'ACCT_CD', cols: [['ACCT_CD', 'VARCHAR2(4)', false, '계정 코드 (PK)'], ['ACCT_NAME', 'VARCHAR2(30)', false, '계정과목 이름']] },
    SLIP: { name: '전표', alias: 'S', pk: 'SLIP_NO', date: 'SLIP_DATE', cols: [['SLIP_NO', 'NUMBER', false, '전표 번호 (PK)'], ['SLIP_DATE', 'DATE', false, '전표일'], ['DEPT_ID', 'VARCHAR2(4)', false, '부서 코드'], ['ACCT_CD', 'VARCHAR2(4)', false, '계정 코드'], ['VENDOR_ID', 'VARCHAR2(4)', false, '거래처 코드'], ['AMOUNT', 'NUMBER', false, '금액'], ['PAY_TYPE', 'VARCHAR2(20)', false, "'법인카드' 또는 '계좌이체'"], ['STATUS', 'VARCHAR2(6)', false, "'승인', '미결', '반려'"]] },
    PAYABLE: { name: '매입 채무', alias: 'P', pk: 'PAY_ID', date: 'INV_DATE', cols: [['PAY_ID', 'NUMBER', false, '채무 번호 (PK)'], ['INV_DATE', 'DATE', false, '발생일'], ['DUE_DATE', 'DATE', false, '지급 만기일'], ['VENDOR_ID', 'VARCHAR2(4)', false, '거래처 코드'], ['DEPT_ID', 'VARCHAR2(4)', false, '부서 코드'], ['AMOUNT', 'NUMBER', false, '매입 금액'], ['PAID_AMOUNT', 'NUMBER', false, '지급한 금액']] },
    RECEIVABLE: { name: '매출 채권', alias: 'R', pk: 'REC_ID', date: 'SALE_DATE', cols: [['REC_ID', 'NUMBER', false, '채권 번호 (PK)'], ['SALE_DATE', 'DATE', false, '매출일'], ['DUE_DATE', 'DATE', false, '입금 만기일'], ['VENDOR_ID', 'VARCHAR2(4)', false, '거래처 코드'], ['DEPT_ID', 'VARCHAR2(4)', false, '부서 코드'], ['AMOUNT', 'NUMBER', false, '매출 금액'], ['RECEIVED_AMOUNT', 'NUMBER', false, '입금된 금액']] }
  };
  const ROWS = (() => {
    let a = 20261226;
    const next = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick = l => l[int(0, l.length - 1)];
    const day = n => new Date(Date.UTC(2025, 0, 1) + n * 864e5).toISOString().slice(0, 10) + ' 00:00:00', LAST = 724;   // 2025-01-01 ~ 2026-12-26
    const vendors = ['가람상사', '나래물산', '다온테크', '라온식품', '마루건설', '바른유통', '사계절화학', '아름전자', '자람농산', '차오름기계', '하늘운수', '한빛문구'].map((n, i) => ['V' + String(i + 1).padStart(3, '0'), n, ['서울', '경기', '부산', '대전', '서울', '광주', '부산', '경기', '대전', '서울', '광주', '부산'][i]]);
    const depts = [['D110', '영업1팀'], ['D120', '영업2팀'], ['D210', '구매팀'], ['D310', '개발팀'], ['D410', '경영지원팀']];
    const accts = [['8110', '접대비'], ['8120', '여비교통비'], ['8130', '소모품비'], ['8140', '통신비'], ['8150', '임차료'], ['8160', '교육훈련비']];
    const won = (lo, hi) => int(lo, hi) * 1000 + int(1, 9) * 100;   // 끝자리를 흩어 순위에 동점이 없게 한다
    const slip = Array.from({ length: 260 }, (_, i) => [10001 + i, day(int(0, LAST)), pick(depts)[0], pick(accts)[0], pick(vendors)[0], won(20, 2400), next() < .55 ? '법인카드' : '계좌이체', i % 17 === 0 ? '반려' : i % 13 === 0 ? '미결' : '승인']);
    const debt = (from, n) => Array.from({ length: n }, (_, i) => { const d = int(0, LAST), amt = won(300, 9000), old = LAST - d > 150; return [from + i, day(d), day(d + pick([30, 45, 60])), pick(vendors.slice(0, 10))[0], pick(depts)[0], amt, next() < (old ? .93 : .35) ? amt : next() < .5 ? 0 : Math.round(amt / 200) * 100]; });
    return { VENDOR: vendors, DEPT: depts, ACCOUNT: accts, SLIP: slip, PAYABLE: debt(30001, 170), RECEIVABLE: debt(50001, 210) };
  })();
  /* 채점기(engine.sqlRun)에 넣는 모양 */
  const problem = { limit: 5000, tables: Object.fromEntries(Object.entries(TABLES).map(([t, x]) => [t, { cols: x.cols, rows: ROWS[t] }])) };

  // ================================================================ SQL 조각
  const outside = (sql, f) => sql.split(/('(?:[^']|'')*')/).map((s, i) => i % 2 ? s : f(s)).join('');   // 따옴표 밖만 바꾼다
  /* 실행 직전에 오늘을 연습 데이터의 기준일로 바꾼다. 어떤 엔진이 만든 SQL이든 같은 답이 나온다 */
  const ready = sql => outside(sql, s => s.replace(/\bSYSDATE\b/gi, '\u0001')).replace(/\u0001/g, `TO_DATE('${TODAY}', 'YYYY-MM-DD')`);
  /* 등록한 식의 컬럼 앞에 테이블 별칭을 붙인다. 조인해도 헷갈리지 않는다 */
  const qualify = (expr, table) => outside(expr, s => s.replace(/(\.\s*)?\b([A-Za-z_]\w*)\b(?!\s*[.(])/g, (m, dot, w) => !dot && TABLES[table].cols.some(c => c[0] === w.toUpperCase()) ? TABLES[table].alias + '.' + w.toUpperCase() : m));
  const asName = s => /^[가-힣A-Za-z][가-힣\w]*$/.test(s) ? s : '"' + s.replace(/"/g, '') + '"';
  const dayText = d => `TO_DATE('${d}', 'YYYY-MM-DD')`;
  const AGG = { SUM: ['합계', x => `SUM(${x})`], AVG: ['평균', x => `ROUND(AVG(${x}))`], MAX: ['가장 큰 값', x => `MAX(${x})`], MIN: ['가장 작은 값', x => `MIN(${x})`], COUNT: ['건수', () => 'COUNT(*)'] };

  // ================================================================ 지식사전
  /* fields: [칸 이름, 화면 이름, 넣는 방법(text·long·table·agg·term), 꼭 필요한가, 도움말]. probe: 저장하기 전에 돌려 볼 SQL */
  const KINDS = {
    synonym: { name: '같은 말', help: '이미 있는 말의 다른 이름. 가장 자주 쓰게 됩니다.', fields: [['to', '원래 말', 'term', true, '예: 미지급금']] },
    metric: { name: '숫자', help: '더하거나 평균을 낼 금액·수량', fields: [['table', '테이블', 'table', true], ['expr', '한 행의 값', 'text', true, '예: AMOUNT - PAID_AMOUNT'], ['agg', '합치는 방법', 'agg', true], ['where', '조건', 'text', false, "예: STATUS = '승인'"]],
      probe: e => `SELECT ${AGG[e.agg || 'SUM'][1](qualify(e.expr, e.table))} AS V FROM ${e.table} ${TABLES[e.table].alias}${e.where ? ` WHERE ${qualify(e.where, e.table)}` : ''}` },
    filter: { name: '조건', help: '행을 골라내는 말', fields: [['table', '테이블', 'table', true], ['where', '조건', 'text', true, "예: PAY_TYPE = '법인카드'"]], probe: e => `SELECT COUNT(*) AS V FROM ${e.table} ${TABLES[e.table].alias} WHERE ${qualify(e.where, e.table)}` },
    dim: { name: '묶는 기준', help: '"~별로"에 쓰는 말', fields: [['table', '테이블', 'table', true], ['expr', '컬럼', 'text', true, '예: PAY_TYPE']], probe: e => `SELECT COUNT(DISTINCT ${qualify(e.expr, e.table)}) AS V FROM ${e.table} ${TABLES[e.table].alias}` },
    date: { name: '날짜 기준', help: '"이번 달 만기"처럼 기간을 어느 날짜에 맞출지', fields: [['table', '테이블', 'table', true], ['expr', '날짜 컬럼', 'text', true, '예: DUE_DATE']], probe: e => `SELECT COUNT(*) AS V FROM ${e.table} ${TABLES[e.table].alias} WHERE ${qualify(e.expr, e.table)} <= SYSDATE` },
    note: { name: '업무 지식', help: '계산에는 쓰지 않는 설명. "마감일이 뭐야?"라고 물으면 보여 주고, 외부 AI에 물을 때 함께 넣습니다.', fields: [] }
  };
  const base = [
    ['미지급금', 'metric', { table: 'PAYABLE', expr: 'AMOUNT - PAID_AMOUNT', agg: 'SUM', where: 'AMOUNT > PAID_AMOUNT' }, '물건이나 서비스를 받고 아직 주지 않은 돈'],
    ['매입', 'metric', { table: 'PAYABLE', expr: 'AMOUNT', agg: 'SUM' }, '사들인 금액. 이미 지급한 것도 포함', ['매입액', '매입금액']],
    ['지급액', 'metric', { table: 'PAYABLE', expr: 'PAID_AMOUNT', agg: 'SUM' }, '매입 채무 중 실제로 지급한 금액', ['지급 금액']],
    ['미수금', 'metric', { table: 'RECEIVABLE', expr: 'AMOUNT - RECEIVED_AMOUNT', agg: 'SUM', where: 'AMOUNT > RECEIVED_AMOUNT' }, '팔고 아직 받지 못한 돈'],
    ['매출', 'metric', { table: 'RECEIVABLE', expr: 'AMOUNT', agg: 'SUM' }, '판 금액. 아직 못 받은 것도 포함', ['매출액']],
    ['입금액', 'metric', { table: 'RECEIVABLE', expr: 'RECEIVED_AMOUNT', agg: 'SUM' }, '매출 채권 중 실제로 들어온 금액'],
    ['비용', 'metric', { table: 'SLIP', expr: 'AMOUNT', agg: 'SUM', where: "STATUS = '승인'" }, '승인된 전표의 금액. 미결과 반려는 빼고 셉니다', ['지출', '경비']],
    ['전표', 'metric', { table: 'SLIP', expr: 'AMOUNT', agg: 'SUM' }, '상태와 상관없는 모든 전표'],
    ['거래처', 'dim', { table: 'VENDOR', expr: 'VENDOR_NAME' }, '물건을 사고파는 상대 회사'],
    ['부서', 'dim', { table: 'DEPT', expr: 'DEPT_NAME' }, '비용과 거래를 맡은 팀', ['팀']],
    ['계정과목', 'dim', { table: 'ACCOUNT', expr: 'ACCT_NAME' }, '돈을 무엇에 썼는지 나누는 이름', ['계정']],
    ['지역', 'dim', { table: 'VENDOR', expr: 'REGION' }, '거래처가 있는 지역'],
    ['연체', 'filter', { table: 'PAYABLE', where: 'DUE_DATE < SYSDATE AND AMOUNT > PAID_AMOUNT' }, '만기가 지났는데 남은 돈이 있음'],
    ['연체', 'filter', { table: 'RECEIVABLE', where: 'DUE_DATE < SYSDATE AND AMOUNT > RECEIVED_AMOUNT' }, '만기가 지났는데 못 받은 돈이 있음'],
    ['승인', 'filter', { table: 'SLIP', where: "STATUS = '승인'" }, '결재가 끝난 전표'],
    ['미결', 'filter', { table: 'SLIP', where: "STATUS = '미결'" }, '아직 결재되지 않은 전표'],
    ['반려', 'filter', { table: 'SLIP', where: "STATUS = '반려'" }, '결재에서 돌려보낸 전표'],
    ['만기', 'date', { table: 'PAYABLE', expr: 'DUE_DATE' }, '지급하기로 한 날', ['만기일']],
    ['만기', 'date', { table: 'RECEIVABLE', expr: 'DUE_DATE' }, '받기로 한 날', ['만기일']],
    ['기간의 기준', 'note', {}, '따로 말하지 않으면 전표는 전표일, 매입은 발생일, 매출은 매출일로 기간을 자릅니다']
  ].map(([term, kind, o, say, also = []], i) => ({ id: 'B' + String(i + 1).padStart(2, '0'), term, kind, ...o, say, also }));
  /* 켜진 사전: 내가 등록한 것이 먼저 */
  const dictOf = (mine = [], off = []) => [...mine, ...base].filter(e => !off.includes(e.id));

  /* 데이터에 있는 이름(거래처·부서·계정·지역)도 말로 알아듣는다 */
  const VALUES = [['VENDOR', 'VENDOR_NAME'], ['VENDOR', 'REGION'], ['DEPT', 'DEPT_NAME'], ['ACCOUNT', 'ACCT_NAME']].flatMap(([t, c]) => { const i = TABLES[t].cols.findIndex(x => x[0] === c); return [...new Set(ROWS[t].map(r => r[i]))].map(v => ({ kind: 'value', term: v, table: t, col: c })); });

  // ================================================================ 규칙 엔진: 말 → 뜻
  const JOSA = '(?:은|는|이|가|을|를|의|에|에서|에게|에는|로|으로|와|과|랑|도|만|까지|부터|인|된|되는|한|이고|이야|야|이에요|예요|들|들의|중|중에|중에서|순|순으로|입니까|인가|인가요|이며|이나)';
  const TAIL = new RegExp(`^${JOSA}*$`);
  const STOP = new RegExp(`^(?:총|전체|모두|모든|합계|총합|총액|금액|현황|내역|목록|리스트|조회|조회해줘?|보여줘?|보여주세요|알려줘?|알려주세요|뽑아줘?|뽑아주세요|구해줘?|계산해줘?|해줘|해주세요|얼마|얼마나|얼마야|얼마인가요?|얼마지|몇|있어|있나|있는|있는지|있어요|돼|되나|되나요|좀|지금|현재|각|각각|기준|순|순서|순서대로|그리고|및|곳|것|건|중|중에|돈|때|나온|나간|남은|어디|어디야|어느|어떤|무슨|누구|누구야|뭐야|뭐지|발생한|발생|일어난|별|별로|정리|정리해줘?|부탁해|합|합산|원|데이터|기간|동안)${JOSA}*$`);
  const LIMITS = [[/(?:^|\s|[년월달기간])대비|비교|증감|증가율|늘었|줄었|차이/, '두 기간이나 두 숫자를 비교하는 질문'], [/비율|비중|퍼센트|%|차지/, '비율을 구하는 질문'], [/없는|없던|안 한|하지 않은/, '"없는 것"을 찾는 질문'], [/별로?\s+(\S+\s+)?(가장|제일)|별로?\s*\d위|별로?\s*상위/, '묶음마다 순위를 매기는 질문']];
  const two = n => String(n).padStart(2, '0');
  const ymd = (y, m, d = 1) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

  /* 기간·숫자·순위처럼 모양이 정해진 말. 찾은 자리는 빈칸으로 지운다 */
  function fixed(text) {
    const r = { read: [] }, [Y, M, D] = TODAY.split('-').map(Number);
    const take = (re, f) => { let hit = null; text = text.replace(re, (...a) => { const v = f(a); if (v === false) return a[0]; hit = a; return ' '; }); return hit; };
    const span = (from, to, say) => { r.span = { from, to, say }; };
    let year = null;
    take(/(20\d\d)\s*년도?(?!\S*별)/, a => { year = +a[1]; });
    take(/(올해|금년|재작년|작년|지난\s*해|전년)도?(?!\s*대비)/, a => { year = Y - (/재작년/.test(a[1]) ? 2 : /올해|금년/.test(a[1]) ? 0 : 1); });
    const y = year ?? Y;
    const q = Math.ceil(M / 3);
    if (!take(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/, a => span(ymd(y, +a[1], +a[2]), ymd(y, +a[1], +a[2] + 1), `${y}-${two(a[1])}-${two(a[2])}`)))
    if (!take(/(\d{1,2})\s*월?\s*(?:부터|~|-|에서)\s*(\d{1,2})\s*월(?:\s*까지)?/, a => span(ymd(y, +a[1]), ymd(y, +a[2] + 1), `${y}년 ${+a[1]}~${+a[2]}월`)))
    if (!take(/([1-4])\s*(?:사)?분기/, a => span(ymd(y, a[1] * 3 - 2), ymd(y, a[1] * 3 + 1), `${y}년 ${a[1]}분기`)))
    if (!take(/(이번|지난)\s*분기/, a => { const n = a[1] === '지난' ? q - 1 : q; span(ymd(Y, n * 3 - 2), ymd(Y, n * 3 + 1), a[1] + ' 분기'); }))
    if (!take(/(상|하)반기/, a => span(ymd(y, a[1] === '상' ? 1 : 7), ymd(y, a[1] === '상' ? 7 : 13), `${y}년 ${a[1]}반기`)))
    if (!take(/(이번\s*달|이달|당월|금월|지난\s*달|전월(?!\s*대비))/, a => { const n = /지난|전월/.test(a[1]) ? M - 1 : M; span(ymd(Y, n), ymd(Y, n + 1), a[1]); }))
    if (!take(/(\d{1,2})\s*월(?!\s*별)/, a => +a[1] < 1 || +a[1] > 12 ? false : span(ymd(y, +a[1]), ymd(y, +a[1] + 1), `${y}년 ${+a[1]}월`)))
    if (!take(/최근\s*(\d+)\s*(일|주|개월|달)/, a => { const n = +a[1]; span(a[2] === '일' ? ymd(Y, M, D - n + 1) : a[2] === '주' ? ymd(Y, M, D - n * 7 + 1) : ymd(Y, M - n, D + 1), ymd(Y, M, D + 1), a[0].trim()); }))
    if (!take(/(오늘|어제)/, a => { const n = a[1] === '어제' ? D - 1 : D; span(ymd(Y, M, n), ymd(Y, M, n + 1), a[1]); }))
    if (year != null) span(ymd(y, 1), ymd(y + 1, 1), `${y}년`);
    take(/(연도|년도|연|분기|월|일자|일)\s*별(?:로)?/, a => { r.time = { '분기': 'Q', '월': 'M', '일': 'D', '일자': 'D' }[a[1]] || 'Y'; });
    take(/([\d,.]+)\s*(억|천만|백만|십만|만|천)?\s*원?\s*(이상|초과|넘는|넘은|보다 큰|이하|미만|보다 작은)/, a => {
      const n = parseFloat(a[1].replace(/,/g, '')) * ({ 억: 1e8, 천만: 1e7, 백만: 1e6, 십만: 1e5, 만: 1e4, 천: 1e3 }[a[2]] || 1);
      r.limit = { op: { 이상: '>=', 이하: '<=', 미만: '<', '보다 작은': '<' }[a[3]] || '>', n: Math.round(n), say: a[0].trim() };
    });
    const few = /적은|작은|낮은/;
    take(/(?:상위|톱|top)\s*(\d+)\s*(?:개|곳|건|위)?/i, a => { r.top = { n: +a[1] }; });
    take(/하위\s*(\d+)\s*(?:개|곳|건|위)?/, a => { r.top = { n: +a[1], up: true }; });
    take(/(?:가장|제일)\s*(많이|많은|큰|높은|적은|작은|낮은)\s*(\d+)?\s*(?:개|곳)?/, a => { r.top = { n: +(a[2] || r.top?.n || 1), up: few.test(a[1]) }; });
    take(/(많은|큰|높은|적은|작은|낮은)\s*순(?:서)?(?:대로|으로)?/, a => { r.sort = { up: few.test(a[1]) }; });
    take(/평균/, () => { r.agg = 'AVG'; });
    take(/몇\s*(?:건|개|곳|군데|명)|건수|개수/, a => { r.count = true; r.each = /곳|군데|개|명/.test(a[0]); });
    r.text = text;
    return r;
  }

  /* 사전에서 말을 찾는다. 낱말의 처음에서만, 긴 말부터. 남은 글자가 조사가 아니면 모르는 말로 본다 */
  function scan(text, dict, depth = 0) {
    const words = new Map(), hits = [], unknown = [], via = [];
    const add = (t, e) => { const k = t.replace(/\s+/g, '').toLowerCase(); if (k) words.set(k, [...(words.get(k) || []), e]); };
    for (const e of dict) if (e.kind !== 'note') [e.term, ...(e.also || [])].forEach(t => add(t, e));
    VALUES.forEach(v => add(v.term, v));
    const keys = [...words.keys()].sort((a, b) => b.length - a.length);
    const toks = text.split(/\s+/).filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      let rest = toks[i].toLowerCase(), any = false;
      for (; rest;) {
        // 띄어 쓴 말("지급 금액")도 찾도록 뒤 낱말을 두 개까지 붙여 본다
        let hit = null;
        for (let n = 2; n >= 0 && !hit; n--) {
          if (n && i + n >= toks.length) continue;
          const long = rest + toks.slice(i + 1, i + 1 + n).join('').toLowerCase();
          const k = keys.find(k => long.startsWith(k) && (!n || k.length > long.length - toks[i + n].length));
          if (k) hit = [k, n, long.slice(k.length)];
        }
        if (!hit) break;
        const [k, n, after] = hit, each = /^(별|마다)/.test(after) || (!after && /^별(로)?$/.test(toks[i + n + 1] || ''));
        const tail = after.replace(/^(별로|별|마다)/, '');
        if (tail && !TAIL.test(tail) && !keys.some(x => tail.startsWith(x)) && !STOP.test(tail)) break;   // '매출처'의 '매출'처럼 다른 낱말의 일부다
        any = true;
        i += n;
        const es = words.get(k), syn = es.find(e => e.kind === 'synonym');
        if (syn) {
          if (depth < 5) { const s = scan(syn.to, dict.filter(e => e !== syn), depth + 1); via.push([syn.term, syn.to], ...s.via); hits.push(...s.hits.map(h => ({ ...h, each: h.each || each }))); unknown.push(...s.unknown); }
        } else hits.push({ word: es[0].term, es, each });
        rest = TAIL.test(tail) || STOP.test(tail) ? '' : tail;
      }
      if (rest && !any && !STOP.test(rest) && !TAIL.test(rest)) unknown.push(toks[i].replace(/(?<=.{2})(?:은|는|이|가|을|를|의|에|에서|로|으로|와|과|도|만)$/, ''));
      else if (rest && any) unknown.push(rest);
    }
    return { hits, unknown: [...new Set(unknown)], via };
  }

  /* 질문을 읽어 SQL을 만든다. { sql, read: [[무엇, 어떻게]], unknown, limits, define, error } */
  function ask(question, dict) {
    const text = question.replace(/[?!.,'"“”‘’()]+(?=\s|$)|[?!'"“”‘’()]/g, ' ').trim(), out = { read: [], unknown: [], limits: LIMITS.filter(([re]) => re.test(text)).map(x => x[1]) };
    if (!text) return { ...out, error: '질문을 적어 주세요.' };
    const what = text.match(/^(.+?)(?:이|가|은|는|란|이란|의)?\s*(?:뭐야|뭐지|뭔가요|무엇|무슨 뜻|뜻|의미|설명)(?:\S*)(?:\s*(?:알려줘|이야|인가요))?$/);
    if (what) {
      const k = what[1].replace(/\s+/g, ''), es = dict.filter(e => [e.term, ...(e.also || [])].some(t => t.replace(/\s+/g, '') === k));
      if (es.length) return { ...out, define: es };
    }
    const f = fixed(text), s = scan(f.text, dict), { read } = out;
    // 못 하는 모양의 질문에 그럴듯한 숫자를 내는 것이 가장 위험하다. 답하지 않는다
    if (out.limits.length) return { ...out, error: `${out.limits[0]}은 사전 규칙으로 답할 수 없습니다.` };
    out.unknown = s.unknown;
    s.via.forEach(([a, b]) => read.push(['같은 말', `${a} → ${b}`]));
    const all = k => s.hits.filter(h => h.es.some(e => e.kind === k));
    // ---- 어느 테이블의 숫자인가
    let metric = all('metric')[0]?.es.find(e => e.kind === 'metric');
    const facts = Object.keys(TABLES).filter(t => TABLES[t].date);
    if (!metric && s.hits.some(h => h.es[0].kind === 'value') && !f.count) {   // '접대비'처럼 이름만 말했을 때, 이어지는 자료가 하나뿐이면 그 자료의 대표 숫자로 본다
      const need = s.hits.map(h => h.es.find(e => e.table)?.table).filter(Boolean), can = facts.filter(t => need.every(n => n === t || TABLES[t].cols.some(c => c[0] === TABLES[n].pk)));
      if (can.length === 1) metric = dict.find(e => e.kind === 'metric' && e.table === can[0]);
    }
    if (all('metric').length > 1) { const names = [...new Set(all('metric').map(h => h.word))]; if (names.length > 1) out.unknown.push(...names.slice(1).filter(n => n !== '전표')); }
    const fact = metric?.table || s.hits.flatMap(h => h.es).find(e => ['filter', 'date', 'dim'].includes(e.kind) && facts.includes(e.table))?.table;
    const dims = all('dim').map(h => ({ ...h, e: h.es.find(e => e.kind === 'dim') }));
    const main = fact || dims[0]?.e.table || s.hits.find(h => h.es[0].kind === 'value')?.es[0].table;
    if (!main) return { ...out, error: '무엇을 구할지 찾지 못했습니다. 사전에 있는 말(미지급금, 매출, 비용, 거래처 등)을 넣어 보세요.' };
    const joins = new Set(), where = [], A = TABLES[main].alias;
    const reach = (t, word) => {   // 조인해서 갈 수 있는 테이블인가
      if (t === main) return true;
      if (TABLES[main].cols.some(c => c[0] === TABLES[t].pk)) { joins.add(t); return true; }
      out.error ||= `${TABLES[main].name} 자료에는 '${word}'을(를) 연결할 컬럼이 없습니다.`;
      return false;
    };
    if (metric?.where) where.push(qualify(metric.where, main));
    for (const h of all('filter')) {
      const e = h.es.find(e => e.table === main) || h.es.find(e => !TABLES[e.table].date);
      if (!e) { out.error ||= `'${h.word}' 조건은 ${TABLES[main].name} 자료에 쓸 수 없습니다.`; continue; }
      if (reach(e.table, h.word)) { where.push(/\bOR\b/i.test(e.where) ? `(${qualify(e.where, e.table)})` : qualify(e.where, e.table)); read.push(['조건', h.word]); }
    }
    // ---- 이름(값) 조건. 같은 컬럼이면 IN
    const vals = {};
    for (const h of s.hits) if (h.es[0].kind === 'value') (vals[h.es[0].table + '.' + h.es[0].col] ||= new Set()).add(h.es[0].term);
    for (const [k, v] of Object.entries(vals)) {
      const [t, c] = k.split('.'), l = [...v];
      if (reach(t, l[0])) { where.push(`${TABLES[t].alias}.${c} ${l.length > 1 ? `IN (${l.map(x => `'${x}'`).join(', ')})` : `= '${l[0]}'`}`); read.push(['조건', l.join(', ')]); }
    }
    // ---- 기간
    if (f.span || f.time) {
      const d = all('date').map(h => h.es.find(e => e.kind === 'date' && e.table === main)).find(Boolean), col = d ? qualify(d.expr, main) : TABLES[main].date && `${A}.${TABLES[main].date}`;
      if (!col) out.error ||= `${TABLES[main].name} 자료에는 날짜가 없습니다.`;
      if (f.span) { where.push(`${col} >= ${dayText(f.span.from)}`, `${col} < ${dayText(f.span.to)}`); read.push(['기간', `${f.span.say} (${f.span.from}부터 ${f.span.to} 전까지${d ? ', ' + d.term + ' 기준' : ''})`]); }
      f.col = col;
    }
    // ---- 묶는 기준. 값으로 이미 하나를 고른 컬럼은 묶지 않는다
    const groups = [];
    if (f.time) { const say = { Y: '연도', Q: '분기', M: '월', D: '날짜' }[f.time]; groups.push([f.time === 'Q' ? `TO_CHAR(${f.col}, 'YYYY') || '-Q' || TO_CHAR(${f.col}, 'Q')` : `TO_CHAR(${f.col}, '${{ Y: 'YYYY', M: 'YYYY-MM', D: 'YYYY-MM-DD' }[f.time]}')`, say]); read.push(['묶기', say + '별']); }
    const distinct = f.count && f.each && dims.length && !dims.some(d => d.each) ? dims[0] : null;   // 거래처는 몇 곳?
    const seen = new Set();
    for (const d of dims) {
      if (d === distinct || seen.has(d.e.expr + d.e.table)) continue;
      seen.add(d.e.expr + d.e.table);
      if (!d.each && vals[`${d.e.table}.${d.e.expr}`]) continue;
      if (reach(d.e.table, d.word)) { groups.push([qualify(d.e.expr, d.e.table), d.word]); read.push(['묶기', d.word + '별']); }
    }
    if (distinct) reach(distinct.e.table, distinct.word);
    // ---- 숫자
    const row = metric ? qualify(metric.expr, main) : null, agg = f.count ? 'COUNT' : f.agg || metric?.agg || 'SUM';
    let value = null, name = '';
    if (distinct) { value = main === distinct.e.table ? 'COUNT(*)' : `COUNT(DISTINCT ${qualify(distinct.e.expr, distinct.e.table)})`; name = distinct.word + '수'; read.push(['숫자', distinct.word + ' 수']); }
    else if (f.count) { value = 'COUNT(*)'; name = '건수'; read.push(['숫자', (metric ? metric.term + ' ' : '') + '건수']); }
    else if (metric) { value = AGG[agg][1](row); name = agg === 'AVG' ? '평균' + metric.term.replace(/\s/g, '') : metric.term; read.unshift(['숫자', `${metric.term} ${AGG[agg][0]} = ${metric.expr}${metric.where ? ` (조건 ${metric.where})` : ''}`]); }
    else if (fact) { out.error ||= '무엇을 더할지 찾지 못했습니다. "건수"나 "비용"처럼 구할 숫자를 넣어 보세요.'; }
    // 아무 순서로나 뽑은 이름이나 전체 합계는 순위의 답처럼 보인다. 답하지 않는다
    if ((f.top || f.sort) && !value) out.error ||= '무엇으로 순위를 매길지 찾지 못했습니다.';
    if (f.top && !groups.length) out.error ||= '무엇의 순위인지 찾지 못했습니다. "거래처"나 "부서"처럼 줄 세울 것을 넣어 보세요.';
    if (out.error) return out;
    const cond = []; let having = '';
    if (f.limit) {
      read.push(['조건', f.limit.say]);
      if (groups.length && value) having = `${value} ${f.limit.op} ${f.limit.n}`; else if (row) cond.push(`${row} ${f.limit.op} ${f.limit.n}`); else out.unknown.push(f.limit.say);
    }
    const w = [...new Set([...where, ...cond])];
    const lines = [`SELECT ${[...groups.map(([x, n]) => `${x} AS ${asName(n)}`), ...(value ? [`${value} AS ${asName(name)}`] : [])].join(', ')}`, `  FROM ${main} ${A}`,
      ...[...joins].map(t => `  JOIN ${t} ${TABLES[t].alias} ON ${TABLES[t].alias}.${TABLES[t].pk} = ${A}.${TABLES[t].pk}`), ...w.map((c, i) => `${i ? '   AND' : ' WHERE'} ${c}`)];
    if (groups.length) lines.push(` GROUP BY ${groups.map(g => g[0]).join(', ')}`);
    if (having) lines.push(`HAVING ${having}`);
    const order = [];
    if (value && groups.length && (f.top || f.sort || !f.time)) order.push(`${asName(name)} ${(f.top?.up || f.sort?.up) ? 'ASC' : 'DESC'}`);
    if (groups.length) order.push(asName(groups[0][1]));
    if (order.length) lines.push(` ORDER BY ${order.join(', ')}`);
    if (f.top && groups.length) { lines.push(` FETCH FIRST ${f.top.n} ROWS ONLY`); read.push(['순위', `${f.top.up ? '작은' : '큰'} 순서로 ${f.top.n}개`]); }
    return { ...out, sql: lines.join('\n') + ';' };
  }

  // ================================================================ 등록하기 전 확인
  /* 저장된 값이나 가져온 파일에서 아는 칸만 남긴다. 모양이 틀리면 null */
  function clean(e) {
    if (!e || typeof e !== 'object' || !Object.hasOwn(KINDS, e.kind) || typeof e.term !== 'string') return null;
    const text = v => typeof v === 'string' ? v.trim() : '', r = { id: text(e.id), term: text(e.term).replace(/\s+/g, ' '), kind: e.kind, say: text(e.say), also: (Array.isArray(e.also) ? e.also : []).map(text).filter(Boolean) };
    for (const [k] of KINDS[e.kind].fields) r[k] = text(e[k]);
    if (!r.term || KINDS[e.kind].fields.some(([k, , how, must]) => (must && !r[k]) || (r[k] && how === 'table' && !Object.hasOwn(TABLES, r[k])) || (r[k] && how === 'agg' && !Object.hasOwn(AGG, r[k])))) return null;
    return r;
  }
  /* 등록할 수 없으면 이유를, 괜찮으면 ''를 준다. mine: 이미 등록한 것들(고치는 중인 것은 빼고), dict: 켜진 사전 */
  function refuse(e, mine, dict) {
    if (!e.term) return '말을 적어 주세요.';
    for (const [k, name, , must] of KINDS[e.kind].fields) if (must && !e[k]) return `'${name}' 칸을 채워 주세요.`;
    for (const t of [e.term, ...e.also]) {
      if (!/^[가-힣A-Za-z0-9][가-힣A-Za-z0-9·&_ -]*$/.test(t) || t.split(' ').length > 3) return `'${t}': 한글·영문·숫자로, 세 낱말까지만 쓸 수 있습니다.`;
      if (e.kind !== 'note' && fixed(t).text.replace(/\s/g, '') !== t.replace(/\s/g, '')) return `'${t}': 기간·개수·순위를 나타내는 말이 들어 있어 사전에 넣을 수 없습니다.`;
    }
    if (e.kind === 'note' && !e.say) return '설명을 적어 주세요.';
    if (e.kind === 'synonym') {
      const s = scan(e.to, dict.filter(x => x.id !== e.id && x.term !== e.term));
      if (!s.hits.length || s.unknown.length) return `원래 말 '${e.to}'을(를) 사전에서 찾지 못했습니다. 먼저 그 말을 등록하세요.`;
    }
    return mine.some(x => x.term === e.term && x.kind === e.kind && x.table === e.table) ? `'${e.term}'은(는) 이미 등록했습니다. 있는 것을 고치세요.` : '';
  }
  /* 조회만 받는다. 문장이 여러 개이거나 SELECT가 아니면 이유를 준다. split은 Ora.split */
  function guard(sql, split) {
    const l = split(sql);
    return !l.length ? '실행할 SQL이 없습니다.' : l.length > 1 ? 'SQL은 한 문장만 실행합니다.' : /^(SELECT|WITH)$/.test(l[0].toks[0].t) ? '' : '조회(SELECT)만 실행합니다.';
  }

  // ================================================================ 외부 AI에 붙여넣을 글
  const describe = e => e.kind === 'synonym' ? `- ${e.term}: '${e.to}'와 같은 말` : e.kind === 'note' ? `- ${e.term}: ${e.say}`
    : `- ${[e.term, ...(e.also || [])].join(', ')} [${KINDS[e.kind].name}] ${e.table}: ${e.kind === 'metric' ? `${e.agg}(${e.expr})${e.where ? ' WHERE ' + e.where : ''}` : e.where || e.expr}${e.say ? ' — ' + e.say : ''}`;
  /* items: [{ id, q }] */
  function prompt(items, dict) {
    return [`아래 질문을 오라클 SQL로 바꿔 주세요. 오늘은 ${TODAY}이고, 상대적인 기간(올해, 이번 달)은 이 날짜로 계산합니다.`, '', '[규칙]', '- SELECT 문만 씁니다. 표에 없는 테이블이나 컬럼은 쓰지 않습니다.', '- 업무 용어는 [지식사전]의 정의를 그대로 따릅니다.', '- 질문이 요구한 컬럼만 출력합니다. "거래처별"이면 거래처 이름과 숫자 두 개입니다.', '- 월은 YYYY-MM, 분기는 YYYY-Q1 모양의 글자로 출력합니다. 평균은 원 단위로 반올림합니다.',
      `- 답은 설명 없이 아래 모양으로만 씁니다.`, `-- ${items[0].id}`, 'SELECT ...;', '', '[테이블]', ...Object.entries(TABLES).map(([t, x]) => `${t} (${x.name}): ${x.cols.map(c => `${c[0]} ${c[1]} ${c[3]}`).join(', ')}`), '', '[지식사전]', ...dict.map(describe), '', '[질문]', ...items.map(i => `-- ${i.id}\n${i.q}`)].join('\n');
  }
  /* 붙여넣은 답을 { 번호: SQL }로 나눈다. 번호 줄이 없으면 전체를 하나로 본다 */
  function answers(text, only) {
    const t = text.replace(/^\s*```\w*\s*$/gm, ''), parts = t.split(/^\s*--\s*([A-Z]\d+)\b.*$/m), out = {};
    for (let i = 1; i < parts.length; i += 2) if (parts[i + 1].trim()) out[parts[i]] = parts[i + 1].trim();
    if (!Object.keys(out).length && only && t.trim()) out[only] = t.trim();
    return out;
  }
  const ENGINES = [
    { key: 'rule', name: '사전 규칙', auto: true, help: '지식사전만 보고 이 브라우저 안에서 바꿉니다. 인터넷이 없어도 됩니다.', ask },
    { key: 'paste', name: '외부 AI (복사·붙여넣기)', auto: false, help: '질문과 사전을 복사해 쓰는 AI에 붙여넣고, 받은 SQL을 여기에 붙이면 실행하고 채점합니다.' }
  ];

  // ================================================================ 평가
  /* 답 비교: 컬럼 이름과 순서, 행 순서는 보지 않는다. 엔진마다 쓰는 별칭이 다르기 때문이다 */
  function same(a, b) {
    const cell = v => v == null ? '∅' : typeof v === 'number' ? String(+v.toPrecision(10)) : String(v).replace(/ 00:00:00$/, ''), key = r => JSON.stringify(r.map(cell).sort());
    return a.rows.length === b.rows.length && a.columns.length === b.columns.length && a.rows.map(key).sort().join('\n') === b.rows.map(key).sort().join('\n');
  }
  const P = 'SUM(P.AMOUNT - P.PAID_AMOUNT)', LEFT = 'P.AMOUNT > P.PAID_AMOUNT', V = 'JOIN VENDOR V ON V.VENDOR_ID =', DJ = 'JOIN DEPT D ON D.DEPT_ID =', AJ = 'JOIN ACCOUNT A ON A.ACCT_CD =';
  const during = (c, a, b) => `${c} >= DATE '${a}' AND ${c} < DATE '${b}'`;
  const EVAL = [
    ['합계', '총 미지급금은 얼마야?', `SELECT ${P} FROM PAYABLE P WHERE ${LEFT}`],
    ['기간', '3분기 미지급금 거래처별로', `SELECT V.VENDOR_NAME, ${P} FROM PAYABLE P ${V} P.VENDOR_ID WHERE ${LEFT} AND ${during('P.INV_DATE', '2026-07-01', '2026-10-01')} GROUP BY V.VENDOR_NAME`],
    ['기간', '올해 월별 매출', `SELECT TO_CHAR(SALE_DATE, 'YYYY-MM'), SUM(AMOUNT) FROM RECEIVABLE WHERE ${during('SALE_DATE', '2026-01-01', '2027-01-01')} GROUP BY TO_CHAR(SALE_DATE, 'YYYY-MM')`],
    ['기간', '지난달 비용을 부서별로 보여줘', `SELECT D.DEPT_NAME, SUM(S.AMOUNT) FROM SLIP S ${DJ} S.DEPT_ID WHERE S.STATUS = '승인' AND ${during('S.SLIP_DATE', '2026-11-01', '2026-12-01')} GROUP BY D.DEPT_NAME`],
    ['순위', '미수금이 가장 많은 거래처는?', `SELECT V.VENDOR_NAME, SUM(R.AMOUNT - R.RECEIVED_AMOUNT) AS X FROM RECEIVABLE R ${V} R.VENDOR_ID GROUP BY V.VENDOR_NAME ORDER BY X DESC FETCH FIRST 1 ROWS ONLY`],
    ['조건', '영업1팀의 올해 접대비는 얼마야?', `SELECT SUM(S.AMOUNT) FROM SLIP S WHERE S.STATUS = '승인' AND S.DEPT_ID = 'D110' AND S.ACCT_CD = '8110' AND ${during('S.SLIP_DATE', '2026-01-01', '2027-01-01')}`],
    ['조건', '반려된 전표는 몇 건이야?', "SELECT COUNT(*) FROM SLIP WHERE STATUS = '반려'"],
    ['순위', '상반기 매출 상위 3개 거래처', `SELECT V.VENDOR_NAME, SUM(R.AMOUNT) AS X FROM RECEIVABLE R ${V} R.VENDOR_ID WHERE ${during('R.SALE_DATE', '2026-01-01', '2026-07-01')} GROUP BY V.VENDOR_NAME ORDER BY X DESC FETCH FIRST 3 ROWS ONLY`],
    ['조건', '연체된 미지급금 거래처별로', `SELECT V.VENDOR_NAME, ${P} FROM PAYABLE P ${V} P.VENDOR_ID WHERE ${LEFT} AND P.DUE_DATE < DATE '2026-12-26' GROUP BY V.VENDOR_NAME`],
    ['기간', '이번 달 만기인 미지급금 합계', `SELECT ${P} FROM PAYABLE P WHERE ${LEFT} AND ${during('P.DUE_DATE', '2026-12-01', '2027-01-01')}`],
    ['조건', '서울 지역 거래처별 매출', `SELECT V.VENDOR_NAME, SUM(R.AMOUNT) FROM RECEIVABLE R ${V} R.VENDOR_ID WHERE V.REGION = '서울' GROUP BY V.VENDOR_NAME`],
    ['기간', '올해 분기별 비용', `SELECT TO_CHAR(SLIP_DATE, 'YYYY') || '-Q' || TO_CHAR(SLIP_DATE, 'Q'), SUM(AMOUNT) FROM SLIP WHERE STATUS = '승인' AND ${during('SLIP_DATE', '2026-01-01', '2027-01-01')} GROUP BY TO_CHAR(SLIP_DATE, 'YYYY') || '-Q' || TO_CHAR(SLIP_DATE, 'Q')`],
    ['합계', '부서별 계정과목별 비용', `SELECT D.DEPT_NAME, A.ACCT_NAME, SUM(S.AMOUNT) FROM SLIP S ${DJ} S.DEPT_ID ${AJ} S.ACCT_CD WHERE S.STATUS = '승인' GROUP BY D.DEPT_NAME, A.ACCT_NAME`],
    ['합계', '전표 평균 금액은?', 'SELECT ROUND(AVG(AMOUNT)) FROM SLIP'],
    ['조건', '미지급금이 1000만원 이상인 거래처', `SELECT V.VENDOR_NAME, ${P} FROM PAYABLE P ${V} P.VENDOR_ID WHERE ${LEFT} GROUP BY V.VENDOR_NAME HAVING ${P} >= 10000000`],
    ['기간', '작년 매출 합계', `SELECT SUM(AMOUNT) FROM RECEIVABLE WHERE ${during('SALE_DATE', '2025-01-01', '2026-01-01')}`],
    ['기간', '10월부터 12월까지 매출', `SELECT SUM(AMOUNT) FROM RECEIVABLE WHERE ${during('SALE_DATE', '2026-10-01', '2027-01-01')}`],
    ['조건', '200만원 이상 전표는 몇 건이야?', 'SELECT COUNT(*) FROM SLIP WHERE AMOUNT >= 2000000'],
    ['기간', '최근 30일 비용은?', `SELECT SUM(AMOUNT) FROM SLIP WHERE STATUS = '승인' AND ${during('SLIP_DATE', '2026-11-27', '2026-12-27')}`],
    ['합계', '거래처는 모두 몇 곳이야?', 'SELECT COUNT(*) FROM VENDOR'],
    ['합계', '지역별 미수금', `SELECT V.REGION, SUM(R.AMOUNT - R.RECEIVED_AMOUNT) FROM RECEIVABLE R ${V} R.VENDOR_ID WHERE R.AMOUNT > R.RECEIVED_AMOUNT GROUP BY V.REGION`],
    ['순위', '지급액이 가장 적은 부서', `SELECT D.DEPT_NAME, SUM(P.PAID_AMOUNT) AS X FROM PAYABLE P ${DJ} P.DEPT_ID GROUP BY D.DEPT_NAME ORDER BY X FETCH FIRST 1 ROWS ONLY`],
    ['사전', '외상값이 제일 많은 업체는?', `SELECT V.VENDOR_NAME, ${P} AS X FROM PAYABLE P ${V} P.VENDOR_ID WHERE ${LEFT} GROUP BY V.VENDOR_NAME ORDER BY X DESC FETCH FIRST 1 ROWS ONLY`],
    ['사전', '올해 부서별 출장비', `SELECT D.DEPT_NAME, SUM(S.AMOUNT) FROM SLIP S ${DJ} S.DEPT_ID WHERE S.STATUS = '승인' AND S.ACCT_CD = '8120' AND ${during('S.SLIP_DATE', '2026-01-01', '2027-01-01')} GROUP BY D.DEPT_NAME`],
    ['사전', '수도권 거래처별 매출', `SELECT V.VENDOR_NAME, SUM(R.AMOUNT) FROM RECEIVABLE R ${V} R.VENDOR_ID WHERE V.REGION IN ('서울', '경기') GROUP BY V.VENDOR_NAME`],
    ['사전', '이번 달 법카 비용', `SELECT SUM(AMOUNT) FROM SLIP WHERE STATUS = '승인' AND PAY_TYPE = '법인카드' AND ${during('SLIP_DATE', '2026-12-01', '2027-01-01')}`],
    ['복잡', '작년 대비 올해 매출 증감액', "SELECT SUM(CASE WHEN TO_CHAR(SALE_DATE, 'YYYY') = '2026' THEN AMOUNT ELSE -AMOUNT END) FROM RECEIVABLE WHERE SALE_DATE >= DATE '2025-01-01' AND SALE_DATE < DATE '2027-01-01'"],
    ['복잡', '전체 비용에서 접대비가 차지하는 비율(%)을 소수 첫째 자리까지', "SELECT ROUND(SUM(CASE WHEN ACCT_CD = '8110' THEN AMOUNT END) / SUM(AMOUNT) * 100, 1) FROM SLIP WHERE STATUS = '승인'"],
    ['복잡', '매출이 없는 거래처 이름', 'SELECT VENDOR_NAME FROM VENDOR V WHERE NOT EXISTS (SELECT 1 FROM RECEIVABLE R WHERE R.VENDOR_ID = V.VENDOR_ID)'],
    ['복잡', '부서별로 비용이 가장 큰 계정과목과 금액', `SELECT DEPT_NAME, ACCT_NAME, X FROM (SELECT D.DEPT_NAME, A.ACCT_NAME, SUM(S.AMOUNT) AS X, RANK() OVER (PARTITION BY D.DEPT_NAME ORDER BY SUM(S.AMOUNT) DESC) AS R FROM SLIP S ${DJ} S.DEPT_ID ${AJ} S.ACCT_CD WHERE S.STATUS = '승인' GROUP BY D.DEPT_NAME, A.ACCT_NAME) WHERE R = 1`]
  ].map(([type, q, sql], i) => ({ id: 'Q' + two(i + 1), type, q, sql }));
  const TYPES = { 합계: '합계·평균', 기간: '기간', 조건: '조건', 순위: '순위', 사전: '사전에 말을 등록해야 풀림', 복잡: '비교·비율처럼 복잡함', 내것: '내가 추가한 것' };

  return { TODAY, TABLES, KINDS, ENGINES, EVAL, TYPES, AGG, base, dictOf, problem, ready, qualify, ask, scan, prompt, answers, same, describe, clean, refuse, guard };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Erp;
