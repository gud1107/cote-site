// 자바 문법 연습의 정답은 통과하고, 빈칸 그대로거나 다른 방법이면 걸러지는지 본다. 사용: node test/syntax.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from '../vendor/compiler.wasm-runtime.mjs';
import { readProblems } from '../problems.mjs';
const Syntax = vm.runInThisContext(fs.readFileSync(new URL('../src/syntax-data.js', import.meta.url), 'utf8') + ';Syntax');
const i8 = p => new Int8Array(fs.readFileSync(new URL('../vendor/' + p, import.meta.url)));
const { problems, shared } = readProblems();
const C = (await load(new Uint8Array(i8('compiler.wasm').buffer))).exports.createCompiler();
C.setSdk(i8('compile-classlib-teavm.bin'));
C.setTeaVMClasslib(i8('runtime-classlib-teavm.bin'));
let diag = [];
C.onDiagnostic(d => diag.push(d.message));
async function run(p, code) {
  C.clearSourceFiles(); C.clearOutputFiles(); diag = [];
  for (const [f, s] of Object.entries({ ...shared, ...p.java, 'Solution.java': code })) C.addSourceFile(f, s);
  if (!C.compile() || !await C.generateWebAssembly({ outputName: 'app', mainClass: 'Main', asyncEnabled: false })) return '컴파일 안 됨: ' + diag[0];
  const lines = []; let b = '';
  const m = await load(C.getWebAssemblyOutputFile('app.wasm'), { installImports(o) { o.teavmConsole.putcharStdout = c => { if (c === 10) { lines.push(b); b = ''; } else b += String.fromCharCode(c); }; o.teavmConsole.putcharStderr = () => {}; } });
  try { m.exports.main(['run', '0', String(p.limit), JSON.stringify({ samples: p.samples, custom: [] }), '0']); } catch (e) { return '멈춤 ' + e.message; }
  return lines.map(l => JSON.parse(l)).filter(r => r.status).map(r => r.status).join();
}
let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', t); };
for (const p of Syntax.list) {
  const t = performance.now(), got = await run(p, p.code), ms = Math.round(performance.now() - t);
  say(got === 'pass,pass,pass' && Syntax.used(p, p.code), `${p.id} 정답 ${got} (${ms}ms)`);
  const empty = await run(p, p.starter);
  say(empty !== 'pass,pass,pass' && !Syntax.used(p, p.starter), `${p.id} 빈칸 ${empty.slice(0, 60)}`);
  const q = p.use && problems.find(x => x.id === p.use);
  if (p.use) say(!!q && Syntax.used(p, q.answer.code), `${p.id} 이 문법을 쓰는 문제 ${p.use} ${q?.title}`);
}
const j6 = Syntax.byId.J06, eq = j6.code.replace('name.equals("kim")', 'name == "kim"');
say(!Syntax.used(j6, eq) && await run(j6, eq) !== 'pass,pass,pass', 'J06 ==로 비교하면 틀린다');
say(!Syntax.used(Syntax.byId.J03, Syntax.byId.J03.starter.replace('arr을 정렬하기', 'Arrays.sort(arr);')), '주석에 적은 것은 세지 않는다');
console.log(bad ? `${bad}개 틀림` : '모두 맞음');
process.exit(bad ? 1 : 0);
