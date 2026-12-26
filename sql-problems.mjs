// 볼트의 oracle-codingtest 폴더에서 SQL 문제·정답·테이블을 읽고 숨은 데이터를 만든다.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { LOCAL } from './problems.mjs';

const Ora = createRequire(import.meta.url)('./src/ora.js');
const VAULT = LOCAL.sql;
const read = f => fs.readFileSync(path.join(VAULT, f), 'utf8').replace(/\r\n/g, '\n');
const list = d => fs.readdirSync(path.join(VAULT, d));

/* CREATE TABLE 과 INSERT 를 읽는다 -> { 테이블: { cols: [[이름, 자료형, NULL 가능, 설명]], rows } } */
function readTables() {
  const out = {};
  for (const f of list('1_문제').filter(f => /^00_.*\.sql$/.test(f)).sort()) {
    const src = read('1_문제/' + f);
    for (const m of src.matchAll(/^CREATE TABLE (\w+) \(\n([\s\S]*?)\n\);/gm)) {
      out[m[1]] = { cols: m[2].split('\n').map(l => { const c = l.match(/^\s*(\w+)\s+(\w+(?:\([\d,]+\))?)\s*(NOT NULL)?\s*,?\s*(?:-- *(.*))?$/); if (!c) throw new Error(`${f}: 읽을 수 없는 컬럼: ${l}`); return [c[1], c[2], !c[3], c[4] || '']; }), rows: [] };
    }
    for (const m of src.matchAll(/^INSERT INTO (\w+) VALUES \((.*)\);/gm)) {
      const row = [...m[2].matchAll(/TO_DATE\('([^']+)', *'[^']+'\)|'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|(NULL)/g)].map(v => v[1] ? (v[1] + ':00').replace(/^(\S+)(:00)$/, '$1 00:00$2') : v[2] != null ? v[2].replace(/''/g, "'") : v[3] ? Number(v[3]) : null);
      if (row.length !== out[m[1]].cols.length) throw new Error(`${f}: 값 개수가 다릅니다: ${m[0]}`);
      out[m[1]].rows.push(row);
    }
  }
  return out;
}

/* 씨앗이 같으면 언제나 같은 난수 */
function random(seed, t) {
  let a = seed;
  const next = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const r = { t, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: l => l[Math.floor(next() * l.length)], is: p => next() < p, mix: l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; } };
  return r;
}

const header = src => src.match(/\/\*\n([\s\S]*?)\n \*\//)[1].split('\n').map(l => l.replace(/^ \* ?/, '')).join('\n');
const part = (text, name) => (text.match(new RegExp(`\\[${name}\\][^\\n]*\\n?([\\s\\S]*?)(?=\\n\\[|\\n힌트가 필요하면|\\n정답: |$)`)) || [, ''])[1].trim();

export const SIZES = [7, 12, 20, 36, 60];
export async function readSql(only) {
  const all = readTables(), { tables: gen, wrong } = await import(pathToFileURL(path.join(VAULT, '3_사이트/hidden.mjs')).href);
  const answers = Object.fromEntries(list('2_정답및해설').map(f => [f.slice(0, 3), f]));
  const problems = list('1_문제').filter(f => /^S\d\d_/.test(f)).sort().filter(f => !only || f.startsWith(only)).map(f => {
    const id = f.slice(0, 3), src = header(read('1_문제/' + f)), full = read('2_정답및해설/' + answers[id]), ans = header(full);
    const [, title, level, kit] = src.match(/^S\d\d\. (.+?)\s+\[Lv\.(\d) · (.+)\]/);
    const use = src.match(/\[사용 테이블\] ?([^\n]*)/)[1], names = Object.keys(all).filter(t => new RegExp(`\\b${t}\\b`).test(use));
    if (!names.length) throw new Error(id + ': 사용 테이블을 찾지 못했습니다');
    const text = part(src, '문제'), columns = text.match(/^출력 컬럼: (.+)$/m)[1];
    const st = Ora.split(full)[0], body = full.slice(st.from, st.to) + ';\n';
    const s1 = ans.indexOf('STEP 1'), s2 = ans.indexOf('STEP 2');
    const hidden = SIZES.map((n, k) => {
      const r = random(+id.slice(1) * 1000 + k * 17 + 5, k), ctx = {};
      // 앞 테이블을 참고해 만드는 표(BANK는 TX, ANIMAL_OUTS는 ANIMAL_INS)가 있어 순서대로 만든다
      return Object.fromEntries(names.map(t => [t, gen[t](r, n, ctx)]));
    });
    return {
      id, title, level: +level, kit, lang: 'sql', limit: 5000,
      url: (src.match(/https?:\/\/\S+/) || [])[0],
      desc: text.replace(/^출력 컬럼: .+$/m, '').trim(), columns,
      tables: Object.fromEntries(names.map(t => [t, all[t]])), hidden,
      starter: `-- ${title}\n-- 출력 컬럼: ${columns}\n\n`,
      answer: { hint: ans.slice(s1, s2 > s1 ? s2 : undefined).trim(), explain: ans.slice(s1).trim(), code: body }
    };
  });
  return { problems, wrong, all };
}
