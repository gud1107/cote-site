// 카드가 온전한지, 카드의 자바가 정말 되는지 본다. 사용: node test/cards.mjs
import fs from 'node:fs';
import { load } from '../vendor/compiler.wasm-runtime.mjs';
import { readProblems } from '../problems.mjs';
const Cards = new Function(fs.readFileSync(new URL('../src/card-data.js', import.meta.url), 'utf8') + ';return Cards')();
const { problems, shared } = readProblems();
let bad = 0;
const ok = (v, n) => { if (!v) { bad++; console.log('안 됨  ' + n); } };
ok(new Set(Cards.all.map(c => c.id)).size === Cards.all.length, 'id가 겹친다');
for (const c of Cards.all) ok(Cards.THEMES.filter(t => c.form ? t.forms.includes(c.id) : t.cards.includes(c.group.key)).length === 1, c.id + '가 묶음 하나에 들어 있지 않다');
for (const p of problems) ok(Cards.THEMES.filter(t => t.kits.includes(p.kit)).length === 1, `${p.id}(${p.kit})가 묶음 하나에 들어 있지 않다`);
for (const g of Cards.GROUPS) ok(new Set(g.rows.map(r => r[2])).size === g.rows.length, g.key + '에 같은 코드가 있다');
ok(Cards.same(' map.get( "kim" ) ', 'int n = map.get("kim");') && Cards.same('int x=map.get("kim")', 'int n = map.get("kim");'), '맞게 쓴 것을 틀렸다고 한다');
ok(!Cards.same('', 'x') && !Cards.same('map.get("lee")', 'int n = map.get("kim");') && !Cards.same('a==b', 'c==b'), '틀린 것을 맞았다고 한다');

// 묶음마다 메소드 하나씩으로 만들어 한 번에 컴파일한다
const i8 = p => new Int8Array(fs.readFileSync(new URL('../vendor/' + p, import.meta.url)));
const C = (await load(new Uint8Array(i8('compiler.wasm').buffer))).exports.createCompiler();
C.setSdk(i8('compile-classlib-teavm.bin'));
C.setTeaVMClasslib(i8('runtime-classlib-teavm.bin'));
const diag = [];
C.onDiagnostic(d => diag.push(`${d.lineNumber}: ${d.message}`));
const body = Cards.all.map(c => c.form ? `    ${c.code.replace(/^/gm, '    ').trim()}` : `    void ${c.id}() {\n${c.group.setup}\n{\n${c.code}\n}\n}`).join('\n');
const src = 'import java.util.*;\nclass Solution {\n    public String solution(String z) { return z; }\n' + body + '\n}';
for (const [f, s] of Object.entries({ ...shared, ...problems.find(x => x.id === 'P4_01').java, 'Solution.java': src })) C.addSourceFile(f, s);
if (!C.compile()) { bad++; console.log(diag.slice(0, 12).join('\n')); fs.writeFileSync(new URL('../dist/cards-fail.java', import.meta.url), src); }
console.log(bad ? `${bad}가지가 잘못됐다` : `카드 ${Cards.all.length}장이 모두 온전하고, 자바가 컴파일된다`);
process.exitCode = bad ? 1 : 0;
