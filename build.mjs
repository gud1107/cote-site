// 사용: node build.mjs [회사용 파일을 놓을 폴더. 안 적으면 local.json의 company]
//   dist/web/        -> Vercel에 올리는 폴더 (휴대폰·PC에서 주소로 접속)
//   dist/company/index.html -> 파일 하나. 인터넷 없이 더블클릭으로 연다
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { readProblems, COMPANY, LOCAL } from './problems.mjs';
import { readSql } from './sql-problems.mjs';
import { sets } from './sets.mjs';

// 공개 주소에 올라가므로 회사 이름이 섞이면 멈춘다
const here = p => new URL(p, import.meta.url);
const text = p => fs.readFileSync(here(p), 'utf8');
const { problems: java, shared } = readProblems();
const problems = [...java.map(p => ({ ...p, lang: 'java' })), ...(await readSql()).problems];

for (const s of sets) for (const id of s.ids) if (!problems.some(p => p.id === id)) throw new Error(`대비 카테고리 '${s.name}'에 없는 문제 번호: ${id}`);

// 워커 안에서 import 없이 쓰도록 export 를 지역 이름으로 바꾼다
for (const p of [...problems, ...sets]) if (COMPANY.test(JSON.stringify(p))) throw new Error((p.id || p.name) + '에 회사 이름이 남아 있습니다');
// 실습. 새 실습을 만들면 파일 이름을 여기에 더한다(적힌 순서대로 메뉴에 나온다). labs.js가 맨 앞이어야 한다
const LAB_FILES = ['labs.js', 'syntax-data.js', 'syntax.js', 'card-data.js', 'cards.js', 'tune-data.js', 'tune.js', 'incident-data.js', 'incident.js', 'erp-data.js', 'erp.js'];
for (const f of LAB_FILES) if (COMPANY.test(text('src/' + f))) throw new Error(f + '에 회사 이름이 남아 있습니다');
const labs = LAB_FILES.map(f => text('src/' + f)).join('\n;\n');
// account.js와 scope.js는 다른 사이트와 함께 쓰는 모듈이라, 이름이 섞이지 않게 감싼다
const login = `const createAccount = (() => {\n${text('src/account.js').replace(/^export /gm, '')}\nreturn createAccount;\n})();\nconst { scopePanel, toLogin } = (() => {\n${text('src/scope.js').replace(/^export /gm, '')}\nreturn { scopePanel, toLogin };\n})();\n${text('src/login.js')}`;
const runtimeSrc = text('vendor/compiler.wasm-runtime.js');
const exp = runtimeSrc.match(/export\s*\{([^}]*)\};?\s*$/);
const loadName = exp[1].split(',').map(x => x.trim().split(/\s+as\s+/)).find(x => x[1] === 'load')[0];
const runtime = `const load = (() => {\n${runtimeSrc.slice(0, exp.index)}\nreturn ${loadName};\n})();`;   // 라이브러리의 한 글자 변수들이 워커 코드와 겹치지 않게 감싼다

const bins = { compiler: 'compiler.wasm', sdk: 'compile-classlib-teavm.bin', lib: 'runtime-classlib-teavm.bin' };
const gz = Object.fromEntries(Object.entries(bins).map(([k, f]) => [k, zlib.gzipSync(fs.readFileSync(here('vendor/' + f)), { level: 9 })]));
// SQL 워커에 넣을 코드. module·exports가 없는 워커에서는 initSqlJs와 Ora가 전역이 된다
gz.sqljs = zlib.gzipSync(text('vendor/sql-wasm.js') + '\n;\n' + text('src/ora.js') + '\n;\n', { level: 9 });
gz.sqlwasm = zlib.gzipSync(fs.readFileSync(here('vendor/sql-wasm.wasm')), { level: 9 });

const js = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');   // HTML 안에 넣을 때 태그가 끊기지 않게
const data = `window.COTE = ${JSON.stringify({ problems, sets, shared, runtime }).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '')};`;
const unzip = `const gunzip = async s => new Uint8Array(await new Response(s.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());`;
const css = ['src/cm/codemirror.css', 'src/style.css', 'src/scope.css'].map(text).join('\n');
const libs = ['codemirror', 'clike', 'sql', 'closebrackets', 'matchbrackets', 'comment'].map(f => text(`src/cm/${f}.js`)).join('\n;\n');
const ideLibs = ['active-line'].map(f => text(`src/cm/${f}.js`)).join('\n;\n');
const qr = text('vendor/qrcode.js') + '\n;\n' + text('src/qr.js');   // QR 그리는 코드도 파일 안에 넣는다(회사 PC는 인터넷이 없다)
const licenses = `CodeMirror 5\n\n${text('src/cm/LICENSE')}\n\n----\nsql.js 1.17.0 (https://github.com/sql-js/sql.js, SQLite는 퍼블릭 도메인)\n\n${text('vendor/sql.js-LICENSE')}\n\n----\nqrcode-generator 2.0.4 (https://github.com/kazuhikoarase/qrcode-generator)\nCopyright (c) 2009 Kazuhiko Arase, MIT License: https://opensource.org/license/mit\n\n----\nTeaVM / teavm-javac (https://github.com/konsoletyper/teavm-javac)\nApache License 2.0: https://www.apache.org/licenses/LICENSE-2.0\nOpenJDK(javac) 구성요소 포함: GPLv2 with Classpath Exception, https://openjdk.org/legal/gplv2+ce.html\n`;

