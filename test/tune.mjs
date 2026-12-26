// SQL 튜닝 문제 확인: 정답과 다른 옳은 풀이는 통과하고, 원래 쿼리와 흔한 오답은 걸러지는지 본다. 실행계획 숫자의 앞뒤도 맞춰 본다.
// 사용: node test/tune.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), Ora = require('../src/ora.js'), Tune = require('../src/tune-data.js');
const db = Ora.open(await require('../vendor/sql-wasm.js')({ wasmBinary: fs.readFileSync(new URL('../vendor/sql-wasm.wasm', import.meta.url)), useOldExtensionFunctions: false }));

const D = (a, b) => `TX_DATE >= TO_DATE('${a}','YYYY-MM-DD') AND TX_DATE < TO_DATE('${b}','YYYY-MM-DD')`;
const T04 = `SELECT TX_ID, TX_DATE, AMOUNT FROM TX WHERE DEPT_ID = 'D111' AND ${D('2026-01-01', '2026-02-01')} ORDER BY TX_DATE, TX_ID`;
const T05 = "SELECT TX_ID, TX_DATE, AMOUNT FROM TX WHERE DEPT_ID = 'D111' AND STATUS = '취소' ORDER BY TX_ID";
const T10 = h => `SELECT ${h} C.GRADE, COUNT(*) AS CNT, SUM(O.AMOUNT) AS TOTAL FROM ORD O JOIN CUST C ON C.CUST_ID = O.CUST_ID WHERE O.ORD_DATE >= TO_DATE('2026-01-01','YYYY-MM-DD') AND O.ORD_DATE < TO_DATE('2026-02-01','YYYY-MM-DD') GROUP BY C.GRADE ORDER BY C.GRADE`;
const good = {
  T01: [`SELECT TX_ID, DEPT_ID, AMOUNT FROM TX T WHERE ${D('2026-01-15', '2026-01-16')} ORDER BY TX_ID`, `select t.tx_id, t.dept_id, t.amount from tx t where (t.tx_date >= date '2026-01-15' and t.tx_date < date '2026-01-16') order by 1`,
    "SELECT TX_ID, DEPT_ID, AMOUNT FROM TX WHERE TX_DATE BETWEEN TO_DATE('2026-01-15','YYYY-MM-DD') AND TO_DATE('2026-01-15 23:59:59','YYYY-MM-DD HH24:MI:SS') ORDER BY TX_ID"],
  T02: ["SELECT ACCT_NO, OWNER, BALANCE FROM ACCT WHERE ACCT_NO = TO_CHAR(1000234)", "SELECT A.ACCT_NO, OWNER, BALANCE FROM ACCT A WHERE '1000234' = A.ACCT_NO"],
  T03: ['SELECT SUM(C) AS CNT, SUM(S) AS TOTAL FROM (SELECT COUNT(*) C, SUM(AMOUNT) S FROM TX_2025 UNION ALL SELECT COUNT(*), SUM(AMOUNT) FROM TX_2026)'],
  T04: ['CREATE INDEX A ON TX (DEPT_ID, TX_DATE, TX_ID);\n' + T04, 'create index a on tx(dept_id, tx_date desc);\n' + T04 + ';', T04 + ';\nCREATE INDEX A ON TX (DEPT_ID, TX_DATE);'],
  T05: ['CREATE INDEX A ON TX (STATUS, DEPT_ID);\n' + T05, 'CREATE INDEX A ON TX (DEPT_ID, STATUS, TX_ID, TX_DATE, AMOUNT);\n' + T05],
  T06: ['SELECT C.CUST_ID, C.CUST_NAME, SUM(O.AMOUNT) AS TOTAL FROM CUST C LEFT JOIN ORD O ON O.CUST_ID = C.CUST_ID GROUP BY C.CUST_ID, C.CUST_NAME ORDER BY C.CUST_ID',
    'WITH S AS (SELECT CUST_ID, SUM(AMOUNT) TOTAL FROM ORD GROUP BY CUST_ID) SELECT C.CUST_ID, C.CUST_NAME, S.TOTAL FROM CUST C, S WHERE C.CUST_ID = S.CUST_ID(+) ORDER BY 1'],
  T07: ["SELECT D.DEPT_ID, D.DEPT_NAME, NVL(SUM(DECODE(T.STATUS,'승인',T.AMOUNT)),0) AS OK_AMT, NVL(SUM(DECODE(T.STATUS,'취소',T.AMOUNT)),0) AS CANCEL_AMT, COUNT(T.TX_ID) AS CNT FROM DEPT D LEFT JOIN TX T ON T.DEPT_ID = D.DEPT_ID GROUP BY D.DEPT_ID, D.DEPT_NAME ORDER BY D.DEPT_ID"],
  T08: ['SELECT PROD_ID, PROD_NAME FROM PROD WHERE PROD_ID IN (SELECT PROD_ID FROM ORD_ITEM) ORDER BY PROD_ID'],
  T09: ['SELECT TX_ID, TX_DATE, AMOUNT FROM TX ORDER BY TX_ID DESC OFFSET 10 ROWS FETCH NEXT 10 ROWS ONLY',
    'SELECT TX_ID, TX_DATE, AMOUNT FROM (SELECT TX_ID, TX_DATE, AMOUNT, ROW_NUMBER() OVER (ORDER BY TX_ID DESC) RN FROM TX) WHERE RN BETWEEN 11 AND 20 ORDER BY RN'],
  T10: ['/*+ USE_HASH(C) */', '/*+ USE_HASH(O C) */', '/*+ leading(o c) use_hash(c) */', '/*+ LEADING(C O) USE_HASH(O) FULL(C) */'].map(T10)
};
const bad = {
  T01: ["SELECT TX_ID, DEPT_ID, AMOUNT FROM TX WHERE TX_DATE BETWEEN TO_DATE('2026-01-15','YYYY-MM-DD') AND TO_DATE('2026-01-16','YYYY-MM-DD') ORDER BY TX_ID", "SELECT TX_ID, DEPT_ID, AMOUNT FROM TX WHERE TO_CHAR(TX_DATE,'YYYYMMDD') = '20260115' ORDER BY TX_ID",
    "SELECT TX_ID, DEPT_ID, AMOUNT FROM TX WHERE TX_DATE = TO_DATE('2026-01-15','YYYY-MM-DD') ORDER BY TX_ID", 'CREATE INDEX A ON TX (TRUNC(TX_DATE));\n' + Tune.byId.T01.slow],
  T02: ["SELECT ACCT_NO, OWNER, BALANCE FROM ACCT WHERE TO_NUMBER(ACCT_NO) = 1000234", "SELECT ACCT_NO, OWNER, BALANCE FROM ACCT WHERE ACCT_NO = '1000235'"],
  T03: ['SELECT COUNT(*) AS CNT, SUM(AMOUNT) AS TOTAL FROM (SELECT DISTINCT TX_ID, AMOUNT FROM (SELECT TX_ID, AMOUNT FROM TX_2025 UNION ALL SELECT TX_ID, AMOUNT FROM TX_2026))', 'SELECT COUNT(*) AS CNT, SUM(AMOUNT) AS TOTAL FROM TX_2025', 'SELECT COUNT(*) AS CNT, SUM(AMOUNT) AS TOTAL FROM (SELECT AMOUNT FROM TX_2025 /* UNION ALL */ UNION SELECT AMOUNT FROM TX_2026)'],
  T04: ['(TX_DATE, DEPT_ID)', '(DEPT_ID)', '(TX_DATE)', '(DEPT_ID, TX_ID, TX_DATE)'].map(c => `CREATE INDEX A ON TX ${c};\n${T04}`),
  T05: ['(STATUS)', '(DEPT_ID, TX_DATE, STATUS)'].map(c => `CREATE INDEX A ON TX ${c};\n${T05}`),
  T06: ['SELECT C.CUST_ID, C.CUST_NAME, SUM(O.AMOUNT) AS TOTAL FROM CUST C JOIN ORD O ON O.CUST_ID = C.CUST_ID GROUP BY C.CUST_ID, C.CUST_NAME ORDER BY C.CUST_ID',
    'SELECT * FROM (SELECT C.CUST_ID, C.CUST_NAME, (SELECT SUM(AMOUNT) FROM ORD WHERE CUST_ID = C.CUST_ID GROUP BY CUST_ID) AS TOTAL FROM CUST C) ORDER BY CUST_ID',
    'SELECT C.CUST_ID, C.CUST_NAME, NVL((SELECT SUM(AMOUNT) FROM ORD WHERE CUST_ID = C.CUST_ID), NULL) AS TOTAL FROM CUST C ORDER BY C.CUST_ID'],
  T07: ["SELECT D.DEPT_ID, D.DEPT_NAME, SUM(CASE WHEN STATUS='승인' THEN AMOUNT ELSE 0 END) AS OK_AMT, SUM(CASE WHEN STATUS='취소' THEN AMOUNT ELSE 0 END) AS CANCEL_AMT, COUNT(*) AS CNT FROM DEPT D JOIN TX T ON T.DEPT_ID = D.DEPT_ID GROUP BY D.DEPT_ID, D.DEPT_NAME ORDER BY D.DEPT_ID",
    "SELECT D.DEPT_ID, D.DEPT_NAME, NVL(SUM(CASE WHEN STATUS='승인' THEN AMOUNT END),0) AS OK_AMT, NVL(SUM(CASE WHEN STATUS='취소' THEN AMOUNT END),0) AS CANCEL_AMT, COUNT(*) AS CNT FROM DEPT D LEFT JOIN TX T ON T.DEPT_ID = D.DEPT_ID GROUP BY D.DEPT_ID, D.DEPT_NAME ORDER BY D.DEPT_ID"],
  T08: ['SELECT P.PROD_ID, P.PROD_NAME FROM PROD P JOIN ORD_ITEM I ON I.PROD_ID = P.PROD_ID GROUP BY P.PROD_ID, P.PROD_NAME ORDER BY P.PROD_ID', 'SELECT PROD_ID, PROD_NAME FROM PROD ORDER BY PROD_ID', 'SELECT PROD_ID, PROD_NAME FROM PROD P WHERE NOT EXISTS (SELECT 1 FROM ORD_ITEM I WHERE I.PROD_ID = P.PROD_ID) ORDER BY PROD_ID'],
  T09: ['SELECT TX_ID, TX_DATE, AMOUNT FROM (SELECT TX_ID, TX_DATE, AMOUNT, ROWNUM RN FROM TX WHERE ROWNUM <= 20 ORDER BY TX_ID DESC) WHERE RN >= 11 ORDER BY RN', 'SELECT TX_ID, TX_DATE, AMOUNT FROM TX ORDER BY TX_ID DESC FETCH FIRST 10 ROWS ONLY'],
  T10: ['', '/* + USE_HASH(C) */', '/*+ USE_HASH(CUST) */', '/*+ USE_HASH(O) */', '/*+ USE_NL(C) */', '/*+ LEADING(O) USE_HASH(O) */', '/*+ FULL(O) */'].map(T10)
};

