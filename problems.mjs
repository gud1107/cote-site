// 볼트의 java-codingtest 폴더에서 문제·정답·숨은 테스트를 읽어 사이트용 데이터로 바꾼다.
// 문제 원본은 볼트 한 곳에만 있다. 문제를 고치면 build만 다시 하면 된다.
import fs from 'node:fs';
import path from 'node:path';

/* 이 PC에만 있는 설정(문제 폴더 위치, 사이트에 나오면 안 되는 이름). 깃에 올리지 않는다. 모양은 local.example.json */
const conf = new URL('./local.json', import.meta.url);
if (!fs.existsSync(conf)) throw new Error('local.json이 없습니다. local.example.json을 복사해 이 PC의 폴더와 이름을 적으세요.');
export const LOCAL = JSON.parse(fs.readFileSync(conf, 'utf8'));
if (!LOCAL.names?.length) throw new Error('local.json의 names가 비어 있습니다. 사이트에 나오면 안 되는 이름을 하나 이상 적으세요.');
const VAULT = LOCAL.java;

const read = f => fs.readFileSync(path.join(VAULT, f), 'utf8').replace(/\r\n/g, '\n');

function section(src, name) {
  const m = src.match(new RegExp(`\\* \\[${name}\\] ?([\\s\\S]*?)(?=\\n \\* \\[[가-힣]|\\n \\*/)`));
  return m ? m[1].split('\n').map(l => l.replace(/^ \* ?/, '')).join('\n').replace(/^\n+/, '').trimEnd() : '';
}

/* 시작 문구부터 짝이 맞는 } 까지 잘라 들여쓰기 4칸을 없앤다 */
function block(src, head) {
  const s = src.indexOf(head);
  let depth = 0, i = src.indexOf('{', s);
  for (; i < src.length; i++) {
    if (src[i] === "'" && src[i + 2] === "'") { i += 2; continue; }   // '{' 같은 글자 상수
    if (src[i] === '{') depth++;
    if (src[i] === '}' && --depth === 0) break;
  }
  return src.slice(s, i + 1).replace(/\n {4}/g, '\n');
}
const solution = src => 'import java.util.*;\n\n' + block(src, 'static class Solution {').replace('static class', 'class') + '\n';

