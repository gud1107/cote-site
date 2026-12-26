// SQL 문제 확인: 정답이 샘플·숨은 데이터에서 돌고, 흔한 오답(hidden.mjs의 wrong)이 걸러지는지 본다.
// 사용: node test/sql-judge.mjs [문제ID]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { readSql } from '../sql-problems.mjs';
const require = createRequire(import.meta.url), Ora = require('../src/ora.js');
const db = Ora.open(await require('../vendor/sql-wasm.js')({ wasmBinary: fs.readFileSync(new URL('../vendor/sql-wasm.wasm', import.meta.url)), useOldExtensionFunctions: false }));
const { problems, wrong } = await readSql(process.argv[2]);
const run = s => { try { const r = db.run(Ora.split(s)[0].toks); return JSON.stringify([r.columns, r.rows]); } catch (e) { if (!(e instanceof Ora.OraError)) throw e; return 'ERR ' + e.message; } };
let bad = 0;
for (const p of problems) {
  const sets = [Object.fromEntries(Object.entries(p.tables).map(([t, x]) => [t, x.rows])), ...p.hidden];
  const load = s => db.load(Object.fromEntries(Object.entries(s).map(([t, rows]) => [t, { cols: p.tables[t].cols, rows }])));
  const want = sets.map(s => { load(s); return run(p.answer.code); });
  const rows = want.map(w => w.startsWith('ERR') ? w : JSON.parse(w)[1].length);
  const msg = [];
  if (want.some(w => w.startsWith('ERR'))) msg.push('정답 에러');
  else if (JSON.parse(want[0])[0].join(', ') !== p.columns.replace(/\(.*?\)/g, '')) msg.push(`컬럼 다름 ${JSON.parse(want[0])[0]} / ${p.columns}`);
  if (rows.slice(1).filter(n => n > 0).length < 4) msg.push('숨은 결과가 대부분 비었음');
  for (const [i, q] of wrong[p.id].entries()) {
    const hit = sets.map((s, k) => { load(s); return run(q) !== want[k]; });
    if (hit.slice(1).filter(Boolean).length < 2) msg.push(`오답 ${i + 1}을 거의 못 거름 ${hit.map(Number)}`);
  }
  // 정답 파일의 비교용 둘째 쿼리도 같은 답이어야 한다
  if (msg.length) bad++;
  console.log(p.id, msg.length ? 'FAIL ' + msg.join(' / ') : 'OK', '행 수', rows.join(','), '오답', wrong[p.id].length);
}
console.log(bad ? bad + '문제 확인 필요' : '모두 정상');
process.exitCode = bad ? 1 : 0;
