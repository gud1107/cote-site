'use strict';
/* SQL 튜닝 연습장의 문제 10개와 채점 규칙. 화면은 tune.js, 확인은 test/tune.mjs.
   실행계획은 브라우저에서 만들 수 없어 미리 적어 둔 것이다. 숫자는 이런 상황에서 흔히 나오는 크기로 정했다.
   공개 주소에 올라가므로 회사 이름은 적지 않는다(build.mjs가 확인한다). */
const Tune = (() => {
  // ---------------------------------------------------------------- 테이블
  const COLS = {
    TX: [['TX_ID', 'NUMBER', false, '거래 번호 (PK)'], ['DEPT_ID', 'VARCHAR2(4)', false, '부서 코드'], ['ACCT_NO', 'VARCHAR2(10)', false, '계좌 번호'], ['TX_DATE', 'DATE', false, '거래 일시 (시각까지 들어 있음)'], ['AMOUNT', 'NUMBER', false, '금액'], ['STATUS', 'VARCHAR2(6)', false, "'승인' 또는 '취소'"]],
    ACCT: [['ACCT_NO', 'VARCHAR2(10)', false, '계좌 번호 (PK, 글자)'], ['OWNER', 'VARCHAR2(30)', false, '예금주'], ['BALANCE', 'NUMBER', false, '잔액']],
    DEPT: [['DEPT_ID', 'VARCHAR2(4)', false, '부서 코드 (PK)'], ['DEPT_NAME', 'VARCHAR2(30)', false, '부서 이름']],
    CUST: [['CUST_ID', 'NUMBER', false, '고객 번호 (PK)'], ['CUST_NAME', 'VARCHAR2(30)', false, '고객 이름'], ['GRADE', 'VARCHAR2(6)', false, '등급']],
    ORD: [['ORD_ID', 'NUMBER', false, '주문 번호 (PK)'], ['CUST_ID', 'NUMBER', false, '고객 번호'], ['ORD_DATE', 'DATE', false, '주문 일시'], ['AMOUNT', 'NUMBER', false, '주문 금액']],
    PROD: [['PROD_ID', 'NUMBER', false, '상품 번호 (PK)'], ['PROD_NAME', 'VARCHAR2(30)', false, '상품 이름']],
    ORD_ITEM: [['ITEM_ID', 'NUMBER', false, '주문 상세 번호 (PK)'], ['PROD_ID', 'NUMBER', false, '상품 번호'], ['QTY', 'NUMBER', false, '수량']]
  };
  COLS.TX_2025 = COLS.TX_2026 = COLS.TX;

  // ---------------------------------------------------------------- 데이터. 씨앗이 같으면 언제나 같다
  function random(seed) {
    let a = seed;
    const next = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const r = { int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: l => l[r.int(0, l.length - 1)], is: p => next() < p, mix: l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l; } };
    return r;
  }
  const pad = n => String(n).padStart(2, '0');
  const DEPTS = ['D111', 'D112', 'D121', 'D122'], NAMES = ['김하나', '이두리', '박세나', '최다온', '정오름', '강여울', '조일곱', '윤여덟', '장아홉', '임열매', '한가람', '오늘봄'];
  const when = r => `${r.is(.2) ? '2025-12' : r.is(.25) ? '2026-02' : '2026-01'}-${pad(r.int(1, 28))} ${pad(r.int(0, 23))}:${pad(r.int(0, 59))}:00`;
  const SIZE = [12, 25, 45, 80];
  /* 경계 시각(그날 0시, 23:59:59, 다음 날 0시, 다음 달 0시)은 언제나 넣는다 */
  const EDGE = ['2026-01-15 00:00:00', '2026-01-15 23:59:59', '2026-01-16 00:00:00', '2026-01-14 23:59:59', '2026-01-01 00:00:00', '2026-02-01 00:00:00'];
  const txRows = (r, n, from = 101) => r.mix(Array.from({ length: n }, (_, i) => [from + i, i < 7 ? 'D111' : r.pick(DEPTS), String(1000200 + r.int(0, 30)), EDGE[i] || when(r), r.int(1, 90) * 1000, i === 1 || i === 6 || r.is(.25) ? '취소' : '승인']));
  const custRows = (r, n) => r.mix(Array.from({ length: n }, (_, i) => [1 + i, NAMES[i % 12] + (i < 12 ? '' : i), r.pick(['일반', '우수', 'VIP'])]));
  const ordRows = (r, n, c) => r.mix(Array.from({ length: n }, (_, i) => [5001 + i, r.int(1, Math.max(2, c - 2)), EDGE[i] || when(r), r.int(1, 50) * 1000]));   // 마지막 두 고객은 주문이 없다

  // ---------------------------------------------------------------- 고친 SQL 읽기
  /* 주석과 따옴표 안 글자를 지우고 대문자로 바꾼다. 모양 검사는 이 글자로만 한다 */
  const mask = s => s.replace(/\/\*[\s\S]*?\*\/|--[^\n]*|'(?:[^']|'')*'/g, m => m[0] === "'" ? "''" : ' ').replace(/"/g, '').toUpperCase();
  const blank = s => s.replace(/[^\n]/g, ' ');
  /* 편집기 글자를 CREATE INDEX 들과 SELECT 하나로 나눈다. split은 Ora.split. 줄 번호가 그대로이게 SELECT 앞은 비운다 */
  function parse(p, code, split) {
    const idx = [], list = split(code), rest = [];
    const bad = (s, ko) => { throw Object.assign(new Error('CREATE INDEX 문을 읽을 수 없습니다.'), { line: s.line, ko }); };
    for (const s of list) {
      const t = mask(code.slice(s.from, s.to)).trim();
      if (!/^CREATE\b/.test(t)) { rest.push(s); continue; }
      const m = t.match(/^CREATE\s+(?:UNIQUE\s+)?INDEX\s+([\w$#]+)\s+ON\s+([\w$#]+)\s*\(([\s\S]+)\)\s*;?$/);
      if (!m) bad(s, '모양: CREATE INDEX 이름 ON 테이블 (컬럼1, 컬럼2);');
      const cols = m[3].split(',').map(c => c.trim().replace(/\s+(ASC|DESC)$/, ''));
      if (!p.tables.includes(m[2])) bad(s, `이 문제에 ${m[2]} 테이블은 없습니다. 있는 테이블: ${p.tables.join(', ')}`);
      const no = cols.find(c => /^[\w$#]*$/.test(c) && !COLS[m[2]].some(x => x[0] === c));
      if (no != null) bad(s, no ? `${m[2]} 테이블에 ${no} 컬럼이 없습니다.` : '쉼표 앞뒤에 컬럼 이름이 빠졌습니다.');
      if (p.indexes.some(x => x[0] === m[1])) bad(s, `${m[1]}은(는) 이미 있는 인덱스 이름입니다. 다른 이름을 쓰세요.`);
      idx.push({ name: m[1], table: m[2], cols });
    }
    const last = rest[rest.length - 1];
    if (!last) return { idx, sql: '', text: '', raw: '' };
    const raw = code.slice(last.from, last.to);
    return { idx, raw, text: mask(raw), sql: blank(code.slice(0, last.from)) + raw, many: rest.length > 1 };
  }

  // 규칙 하나: [맞는가, 무엇을 봤나, 틀렸을 때 할 말]
  const rule = (ok, name, say) => ({ ok: !!ok, name, say });
  const noIndex = q => rule(!q.idx.length, '새 인덱스 없이 고쳤다', '이 문제는 인덱스를 새로 만들지 않고 SQL만 고칩니다. CREATE INDEX 문을 지우세요.');
  const wrapped = (q, c) => [...q.text.matchAll(new RegExp(`([A-Z_]\\w*)\\s*\\(\\s*(?:\\w+\\.)?${c}\\b`, 'g'))].some(m => !['AND', 'OR', 'WHERE', 'NOT', 'ON', 'IN', 'WHEN', 'BY', 'SELECT'].includes(m[1])) || new RegExp(`\\b${c}\\s*(\\+|-|\\|\\|)`).test(q.text);
  /* SELECT 목록 안에 (SELECT …)가 있는가 */
  function scalar(text) {
    const t = text.match(/\w+|[()]/g) || [], open = [];   // open: 괄호 깊이마다 지금 SELECT 목록 안인지
    let list = false;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '(') { if (t[i + 1] === 'SELECT' && (list || open.some(Boolean))) return true; open.push(list); list = false; }
      else if (t[i] === ')') list = open.pop() || false;
      else if (t[i] === 'SELECT') list = true;
      else if (t[i] === 'FROM') list = false;
    }
    return false;
  }
  const uses = (q, t) => (q.text.match(new RegExp(`(?:\\bFROM|\\bJOIN|,)\\s*${t}\\b(?!\\s*\\.)`, 'g')) || []).length;
  const alias = (q, t) => { const m = q.text.match(new RegExp(`(?:\\bFROM|\\bJOIN|,)\\s*${t}\\b(?:\\s+(?!(?:JOIN|INNER|LEFT|RIGHT|FULL|CROSS|ON|WHERE|GROUP|ORDER)\\b)(\\w+))?`)); return m ? m[1] || t : t; };

  // ---------------------------------------------------------------- 문제
  // plan: [깊이, 조건 표시(*), 하는 일, 이름, Starts, E-Rows, A-Rows, A-Time(초), Buffers(, Used-Tmp)]  hot: 원인이 보이는 줄 번호
  const list = [
    {
      id: 'T01', level: 1, title: '하루치 거래 조회가 21초', topic: '컬럼 가공',
      story: '1월 15일 거래를 조회하는 화면이 21초 걸립니다. TX_DATE에는 인덱스가 있습니다.',
      limit: '인덱스는 새로 만들지 않습니다. SQL만 고칩니다.',
      tables: ['TX'], stats: { TX: '5,000,000행 · 36,000블록' }, indexes: [['TX_PK', 'TX', 'TX_ID'], ['TX_IX1', 'TX', 'TX_DATE']],
      slow: `SELECT TX_ID, DEPT_ID, AMOUNT
  FROM TX
 WHERE TRUNC(TX_DATE) = TO_DATE('2026-01-15', 'YYYY-MM-DD')
 ORDER BY TX_ID;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 4520, 21.4, 36012], [1, '', 'SORT ORDER BY', '', 1, 50000, 4520, 21.4, 36012], [2, '*', 'TABLE ACCESS FULL', 'TX', 1, 50000, 4520, 21.38, 36012]],
      pred: [`2 - filter(TRUNC(INTERNAL_FUNCTION("TX_DATE"))=TO_DATE(' 2026-01-15 00:00:00', 'syyyy-mm-dd hh24:mi:ss'))`], hot: [2],
      causes: [
        ['TX_DATE에 인덱스가 없다', '인덱스 목록에 TX_IX1 (TX_DATE)가 있습니다. 있는데도 못 쓴 이유를 찾아야 합니다.'],
        ['ORDER BY 정렬이 오래 걸린다', '정렬한 것은 4,520행뿐입니다. A-Time을 보면 21.38초가 이미 2번 줄(TABLE ACCESS FULL)에서 지나갔습니다.'],
        ['인덱스 컬럼을 함수로 감싸서 인덱스를 못 쓴다', '맞습니다. 인덱스에는 TX_DATE 값이 그대로 정렬돼 있습니다. TRUNC(TX_DATE)는 거기에 없는 값이라 500만 행을 모두 읽고 하나씩 계산합니다.'],
        ['하루치 거래가 너무 많다', '하루치는 4,520행으로 전체의 0.1%도 안 됩니다. 인덱스로 읽기 좋은 양입니다.']
      ], cause: 2,
      hint: '컬럼은 그대로 두고 비교하는 값 쪽을 바꾸세요. "15일 0시부터 16일 0시 전까지"로 쓰면 됩니다.',
      fix: `SELECT TX_ID, DEPT_ID, AMOUNT
  FROM TX
 WHERE TX_DATE >= TO_DATE('2026-01-15', 'YYYY-MM-DD')
   AND TX_DATE <  TO_DATE('2026-01-15', 'YYYY-MM-DD') + 1
 ORDER BY TX_ID;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 4520, .03, 51], [1, '', 'SORT ORDER BY', '', 1, 4600, 4520, .03, 51], [2, '', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'TX', 1, 4600, 4520, .02, 51], [3, '*', 'INDEX RANGE SCAN', 'TX_IX1', 1, 4600, 4520, .01, 18]],
      afterPred: [`3 - access("TX_DATE">=TO_DATE(' 2026-01-15 00:00:00', …) AND "TX_DATE"<TO_DATE(' 2026-01-16 00:00:00', …))`],
      why: `filter가 access로 바뀐 것이 핵심입니다. filter는 읽은 뒤 버리는 조건이고, access는 읽을 곳을 찾아가는 조건입니다.
BETWEEN 15일 AND 16일로 쓰면 16일 0시 정각 거래가 섞입니다. 그래서 끝은 '16일보다 작다'로 씁니다.
TO_CHAR(TX_DATE, 'YYYYMMDD') = '20260115'도 같은 이유로 느립니다.
SQL을 못 고치는 상황이면 TRUNC(TX_DATE)로 함수 기반 인덱스를 만드는 방법도 있습니다.`,
      say: '조건절에서 컬럼을 함수로 감싸면 인덱스를 못 쓰기 때문에, 컬럼은 그대로 두고 범위 조건으로 바꿨습니다.',
      rows: (r, k) => ({ TX: txRows(r, SIZE[k]) }),
      check: q => [
        rule(!wrapped(q, 'TX_DATE'), 'TX_DATE를 함수나 계산으로 감싸지 않았다', 'TX_DATE가 아직 함수나 계산 안에 있습니다. 컬럼은 그대로 두고 오른쪽 값을 바꾸세요.'),
        rule(/\bTX_DATE\s*(>|BETWEEN\b)/.test(q.text) || /(<|<=)\s*(\w+\.)?TX_DATE\b/.test(q.text), 'TX_DATE를 범위로 비교했다', 'TX_DATE >= 시작 AND TX_DATE < 끝 모양의 범위 조건이 필요합니다.'), noIndex(q)]
    },
    {
      id: 'T02', level: 1, title: '계좌 한 건 찾는데 전체를 읽는다', topic: '암시적 형변환',
      story: '계좌 번호로 한 건을 찾는 조회가 6초 걸립니다. ACCT_NO는 기본 키(PK)라서 바로 나와야 합니다.',
      limit: '인덱스는 새로 만들지 않습니다. SQL만 고칩니다.',
      tables: ['ACCT'], stats: { ACCT: '2,000,000행 · 14,000블록' }, indexes: [['ACCT_PK', 'ACCT', 'ACCT_NO']],
      slow: `SELECT ACCT_NO, OWNER, BALANCE
  FROM ACCT
 WHERE ACCT_NO = 1000234;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 1, 6.2, 14008], [1, '*', 'TABLE ACCESS FULL', 'ACCT', 1, 1, 1, 6.2, 14008]],
      pred: ['1 - filter(TO_NUMBER("ACCT_NO")=1000234)'], hot: [1],
      causes: [
        ['글자 컬럼을 숫자와 비교해서, 오라클이 컬럼에 TO_NUMBER를 씌웠다', '맞습니다. Predicate에 TO_NUMBER("ACCT_NO")가 보입니다. SQL에는 쓰지 않았지만 글자와 숫자를 비교하면 오라클이 글자 쪽을 숫자로 바꿉니다. 결국 T01처럼 컬럼을 감싼 것과 같습니다.'],
        ['PK 인덱스가 깨졌다', '그런 흔적은 없습니다. Predicate Information에서 조건이 어떤 모양으로 바뀌었는지 보세요.'],
        ['SELECT 목록의 컬럼이 너무 많다', '컬럼 3개는 부담이 아닙니다. 1행을 찾으려고 14,008블록을 읽은 것이 문제입니다.'],
        ['통계가 오래돼 행 수를 잘못 예상했다', 'E-Rows 1, A-Rows 1로 예상이 정확합니다. 1행인 줄 알면서도 인덱스를 쓸 수 없었던 것입니다.']
      ], cause: 0,
      hint: 'ACCT_NO는 VARCHAR2입니다. 비교하는 값도 글자로 맞추세요.',
      fix: `SELECT ACCT_NO, OWNER, BALANCE
  FROM ACCT
 WHERE ACCT_NO = '1000234';
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 1, .01, 4], [1, '', 'TABLE ACCESS BY INDEX ROWID', 'ACCT', 1, 1, 1, .01, 4], [2, '*', 'INDEX UNIQUE SCAN', 'ACCT_PK', 1, 1, 1, .01, 3]],
      afterPred: [`2 - access("ACCT_NO"='1000234')`],
      why: `글자와 숫자를 비교하면 오라클은 글자를 숫자로 바꿉니다. 그래서 '글자 컬럼 = 숫자 값'은 컬럼이 감싸져 느려지고, 반대로 '숫자 컬럼 = 글자 값'은 값 쪽이 바뀌어 괜찮습니다.
글자 컬럼에 숫자가 아닌 값이 한 건이라도 있으면 ORA-01722 에러까지 납니다.
프로그램에서는 바인드 변수의 자료형이 컬럼과 다를 때 자주 생깁니다. 마이바티스라면 파라미터 타입을 봅니다.`,
      say: '실행계획의 Predicate에서 TO_NUMBER가 붙은 것을 보고 암시적 형변환을 찾아, 비교하는 값의 자료형을 컬럼에 맞췄습니다.',
      rows: (r, k) => ({ ACCT: r.mix(Array.from({ length: SIZE[k] }, (_, i) => [String(1000230 + i), r.pick(NAMES), r.int(1, 900) * 10000])) }),
      check: q => [
        rule(!wrapped(q, 'ACCT_NO'), 'ACCT_NO를 함수로 감싸지 않았다', 'ACCT_NO가 함수 안에 있으면 형변환을 직접 쓴 것과 같습니다. 값 쪽을 바꾸세요.'),
        rule(/ACCT_NO\s*(=|IN\s*\(|LIKE)\s*(''|TO_CHAR\s*\()/.test(q.text) || /(''|TO_CHAR\s*\([^()]*\))\s*=\s*(\w+\.)?ACCT_NO\b/.test(q.text), '글자끼리 비교했다', "ACCT_NO를 아직 숫자와 비교합니다. 값을 작은따옴표로 감싸 글자로 만드세요."), noIndex(q)]
    },
    {
      id: 'T03', level: 1, title: '두 해 거래를 합치는데 52초', topic: '불필요한 중복 제거',
      story: '연도별로 나뉜 거래 테이블 두 개를 합쳐 건수와 금액을 냅니다. 거래 번호(TX_ID)는 두 테이블을 통틀어 겹치지 않습니다.',
      limit: '인덱스는 새로 만들지 않습니다. SQL만 고칩니다.',
      tables: ['TX_2025', 'TX_2026'], stats: { TX_2025: '5,000,000행 · 36,000블록', TX_2026: '5,000,000행 · 36,000블록' }, indexes: [['TX_2025_PK', 'TX_2025', 'TX_ID'], ['TX_2026_PK', 'TX_2026', 'TX_ID']],
      slow: `SELECT COUNT(*) AS CNT, SUM(AMOUNT) AS TOTAL
  FROM (SELECT TX_ID, AMOUNT FROM TX_2025
        UNION
        SELECT TX_ID, AMOUNT FROM TX_2026);
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 1, 52.1, 72024, ''], [1, '', 'SORT AGGREGATE', '', 1, 1, 1, 52.1, 72024, ''], [2, '', 'VIEW', '', 1, 10000000, 10000000, 50.6, 72024, ''], [3, '', 'SORT UNIQUE', '', 1, 10000000, 10000000, 48.9, 72024, '214M'], [4, '', 'UNION-ALL', '', 1, '', 10000000, 7.3, 72024, ''], [5, '', 'TABLE ACCESS FULL', 'TX_2025', 1, 5000000, 5000000, 3.2, 36012, ''], [5, '', 'TABLE ACCESS FULL', 'TX_2026', 1, 5000000, 5000000, 3.1, 36012, '']],
      pred: [], hot: [3],
      causes: [
        ['두 테이블을 모두 FULL SCAN 해서', '전체 합계라서 모두 읽는 것이 맞습니다. 읽기는 7.3초에 끝났습니다. 그 뒤 40초가 어디로 갔는지 보세요.'],
        ['겹칠 수 없는 행인데 중복을 없애려고 1,000만 행을 정렬했다', '맞습니다. 4번 줄(7.3초)과 3번 줄(48.9초)의 차이가 SORT UNIQUE에 든 시간입니다. 들어간 1,000만 행이 그대로 나왔으니 없앤 중복은 한 건도 없습니다.'],
        ['COUNT와 SUM을 같이 계산해서', '집계(1번 줄)는 읽으면서 한 번에 끝납니다. 여기서 늘어난 시간은 1.5초입니다.'],
        ['TX_ID에 인덱스가 없어서', 'PK 인덱스가 있습니다. 전체를 더하는 쿼리에서는 인덱스가 도움이 되지 않습니다.']
      ], cause: 1,
      hint: 'UNION은 합친 뒤 중복을 없앱니다. 중복이 없는 것이 확실하면 그 일을 빼세요.',
      fix: `SELECT COUNT(*) AS CNT, SUM(AMOUNT) AS TOTAL
  FROM (SELECT TX_ID, AMOUNT FROM TX_2025
        UNION ALL
        SELECT TX_ID, AMOUNT FROM TX_2026);
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 1, 8.4, 72024, ''], [1, '', 'SORT AGGREGATE', '', 1, 1, 1, 8.4, 72024, ''], [2, '', 'VIEW', '', 1, 10000000, 10000000, 7.4, 72024, ''], [3, '', 'UNION-ALL', '', 1, '', 10000000, 7.3, 72024, ''], [4, '', 'TABLE ACCESS FULL', 'TX_2025', 1, 5000000, 5000000, 3.2, 36012, ''], [4, '', 'TABLE ACCESS FULL', 'TX_2026', 1, 5000000, 5000000, 3.1, 36012, '']],
      afterPred: [],
      why: `이 문제는 Buffers가 그대로인데 시간만 줄어듭니다. 읽는 양이 아니라 정렬이 원인이었기 때문입니다. Used-Tmp 214M은 메모리가 모자라 디스크 임시 공간까지 썼다는 뜻입니다.
UNION ALL로 바꾸기 전에는 두 집합이 정말 겹치지 않는지 확인해야 합니다. 겹치면 결과가 달라집니다. 여기서는 TX_ID가 통틀어 하나뿐이라 안전합니다.
습관처럼 붙인 DISTINCT도 같은 문제를 만듭니다.`,
      say: '두 집합이 겹칠 수 없다는 것을 키로 확인하고 UNION을 UNION ALL로 바꿔 정렬을 없앴습니다.',
      rows: (r, k) => ({ TX_2025: txRows(r, SIZE[k]).map(x => [x[0], x[1], x[2], x[3].replace(/^\d{4}/, '2025'), x[4], x[5]]), TX_2026: txRows(r, SIZE[k] + 3, 901) }),
      check: q => [
        rule(!/\bUNION\b(?!\s+ALL\b)/.test(q.text), '중복을 없애는 UNION이 없다', 'UNION이 아직 남아 있습니다. UNION은 언제나 중복을 없애는 정렬을 합니다.'),
        rule(!/\b(DISTINCT|UNIQUE|GROUP\s+BY)\b/.test(q.text), '다른 중복 제거도 없다', 'DISTINCT나 GROUP BY로 중복을 없애면 같은 정렬이 다시 생깁니다.'), noIndex(q)]
    },
    {
      id: 'T04', level: 2, title: '부서의 한 달 거래에 맞는 인덱스', topic: '복합 인덱스 순서',
      story: '부서 하나의 한 달 거래를 보는 화면입니다. TX_IX2에 TX_DATE가 들어 있는데도 전체를 읽습니다.',
      limit: 'SELECT 문은 그대로 두고, 위에 CREATE INDEX 문을 하나 적습니다.',
      tables: ['TX'], stats: { TX: '5,000,000행 · 36,000블록. 부서 70개, 한 달 약 140,000건' }, indexes: [['TX_PK', 'TX', 'TX_ID'], ['TX_IX2', 'TX', 'ACCT_NO, TX_DATE']],
      slow: `SELECT TX_ID, TX_DATE, AMOUNT
  FROM TX
 WHERE DEPT_ID = 'D111'
   AND TX_DATE >= TO_DATE('2026-01-01', 'YYYY-MM-DD')
   AND TX_DATE <  TO_DATE('2026-02-01', 'YYYY-MM-DD')
 ORDER BY TX_DATE, TX_ID;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 2012, 19.7, 36012], [1, '', 'SORT ORDER BY', '', 1, 1980, 2012, 19.7, 36012], [2, '*', 'TABLE ACCESS FULL', 'TX', 1, 1980, 2012, 19.69, 36012]],
      pred: [`2 - filter(("DEPT_ID"='D111' AND "TX_DATE">=TO_DATE(' 2026-01-01 00:00:00', …) AND "TX_DATE"<TO_DATE(' 2026-02-01 00:00:00', …)))`], hot: [2],
      causes: [
        ['TX_DATE를 범위로 비교해서 인덱스를 못 쓴다', '범위 조건도 인덱스를 씁니다(T01의 정답이 그랬습니다). 문제는 지금 있는 인덱스의 모양입니다.'],
        ['ORDER BY에 컬럼이 두 개라서', '2,012행 정렬은 순식간입니다. 19.69초는 테이블을 읽는 데 지나갔습니다.'],
        ['조건에 맞는 행이 많아서 전체를 읽는 편이 낫다', '2,012행은 전체의 0.04%입니다. 맞는 인덱스만 있으면 훨씬 적게 읽습니다.'],
        ['TX_IX2의 첫 컬럼 ACCT_NO가 조건에 없어서, 쓸 만한 인덱스가 없다', '맞습니다. (ACCT_NO, TX_DATE) 인덱스는 계좌별로 먼저 모아 둔 것입니다. 계좌를 모르면 날짜가 여기저기 흩어져 있어 찾아갈 수 없습니다. 성 없이 이름만으로 전화번호부를 찾는 것과 같습니다.']
      ], cause: 3,
      hint: "조건이 두 개입니다. '='로 비교하는 컬럼을 앞에, 범위로 비교하는 컬럼을 뒤에 두세요.",
      fix: `CREATE INDEX TX_IX3 ON TX (DEPT_ID, TX_DATE);

SELECT TX_ID, TX_DATE, AMOUNT
  FROM TX
 WHERE DEPT_ID = 'D111'
   AND TX_DATE >= TO_DATE('2026-01-01', 'YYYY-MM-DD')
   AND TX_DATE <  TO_DATE('2026-02-01', 'YYYY-MM-DD')
 ORDER BY TX_DATE, TX_ID;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 2012, .05, 921], [1, '', 'SORT ORDER BY', '', 1, 1980, 2012, .05, 921], [2, '', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'TX', 1, 1980, 2012, .04, 921], [3, '*', 'INDEX RANGE SCAN', 'TX_IX3', 1, 1980, 2012, .01, 12]],
      afterPred: [`3 - access("DEPT_ID"='D111' AND "TX_DATE">=TO_DATE(' 2026-01-01 00:00:00', …) AND "TX_DATE"<TO_DATE(' 2026-02-01 00:00:00', …))`],
      why: `(DEPT_ID, TX_DATE)이면 D111의 1월 거래가 인덱스 안에 한 덩어리로 붙어 있어 2,012건만 읽습니다.
(TX_DATE, DEPT_ID)이면 1월 전체 약 140,000건을 훑으면서 부서를 걸러야 합니다. 전체 읽기보다는 낫지만 인덱스에서 읽는 양이 약 70배입니다.
(DEPT_ID, TX_DATE, TX_ID)로 만들면 인덱스 순서가 ORDER BY와 같아져 정렬까지 없앨 수 있습니다.
인덱스는 INSERT와 UPDATE를 느리게 하므로, 자주 쓰는 다른 조회와 함께 쓸 수 있는지 보고 만듭니다.`,
      say: '등호 조건 컬럼을 앞에, 범위 조건 컬럼을 뒤에 둔 복합 인덱스로 필요한 구간만 읽게 했습니다.',
      rows: (r, k) => ({ TX: txRows(r, SIZE[k]) }),
      check: q => {
        const c = q.idx.filter(x => x.table === 'TX').map(x => x.cols.slice(0, 2).join());
        return [rule(q.idx.length > 0, 'CREATE INDEX 문이 있다', 'SELECT 위에 CREATE INDEX 이름 ON TX (컬럼, 컬럼); 을 적으세요.'),
          rule(c.includes('DEPT_ID,TX_DATE'), '= 컬럼이 앞, 범위 컬럼이 뒤에 있다', c.some(x => x.startsWith('TX_DATE,DEPT_ID')) ? '순서가 반대입니다. 날짜가 앞이면 1월 전체 약 140,000건을 훑으면서 부서를 걸러야 합니다.'
            : c.some(x => x.startsWith('DEPT_ID')) ? 'DEPT_ID 바로 뒤에 TX_DATE가 없습니다. 부서의 몇 년치 거래를 모두 읽고 날짜를 거르게 됩니다.' : '첫 컬럼은 = 로 비교하는 DEPT_ID, 둘째는 범위로 비교하는 TX_DATE여야 합니다.')];
      }
    },
    {
      id: 'T05', level: 2, title: '인덱스를 탔는데도 느리다', topic: '테이블 액세스 줄이기',
      story: '부서 하나의 취소 거래만 보는 화면입니다. 실행계획에 INDEX RANGE SCAN이 나오는데도 17초 걸립니다.',
      limit: 'SELECT 문은 그대로 두고, 위에 CREATE INDEX 문을 하나 적습니다.',
      tables: ['TX'], stats: { TX: '5,000,000행 · 36,000블록. D111 거래 72,000건, 그중 취소 340건' }, indexes: [['TX_PK', 'TX', 'TX_ID'], ['TX_IX4', 'TX', 'DEPT_ID']],
      slow: `SELECT TX_ID, TX_DATE, AMOUNT
  FROM TX
 WHERE DEPT_ID = 'D111'
   AND STATUS = '취소'
 ORDER BY TX_ID;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 340, 17.3, 31260], [1, '', 'SORT ORDER BY', '', 1, 360, 340, 17.3, 31260], [2, '*', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'TX', 1, 360, 340, 17.29, 31260], [3, '*', 'INDEX RANGE SCAN', 'TX_IX4', 1, 71400, 72000, .06, 160]],
      pred: [`2 - filter("STATUS"='취소')`, `3 - access("DEPT_ID"='D111')`], hot: [2],
      causes: [
        ['인덱스에서 읽는 시간이 길다', '인덱스(3번 줄)는 160블록, 0.06초로 끝났습니다. 그다음 줄을 보세요.'],
        ['인덱스에 STATUS가 없어서 72,000번 테이블에 갔다가 340건만 남기고 버렸다', '맞습니다. 3번 줄의 A-Rows는 72,000인데 2번 줄은 340입니다. STATUS는 테이블에 가야만 알 수 있어서, 버릴 71,660건도 모두 테이블에서 읽었습니다.'],
        ['인덱스를 쓰지 않고 FULL SCAN을 해야 한다', 'FULL SCAN은 36,012블록이라 지금(31,260)보다 더 읽습니다. 버리는 양 자체를 줄여야 합니다.'],
        ['STATUS 값이 두 가지뿐이라 인덱스에 넣어도 소용없다', '값이 두 가지여도 취소는 0.5%뿐이라 잘 걸러집니다. DEPT_ID와 함께 넣으면 340건만 남습니다.']
      ], cause: 1,
      hint: '테이블에 가기 전에 인덱스 안에서 STATUS까지 거를 수 있게 만드세요.',
      fix: `CREATE INDEX TX_IX5 ON TX (DEPT_ID, STATUS);

SELECT TX_ID, TX_DATE, AMOUNT
  FROM TX
 WHERE DEPT_ID = 'D111'
   AND STATUS = '취소'
 ORDER BY TX_ID;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 340, .04, 343], [1, '', 'SORT ORDER BY', '', 1, 360, 340, .04, 343], [2, '', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'TX', 1, 360, 340, .04, 343], [3, '*', 'INDEX RANGE SCAN', 'TX_IX5', 1, 360, 340, .01, 4]],
      afterPred: [`3 - access("DEPT_ID"='D111' AND "STATUS"='취소')`],
      why: `'인덱스를 탔다'가 끝이 아닙니다. 인덱스에서 나온 행 수와 테이블에서 남은 행 수의 차이가 크면, 그만큼 헛걸음한 것입니다.
둘 다 = 조건이라 (DEPT_ID, STATUS)와 (STATUS, DEPT_ID) 모두 340건만 읽습니다. DEPT_ID를 앞에 두면 기존 TX_IX4가 하던 일까지 맡을 수 있어, 확인한 뒤 TX_IX4를 지울 수 있습니다.
조회하는 컬럼까지 모두 인덱스에 넣으면 테이블에 아예 가지 않지만, 인덱스가 그만큼 커집니다.`,
      say: '인덱스 단계의 A-Rows와 테이블 단계의 A-Rows 차이를 보고, 걸러지는 컬럼을 인덱스에 넣어 테이블 액세스를 72,000건에서 340건으로 줄였습니다.',
      rows: (r, k) => ({ TX: txRows(r, SIZE[k]) }),
      check: q => {
        const c = q.idx.filter(x => x.table === 'TX').map(x => x.cols.slice(0, 2).sort().join());
        return [rule(q.idx.length > 0, 'CREATE INDEX 문이 있다', 'SELECT 위에 CREATE INDEX 이름 ON TX (컬럼, 컬럼); 을 적으세요.'),
          rule(c.includes('DEPT_ID,STATUS'), '두 조건 컬럼이 인덱스 맨 앞에 있다', '인덱스의 첫 두 컬럼이 DEPT_ID와 STATUS여야 인덱스 안에서 340건까지 줄어듭니다.')];
      }
    },
    {
      id: 'T06', level: 2, title: '고객 5만 명에 주문 합계 붙이기', topic: '스칼라 서브쿼리 반복',
      story: '고객 목록에 주문 합계를 붙인 보고서가 19초 걸립니다. 서브쿼리 하나만 따로 돌리면 0.01초도 안 걸립니다.',
      limit: '인덱스는 새로 만들지 않습니다. 주문이 없는 고객도 지금처럼 나와야 합니다(TOTAL은 NULL).',
      tables: ['CUST', 'ORD'], stats: { CUST: '50,000행 · 350블록', ORD: '700,000행 · 5,000블록' }, indexes: [['CUST_PK', 'CUST', 'CUST_ID'], ['ORD_PK', 'ORD', 'ORD_ID'], ['ORD_IX1', 'ORD', 'CUST_ID']],
      slow: `SELECT C.CUST_ID, C.CUST_NAME,
       (SELECT SUM(O.AMOUNT)
          FROM ORD O
         WHERE O.CUST_ID = C.CUST_ID) AS TOTAL
  FROM CUST C
 ORDER BY C.CUST_ID;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 50000, 18.9, 800532], [1, '', 'SORT AGGREGATE', '', 50000, 1, 50000, 18.6, 800180], [2, '', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'ORD', 50000, 14, 700000, 18.1, 800180], [3, '*', 'INDEX RANGE SCAN', 'ORD_IX1', 50000, 14, 700000, 1.4, 100180], [1, '', 'SORT ORDER BY', '', 1, 50000, 50000, .09, 352], [2, '', 'TABLE ACCESS FULL', 'CUST', 1, 50000, 50000, .02, 352]],
      pred: ['3 - access("O"."CUST_ID"=:B1)'], hot: [1, 2, 3],
      causes: [
        ['ORD.CUST_ID에 인덱스가 없다', '3번 줄에서 ORD_IX1을 쓰고 있습니다. 한 번은 빠릅니다. 몇 번 했는지(Starts)를 보세요.'],
        ['CUST를 FULL SCAN 해서', '모든 고객이 필요하니 맞는 방법이고, 352블록뿐입니다.'],
        ['서브쿼리가 고객 수만큼 50,000번 실행됐다', '맞습니다. Starts가 50,000입니다. 한 번에 16블록이라도 50,000번이면 800,180블록입니다. ORD 전체가 5,000블록이니 같은 테이블을 160번 읽은 셈입니다.'],
        ['SUM 대신 COUNT를 써야 한다', '집계 함수의 종류는 상관없습니다. 읽는 양이 문제입니다.']
      ], cause: 2,
      hint: 'ORD를 고객별로 한 번에 집계한 뒤(GROUP BY) 고객과 조인하세요. 주문이 없는 고객도 남아야 합니다.',
      fix: `SELECT C.CUST_ID, C.CUST_NAME, S.TOTAL
  FROM CUST C
  LEFT JOIN (SELECT CUST_ID, SUM(AMOUNT) AS TOTAL
               FROM ORD
              GROUP BY CUST_ID) S
    ON S.CUST_ID = C.CUST_ID
 ORDER BY C.CUST_ID;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 50000, .74, 5364], [1, '', 'SORT ORDER BY', '', 1, 50000, 50000, .74, 5364], [2, '*', 'HASH JOIN OUTER', '', 1, 50000, 50000, .69, 5364], [3, '', 'TABLE ACCESS FULL', 'CUST', 1, 50000, 50000, .02, 352], [3, '', 'VIEW', '', 1, 48700, 48700, .61, 5012], [4, '', 'HASH GROUP BY', '', 1, 48700, 48700, .6, 5012], [5, '', 'TABLE ACCESS FULL', 'ORD', 1, 700000, 700000, .21, 5012]],
      afterPred: ['2 - access("S"."CUST_ID"="C"."CUST_ID")'],
      why: `FULL SCAN이 두 번 나오지만 훨씬 빠릅니다. 전체를 다 쓸 때는 인덱스로 조금씩 여러 번 읽는 것보다 한 번에 읽는 편이 낫습니다.
JOIN만 쓰면 주문 없는 고객이 사라지므로 LEFT JOIN이어야 합니다.
반대로 화면에 20명만 보여 준다면 스칼라 서브쿼리가 더 빠를 수 있습니다. 20번만 실행되기 때문입니다. 몇 번 실행되는지가 기준입니다.`,
      say: 'Starts가 50,000인 것을 보고 스칼라 서브쿼리를 미리 집계한 뒤 아우터 조인하는 방식으로 바꿨습니다.',
      rows: (r, k) => { const n = [6, 9, 14, 22][k]; return { CUST: custRows(r, n), ORD: ordRows(r, SIZE[k], n) }; },
      check: q => [
        rule(!scalar(q.text), 'SELECT 목록에 서브쿼리가 없다', 'SELECT 목록에 아직 서브쿼리가 있습니다. 고객마다 한 번씩 실행됩니다.'),
        rule(/\bGROUP\s+BY\b|\bOVER\s*\(/.test(q.text) && uses(q, 'ORD') === 1, 'ORD를 한 번만 읽고 묶었다', 'ORD는 한 번만 읽고 GROUP BY로 고객별 합계를 만드세요.'), noIndex(q)]
    },
    {
      id: 'T07', level: 2, title: '부서별 마감표가 같은 테이블을 세 번 읽는다', topic: '한 번에 집계하기',
      story: '부서마다 승인 금액, 취소 금액, 전체 건수를 내는 월 마감 보고서입니다. 숫자마다 서브쿼리를 하나씩 붙였습니다.',
      limit: '인덱스는 새로 만들지 않습니다. 거래가 없는 부서도 0으로 나와야 합니다.',
      tables: ['DEPT', 'TX'], stats: { DEPT: '70행 · 5블록', TX: '5,000,000행 · 36,000블록' }, indexes: [['DEPT_PK', 'DEPT', 'DEPT_ID'], ['TX_PK', 'TX', 'TX_ID']],
      slow: `SELECT D.DEPT_ID, D.DEPT_NAME,
       NVL(A.AMT, 0) AS OK_AMT, NVL(B.AMT, 0) AS CANCEL_AMT, NVL(C.CNT, 0) AS CNT
  FROM DEPT D
  LEFT JOIN (SELECT DEPT_ID, SUM(AMOUNT) AS AMT FROM TX WHERE STATUS = '승인' GROUP BY DEPT_ID) A ON A.DEPT_ID = D.DEPT_ID
  LEFT JOIN (SELECT DEPT_ID, SUM(AMOUNT) AS AMT FROM TX WHERE STATUS = '취소' GROUP BY DEPT_ID) B ON B.DEPT_ID = D.DEPT_ID
  LEFT JOIN (SELECT DEPT_ID, COUNT(*) AS CNT FROM TX GROUP BY DEPT_ID) C ON C.DEPT_ID = D.DEPT_ID
 ORDER BY D.DEPT_ID;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 70, 33.2, 108043], [1, '', 'SORT ORDER BY', '', 1, 70, 70, 33.2, 108043], [2, '*', 'HASH JOIN OUTER', '', 1, 70, 70, 33.2, 108043], [3, '*', 'HASH JOIN OUTER', '', 1, 70, 70, 22.1, 72031], [4, '*', 'HASH JOIN OUTER', '', 1, 70, 70, 11.3, 36019], [5, '', 'TABLE ACCESS FULL', 'DEPT', 1, 70, 70, .01, 7], [5, '', 'VIEW', '', 1, 70, 68, 11.3, 36012], [6, '', 'HASH GROUP BY', '', 1, 70, 68, 11.3, 36012], [7, '*', 'TABLE ACCESS FULL', 'TX', 1, 4970000, 4972000, 9.6, 36012], [4, '', 'VIEW', '', 1, 70, 66, 10.8, 36012], [5, '', 'HASH GROUP BY', '', 1, 70, 66, 10.8, 36012], [6, '*', 'TABLE ACCESS FULL', 'TX', 1, 28000, 28000, 10.7, 36012], [3, '', 'VIEW', '', 1, 70, 68, 11.1, 36012], [4, '', 'HASH GROUP BY', '', 1, 70, 68, 11.1, 36012], [5, '', 'TABLE ACCESS FULL', 'TX', 1, 5000000, 5000000, 9.4, 36012]],
      pred: ['2 - access("C"."DEPT_ID"="D"."DEPT_ID")', '3 - access("B"."DEPT_ID"="D"."DEPT_ID")', '4 - access("A"."DEPT_ID"="D"."DEPT_ID")', `8 - filter("STATUS"='승인')`, `11 - filter("STATUS"='취소')`], hot: [8, 11, 14],
      causes: [
        ['같은 TX를 조건만 바꿔 세 번 전체 읽었다', '맞습니다. 8번, 11번, 14번 줄이 모두 TX의 TABLE ACCESS FULL이고, 각각 36,012블록입니다. 한 번 읽을 때 세 숫자를 같이 계산하면 됩니다.'],
        ['LEFT JOIN이 INNER JOIN보다 느려서', '조인하는 것은 70행뿐입니다. INNER JOIN으로 바꾸면 거래 없는 부서가 사라질 뿐 빨라지지 않습니다.'],
        ['STATUS에 인덱스가 없어서', '승인은 거래의 99%가 넘어 인덱스로 읽으면 오히려 느립니다. 전체 건수도 어차피 모두 읽어야 합니다.'],
        ['HASH GROUP BY가 메모리를 많이 써서', '묶은 결과가 70행 이하라 부담이 작습니다. 시간은 대부분 TX를 읽는 줄에서 지나갔습니다.']
      ], cause: 0,
      hint: 'SUM(CASE WHEN STATUS = … THEN AMOUNT END)를 쓰면 한 번 읽으면서 여러 숫자를 낼 수 있습니다.',
      fix: `SELECT D.DEPT_ID, D.DEPT_NAME,
       NVL(T.OK_AMT, 0) AS OK_AMT, NVL(T.CANCEL_AMT, 0) AS CANCEL_AMT, NVL(T.CNT, 0) AS CNT
  FROM DEPT D
  LEFT JOIN (SELECT DEPT_ID,
                    SUM(CASE WHEN STATUS = '승인' THEN AMOUNT END) AS OK_AMT,
                    SUM(CASE WHEN STATUS = '취소' THEN AMOUNT END) AS CANCEL_AMT,
                    COUNT(*) AS CNT
               FROM TX
              GROUP BY DEPT_ID) T
    ON T.DEPT_ID = D.DEPT_ID
 ORDER BY D.DEPT_ID;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 70, 11.9, 36019], [1, '', 'SORT ORDER BY', '', 1, 70, 70, 11.9, 36019], [2, '*', 'HASH JOIN OUTER', '', 1, 70, 70, 11.9, 36019], [3, '', 'TABLE ACCESS FULL', 'DEPT', 1, 70, 70, .01, 7], [3, '', 'VIEW', '', 1, 70, 68, 11.9, 36012], [4, '', 'HASH GROUP BY', '', 1, 70, 68, 11.9, 36012], [5, '', 'TABLE ACCESS FULL', 'TX', 1, 5000000, 5000000, 9.4, 36012]],
      afterPred: ['2 - access("T"."DEPT_ID"="D"."DEPT_ID")'],
      why: `읽는 횟수가 3번에서 1번이 되니 시간도 3분의 1쯤 됩니다. 숫자가 열 개여도 한 번만 읽습니다.
CASE에 ELSE 0이 없어도 SUM은 NULL을 건너뛰므로 됩니다. 해당 거래가 없는 부서만 NVL로 0을 만듭니다.
WHERE에 STATUS 조건을 두면 전체 건수가 틀립니다. 조건은 CASE 안으로 옮깁니다.
집계 보고서에서 가장 자주 쓰는 방법입니다.`,
      say: '같은 테이블을 숫자마다 따로 읽던 것을 CASE 집계로 합쳐 한 번만 읽게 했습니다.',
      rows: (r, k) => ({ DEPT: [...DEPTS, 'D130'].map((d, i) => [d, ['영업1팀', '영업2팀', '개발1팀', '개발2팀', '감사실'][i]]), TX: txRows(r, SIZE[k]) }),
      check: q => [
        rule(uses(q, 'TX') === 1, 'TX를 한 번만 읽었다', `TX를 ${uses(q, 'TX')}번 읽습니다. 한 번 읽으면서 CASE로 나눠 더하세요.`), noIndex(q)]
    },
    {
      id: 'T08', level: 2, title: '팔린 적 있는 상품 300개를 찾는데 천만 건 조인', topic: '있는지만 확인하기',
      story: '한 번이라도 팔린 상품 목록입니다. 상품은 300개뿐인데 7초 걸립니다.',
      limit: '인덱스는 새로 만들지 않습니다. SQL만 고칩니다.',
      tables: ['PROD', 'ORD_ITEM'], stats: { PROD: '300행 · 5블록', ORD_ITEM: '10,000,000행 · 62,000블록' }, indexes: [['PROD_PK', 'PROD', 'PROD_ID'], ['ORD_ITEM_PK', 'ORD_ITEM', 'ITEM_ID'], ['ORD_ITEM_IX1', 'ORD_ITEM', 'PROD_ID']],
      slow: `SELECT DISTINCT P.PROD_ID, P.PROD_NAME
  FROM PROD P
  JOIN ORD_ITEM I ON I.PROD_ID = P.PROD_ID
 ORDER BY P.PROD_ID;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 282, 7.1, 22431], [1, '', 'SORT UNIQUE', '', 1, 300, 282, 7.1, 22431], [2, '*', 'HASH JOIN', '', 1, 10000000, 10000000, 4.8, 22431], [3, '', 'TABLE ACCESS FULL', 'PROD', 1, 300, 300, .01, 7], [3, '', 'INDEX FAST FULL SCAN', 'ORD_ITEM_IX1', 1, 10000000, 10000000, 1.6, 22424]],
      pred: ['2 - access("I"."PROD_ID"="P"."PROD_ID")'], hot: [2, 1],
      causes: [
        ['ORD_ITEM의 인덱스를 쓰지 못했다', '4번 줄이 인덱스(ORD_ITEM_IX1)를 읽고 있습니다. 다만 천만 건을 전부 읽습니다.'],
        ['HASH JOIN 대신 다른 조인을 써야 한다', '천만 건을 모두 조인한다면 HASH JOIN이 맞습니다. 모두 조인할 필요가 있는지가 질문입니다.'],
        ['ORDER BY 때문에 정렬이 커졌다', '최종 결과는 282행입니다. 정렬에 들어간 것이 천만 행인 이유를 보세요.'],
        ['팔렸는지만 알면 되는데 판매 천만 건을 모두 붙인 뒤 DISTINCT로 줄였다', '맞습니다. 2번 줄에서 10,000,000행이 됐다가 1번 줄에서 282행이 됩니다. 상품마다 한 건만 찾으면 멈춰도 되는 일입니다.']
      ], cause: 3,
      hint: '"있는가"를 묻는 문법이 있습니다. EXISTS는 한 건을 찾으면 바로 멈춥니다.',
      fix: `SELECT P.PROD_ID, P.PROD_NAME
  FROM PROD P
 WHERE EXISTS (SELECT 1
                 FROM ORD_ITEM I
                WHERE I.PROD_ID = P.PROD_ID)
 ORDER BY P.PROD_ID;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 282, .01, 611], [1, '', 'SORT ORDER BY', '', 1, 300, 282, .01, 611], [2, '', 'NESTED LOOPS SEMI', '', 1, 300, 282, .01, 611], [3, '', 'TABLE ACCESS FULL', 'PROD', 1, 300, 300, .01, 7], [3, '*', 'INDEX RANGE SCAN', 'ORD_ITEM_IX1', 300, 9400000, 282, .01, 604]],
      afterPred: ['4 - access("I"."PROD_ID"="P"."PROD_ID")'],
      why: `SEMI는 짝을 하나 찾으면 다음 상품으로 넘어간다는 뜻입니다. 그래서 인덱스를 300번만 살짝 봅니다.
IN (SELECT PROD_ID FROM ORD_ITEM)으로 써도 오라클은 같은 세미 조인으로 바꿉니다.
12c부터는 옵티마이저가 DISTINCT 조인을 세미 조인으로 알아서 바꾸기도 합니다. 그래도 뜻이 그대로 드러나는 EXISTS로 쓰는 편이 안전합니다.
조인 뒤에 DISTINCT가 붙어 있으면 '행을 불렸다가 다시 줄이는 것은 아닌가'를 먼저 의심합니다.`,
      say: '조인으로 행을 불린 뒤 DISTINCT로 줄이던 쿼리를 EXISTS로 바꿔, 한 건만 찾으면 멈추게 했습니다.',
      rows: (r, k) => { const n = [5, 8, 12, 20][k]; return { PROD: r.mix(Array.from({ length: n }, (_, i) => [11 + i, '상품' + (11 + i)])), ORD_ITEM: r.mix(Array.from({ length: SIZE[k] }, (_, i) => [9001 + i, 11 + r.int(0, n - 3), r.int(1, 9)])) }; },
      check: q => [
        rule(!/\b(DISTINCT|UNIQUE|GROUP\s+BY)\b/.test(q.text), '중복을 없애는 단계가 없다', 'DISTINCT나 GROUP BY가 남아 있습니다. 처음부터 행을 불리지 않으면 필요 없습니다.'),
        rule(/\bEXISTS\s*\(\s*SELECT\b|\bIN\s*\(\s*SELECT\b/.test(q.text), 'EXISTS나 IN으로 있는지만 확인했다', 'WHERE EXISTS (SELECT 1 FROM ORD_ITEM …)로 있는지만 물어보세요.'), noIndex(q)]
    },
    {
      id: 'T09', level: 3, title: '2페이지 10건을 보려고 500만 건 정렬', topic: '부분 범위 처리',
      story: '최근 거래 목록의 2페이지(11~20번째)입니다. 10건을 보여 주는데 26초 걸립니다.',
      limit: '인덱스는 새로 만들지 않습니다. SQL만 고칩니다.',
      tables: ['TX'], stats: { TX: '5,000,000행 · 36,000블록' }, indexes: [['TX_PK', 'TX', 'TX_ID']],
      slow: `SELECT TX_ID, TX_DATE, AMOUNT
  FROM (SELECT A.*, ROWNUM AS RN
          FROM (SELECT TX_ID, TX_DATE, AMOUNT
                  FROM TX
                 ORDER BY TX_ID DESC) A)
 WHERE RN BETWEEN 11 AND 20
 ORDER BY RN;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 10, 26.4, 36012, ''], [1, '', 'SORT ORDER BY', '', 1, 5000000, 10, 26.4, 36012, ''], [2, '*', 'VIEW', '', 1, 5000000, 10, 26.4, 36012, ''], [3, '', 'COUNT', '', 1, '', 5000000, 24.8, 36012, ''], [4, '', 'VIEW', '', 1, 5000000, 5000000, 23.1, 36012, ''], [5, '', 'SORT ORDER BY', '', 1, 5000000, 5000000, 21.6, 36012, '168M'], [6, '', 'TABLE ACCESS FULL', 'TX', 1, 5000000, 5000000, 3.1, 36012, '']],
      pred: ['2 - filter(("RN"<=20 AND "RN">=11))'], hot: [3, 5],
      causes: [
        ['TX_ID에 인덱스가 없어 정렬할 수밖에 없다', 'TX_PK가 TX_ID 순서로 이미 정렬돼 있습니다. 뒤에서부터 20건만 읽으면 되는데 그러지 못했습니다.'],
        ['20번째에서 멈추라는 말이 없어, 500만 건에 번호를 다 매긴 뒤 10건만 남겼다', '맞습니다. 3번 줄 COUNT의 A-Rows가 5,000,000입니다. RN 조건이 맨 바깥에 있어서 오라클은 20번을 넘어도 계속 번호를 매깁니다.'],
        ['서브쿼리를 두 번 겹쳐 써서', '겹친 횟수는 상관없습니다. 정답도 두 번 겹칩니다. 안쪽에 어떤 조건이 있느냐가 다릅니다.'],
        ['SELECT 목록에 A.*를 써서', '컬럼은 3개뿐입니다. 행 수가 문제입니다.']
      ], cause: 1,
      hint: '번호를 매기는 단계 안쪽에 WHERE ROWNUM <= 20을 넣고, 바깥에서 11번부터 고르세요.',
      fix: `SELECT TX_ID, TX_DATE, AMOUNT
  FROM (SELECT A.*, ROWNUM AS RN
          FROM (SELECT TX_ID, TX_DATE, AMOUNT
                  FROM TX
                 ORDER BY TX_ID DESC) A
         WHERE ROWNUM <= 20)
 WHERE RN >= 11
 ORDER BY RN;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 10, .01, 5, ''], [1, '', 'SORT ORDER BY', '', 1, 20, 10, .01, 5, ''], [2, '*', 'VIEW', '', 1, 20, 10, .01, 5, ''], [3, '*', 'COUNT STOPKEY', '', 1, '', 20, .01, 5, ''], [4, '', 'VIEW', '', 1, 20, 20, .01, 5, ''], [5, '', 'TABLE ACCESS BY INDEX ROWID', 'TX', 1, 5000000, 20, .01, 5, ''], [6, '', 'INDEX FULL SCAN DESCENDING', 'TX_PK', 1, 20, 20, .01, 4, '']],
      afterPred: ['2 - filter("RN">=11)', '3 - filter(ROWNUM<=20)'],
      why: `COUNT가 COUNT STOPKEY로 바뀌었습니다. 20건을 채우면 멈춘다는 뜻입니다. 인덱스가 이미 TX_ID 순서라 정렬도 없어졌습니다.
ORDER BY와 같은 줄에 WHERE ROWNUM <= 20을 쓰면 아무 20건이나 뽑은 뒤 정렬하므로 결과가 틀립니다. 정렬한 결과를 한 번 감싼 다음에 ROWNUM을 써야 합니다.
12c부터는 OFFSET 10 ROWS FETCH NEXT 10 ROWS ONLY도 됩니다.
뒤쪽 페이지일수록 읽는 양이 늘어나는 것은 어느 방법이나 같습니다.`,
      say: 'ROWNUM 조건을 안쪽으로 옮겨 COUNT STOPKEY가 나오게 하고, 인덱스 순서를 이용해 정렬 없이 앞의 20건만 읽게 했습니다.',
      rows: (r, k) => ({ TX: txRows(r, SIZE[k] + 14) }),
      check: q => [
        rule(/\bROWNUM\s*(<|BETWEEN\b)/.test(q.text) || /\bFETCH\s+(FIRST|NEXT)\b/.test(q.text) || /\bROW_NUMBER\s*\(/.test(q.text), '몇 건에서 멈출지 오라클이 안다', '번호를 매기는 단계에 멈추는 조건이 없습니다. 안쪽에 WHERE ROWNUM <= 20을 넣으세요.'), noIndex(q)]
    },
    {
      id: 'T10', level: 3, title: '1건일 줄 알았는데 70만 건', topic: '잘못된 조인 방법',
      story: '1월 주문을 고객 등급별로 더하는 배치입니다. 지난달까지는 빨랐는데 1월 데이터를 넣은 뒤 29초가 됐습니다. 통계를 다시 모으는 일은 밤에만 할 수 있어 지금은 SQL로 막아야 합니다.',
      limit: '인덱스는 새로 만들지 않습니다. 힌트로 조인 방법을 바꿉니다.',
      tables: ['CUST', 'ORD'], stats: { CUST: '50,000행 · 350블록', ORD: '3,000,000행 · 21,000블록. 1월 700,000건. 통계는 1월 데이터를 넣기 전에 모음' }, indexes: [['CUST_PK', 'CUST', 'CUST_ID'], ['ORD_PK', 'ORD', 'ORD_ID'], ['ORD_IX2', 'ORD', 'ORD_DATE']],
      slow: `SELECT C.GRADE, COUNT(*) AS CNT, SUM(O.AMOUNT) AS TOTAL
  FROM ORD O
  JOIN CUST C ON C.CUST_ID = O.CUST_ID
 WHERE O.ORD_DATE >= TO_DATE('2026-01-01', 'YYYY-MM-DD')
   AND O.ORD_DATE <  TO_DATE('2026-02-01', 'YYYY-MM-DD')
 GROUP BY C.GRADE
 ORDER BY C.GRADE;
`,
      plan: [[0, '', 'SELECT STATEMENT', '', 1, '', 3, 28.7, 1406942], [1, '', 'SORT GROUP BY', '', 1, 1, 3, 28.7, 1406942], [2, '', 'NESTED LOOPS', '', 1, 1, 700000, 28.1, 1406942], [3, '', 'NESTED LOOPS', '', 1, 1, 700000, 15.2, 706942], [4, '', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'ORD', 1, 1, 700000, 1.3, 6940], [5, '*', 'INDEX RANGE SCAN', 'ORD_IX2', 1, 1, 700000, .3, 1960], [4, '*', 'INDEX UNIQUE SCAN', 'CUST_PK', 700000, 1, 700000, 12.8, 700002], [3, '', 'TABLE ACCESS BY INDEX ROWID', 'CUST', 700000, 1, 700000, 11.9, 700000]],
      pred: [`5 - access("O"."ORD_DATE">=TO_DATE(' 2026-01-01 00:00:00', …) AND "O"."ORD_DATE"<TO_DATE(' 2026-02-01 00:00:00', …))`, '6 - access("C"."CUST_ID"="O"."CUST_ID")'], hot: [5, 6, 7],
      causes: [
        ['ORD_IX2 인덱스를 쓴 것이 잘못이다', 'ORD는 6,940블록만 읽었습니다. 전체의 3분의 1이라 괜찮습니다. Buffers가 갑자기 커지는 줄을 찾으세요.'],
        ['GROUP BY 정렬이 무겁다', '1번 줄에서 늘어난 시간은 0.6초입니다.'],
        ['주문을 1건으로 예상해 NESTED LOOPS를 골랐고, 고객을 70만 번 찾아갔다', '맞습니다. 5번 줄의 E-Rows는 1, A-Rows는 700,000입니다. 통계에 1월이 없어서 거의 없다고 본 것입니다. 1건이면 NESTED LOOPS가 맞지만, 70만 건이면 고객 5만 명을 메모리에 올려 두고 맞추는 HASH JOIN이 낫습니다.'],
        ['CUST_PK 인덱스가 비효율적이다', '한 번 찾을 때 1블록으로 아주 좋습니다. 70만 번 부른 것이 문제입니다.']
      ], cause: 2,
      hint: 'SELECT 바로 뒤에 /*+ … */로 힌트를 씁니다. 작은 CUST를 먼저 읽고(LEADING) ORD를 해시로 붙이세요(USE_HASH). 괄호 안에는 별칭을 적습니다.',
      fix: `SELECT /*+ LEADING(C) USE_HASH(O) */
       C.GRADE, COUNT(*) AS CNT, SUM(O.AMOUNT) AS TOTAL
  FROM ORD O
  JOIN CUST C ON C.CUST_ID = O.CUST_ID
 WHERE O.ORD_DATE >= TO_DATE('2026-01-01', 'YYYY-MM-DD')
   AND O.ORD_DATE <  TO_DATE('2026-02-01', 'YYYY-MM-DD')
 GROUP BY C.GRADE
 ORDER BY C.GRADE;
`,
      after: [[0, '', 'SELECT STATEMENT', '', 1, '', 3, 2.1, 7292], [1, '', 'SORT GROUP BY', '', 1, 1, 3, 2.1, 7292], [2, '*', 'HASH JOIN', '', 1, 1, 700000, 1.7, 7292], [3, '', 'TABLE ACCESS FULL', 'CUST', 1, 50000, 50000, .02, 352], [3, '', 'TABLE ACCESS BY INDEX ROWID BATCHED', 'ORD', 1, 1, 700000, 1.2, 6940], [4, '*', 'INDEX RANGE SCAN', 'ORD_IX2', 1, 1, 700000, .3, 1960]],
      afterPred: ['2 - access("C"."CUST_ID"="O"."CUST_ID")', `5 - access("O"."ORD_DATE">=TO_DATE(' 2026-01-01 00:00:00', …) AND "O"."ORD_DATE"<TO_DATE(' 2026-02-01 00:00:00', …))`],
      why: `실행계획을 볼 때 E-Rows와 A-Rows가 크게 벌어진 첫 줄을 찾습니다. 그 위의 결정은 모두 틀린 예상 위에서 내려진 것입니다.
힌트는 급한 불을 끄는 방법입니다. 근본 해결은 통계를 다시 모으는 것입니다(DBMS_STATS.GATHER_TABLE_STATS). 고친 뒤에도 E-Rows는 1로 남아 있습니다.
힌트에 테이블 이름 대신 별칭을 써야 합니다. 별칭이 있는데 USE_HASH(ORD)라고 쓰면 에러 없이 무시됩니다.
/*와 + 사이에 빈칸이 있어도 그냥 주석이 됩니다.`,
      say: 'E-Rows 1과 A-Rows 70만의 차이를 보고 통계 문제로 판단해, 우선 힌트로 해시 조인을 쓰게 하고 통계를 다시 모으도록 했습니다.',
      rows: (r, k) => { const n = [6, 9, 14, 22][k]; return { CUST: custRows(r, n), ORD: ordRows(r, SIZE[k], n) }; },
      check: q => {
        const m = q.raw.match(/\bSELECT\s*\/\*\+([\s\S]*?)\*\//i), h = m ? m[1].toUpperCase() : '', args = n => (h.match(new RegExp(`\\b${n}\\s*\\(([^)]*)\\)`)) || [, ''])[1].split(/[\s,]+/).filter(Boolean);
        const c = alias(q, 'CUST'), o = alias(q, 'ORD'), use = args('USE_HASH'), lead = args('LEADING'), wrong = [...use, ...lead].find(x => x !== c && x !== o);
        const first = lead[0] || (/\bORDERED\b/.test(h) ? q.text.search(/\bCUST\b/) < q.text.search(/\bORD\b/) ? c : o : '');
        return [rule(m, 'SELECT 바로 뒤에 힌트가 있다', 'SELECT 바로 뒤에 /*+ … */를 적으세요. /*와 +를 붙여야 힌트가 됩니다.'),
          rule(m && !wrong, '힌트에 별칭을 썼다', wrong ? `힌트의 ${wrong}은(는) 이 쿼리의 별칭이 아니라서 무시됩니다. ${c}, ${o}를 쓰세요.` : '힌트 안에 별칭을 적으세요.'),
          rule(use.length && !wrong && (first === c ? use.includes(o) : use.includes(c)), '해시 조인으로 붙인다', use.length && !wrong ? `USE_HASH에는 나중에 읽는 쪽을 적습니다. LEADING(${c}) USE_HASH(${o})처럼 순서를 함께 정하세요.` : `USE_HASH(별칭)으로 조인 방법을 정하세요.`), noIndex(q)];
      }
    }
  ];

  const byId = Object.fromEntries(list.map(p => [p.id, p]));
  /* 채점기에 넣을 테이블. k: 0은 화면에 보이는 샘플, 1부터 숨은 데이터 */
  const made = {};
  function data(p, k) {
    return made[p.id + k] ||= (rows => Object.fromEntries(p.tables.map(t => [t, { cols: COLS[t], rows: rows[t] }])))(p.rows(random(+p.id.slice(1) * 1000 + k * 17 + 5), k));
  }
  return { list, byId, data, parse, SETS: SIZE.length };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Tune;