function kit(id, origin) {
  if (id === 'P2_04') return '스택/큐';
  if (['P3_10', 'P3_11', 'P3_12'].includes(id)) return '실무형';
  const own = origin.match(/유형 (.+)/);   // 클로드 출제(P4)는 출처 줄에 유형을 적어 둔다
  if (own) return own[1].trim();
  const k = (origin.match(/고득점 Kit ([^\n(]+)/) || [, '기타'])[1].trim();
  return k.startsWith('깊이') ? 'DFS/BFS' : k;
}

/* 다른 문제의 테스트 만들기를 뺀다. 브라우저에서 매번 컴파일하므로 짧을수록 빠르다 */
const casesOf = (src, id) => src.split(/^(?= {12}(?:case "|default:))/m).filter(b => !/^ {12}case "/.test(b) || b.startsWith(`            case "${id}"`)).join('');

const box = t => ({ int: 'Integer', long: 'Long', boolean: 'Boolean' })[t] || t;

function glue(id, types, ret) {
  const call = c => `${ret} r = new ${c}().solution(${types.map((t, i) => `(${box(t)}) a[${i}]`).join(', ')}); return r;`;   // 반환 타입이 바뀌면 컴파일에서 걸린다
  const conv = (t, i) => t === 'int' ? `(Object) Integer.valueOf((int) (long) (Long) l.get(${i}))`
    : t === 'String' ? `l.get(${i})`
    : t.endsWith('[]') ? array(t, `l.get(${i})`) : `SiteJson.to(l.get(${i}), ${t}.class)`;
  const array = (t, v) => `${{ 'int[]': 'ints', 'int[][]': 'ints2', 'String[]': 'strs', 'String[][]': 'strs2' }[t]}((List<?>) ${v})`;
  return `import java.util.*;

public class Glue {
    static final String ID = "${id}";
    static Object run(Object[] a) { ${call('Solution')} }
    static Object ref(Object[] a) { ${call(id + '_Answer.Solution')} }
    static Object[] args(List<?> l) { return new Object[]{${types.map(conv).join(', ')}}; }
    static int[] ints(List<?> l) { int[] r = new int[l.size()]; for (int i = 0; i < r.length; i++) r[i] = (int) (long) (Long) l.get(i); return r; }
    static int[][] ints2(List<?> l) { int[][] r = new int[l.size()][]; for (int i = 0; i < r.length; i++) r[i] = ints((List<?>) l.get(i)); return r; }
    static String[] strs(List<?> l) { String[] r = new String[l.size()]; for (int i = 0; i < r.length; i++) r[i] = (String) l.get(i); return r; }
    static String[][] strs2(List<?> l) { String[][] r = new String[l.size()][]; for (int i = 0; i < r.length; i++) r[i] = strs((List<?>) l.get(i)); return r; }
}
`;
}

/* 공개 주소에 올라가므로 나오면 안 되는 이름이 들어간 줄은 뺀다 */
export const COMPANY = new RegExp(LOCAL.names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
const publicText = t => t.split('\n').filter(l => !COMPANY.test(l)).join('\n');

export function readProblems() {
  const shared = {
    'Main.java': fs.readFileSync(new URL('./java/Main.java', import.meta.url), 'utf8'),
    'SiteJson.java': read('0_시작/SiteJson.java')
  };
  const cases = read('0_시작/SiteCases.java');
  const problems = JSON.parse(read('3_사이트/problems.json')).map(meta => {
    const { id } = meta;
    const src = read(`1_문제/${id}.java`), ans = read(`2_정답및해설/${id}_Answer.java`);
    const title = src.match(new RegExp(`\\* ${id.replace('_', '-')}\\. (.+?)\\s*[★☆]+`))[1].trim();
    const origin = section(src, '출처');
    const starter = solution(src);
    const sig = starter.match(/public (\S+) solution\(([^)]*)\)/);
    const params = sig[2].split(',').map(x => x.trim().split(/\s+/));
    const types = params.map(p => p[0]);
    const text = publicText(ans.match(/\/\*\n([\s\S]*?)\n \*\//)[1].split('\n').map(l => l.replace(/^ \* ?/, '')).join('\n'));
    const st0 = Math.max(0, text.indexOf('STEP 0')), st2 = text.indexOf('STEP 2');
    const limits = section(src, '제한사항').split('\n').map(l => l.trim().replace(/^- /, '')).filter(Boolean).concat(meta.extra || []);
    const p = {
      id, title, limits, types,
      level: +(origin.match(/Lv\.(\d)/) || [, 2])[1],
      kit: kit(id, origin),
      url: (origin.match(/https?:\/\/\S+/) || [])[0],
      desc: section(src, '문제 설명'),
      notes: section(src, '입출력 예').split('\n').filter(l => l.startsWith('  ') && !/^\s*(->|")/.test(l)).map(l => l.slice(2)),
      samples: meta.samples,
      limit: meta.limit || 2000,
      ret: sig[1],
      params: params.map(p => p[1]),
      starter,
      answer: { hint: text.slice(st0, st2 > st0 ? st2 : undefined).trim(), explain: text.slice(st0).trim(), code: solution(ans) },
      java: {
        'Glue.java': glue(id, types, sig[1]),
        'SiteCases.java': casesOf(cases, id),
        // 정답 파일에서 Solution만 남긴다(비교용 클래스와 main은 뺀다)
        [id + '_Answer.java']: `import java.util.*;\npublic class ${id}_Answer {\n${block(ans, 'static class Solution {')}\n}\n`
      }
    };
    p.eff = new RegExp(`"${id}"`).test(cases.match(/EFF = [\s\S]*?;/)[0]);
    const all = JSON.stringify([p.desc, p.limits, p.answer, p.title]);
    if (COMPANY.test(all)) throw new Error(id + '에 회사 이름이 남아 있습니다');
    return p;
  });
  return { problems, shared };
}