const page = (head, tail) => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>코테 연습장</title>
<link rel="icon" href="data:,">
${head}
</head>
<body>
<header id="top"></header>
<main id="app"></main>
<div id="cover" hidden></div>
${tail}
</body>
</html>
`;

fs.rmSync(here('dist/company'), { recursive: true, force: true });
for (const d of ['dist/web', 'dist/company']) fs.mkdirSync(here(d), { recursive: true });
for (const f of fs.readdirSync(here('dist/web'))) if (f !== '.vercel') fs.rmSync(new URL('dist/web/' + f, import.meta.url), { recursive: true });

// ---- 웹: 파일 이름에 내용 해시를 넣는다. 오래 캐시(immutable)하지 않는다: 이 헤더는 404에도 붙어서, 배포가 바뀌는 몇 초 사이에 들어온 브라우저가 깨진 채로 1년 남는다(12/26에 겪음)
const put = (name, body) => {
  const h = crypto.createHash('sha256').update(body).digest('hex').slice(0, 10), i = name.indexOf('.');
  const out = `f/${name.slice(0, i)}-${h}${name.slice(i)}`;
  fs.mkdirSync(here('dist/web/f'), { recursive: true });
  fs.writeFileSync(here('dist/web/' + out), body);
  return out;
};
const files = Object.fromEntries(Object.entries(gz).map(([k, b]) => [k, put(k + '.gz.bin', b)]));
const loader = `${unzip}\nwindow.COTE_BIN = async k => { const r = await fetch(${JSON.stringify(files)}[k]); if (!r.ok) throw new Error('채점기 파일을 받지 못했습니다. 인터넷 연결을 보세요.'); return gunzip(r.body); };`;
// 웹의 기본은 일반 화면. 화면 모양에서 이클립스·골든을 고른 브라우저만 IDE 파일을 읽는다
const pick = tag => `<script>try { if (localStorage.getItem('cote.ui') === '"ide"') document.write(${JSON.stringify(tag).replace(/<\//g, '<\\/')}); } catch {}</script>`;
const ideCss = put('ide.css', text('src/ide.css')), ideJs = put('ide.js', ideLibs + '\n;\n' + text('src/ide.js'));
fs.writeFileSync(here('dist/web/index.html'), page(`<link rel="stylesheet" href="${put('style.css', css)}">\n${pick(`<link rel="stylesheet" href="${ideCss}">`)}`,
  `<script>window.COTE_SKIN = true;</script>\n` + [put('lib.js', libs), put('data.js', data + '\n' + loader), put('ora.js', text('src/ora.js')), put('engine.js', text('src/engine.js')), put('wrong.js', text('src/wrong.js')), put('keys.js', text('src/keys.js')), put('labs.js', labs), put('login.js', login), put('qr.js', qr), pick(`<script src="${ideJs}"></script>`), put('app.js', text('src/app.js'))].map(s => s.startsWith('<') ? s : `<script src="${s}"></script>`).join('\n')));
fs.writeFileSync(here('dist/web/LICENSES.txt'), licenses);
fs.writeFileSync(here('dist/web/vercel.json'), JSON.stringify({
  rewrites: [{ source: '/api/:path*', destination: 'https://english-notebook-cyan.vercel.app/api/:path*' }],   // 로그인은 영어 연습장의 서버를 함께 쓴다
  headers: [
    { source: '/f/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] }
  ]
}, null, 2));

// ---- 회사용: 전부 index.html 하나에. 화면은 IDE 모양(src/ide.js, src/ide.css)
const inlineBin = Object.entries(gz).map(([k, b]) => `<script type="text/plain" id="bin-${k}">${b.toString('base64')}</script>`).join('\n');
const inlineLoader = `${unzip}\nwindow.COTE_BIN = async k => { const s = atob(document.getElementById('bin-' + k).textContent), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return gunzip(new Blob([b]).stream()); };`;
const one = page(`<!--\n${licenses.replace(/--/g, '- -')}-->\n<style>\n${css}\n${text('src/ide.css')}\n</style>`,
  [inlineBin, ...[libs, ideLibs, data, inlineLoader, text('src/ora.js'), text('src/engine.js'), text('src/wrong.js'), text('src/keys.js'), labs, login, qr, text('src/ide.js'), text('src/app.js')].map(s => `<script>\n${js(s)}\n</script>`)].join('\n'));
fs.writeFileSync(here('dist/company/index.html'), one);
const out = process.argv[2] || LOCAL.company;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), one);

const size = d => fs.readdirSync(here(d), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).reduce((n, f) => n + fs.statSync(path.join(f.parentPath, f.name)).size, 0);
console.log(`문제 ${problems.length}개(SQL ${problems.length - java.length}개) · 웹 ${(size('dist/web') / 1048576).toFixed(1)}MB · 회사용 ${(one.length / 1048576).toFixed(1)}MB -> ${out}`);