const load = (p, k) => db.load(Tune.data(p, k));
const run = s => { const r = db.run(Ora.split(s)[0].toks); return JSON.stringify([r.columns.map(c => c.toUpperCase()), r.rows]); };
/* tune.js의 채점과 같은 순서: 결과 비교 + 모양 규칙 */
function judge(p, code) {
  try {
    const q = Tune.parse(p, code, Ora.split), out = [];
    for (let k = 0; k < Tune.SETS; k++) { load(p, k); if (run(q.sql) !== run(p.slow)) out.push('결과 다름 ' + k); }
    return [...out, ...p.check(q).filter(r => !r.ok).map(r => r.say)];
  } catch (e) { return ['에러 ' + e.message + ' ' + (e.ko || '')]; }
}
/* 실행계획: 부모의 Buffers는 자식들의 합 이상, 시간은 자식보다 짧지 않아야 한다 */
function planOk(rows, pred, hot = []) {
  const no = [];
  rows.forEach((r, i) => {
    const kids = []; for (let j = i + 1; j < rows.length && rows[j][0] > r[0]; j++) if (rows[j][0] === r[0] + 1) kids.push(rows[j]);
    if (i && r[0] > rows[i - 1][0] + 1) no.push(`${i}번 줄 깊이`);
    if (kids.length && kids.reduce((s, x) => s + x[8], 0) !== r[8] && !(kids.length === 1 && kids[0][8] <= r[8])) no.push(`${i}번 줄 Buffers ${r[8]} ≠ ${kids.map(x => x[8])}`);
    if (kids.some(x => x[7] > r[7])) no.push(`${i}번 줄 A-Time`);
    if ((r[1] === '*') !== pred.some(x => x.startsWith(i + ' - '))) no.push(`${i}번 줄 별표와 Predicate`);
  });
  if (hot.some(h => !rows[h])) no.push('hot');
  return no;
}
let fails = 0;
const say = (id, ok, text) => { if (!ok) fails++; if (!ok || process.argv[2]) console.log(ok ? 'OK  ' : 'FAIL', id, text); };
for (const p of Tune.list) {
  const rows = []; for (let k = 0; k < Tune.SETS; k++) { load(p, k); rows.push(JSON.parse(run(p.slow))[1].length); }
  say(p.id, rows.every(n => n > 0), '결과 행 수 ' + rows);
  say(p.id, p.causes.length === 4 && /^맞습니다/.test(p.causes[p.cause][1]) && p.causes.filter(c => /^맞습니다/.test(c[1])).length === 1, '원인 보기');
  for (const [n, r] of [['전', planOk(p.plan, p.pred, p.hot)], ['후', planOk(p.after, p.afterPred)]]) say(p.id, !r.length, `실행계획 ${n} ${r}`);
  const tail = p.after[0]; say(p.id, tail[7] < p.plan[0][7] && tail[8] <= p.plan[0][8] && tail[6] === p.plan[0][6], '고친 뒤가 더 빠르고 결과 행 수는 같다');
  [p.fix, ...(good[p.id] || [])].forEach((c, i) => { const r = judge(p, c); say(p.id, !r.length, `${i ? '다른 풀이 ' + i : '정답'} ${r}`); });
  [p.slow, ...bad[p.id]].forEach((c, i) => { const r = judge(p, c); say(p.id, r.length > 0 && !r.some(x => x.startsWith('에러')), `${i ? '오답 ' + i : '원래 쿼리'} → ${r}`); });
}
for (const [c, w] of [['CREATE INDEX A ON TX (NOPE);', /NOPE 컬럼이 없습니다/], ['CREATE INDEX A ON EMP (DEPT_ID);', /EMP 테이블은 없습니다/], ['CREATE INDEX TX_IX2 ON TX (DEPT_ID, TX_DATE);', /이미 있는/], ['CREATE INDEX ON TX (DEPT_ID);', /모양/], ['CREATE INDEX A ON TX (DEPT_ID,);', /쉼표/]]) say('T04', w.test(judge(Tune.byId.T04, c + '\n' + T04)[0]), '인덱스 문 오류: ' + c + judge(Tune.byId.T04, c + '\n' + T04));
console.log(fails ? fails + '건 확인 필요' : `튜닝 ${Tune.list.length}문제 모두 정상`);
process.exitCode = fails ? 1 : 0;
