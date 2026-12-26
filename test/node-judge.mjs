// 브라우저용 채점기를 Node에서 돌려, 정답이 모두 통과하는지 본다.
// 사용: node test/node-judge.mjs [문제ID]
import fs from 'node:fs';
import { load } from '../vendor/compiler.wasm-runtime.mjs';
import { readProblems } from '../problems.mjs';

const only = process.argv[2];
const i8 = p => new Int8Array(fs.readFileSync(new URL('../vendor/' + p, import.meta.url)));
const { problems, shared } = readProblems();
const C = (await load(new Uint8Array(i8('compiler.wasm').buffer))).exports.createCompiler();
C.setSdk(i8('compile-classlib-teavm.bin'));
C.setTeaVMClasslib(i8('runtime-classlib-teavm.bin'));
let diag = [];
C.onDiagnostic(d => diag.push({ type: d.type, sev: d.severity, file: d.fileName, line: d.lineNumber, msg: d.message }));

for (const p of problems) {
  if (only && p.id !== only) continue;
  C.clearSourceFiles();
  C.clearOutputFiles();
  diag = [];
  for (const [n, s] of Object.entries({ ...shared, ...p.java, 'Solution.java': p.answer.code })) C.addSourceFile(n, s);
  const t0 = performance.now();
  const ok = C.compile();
  const t1 = performance.now();
  const gen = ok && await C.generateWebAssembly({ outputName: 'app', mainClass: 'Main', asyncEnabled: false });
  const t2 = performance.now();
  if (!gen) { console.log(p.id, '컴파일 실패', JSON.stringify(diag.filter(d => d.sev === 'error')).slice(0, 900)); continue; }
  const wasm = C.getWebAssemblyOutputFile('app.wasm');
  let buf = '';
  const lines = [];
  const m = await load(wasm, { installImports(o) {
    o.teavmConsole.putcharStdout = c => { if (c === 10) { lines.push(buf); buf = ''; } else buf += String.fromCharCode(c); };
    o.teavmConsole.putcharStderr = () => {};
  } });
  let err = '';
  try { m.exports.main(['submit', '0', String(p.limit), JSON.stringify({ samples: p.samples }), '0']); } catch (e) { err = String(e?.message ?? e); }
  const rs = lines.map(l => { try { return JSON.parse(l); } catch { return { bad: l }; } }).filter(r => r.status);
  const count = {};
  rs.forEach(r => count[r.status] = (count[r.status] || 0) + 1);
  const bad = rs.find(r => r.status !== 'pass');
  console.log(p.id, JSON.stringify(count), 'max', Math.max(...rs.map(r => r.ms)), 'javac', Math.round(t1 - t0), 'gen', Math.round(t2 - t1),
    'run', Math.round(performance.now() - t2), 'KB', wasm.length >> 10, err, bad ? JSON.stringify(bad).slice(0, 300) : '', lines.length < 4 ? lines : '');
}
