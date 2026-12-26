'use strict';
/*
 * 오라클 SQL을 SQLite(sql.js)에서 돌린다. 워커와 Node 테스트가 같이 쓴다.
 *   Ora.translate(sql, schema) : 오라클 SELECT 문 -> SQLite 문. 오라클이라면 에러가 날 실수는 여기서 ORA- 에러로 막는다.
 *   Ora.open(SQL)              : 오라클 함수를 등록한 데이터베이스. load(tables), run(sql)
 * 날짜(DATE)는 'YYYY-MM-DD HH:MM:SS' 글자로 저장한다. 더하기·빼기는 함수로 바꿔 날짜 계산이 되게 한다.
 */
const Ora = (() => {
  // ================================================================ 에러
  const KO = {
    '00904': '없는 컬럼이거나 함수 이름입니다.', '00907': '닫는 괄호가 빠졌습니다.', '00918': '두 테이블에 같은 이름의 컬럼이 있습니다. 앞에 테이블 별칭을 붙이세요.',
    '00923': 'FROM이 있어야 할 자리에 없습니다.', '00933': '문장이 여기서 끝나야 하는데 다른 말이 더 있습니다.', '00934': '집계 함수(COUNT, SUM 등)를 쓸 수 없는 자리입니다.',
    '00936': '값이나 컬럼이 있어야 할 자리가 비었습니다.', '00937': 'GROUP BY 없이 집계 함수와 일반 컬럼을 같이 조회했습니다.', '00942': '없는 테이블입니다.', '00979': 'GROUP BY에 없는 컬럼을 조회했습니다.',
    '00900': 'SQL 문장이 아닙니다.', '00913': '서브쿼리의 컬럼 수가 너무 많습니다.', '01427': '값 하나가 필요한 서브쿼리가 여러 행을 돌려줬습니다. IN을 쓰거나 한 행만 남기세요.',
    '01476': '0으로 나눴습니다.', '01722': '숫자로 바꿀 수 없는 글자입니다.', '01756': "작은따옴표가 닫히지 않았습니다.", '01789': 'UNION·MINUS 위아래의 컬럼 수가 다릅니다.',
    '01840': '날짜 글자가 형식보다 짧습니다.', '01843': '월이 잘못됐습니다.', '01847': '일이 그 달의 날짜가 아닙니다.', '01861': '날짜 글자가 형식과 맞지 않습니다.', '01821': '날짜 형식을 알 수 없습니다.',
    '30076': 'DATE에서는 EXTRACT로 시·분·초를 뽑을 수 없습니다.', '00909': '함수에 넣은 값의 개수가 맞지 않습니다.', '30483': '윈도우 함수를 쓸 수 없는 자리입니다.', '00932': '자료형이 맞지 않습니다.'
  };
  const EN = {
    '00904': 'invalid identifier', '00907': 'missing right parenthesis', '00918': 'column ambiguously defined', '00923': 'FROM keyword not found where expected', '00933': 'SQL command not properly ended',
    '00934': 'group function is not allowed here', '00936': 'missing expression', '00937': 'not a single-group group function', '00942': 'table or view does not exist', '00979': 'not a GROUP BY expression',
    '00900': 'invalid SQL statement', '00913': 'too many values', '01427': 'single-row subquery returns more than one row', '01476': 'divisor is equal to zero', '01722': 'invalid number',
    '01756': 'quoted string not properly terminated', '01789': 'query block has incorrect number of result columns', '01840': 'input value not long enough for date format', '01843': 'not a valid month',
    '01847': 'day of month must be between 1 and last day of month', '01861': 'literal does not match format string', '01821': 'date format not recognized', '30076': 'invalid extract field for extract source',
    '00909': 'invalid number of arguments', '30483': 'window functions are not allowed here', '00932': 'inconsistent datatypes'
  };
  class OraError extends Error {
    constructor(code, line, more, name) {
      super(code ? `ORA-${code}: ${name ? name + ': ' : ''}${EN[code]}` : more);
      this.code = code; this.line = line || 0; this.ko = code ? [KO[code], more].filter(Boolean).join(' ') : '';
    }
  }
  const fail = (code, tok, more, name) => { throw new OraError(code, tok && tok.line, more, name); };
  const cannot = (tok, more) => { throw new OraError('', tok && tok.line, more); };   // 오라클에는 있지만 여기서 못 하는 것

  // ================================================================ 글자 -> 토큰(괄호는 묶음)
  const KW = new Set(('SELECT FROM WHERE GROUP BY HAVING ORDER ASC DESC NULLS FIRST LAST AS ON JOIN LEFT RIGHT FULL INNER OUTER CROSS NATURAL USING UNION ALL MINUS INTERSECT EXCEPT DISTINCT UNIQUE '
    + 'AND OR NOT IN IS NULL LIKE ESCAPE BETWEEN EXISTS CASE WHEN THEN ELSE END WITH OVER PARTITION ROWS RANGE UNBOUNDED PRECEDING FOLLOWING FETCH NEXT ONLY OFFSET CONNECT START PRIOR NOCYCLE ANY SOME WITHIN KEEP PIVOT UNPIVOT LIMIT SIBLINGS').split(' '));
  const RESERVED = new Set('DATE NUMBER LEVEL ROWNUM COMMENT SIZE MODE FILE INTEGER CHAR VARCHAR2 TABLE INDEX VIEW USER UID ACCESS SHARE CHECK DEFAULT SET VALUES TO TRIGGER SESSION SYSDATE'.split(' '));   // 별칭으로 쓰면 오라클에서 에러
  function lex(src) {
    const out = [];
    const re = /(\s+)|(--[^\n]*|\/\*[\s\S]*?\*\/)|([Nn]?'(?:[^']|'')*')|"([^"\n]*)"|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_\u3131-\uD79D][\w$#\u3131-\uD79D]*)|(\|\||<>|!=|\^=|<=|>=|:=|[-+*/=<>(),.;%:@?])/y;
    let line = 1, m;
    while (re.lastIndex < src.length) {
      const at = re.lastIndex;
      m = re.exec(src);
      if (!m) {
        if (src[at] === "'") fail('01756', { line });
        if (src.startsWith('/*', at)) cannot({ line }, '주석(/*)이 닫히지 않았습니다.');
        throw new OraError('', line, `읽을 수 없는 글자입니다: ${src[at]}`);
      }
      const o = { line, at, end: re.lastIndex };
      if (m[3]) out.push({ ...o, k: 'str', t: m[3].replace(/^[Nn]/, '').slice(1, -1).replace(/''/g, "'") });
      else if (m[4] != null) out.push({ ...o, k: 'id', t: m[4], quoted: true });
      else if (m[5]) out.push({ ...o, k: 'num', t: m[5] });
      else if (m[6]) { const u = m[6].toUpperCase(); out.push({ ...o, k: KW.has(u) ? 'kw' : 'id', t: u }); }
      else if (m[7]) out.push({ ...o, k: 'op', t: m[7] });
      for (const c of m[0]) if (c === '\n') line++;
    }
    return out;
  }
  /* 세미콜론(또는 / 만 있는 줄)으로 문장을 나눈다 */
  function split(src) {
    const list = [];
    let cur = [];
    const push = () => { if (cur.length) list.push({ toks: cur, from: cur[0].at, to: cur[cur.length - 1].end, line: cur[0].line }); cur = []; };
    for (const t of lex(src)) {
      if (t.t === ';' && t.k === 'op') push();
      else if (t.t === '/' && t.k === 'op' && /(^|\n)[ \t]*$/.test(src.slice(0, t.at)) && /^[ \t]*(\r?\n|$)/.test(src.slice(t.end))) push();
      else cur.push(t);
    }
    push();
    return list;
  }
  function nest(toks) {
    const top = [], stack = [];
    let cur = top;
    for (const t of toks) {
      if (t.k === 'op' && t.t === '(') { const g = { ...t, k: 'grp', t: '(', kids: [] }; cur.push(g); stack.push([cur, g]); cur = g.kids; }
      else if (t.k === 'op' && t.t === ')') { if (!stack.length) fail('00933', t, '여는 괄호 없이 닫는 괄호가 있습니다.'); const [up, g] = stack.pop(); g.end = t.end; cur = up; }
      else {
        const a = cur[cur.length - 2], dot = cur[cur.length - 1];
        // 별칭.컬럼 을 한 토큰으로
        if (dot && dot.t === '.' && dot.k === 'op' && a && a.k === 'id' && (t.k === 'id' || t.k === 'kw' || t.t === '*')) { cur.length -= 2; cur.push({ ...a, k: t.t === '*' && t.k === 'op' ? 'star' : 'id', q: a.t, t: t.t, end: t.end }); }
        else cur.push(t);
      }
    }
    if (stack.length) fail('00907', stack[stack.length - 1][1]);
    return top;
  }
  const is = (t, ...w) => !!t && t.k === 'kw' && w.includes(t.t);
  const op = (t, ...w) => !!t && t.k === 'op' && w.includes(t.t);
  const sub = t => !!t && t.k === 'grp' && (is(t.kids[0], 'SELECT', 'WITH') || (t.kids[0]?.k === 'grp' && sub(t.kids[0]) && (t.kids.length === 1 || is(t.kids[1], 'UNION', 'MINUS', 'INTERSECT'))));
  const commas = toks => { const r = [[]]; for (const t of toks) op(t, ',') ? r.push([]) : r[r.length - 1].push(t); return r; };
  const text = toks => toks.map(t => t.k === 'grp' ? '(' + text(t.kids) + ')' : t.k === 'str' ? "'" + t.t + "'" : (t.q ? t.q + '.' : '') + t.t + (t.k === 'kw' ? ' ' : '')).join('');
  const id = s => '[' + s.replace(/]/g, '') + ']';
  const lit = s => s === '' ? 'NULL' : "'" + s.replace(/'/g, "''") + "'";   // 오라클에서 ''는 NULL

  // ================================================================ 함수 이름
  const AGG = new Set('COUNT SUM AVG MAX MIN LISTAGG MEDIAN STDDEV VARIANCE'.split(' '));
  const WIN = new Set('ROW_NUMBER RANK DENSE_RANK NTILE LAG LEAD FIRST_VALUE LAST_VALUE NTH_VALUE PERCENT_RANK CUME_DIST'.split(' '));
  const ARGC = {   // 이름: [최소, 최대]
    NVL: [2, 2], NVL2: [3, 3], DECODE: [3, 255], COALESCE: [2, 255], NULLIF: [2, 2], GREATEST: [1, 255], LEAST: [1, 255], SUBSTR: [2, 3], SUBSTRB: [2, 3], INSTR: [2, 4], REPLACE: [2, 3], TRANSLATE: [3, 3], TRIM: [1, 1], LTRIM: [1, 2], RTRIM: [1, 2],
    UPPER: [1, 1], LOWER: [1, 1], INITCAP: [1, 1], LPAD: [2, 3], RPAD: [2, 3], LENGTH: [1, 1], LENGTHB: [1, 1], CONCAT: [2, 2], CHR: [1, 1], ASCII: [1, 1],
    TO_CHAR: [1, 3], TO_DATE: [1, 3], TO_TIMESTAMP: [1, 2], TO_NUMBER: [1, 3], ADD_MONTHS: [2, 2], MONTHS_BETWEEN: [2, 2], LAST_DAY: [1, 1], NEXT_DAY: [2, 2],
    ROUND: [1, 2], TRUNC: [1, 2], CEIL: [1, 1], FLOOR: [1, 1], ABS: [1, 1], MOD: [2, 2], SIGN: [1, 1], POWER: [2, 2], SQRT: [1, 1],
    REGEXP_LIKE: [2, 3], REGEXP_SUBSTR: [2, 5], REGEXP_REPLACE: [2, 3], REGEXP_COUNT: [2, 2], REGEXP_INSTR: [2, 2]
  };
  const OTHER_DB = {
    IFNULL: 'NVL(값, 대신할 값)', ISNULL: 'NVL(값, 대신할 값)', NOW: 'SYSDATE', CURDATE: 'TRUNC(SYSDATE)', GETDATE: 'SYSDATE', DATE_FORMAT: "TO_CHAR(날짜, 'YYYY-MM-DD')", STR_TO_DATE: "TO_DATE(글자, 'YYYY-MM-DD')",
    LEFT: 'SUBSTR(글자, 1, 개수)', RIGHT: 'SUBSTR(글자, -개수)', SUBSTRING: 'SUBSTR', MID: 'SUBSTR', LEN: 'LENGTH', CHAR_LENGTH: 'LENGTH', IF: 'CASE WHEN 또는 DECODE', IIF: 'CASE WHEN 또는 DECODE', GROUP_CONCAT: 'LISTAGG(…) WITHIN GROUP (ORDER BY …)', STRING_AGG: 'LISTAGG(…) WITHIN GROUP (ORDER BY …)',
    YEAR: 'EXTRACT(YEAR FROM 날짜)', MONTH: 'EXTRACT(MONTH FROM 날짜)', DAY: 'EXTRACT(DAY FROM 날짜)', HOUR: "TO_CHAR(날짜, 'HH24')", MINUTE: "TO_CHAR(날짜, 'MI')", DATEDIFF: '날짜 - 날짜', DATE_ADD: '날짜 + 일수 또는 ADD_MONTHS', DATE_SUB: '날짜 - 일수', DATEADD: '날짜 + 일수', TRUNCATE: 'TRUNC', CEILING: 'CEIL', CONCAT_WS: '||', DATE: 'TRUNC(날짜)', POW: 'POWER', STRFTIME: 'TO_CHAR', RAND: 'DBMS_RANDOM.VALUE'
  };

  // ================================================================ 문장 구조
  const CLAUSES = ['FROM', 'WHERE', 'START', 'CONNECT', 'GROUP', 'HAVING'];
  function parseQuery(toks) {
    let i = 0;
    const q = { withs: [], parts: [], ops: [], order: null, fetch: null, tok: toks[0] };
    if (is(toks[0], 'WITH')) {
      for (i = 1; ;) {
        const n = toks[i++];
        if (!n || n.k !== 'id') fail('00904', n || toks[0], 'WITH 뒤에는 이름이 와야 합니다.');
        let cols = null;
        if (toks[i]?.k === 'grp' && !sub(toks[i])) cols = toks[i++].kids.filter(t => t.k === 'id').map(t => t.t);
        if (!is(toks[i], 'AS')) fail('00933', toks[i] || n, 'WITH 이름 AS (SELECT …) 모양이어야 합니다.');
        const g = toks[i + 1];
        if (!sub(g)) fail('00933', g || n, 'AS 뒤에는 괄호로 감싼 SELECT가 와야 합니다.');
        q.withs.push({ name: n.t, cols, q: parseQuery(g.kids), tok: n });
        i += 2;
        if (op(toks[i], ',')) i++; else break;
      }
    }
    for (; ;) {
      if (toks[i]?.k === 'grp' && sub(toks[i])) { q.parts.push(parseQuery(toks[i].kids)); i++; }
      else {
        if (!is(toks[i], 'SELECT')) fail('00933', toks[i] || toks[i - 1], 'SELECT가 와야 할 자리입니다.');
        const b = { tok: toks[i++], distinct: false, items: [] };
        if (is(toks[i], 'DISTINCT', 'UNIQUE')) { b.distinct = true; i++; } else if (is(toks[i], 'ALL')) i++;
        let name = 'items', from = i;
        const close = () => { b[name] = toks.slice(from, i); };
        for (; i < toks.length; i++) {
          const t = toks[i];
          if (is(t, 'UNION', 'MINUS', 'INTERSECT', 'EXCEPT', 'ORDER', 'FETCH', 'OFFSET', 'LIMIT')) break;
          if (is(t, ...CLAUSES) && !is(toks[i - 1], 'WITHIN')) {
            close();
            if (is(t, 'GROUP', 'CONNECT') ? !is(toks[i + 1], 'BY') : is(t, 'START') && !is(toks[i + 1], 'WITH')) fail('00933', t, `${t.t} 뒤에 ${is(t, 'START') ? 'WITH' : 'BY'}가 빠졌습니다.`);
            name = t.t.toLowerCase();
            if (b[name]) fail('00933', t, `${t.t}이(가) 두 번 나왔습니다.`);
            const rank = CLAUSES.indexOf(t.t), later = CLAUSES.slice(rank + 1).find(c => b[c.toLowerCase()] && !(['START', 'CONNECT'].includes(t.t) && ['START', 'CONNECT'].includes(c)) && !(t.t === 'GROUP' && c === 'HAVING'));
            if (later) fail('00933', t, `${t.t}은(는) ${later}보다 앞에 와야 합니다.`);
            b[name + 'Tok'] = t;
            if (!is(t, 'FROM', 'WHERE', 'HAVING')) i++;
            from = i + 1;
          }
        }
        close();
        for (const c of CLAUSES.map(c => c.toLowerCase())) if (b[c] && !b[c].length) fail(c === 'from' ? '00942' : '00936', b[c + 'Tok'], c.toUpperCase() + ' 뒤가 비었습니다.');
        if (!b.from) fail('00923', b.tok, '오라클은 테이블이 없어도 FROM DUAL을 적습니다.');
        q.parts.push(b);
      }
      if (is(toks[i], 'EXCEPT')) fail('00933', toks[i], '오라클에서는 EXCEPT 대신 MINUS를 씁니다.');
      if (!is(toks[i], 'UNION', 'MINUS', 'INTERSECT')) break;
      const o = toks[i++].t;
      if (o === 'UNION' && is(toks[i], 'ALL')) { i++; q.ops.push('UNION ALL'); } else q.ops.push(o === 'MINUS' ? 'EXCEPT' : o);
    }
    if (is(toks[i], 'ORDER')) {
      q.siblings = is(toks[i + 1], 'SIBLINGS');
      if (!is(toks[i + (q.siblings ? 2 : 1)], 'BY')) fail('00933', toks[i], 'ORDER 뒤에 BY가 빠졌습니다.');
      const s = i += q.siblings ? 3 : 2;
      while (i < toks.length && !is(toks[i], 'FETCH', 'OFFSET', 'LIMIT', ...CLAUSES, 'UNION', 'MINUS', 'INTERSECT')) i++;
      if (is(toks[i], ...CLAUSES, 'UNION', 'MINUS', 'INTERSECT')) fail('00933', toks[i], `ORDER BY는 맨 마지막에 한 번만 씁니다. ${toks[i].t}이(가) 뒤에 있습니다.`);
      q.order = toks.slice(s, i);
      if (!q.order.length) fail('00936', toks[s - 1], 'ORDER BY 뒤가 비었습니다.');
    }
    if (is(toks[i], 'LIMIT')) fail('00933', toks[i], '오라클에는 LIMIT이 없습니다. FETCH FIRST n ROWS ONLY 또는 서브쿼리 + ROWNUM을 쓰세요.');
    if (is(toks[i], 'OFFSET', 'FETCH')) {
      const s = toks.slice(i).map(t => t.t).join(' ');
      const m = s.match(/^(?:OFFSET (\d+) ROWS?)? ?(?:FETCH (?:FIRST|NEXT) (?:(\d+) )?ROWS? (ONLY|WITH TIES))?$/);
      if (!m) fail('00933', toks[i], 'OFFSET n ROWS FETCH NEXT m ROWS ONLY 모양이어야 합니다.');
      if (m[3] === 'WITH TIES') cannot(toks[i], '이 사이트에서는 WITH TIES를 쓸 수 없습니다. RANK()로 바꿔 보세요.');
      q.fetch = ` LIMIT ${m[3] ? m[2] || 1 : -1} OFFSET ${m[1] || 0}`;
      i = toks.length;
    }
    if (i < toks.length) fail('00933', toks[i], `'${toks[i].t}' 앞에서 문장이 끝나야 합니다.`);
    return q;
  }

  // ================================================================ 문장 만들기
  function translate(toks, schema) {
    const tree = nest(toks);
    return emitQuery(parseQuery(tree), null, {}, schema).sql;
  }

  const allCols = s => s.srcs.flatMap(x => x.cols);
  function findCol(t, scope, extra) {
    if (t.q == null && extra && extra.has(t.t)) return;
    for (let s = scope; s; s = s.parent) {
      if (t.q != null) {
        const src = s.srcs.find(x => x.name === t.q);
        if (src) { if (!src.cols.includes(t.t)) fail('00904', t, near(t.t, src.cols), `"${t.q}"."${t.t}"`); return; }
      } else {
        const n = s.srcs.filter(x => x.cols.includes(t.t)).length;
        if (n > 1 && !s.using.has(t.t)) fail('00918', t, `${s.srcs.filter(x => x.cols.includes(t.t)).map(x => x.name + '.' + t.t).join(' 또는 ')}`, `"${t.t}"`);
        if (n) return;
      }
    }
    if (t.q != null) fail('00904', t, `${t.q}라는 테이블 별칭이 FROM에 없습니다.`, `"${t.q}"."${t.t}"`);
    const mine = scope && scope.aliases && scope.aliases.has(t.t);
    fail('00904', t, mine ? `${t.t}은(는) SELECT에서 붙인 별칭입니다. WHERE·GROUP BY·HAVING은 SELECT보다 먼저 실행돼서 별칭을 모릅니다. 식을 그대로 다시 적거나 서브쿼리로 감싸세요.`
      : t.quoted ? '큰따옴표는 컬럼 이름을 뜻합니다. 글자 값은 작은따옴표로 감싸세요.' : near(t.t, scope ? allCols(scope) : []), `"${t.t}"`);
  }
  function near(name, cols) {
    const d = (a, b) => { const r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) { const c = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = c; } } return r[b.length]; };
    const best = [...new Set(cols)].map(c => [d(name, c), c]).sort((a, b) => a[0] - b[0])[0];
    return best && best[0] <= Math.max(1, Math.floor(name.length / 3)) ? `혹시 ${best[1]}인가요?` : cols.length && cols.length <= 14 ? `쓸 수 있는 컬럼: ${[...new Set(cols)].join(', ')}` : '';
  }

  /* 식 하나. c = { scope, extra(별칭 허용), prior(계층 쿼리), level } */
  function expr(toks, c) {
    const out = [];
    let i = 0;
    const COMP = ['=', '<>', '!=', '^=', '<', '>', '<=', '>='];
    const numeric = s => `ONUM(${s})`;
    while (i < toks.length) {
      const t = toks[i];
      const l = add(i);
      if (!l) {
        if (op(t, '%')) fail('00933', t, '오라클에는 % 연산자가 없습니다. MOD(a, b)를 쓰세요.');
        if (op(t, ':', '?', '@', ':=')) cannot(t, '바인드 변수(:값)는 쓸 수 없습니다. 값을 직접 적으세요.');
        if (is(t, 'LEFT', 'RIGHT')) fail('00904', t, `오라클에서는 ${OTHER_DB[t.t]}를 씁니다.`, `"${t.t}"`);
        if (is(t, 'AS')) fail('00933', t, '여기에는 AS가 올 수 없습니다.');
        if (op(t, '*', '/', '+', '-', '||') || (op(t, ...COMP) && !out.length)) fail('00936', t, `'${t.t}' 앞이나 뒤에 값이 없습니다.`);
        if (op(t, ',') && (i === 0 || i === toks.length - 1 || op(toks[i + 1], ','))) fail('00936', t, '쉼표가 하나 더 있습니다.');
        if (is(t, 'EXISTS', 'IN') && sub(toks[i + 1])) { out.push(t.t, '(' + emitQuery(parseQuery(toks[i + 1].kids), c.scope, c.scope.ctes, c.scope.schema).sql + ')'); i += 2; continue; }
        if (is(t, 'IN') && toks[i + 1]?.k === 'grp') {
          const g = commas(toks[i + 1].kids);
          out.push('IN', g[0].length === 1 && g[0][0].k === 'grp' && g[0][0].kids.some(x => op(x, ',')) ? '(VALUES ' + expr(toks[i + 1].kids, c) + ')' : '(' + expr(toks[i + 1].kids, c) + ')');
          i += 2; continue;
        }
        if (is(t, 'IN')) fail('00936', t, 'IN 뒤에는 괄호가 와야 합니다.');
        if (is(t, 'ANY', 'SOME', 'ALL')) cannot(t, `이 사이트에서는 ${t.t}(서브쿼리) 비교를 쓸 수 없습니다. MAX·MIN 서브쿼리나 IN으로 바꿔 보세요.`);
        if (is(t, 'SELECT', 'FROM', 'WHERE', 'GROUP', 'ORDER', 'UNION')) fail('00936', t, `'${t.t}'이(가) 식 안에 나왔습니다. 서브쿼리는 괄호로 감싸세요.`);
        out.push(op(t, '^=') ? '<>' : t.t);
        i++;
        continue;
      }
      i = l.next;
      const o = toks[i];
      if (op(o, ...COMP)) {
        const r = add(i + 1);
        if (!r) { if (is(toks[i + 1], 'ANY', 'SOME', 'ALL')) { out.push(l.s); continue; } fail('00936', o, `'${o.t}' 뒤에 값이 없습니다.`); }
        out.push(r.num && !l.num ? numeric(l.s) : l.s, o.t === '^=' ? '<>' : o.t, l.num && !r.num ? numeric(r.s) : r.s);
        i = r.next;
      } else {
        const n = is(o, 'NOT') ? i + 1 : i;   // 숫자와 비교하면 글자를 숫자로 바꿔 비교한다(오라클과 같음)
        const nums = is(toks[n], 'BETWEEN') ? toks[n + 1]?.k === 'num' : is(toks[n], 'IN') && toks[n + 1]?.k === 'grp' && toks[n + 1].kids.length > 0 && toks[n + 1].kids.every(x => x.k === 'num' || op(x, ','));
        out.push(nums && !l.num ? numeric(l.s) : l.s);
      }
    }
    return out.join(' ');

    function add(i) {
      let l = mul(i);
      while (l && op(toks[l.next], '+', '-', '||')) {
        const o = toks[l.next], r = mul(l.next + 1);
        if (!r) fail('00936', o, `'${o.t}' 뒤에 값이 없습니다.`);
        l = { s: `${{ '+': 'OADD', '-': 'OSUB', '||': 'OCAT' }[o.t]}(${l.s}, ${r.s})`, next: r.next };
      }
      return l;
    }
    function mul(i) {
      let l = prim(i);
      while (l && op(toks[l.next], '*', '/')) {
        const o = toks[l.next], r = prim(l.next + 1);
        if (!r) fail('00936', o, `'${o.t}' 뒤에 값이 없습니다.`);
        l = { s: o.t === '*' ? `(${l.s} * ${r.s})` : `ODIV(${l.s}, ${r.s})`, next: r.next };
      }
      return l;
    }
    function prim(i) {
      const t = toks[i], n = toks[i + 1];
      if (!t) return null;
      if (t.k === 'num') return { s: t.t, next: i + 1, num: true };
      if (t.k === 'str') return { s: lit(t.t), next: i + 1 };
      if (op(t, '-', '+')) { const r = prim(i + 1); return r && { s: t.t === '-' ? `(-${r.s})` : r.s, next: r.next, num: r.num }; }
      if (is(t, 'NULL')) return { s: 'NULL', next: i + 1 };
      if (is(t, 'PRIOR')) {
        if (!c.prior) fail('00933', t, 'PRIOR는 CONNECT BY 안에서만 씁니다.');
        if (!n || n.k !== 'id') fail('00936', t);
        findCol(n, c.scope);
        return { s: `[~H].${id(n.t)}`, next: i + 2 };
      }
      if (is(t, 'CASE')) {
        let d = 0, j = i;
        for (; j < toks.length; j++) { if (is(toks[j], 'CASE')) d++; if (is(toks[j], 'END') && --d === 0) break; }
        if (j >= toks.length) fail('00936', t, 'CASE에 END가 빠졌습니다.');
        const inner = toks.slice(i + 1, j);
        if (!inner.some(x => is(x, 'WHEN'))) fail('00936', t, 'CASE에 WHEN이 없습니다.');
        return { s: `CASE ${expr(inner, c)} END`, next: j + 1 };
      }
      if (is(t, 'LEFT', 'RIGHT') && n?.k === 'grp') fail('00904', t, `오라클에서는 ${OTHER_DB[t.t]}를 씁니다.`, `"${t.t}"`);
      if (t.k === 'grp') {
        if (sub(t)) return { s: `(WITH [~V](v) AS (${emitQuery(parseQuery(t.kids), c.scope, c.scope.ctes, c.scope.schema).sql}) SELECT ONE_(v) FROM [~V])`, next: i + 1 };
        if (!t.kids.length) fail('00936', t, '괄호 안이 비었습니다.');
        if (op(t.kids[0], '+') && t.kids.length === 1) cannot(t, '(+)는 WHERE에서 테이블.컬럼(+) = 값 모양일 때만 쓸 수 있습니다. LEFT JOIN으로 바꿔 보세요.');
        return { s: `(${expr(t.kids, c)})`, next: i + 1 };
      }
      if (t.k !== 'id') return null;
      if (!t.quoted && t.q == null) {
        if ((t.t === 'DATE' || t.t === 'TIMESTAMP') && n?.k === 'str') {
          const m = n.t.match(/^(\d{4}-\d\d-\d\d)(?: (\d\d:\d\d:\d\d))?(?:\.\d+)?$/);
          if (!m || (t.t === 'DATE' && m[2])) fail('01861', n, `${t.t === 'DATE' ? "DATE 'YYYY-MM-DD'" : "TIMESTAMP 'YYYY-MM-DD HH24:MI:SS'"} 모양이어야 합니다.`);
          return { s: `'${m[1]} ${m[2] || '00:00:00'}'`, next: i + 2 };
        }
        if (t.t === 'INTERVAL' && n?.k === 'str') {
          const u = toks[i + 2]?.t, day = { DAY: 1, HOUR: 1 / 24, MINUTE: 1 / 1440, SECOND: 1 / 86400 }[u], mon = { MONTH: 1, YEAR: 12 }[u];
          if (!(day || mon) || !/^-?\d+$/.test(n.t)) cannot(t, "INTERVAL '3' DAY 처럼 숫자와 단위 하나로만 쓸 수 있습니다.");
          return { s: day ? String(n.t * day) : `'~M${n.t * mon}'`, next: i + 3 };
        }
        if (['SYSDATE', 'SYSTIMESTAMP', 'CURRENT_DATE', 'CURRENT_TIMESTAMP'].includes(t.t)) return { s: 'SYSDATE_()', next: i + 1 };
        if (t.t === 'ROWNUM') return c.prior ? { s: '([~H].[LEVEL] + 1)', next: i + 1 } : { s: 'ROW_NUMBER() OVER ()', next: i + 1 };
        if (t.t === 'LEVEL' && c.scope.hier) return { s: c.prior ? '([~H].[LEVEL] + 1)' : '[LEVEL]', next: i + 1 };
        if (n?.k === 'grp') return call(t, n, i);
      }
      findCol(t, c.scope, c.extra);
      const q = t.q ?? (c.prior ? c.scope.srcs[0].name : null);
      return { s: (q != null ? id(q) + '.' : '') + id(t.t), next: i + 1 };
    }
    function call(t, g, i) {
      const f = t.t;
      let next = i + 2;
      if (f === 'EXTRACT') {
        const [u, w, ...rest] = g.kids;
        if (!is(w, 'FROM') || !rest.length) fail('00907', g, 'EXTRACT(YEAR FROM 날짜) 모양이어야 합니다.');
        if (!['YEAR', 'MONTH', 'DAY', 'HOUR', 'MINUTE', 'SECOND'].includes(u.t)) fail('30076', u);
        if (['HOUR', 'MINUTE', 'SECOND'].includes(u.t) && !/^(CAST\(.*TIMESTAMP\)|TO_TIMESTAMP\(|TIMESTAMP'|SYSTIMESTAMP)/.test(text(rest))) fail('30076', t, `TO_CHAR(날짜, 'HH24')로 뽑거나 CAST(날짜 AS TIMESTAMP)로 감싸세요.`);
        return { s: `EXTRACT_('${u.t}', ${expr(rest, c)})`, next };
      }
      if (f === 'CAST') {
        const k = g.kids.findIndex(x => is(x, 'AS'));
        if (k < 1) fail('00907', g, 'CAST(값 AS 자료형) 모양이어야 합니다.');
        const e = expr(g.kids.slice(0, k), c), ty = g.kids[k + 1]?.t || '', p = g.kids[k + 2]?.k === 'grp' ? g.kids[k + 2].kids.filter(x => x.k === 'num').map(x => x.t) : [];
        if (/^(NUMBER|INT|INTEGER|FLOAT|DECIMAL|NUMERIC)$/.test(ty)) return { s: p.length || /^INT/.test(ty) ? `ROUND(TO_NUMBER(${e}), ${p[1] || 0})` : `TO_NUMBER(${e})`, next };
        if (/^(VARCHAR2|VARCHAR|CHAR|NVARCHAR2)$/.test(ty)) return { s: `TO_CHAR(${e})`, next };
        if (/^(DATE|TIMESTAMP)$/.test(ty)) return { s: e, next };
        cannot(g, `CAST에서 쓸 수 없는 자료형입니다: ${ty}`);
      }
      const known = AGG.has(f) || WIN.has(f) || ARGC[f];
      if (f === 'GROUPING' && c.grouping) return { s: String(c.grouping(g.kids, t)), next };
      if (['GROUPING', 'GROUPING_ID'].includes(f)) cannot(t, `${f}은(는) ROLLUP·CUBE와 같이 GROUPING(컬럼) 모양으로만 쓸 수 있습니다.`);
      if (['SYS_CONNECT_BY_PATH', 'RATIO_TO_REPORT', 'WM_CONCAT', 'PERCENTILE_CONT', 'XMLAGG'].includes(f)) cannot(t, `이 사이트에서는 ${f}을(를) 쓸 수 없습니다.`);
      if (!known) fail('00904', t, OTHER_DB[f] ? `오라클에는 ${f} 함수가 없습니다. ${OTHER_DB[f]}를 쓰세요.` : '이런 이름의 함수가 없습니다.', `"${f}"`);
      let a = g.kids, distinct = '';
      if (is(a[0], 'DISTINCT', 'UNIQUE')) { distinct = 'DISTINCT '; a = a.slice(1); }
      const star = a.length === 1 && op(a[0], '*');
      if (star && f !== 'COUNT') fail('00936', a[0], '*는 COUNT(*)에서만 씁니다.');
      const args = star || !a.length ? [] : commas(a);
      if (args.some(x => !x.length)) fail('00936', g, `${f}의 괄호 안에 빈 자리가 있습니다.`);
      if (ARGC[f] && (args.length < ARGC[f][0] || args.length > ARGC[f][1])) fail('00909', t, `${f}에는 값이 ${ARGC[f][0]}${ARGC[f][1] > ARGC[f][0] ? '개 이상' : '개'} 필요합니다.`);
      if (AGG.has(f) && !star && (args.length < 1 || args.length > (f === 'LISTAGG' ? 2 : 1))) fail('00909', t);
      const over = is(toks[next], 'OVER') || (is(toks[next], 'WITHIN') && is(toks[next + 3], 'OVER'));
      if (AGG.has(f) && !over) {
        if (c.noAgg) fail('00934', t, c.noAgg);
        if (args.some(hasAgg)) cannot(t, '집계 함수 안에 집계 함수가 있습니다. 안쪽 집계를 서브쿼리로 먼저 구하세요.');
      }
      if (over && c.noWin) fail('30483', t, c.noWin);
      let s = star ? '*' : distinct + args.map(x => expr(x, c)).join(', ');
      if (f === 'LISTAGG') {
        if (distinct) cannot(t, '이 사이트에서는 LISTAGG(DISTINCT …)를 쓸 수 없습니다. 서브쿼리에서 먼저 DISTINCT 하세요.');
        if (args.length < 2) s += ", ''";
        if (is(toks[next], 'WITHIN')) {
          const w = toks[next + 2];
          if (!is(toks[next + 1], 'GROUP') || w?.k !== 'grp' || !is(w.kids[0], 'ORDER') || !is(w.kids[1], 'BY')) fail('00907', toks[next], 'WITHIN GROUP (ORDER BY …) 모양이어야 합니다.');
          s += ' ORDER BY ' + order(w.kids.slice(2), c);
          next += 3;
        }
        if (is(toks[next], 'OVER')) cannot(t, '이 사이트에서는 LISTAGG … OVER를 쓸 수 없습니다. GROUP BY로 구한 뒤 JOIN 하세요.');
        return { s: `GROUP_CONCAT(${s})`, next };
      }
      if (is(toks[next], 'KEEP')) cannot(toks[next], '이 사이트에서는 KEEP (DENSE_RANK …)을 쓸 수 없습니다. RANK() OVER로 바꿔 보세요.');
      if (WIN.has(f) && !over) fail('30483', t, `${f}에는 OVER (…)가 필요합니다.`);
      s = `${f === 'COUNT' || !AGG.has(f) ? f : { MEDIAN: 'MEDIAN_', STDDEV: 'STDDEV_', VARIANCE: 'VARIANCE_' }[f] || f}(${s})`;
      if (is(toks[next], 'OVER')) {
        const w = toks[next + 1];
        if (w?.k !== 'grp') fail('00907', toks[next], 'OVER 뒤에는 괄호가 와야 합니다.');
        if (distinct) cannot(t, '이 사이트에서는 DISTINCT와 OVER를 같이 쓸 수 없습니다.');
        s += ' OVER (' + over_(w.kids, c, f, w) + ')';
        next += 2;
      }
      return { s, next };
    }
  }
  function over_(k, c, f, tok) {
    let i = 0, s = '';
    if (is(k[0], 'PARTITION')) {
      if (!is(k[1], 'BY')) fail('00933', k[0], 'PARTITION 뒤에 BY가 빠졌습니다.');
      let j = 2; while (j < k.length && !is(k[j], 'ORDER', 'ROWS', 'RANGE')) j++;
      s += 'PARTITION BY ' + expr(k.slice(2, j), c); i = j;
    }
    if (is(k[i], 'ORDER')) {
      let j = i + 2; while (j < k.length && !is(k[j], 'ROWS', 'RANGE')) j++;
      s += ' ORDER BY ' + order(k.slice(i + 2, j), c); i = j;
    } else if (WIN.has(f)) fail('30483', tok, `${f}의 OVER 안에는 ORDER BY가 있어야 합니다.`);
    if (i < k.length) s += ' ' + k.slice(i).map(t => t.t).join(' ');
    return s;
  }
  /* 오라클 정렬: 오름차순은 NULL이 맨 뒤, 내림차순은 NULL이 맨 앞 */
  const sortItem = toks => {
    const a = [...toks];
    let nulls = '', dir = 'ASC';
    if (is(a[a.length - 2], 'NULLS')) { nulls = a[a.length - 1].t; a.length -= 2; }
    if (is(a[a.length - 1], 'ASC', 'DESC')) dir = a.pop().t;
    return { a, tail: `${dir} NULLS ${nulls || (dir === 'DESC' ? 'FIRST' : 'LAST')}` };
  };
  function order(toks, c, max) {
    return commas(toks).map(x => {
      const { a, tail } = sortItem(x);
      if (!a.length) fail('00936', x[0] || toks[0], '정렬할 컬럼이 비었습니다.');
      if (max && a.length === 1 && a[0].k === 'num' && (+a[0].t > max || +a[0].t < 1)) fail('00933', a[0], `ORDER BY ${a[0].t}: 조회한 컬럼은 ${max}개입니다.`);
      return expr(a, c) + ' ' + tail;
    }).join(', ');
  }

  // ---------------------------------------------------------------- FROM
  const JOINW = ['JOIN', 'LEFT', 'RIGHT', 'FULL', 'INNER', 'CROSS', 'NATURAL'];
  function parseFrom(toks, scope) {
    const srcs = [];
    let i = 0, how = '';
    for (; ;) {
      const t = toks[i++];
      if (!t) fail('00942', toks[i - 2], '테이블 이름이 빠졌습니다.');
      let s;
      if (t.k === 'grp') {
        if (!sub(t)) cannot(t, 'FROM의 괄호 안에는 SELECT만 쓸 수 있습니다.');
        const r = emitQuery(parseQuery(t.kids), scope.parent, scope.ctes, scope.schema);
        s = { name: null, cols: r.cols, sql: `(${r.sql})` };
      } else if (t.k === 'id') {
        const name = t.t, cte = scope.ctes[name], cols = cte || scope.schema[name];
        if (!cols) fail('00942', t, `쓸 수 있는 테이블: ${[...Object.keys(scope.schema).filter(x => x !== 'DUAL'), ...Object.keys(scope.ctes)].join(', ')}`, `"${name}"`);
        s = { name, cols, sql: id(name) };
      } else fail('00942', t, `테이블 이름이 와야 할 자리에 '${t.t}'이(가) 있습니다.`);
      if (is(toks[i], 'AS')) fail('00933', toks[i], '오라클에서는 테이블 별칭 앞에 AS를 쓰지 않습니다. FROM 테이블 별칭 처럼 적으세요.');
      if (is(toks[i], 'PIVOT', 'UNPIVOT')) cannot(toks[i], '이 사이트에서는 PIVOT을 쓸 수 없습니다. SUM(CASE WHEN … END)으로 바꿔 보세요.');
      if (toks[i]?.k === 'id') s.name = toks[i++].t;
      if (s.name != null && srcs.some(x => x.name === s.name)) fail('00918', t, `${s.name}이(가) FROM에 두 번 나왔습니다. 별칭을 다르게 붙이세요.`);
      s.how = how;
      s.tok = t;
      srcs.push(s);
      if (is(toks[i], 'ON', 'USING')) {
        const using = is(toks[i], 'USING'), st = toks[i++], from = i;
        if (!how || /CROSS|NATURAL/.test(how) || how === ',') fail('00933', st, `${st.t}은(는) JOIN 뒤에만 씁니다.`);
        while (i < toks.length && !is(toks[i], ...JOINW) && !op(toks[i], ',')) i++;
        s[using ? 'using' : 'on'] = toks.slice(from, i);
        if (i === from) fail('00936', st, `${st.t} 뒤가 비었습니다.`);
      } else if (how && how !== ',' && !/CROSS|NATURAL/.test(how)) fail('00933', toks[i] || t, 'JOIN에 ON 조건이 빠졌습니다.');
      if (i >= toks.length) return srcs;
      if (op(toks[i], ',')) { how = ','; i++; continue; }
      const from = i;
      while (is(toks[i], ...JOINW, 'OUTER')) i++;
      how = toks.slice(from, i).map(x => x.t).join(' ');
      if (!/JOIN$/.test(how)) fail('00933', toks[from], `'${toks[from].t}' 자리에는 JOIN, WHERE 등이 와야 합니다.`);
    }
  }
  const fromSql = (srcs, scope) => srcs.map(s => {
    const a = s.sql + (s.name != null ? ' ' + id(s.name) : '');
    const c = { scope, noAgg: 'ON에는 집계 함수를 쓸 수 없습니다.', noWin: 'ON에는 윈도우 함수를 쓸 수 없습니다.' };
    return (s.how === ',' ? ', ' : s.how ? ` ${s.how} ` : '') + a + (s.on ? ' ON ' + expr(s.on, c) : s.using ? ` USING (${s.using[0].kids.filter(t => t.k === 'id').map(t => id(t.t)).join(', ')})` : s.onSql ? ' ON ' + s.onSql : '');
  }).join('');

  /* 조건을 AND로 나눈다. BETWEEN a AND b 와 CASE 안은 나누지 않는다 */
  function ands(toks) {
    const r = [[]];
    let between = false, depth = 0;
    for (const t of toks) {
      if (is(t, 'CASE')) depth++;
      if (is(t, 'END')) depth--;
      if (is(t, 'BETWEEN')) between = true;
      else if (is(t, 'AND') && !depth) { if (between) between = false; else { r.push([]); continue; } }
      r[r.length - 1].push(t);
    }
    return r;
  }
  const joinAnds = list => list.flatMap((x, i) => i ? [{ k: 'kw', t: 'AND', line: x[0]?.line }, ...x] : x);
  const deep = (toks, f) => toks.some(t => f(t) || (t.k === 'grp' && !sub(t) && deep(t.kids, f)));
  const plus = t => t.k === 'grp' && t.kids.length === 1 && op(t.kids[0], '+');

  /* 옛 조인: A.X = B.X(+) -> B를 LEFT JOIN으로 옮긴다 */
  function oldJoin(b, srcs) {
    const list = ands(b.where), move = list.filter(x => deep(x, plus));
    if (!move.length) return;
    if (deep(b.where, t => is(t, 'OR')) && move.some(x => deep(x, t => is(t, 'OR')))) cannot(b.whereTok, '(+)와 OR를 같이 쓸 수 없습니다.');
    const strip = toks => toks.filter(t => !plus(t)).map(t => t.k === 'grp' && !sub(t) ? { ...t, kids: strip(t.kids) } : t);
    const seek = (toks, out = new Set()) => { toks.forEach((t, i) => { if (t.k === 'grp' && !plus(t) && !sub(t)) seek(t.kids, out); if (toks[i + 1] && plus(toks[i + 1]) && t.k === 'id') out.add(t.q ?? srcs.find(s => s.cols.includes(t.t))?.name); }); return out; };
    for (const x of move) {
      const who = [...seek(x)];
      const s = srcs.find(s => s.name === who[0]);
      if (who.length !== 1 || !s) cannot(x[0], '(+)를 붙인 테이블을 알 수 없습니다. LEFT JOIN으로 바꿔 보세요.');
      s.how = 'LEFT JOIN';
      s.on = s.on ? joinAnds([s.on, strip(x)]) : strip(x);
    }
    const base = srcs.filter(s => s.how !== 'LEFT JOIN' || !s.on);
    if (!base.length) cannot(b.whereTok, '모든 테이블에 (+)가 붙었습니다.');
    const outer = srcs.filter(s => !base.includes(s)), done = new Set(base.map(s => s.name));
    const sorted = [];
    while (outer.length) {   // 다른 (+) 테이블에 기대는 것은 뒤에 붙인다
      const i = outer.findIndex(s => { const need = new Set(); (function walk(k) { k.forEach(t => { if (t.k === 'grp') walk(t.kids); if (t.k === 'id' && t.q != null && t.q !== s.name) need.add(t.q); }); })(s.on); return [...need].every(q => done.has(q)); });
      const [s] = outer.splice(Math.max(0, i), 1);
      done.add(s.name); sorted.push(s);
    }
    base[0].how = '';
    srcs.splice(0, srcs.length, ...base, ...sorted);
    const rest = list.filter(x => !move.includes(x));
    b.where = rest.length ? joinAnds(rest) : null;
  }

  // ---------------------------------------------------------------- 집계 검사
  function hasAgg(toks) {
    return toks.some((t, i) => (t.k === 'id' && !t.quoted && AGG.has(t.t) && toks[i + 1]?.k === 'grp' && !is(toks[i + 2], 'OVER')) || (t.k === 'grp' && !sub(t) && hasAgg(t.kids)));
  }
  const same = (a, b) => a.k === b.k && (a.k === 'grp' ? a.kids.length === b.kids.length && a.kids.every((x, i) => same(x, b.kids[i])) : a.t === b.t && (a.q == null || b.q == null || a.q === b.q));
  const matchAt = (toks, i, g) => g.length > 0 && i + g.length <= toks.length && g.every((x, j) => same(toks[i + j], x));
  const PSEUDO = new Set(['SYSDATE', 'SYSTIMESTAMP', 'ROWNUM', 'LEVEL', 'CURRENT_DATE', 'DATE', 'TIMESTAMP', 'INTERVAL', 'YEAR', 'MONTH', 'DAY', 'HOUR', 'MINUTE', 'SECOND', 'NUMBER', 'VARCHAR2', 'CHAR', 'INTEGER', 'ROW', 'CURRENT']);
  /* 집계 함수 밖에 나온, GROUP BY에 없는 컬럼을 찾는다 */
  function loose(toks, groups, cols) {
    for (let i = 0; i < toks.length; i++) {
      const g = groups.find(g => matchAt(toks, i, g));
      if (g) { i += g.length - 1; continue; }
      const t = toks[i];
      if (t.k === 'id' && toks[i + 1]?.k === 'grp' && !t.quoted && t.q == null) {
        if ((AGG.has(t.t) && !is(toks[i + 2], 'OVER')) || t.t === 'GROUPING') { i++; if (is(toks[i + 1], 'WITHIN')) i += 3; continue; }
        const r = loose(toks[++i].kids, groups, cols);
        if (r) return r;
      } else if (t.k === 'grp') { if (!sub(t)) { const r = loose(t.kids, groups, cols); if (r) return r; } }
      else if (t.k === 'star' || (t.k === 'id' && !(t.q == null && PSEUDO.has(t.t) && !cols.includes(t.t)))) return t;
    }
    return null;
  }
  const show = t => (t.q ? t.q + '.' : '') + t.t;

  // ---------------------------------------------------------------- SELECT 목록
  function parseItems(b, scope) {
    if (!b.items.length) fail('00936', b.tok, 'SELECT 뒤에 조회할 컬럼이 없습니다.');
    const list = commas(b.items);
    return list.map((k, n) => {
      if (!k.length) fail('00936', b.items[b.items.length - 1], n === list.length - 1 ? 'FROM 바로 앞에 쉼표가 있습니다.' : '쉼표가 하나 더 있습니다.');
      if (k.length === 1 && op(k[0], '*')) {
        if (list.length > 1) fail('00923', k[0], '*와 다른 컬럼을 같이 쓰려면 별칭.* 처럼 테이블 별칭을 붙이세요.');
        return { star: true, toks: k, cols: allCols(scope) };
      }
      if (k.length === 1 && k[0].k === 'star') {
        const s = scope.srcs.find(s => s.name === k[0].q);
        if (!s) fail('00904', k[0], `${k[0].q}라는 테이블 별칭이 FROM에 없습니다.`, `"${k[0].q}"`);
        return { star: true, q: k[0].q, toks: k, cols: s.cols };
      }
      let toks = k, name = null;
      const last = k[k.length - 1], prev = k[k.length - 2];
      const typed = t => t && ['DATE', 'TIMESTAMP', 'INTERVAL'].includes(t.t);
      if (last.k === 'str' && !typed(prev) && (is(prev, 'AS') || (prev && (prev.k === 'id' || prev.k === 'grp')))) fail('00923', last, `별칭은 작은따옴표가 아니라 큰따옴표로 감쌉니다: "${last.t}"`);
      if (is(prev, 'AS')) {
        if (last.k !== 'id' && last.k !== 'kw') fail('00923', last, 'AS 뒤에는 별칭이 와야 합니다.');
        if (last.k === 'kw' || (!last.quoted && RESERVED.has(last.t))) fail('00923', last, `${last.t}은(는) 예약어라 별칭으로 못 씁니다. "${last.t}"처럼 큰따옴표로 감싸세요.`);
        name = last.t; toks = k.slice(0, -2);
      } else if (last.k === 'id' && prev && (prev.k === 'id' || prev.k === 'grp' || prev.k === 'num' || prev.k === 'str' || is(prev, 'END', 'NULL')) && !typed(prev) && !(prev.k === 'str' && k[k.length - 3]?.t === 'INTERVAL')) {
        if (!last.quoted && RESERVED.has(last.t)) fail('00923', last, `${last.t}은(는) 예약어라 별칭으로 못 씁니다.`);
        name = last.t; toks = k.slice(0, -1);
      }
      if (!toks.length) fail('00936', k[0]);
      const odd = toks.findIndex((t, i) => i && t.k === 'id' && (toks[i - 1].k === 'id' || toks[i - 1].k === 'grp') && !['DATE', 'TIMESTAMP', 'INTERVAL'].includes(toks[i - 1].t) && !(toks[i - 1].k === 'grp' && toks[i - 2]?.t === 'WITHIN'));
      if (odd > 0) fail('00923', toks[odd], `'${show(toks[odd])}' 앞에 쉼표가 빠졌을 수 있습니다.`);
      return { toks, alias: name, name: name ?? (toks.length === 1 && toks[0].k === 'id' ? toks[0].t : text(toks).trim().slice(0, 40)), cols: null };
    });
  }

  // ---------------------------------------------------------------- 문장 하나
  function emitQuery(q, parent, ctes, schema) {
    ctes = { ...ctes };
    const withs = q.withs.map(w => {
      const rec = { ...ctes };
      // 재귀 WITH: 자기 이름을 먼저 알려 준다
      if (w.cols) rec[w.name] = w.cols;
      const r = emitQuery(w.q, parent, rec, schema);
      if (w.cols && w.cols.length !== r.cols.length) fail('01789', w.tok, `${w.name}의 컬럼 이름은 ${w.cols.length}개인데 SELECT는 ${r.cols.length}개입니다.`);
      ctes[w.name] = w.cols || r.cols;
      return `${id(w.name)}(${ctes[w.name].map(id).join(', ')}) AS (${r.sql})`;
    });
    const single = q.parts.length === 1;
    const outs = q.parts.map(p => p.parts ? (r => ({ ...r, sql: `SELECT * FROM (${r.sql})` }))(emitQuery(p, parent, ctes, schema)) : emitBlock(p, parent, ctes, schema, single ? q : null));
    outs.forEach((o, i) => { if (o.cols.length !== outs[0].cols.length) fail('01789', q.parts[i].tok, `위는 ${outs[0].cols.length}개, 여기는 ${o.cols.length}개입니다.`); });
    let sql = outs.map((o, i) => (i ? ` ${q.ops[i - 1]} ` : '') + o.sql).join('');
    if (q.order && !outs[0].ordered) {
      if (single && q.parts[0].parts) sql += ' ORDER BY ' + order(q.order, { scope: { srcs: [{ name: null, cols: outs[0].cols }], using: new Set(), ctes, schema, parent }, extra: new Set(outs[0].cols) }, outs[0].cols.length);
      else {
        // 합친 결과의 정렬은 첫 SELECT의 컬럼 이름·번호로만 한다
        const names = new Set(outs[0].cols);
        sql = `SELECT * FROM (${sql}) ORDER BY ` + order(q.order.map(t => t.k === 'id' ? { ...t, q: undefined } : t), { scope: { srcs: [{ name: null, cols: outs[0].cols }], using: new Set(), ctes, schema, parent }, extra: names }, outs[0].cols.length);
      }
    }
    if (q.fetch) sql = (outs.length > 1 && !q.order ? `SELECT * FROM (${sql})` : sql) + q.fetch;
    return { sql: (withs.length ? 'WITH RECURSIVE ' + withs.join(', ') + ' ' : '') + sql, cols: outs[0].cols };
  }

  function emitBlock(b, parent, ctes, schema, q) {
    const scope = { srcs: [], using: new Set(), parent, ctes, schema, hier: !!b.connect };
    const srcs = scope.srcs = parseFrom(b.from, scope);
    srcs.forEach((s, i) => { if (s.using) s.using[0].kids.forEach(t => t.k === 'id' && scope.using.add(t.t)); if (/NATURAL/.test(s.how)) s.cols.forEach(c => srcs.slice(0, i).some(x => x.cols.includes(c)) && scope.using.add(c)); });
    if (b.where) oldJoin(b, srcs);
    const items = parseItems(b, scope);
    scope.aliases = new Set(items.filter(x => x.alias).map(x => x.alias));
    const cols = items.flatMap(x => x.cols || [x.name]);
    if (b.connect) hier(b, scope, q);

    // ROWNUM <= n : 정렬·집계보다 먼저 자른다
    let limit = null;
    if (b.where && deep(b.where, t => t.k === 'id' && t.t === 'ROWNUM' && t.q == null)) {
      const list = ands(b.where), rest = [];
      for (const x of list) {
        if (!deep(x, t => t.k === 'id' && t.t === 'ROWNUM')) { rest.push(x); continue; }
        const m = text(x).replace(/\s/g, '').match(/^\(?(?:ROWNUM(<=|<|=|>=|>)(\d+)|(\d+)(<=|<|=|>=|>)ROWNUM|ROWNUMBETWEEN(\d+)AND(\d+))\)?$/);
        if (!m) cannot(x[0], 'ROWNUM은 ROWNUM <= 숫자 모양일 때만 쓸 수 있습니다. 다른 조건은 서브쿼리에서 RN 같은 별칭을 붙인 뒤 바깥에서 거세요.');
        const o = m[1] || { '<=': '>=', '<': '>', '=': '=', '>=': '<=', '>': '<' }[m[4]], n = +(m[2] || m[3]);
        const max = m[5] ? (+m[5] <= 1 ? +m[6] : 0) : o === '<=' ? n : o === '<' ? n - 1 : o === '=' ? (n === 1 ? 1 : 0) : o === '>=' ? (n <= 1 ? Infinity : 0) : n < 1 ? Infinity : 0;   // ROWNUM = 2, ROWNUM > 1 은 언제나 0행
        limit = Math.min(limit ?? Infinity, Math.max(0, max));
      }
      b.where = rest.length ? joinAnds(rest) : null;
    }
    if (limit === Infinity) limit = null;
    const groupBy = !!b.group, agg = groupBy || items.some(x => hasAgg(x.toks)) || (b.having && true);
    const c = { scope };
    const where = b.where ? ' WHERE ' + expr(b.where, { ...c, noAgg: 'WHERE는 묶기 전에 실행됩니다. 집계한 값의 조건은 HAVING에 적으세요.', noWin: 'WHERE에서는 순위를 모릅니다. 서브쿼리에서 순위를 구한 뒤 바깥 WHERE에서 거세요.' }) : '';
    let from = fromSql(srcs, scope);
    let tail = '';
    let whereSql = where;
    if (limit != null) {
      if (srcs.length === 1) { const s = srcs[0]; from = `(SELECT * FROM ${from}${where} LIMIT ${limit} OFFSET 0)` + (s.name != null ? ' ' + id(s.name) : ''); whereSql = ''; }
      else if (!agg && !(q && q.order) && !b.distinct) tail = ` LIMIT ${limit} OFFSET 0`;   // OFFSET이 없으면 SQLite가 바깥 정렬과 합쳐 버려 자르는 순서가 바뀐다
      else cannot(b.whereTok, 'ROWNUM은 정렬·집계보다 먼저 적용돼서 원하는 결과가 안 나옵니다. JOIN과 ORDER BY를 서브쿼리로 감싸고, 바깥에서 ROWNUM을 거세요.');
    }

    // GROUP BY
    let groups = [], sets = null;
    if (b.group) {
      const g = commas(b.group);
      sets = [[]];
      let roll = false;
      for (const x of g) {
        if (!x.length) fail('00936', b.groupTok, 'GROUP BY의 쉼표를 확인하세요.');
        const f = x[0], arg = x[1];
        if (f.k === 'id' && ['ROLLUP', 'CUBE'].includes(f.t) && arg?.k === 'grp') {
          roll = true;
          const parts = commas(arg.kids).map(p => p.length === 1 && p[0].k === 'grp' ? commas(p[0].kids) : [p]);
          const mine = f.t === 'ROLLUP' ? Array.from({ length: parts.length + 1 }, (_, i) => parts.slice(0, parts.length - i).flat()) : Array.from({ length: 1 << parts.length }, (_, m) => parts.filter((_, i) => !(m >> i & 1)).flat());
          groups.push(...parts.flat());
          sets = sets.flatMap(s => mine.map(m => [...s, ...m]));
        } else if (f.k === 'id' && f.t === 'GROUPING' && arg?.t === 'SETS') {
          roll = true;
          const mine = commas(x[2].kids).map(p => p.length === 1 && p[0].k === 'grp' ? (p[0].kids.length ? commas(p[0].kids) : []) : [p]);
          mine.flat().forEach(p => { if (!groups.some(g => matchAt(p, 0, g) && g.length === p.length)) groups.push(p); });
          sets = sets.flatMap(s => mine.map(m => [...s, ...m]));
        } else { groups.push(x); sets = sets.map(s => [...s, x]); }
      }
      const num = groups.find(g => g.length === 1 && g[0].k === 'num');
      if (num) fail('00979', num[0], '오라클 GROUP BY에는 1, 2 같은 번호를 쓸 수 없습니다. 컬럼이나 식을 적으세요.');
      if (!roll) sets = null;
    }
    const noAlias = { ...c, noAgg: 'GROUP BY에는 집계 함수를 쓸 수 없습니다.', noWin: 'GROUP BY에는 윈도우 함수를 쓸 수 없습니다.' };
    const groupSql = groups.map(g => expr(g, noAlias)).join(', ');   // 없는 컬럼·별칭은 여기서 먼저 걸린다
    if (agg) {
      const all = allCols(scope);
      for (const x of items) {
        const t = x.star ? x.toks[0] : loose(x.toks, groups, all);
        if (t) fail(groupBy ? '00979' : '00937', t, groupBy ? `${t.k === 'op' ? '*' : show(t)}을(를) GROUP BY에 넣거나 MAX() 같은 집계 함수로 감싸세요.` : `${show(t)}별로 보려면 GROUP BY ${show(t)}을(를) 추가하세요.`);
      }
      if (b.having) { const t = loose(b.having, groups, all); if (t) { if (scope.aliases.has(t.t) && t.q == null) findCol(t, scope); fail('00979', t, `HAVING에 쓴 ${show(t)}이(가) GROUP BY에 없습니다. 묶기 전 조건이면 WHERE에 적으세요.`); } }
      if (q && q.order && !b.connect) for (const x of commas(q.order)) { const t = loose(x.filter(t => !(t.k === 'id' && t.q == null && scope.aliases.has(t.t))), groups, all); if (t && !items.some(i => i.name === t.t && t.q == null)) fail('00979', t, `ORDER BY에 쓴 ${show(t)}이(가) GROUP BY에 없습니다.`); }
    }
    const winHaving = { ...c, noWin: 'HAVING에는 윈도우 함수를 쓸 수 없습니다. 서브쿼리로 감싸세요.' };
    const dist = b.distinct ? 'DISTINCT ' : '';
    const ordC = { ...c, extra: new Set([...scope.aliases]) };

    if (sets) {   // ROLLUP·CUBE: 묶음마다 SELECT를 만들어 이어 붙인다
      const win = items.map(x => x.toks).find(k => deep(k, t => is(t, 'OVER')));
      if (win) cannot(win[0], '이 사이트에서는 ROLLUP과 OVER를 같이 쓸 수 없습니다. ROLLUP 결과를 서브쿼리로 감싸세요.');
      const ord = q && q.order ? commas(q.order).map(sortItem) : [];
      const pos = o => o.a.length !== 1 ? -1 : o.a[0].k === 'num' ? +o.a[0].t - 1 : o.a[0].k === 'id' && o.a[0].q == null ? items.findIndex(x => x.alias === o.a[0].t) : -1;
      const branches = sets.map(set => {
        const has = g => set.some(s => s.length === g.length && matchAt(s, 0, g));
        const gone = groups.filter(g => !has(g));
        const blank = toks => {   // 합계 줄에서는 빠진 컬럼이 NULL이다
          const r = [];
          for (let i = 0; i < toks.length; i++) {
            const g = gone.find(g => matchAt(toks, i, g)), t = toks[i];
            if (g) { r.push({ k: 'kw', t: 'NULL', line: t.line }); i += g.length - 1; }
            else if (t.k === 'id' && (AGG.has(t.t) || t.t === 'GROUPING') && toks[i + 1]?.k === 'grp') { r.push(t, toks[++i]); }
            else if (t.k === 'grp' && !sub(t)) r.push({ ...t, kids: blank(t.kids) });
            else r.push(t);
          }
          return r;
        };
        const cc = { ...c, grouping: (k, t) => { const g = groups.find(g => g.length === k.length && matchAt(k, 0, g)); if (!g) fail('00979', t, 'GROUPING에는 GROUP BY에 쓴 컬럼을 넣습니다.'); return has(g) ? 0 : 1; } };
        return `SELECT ${[...items.map((x, i) => `${expr(blank(x.toks), cc)} AS [~C${i}]`), ...ord.map((o, i) => pos(o) < 0 ? `${expr(blank(o.a), cc)} AS [~O${i}]` : null).filter(Boolean)].join(', ')} FROM ${from}${whereSql} GROUP BY ${set.length ? set.map(g => expr(g, noAlias)).join(', ') : 'NULL'}${b.having ? ' HAVING ' + expr(blank(b.having), { ...cc, noWin: winHaving.noWin }) : ''}`;
      });
      return { sql: `SELECT ${dist}${items.map((x, i) => `[~C${i}] AS ${id(x.name)}`).join(', ')} FROM (${branches.join(' UNION ALL ')})` + (ord.length ? ' ORDER BY ' + ord.map((o, i) => `[~${pos(o) < 0 ? 'O' + i : 'C' + pos(o)}] ${o.tail}`).join(', ') : ''), cols, ordered: true };
    }

    const sel = items.map(x => x.star ? (x.q != null ? id(x.q) + '.*' : '*') : `${expr(x.toks, c)} AS ${id(x.name)}`).join(', ');
    let sql = `SELECT ${dist}${b.connect && items.some(x => x.star) ? srcs[0].cols.map(id).join(', ') + items.filter(x => !x.star).map(x => `, ${expr(x.toks, c)} AS ${id(x.name)}`).join('') : sel} FROM ${from}${whereSql}`;
    if (b.group) sql += ' GROUP BY ' + groupSql;
    if (b.having) sql += (b.group ? '' : ' GROUP BY NULL') + ' HAVING ' + expr(b.having, winHaving);
    let ordered = false;
    if (q && q.order && !(b.connect && q.siblings)) { sql += ' ORDER BY ' + order(q.order, ordC, cols.length); ordered = true; }
    else if (q && q.order) ordered = true;
    return { sql: sql + tail, cols, ordered };
  }

  /* START WITH … CONNECT BY : 재귀로 바꾼다. 위에서 아래로, 형제끼리는 ORDER SIBLINGS BY 순서 */
  function hier(b, scope, q) {
    const s = scope.srcs[0];
    if (scope.srcs.length > 1) cannot(b.connectTok, 'CONNECT BY는 테이블 하나에서만 쓸 수 있습니다. JOIN은 서브쿼리로 먼저 하거나 바깥에서 하세요.');
    const cond = b.connect.filter(t => !is(t, 'NOCYCLE'));
    if (s.name == null) s.name = '~T';
    const a = id(s.name), src = `${s.sql} ${a}`, c = { scope, noAgg: 'CONNECT BY에는 집계 함수를 쓸 수 없습니다.' };
    const start = b.start ? ' WHERE ' + expr(b.start, { ...c, scope: { ...scope, hier: false } }) : '';
    let sib = '';
    if (q && q.siblings) sib = commas(q.order).map(x => {
      const { a, tail } = sortItem(x), n = s.cols.indexOf(a[0].t);
      if (a.length > 1 || n < 0) cannot(x[0], 'ORDER SIBLINGS BY에는 테이블의 컬럼 이름만 쓸 수 있습니다.');
      return `, ${n + 1} ${tail}`;
    }).join('');
    s.sql = `(WITH RECURSIVE [~H] AS (SELECT ${a}.*, 1 AS [LEVEL] FROM ${src}${start} UNION ALL SELECT ${a}.*, [~H].[LEVEL] + 1 FROM ${src} JOIN [~H] ON ${expr(cond, { ...c, prior: true })} ORDER BY ${s.cols.length + 1} DESC${sib}) SELECT * FROM [~H])`;
  }

  // ================================================================ 오라클 함수
  const P = n => String(n).padStart(2, '0');
  const DATE = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/;
  const isDate = v => typeof v === 'string' && DATE.test(v);
  const toMs = v => { const m = DATE.exec(v); return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]); };
  const fromMs = n => new Date(Math.round(n / 1000) * 1000).toISOString().slice(0, 19).replace('T', ' ');
  const raise = (code, more) => { throw new Error(`ORA-${code}|${more || ''}`); };
  const num = v => {
    if (v == null || typeof v === 'number') return v;
    if (isDate(v)) raise('00932', '날짜는 숫자로 쓸 수 없습니다. TO_CHAR로 뽑아 쓰세요.');
    const s = String(v).trim();
    if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) raise('01722', `값: '${v}'`);
    return Number(s);
  };
  const clean = n => typeof n === 'number' && !Number.isInteger(n) ? Number(n.toPrecision(15)) : n;
  const str = v => v == null ? '' : typeof v === 'number' ? String(clean(v)).replace(/^(-?)0\./, '$1.') : String(v);
  const nz = s => s === '' ? null : s;
  const date = v => {
    if (v == null) return null;
    if (isDate(v)) return v;
    if (typeof v === 'string') return toDate(v);
    raise('00932', '날짜가 필요한 자리입니다.');
  };
  const addMonths = (d, n) => {
    const m = DATE.exec(d), y = +m[1], mo = +m[2] - 1 + Math.trunc(n), last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), mine = new Date(Date.UTC(y, +m[2], 0)).getUTCDate();
    return fromMs(Date.UTC(y, mo, +m[3] === mine ? last : Math.min(+m[3], last), +m[4], +m[5], +m[6]));   // 말일은 말일로
  };
  const round = (n, d) => { if (!isFinite(n)) return n; const s = Math.sign(n), a = Math.abs(n); return clean(s * Number(Math.round(Number(clean(a) + 'e' + d)) + 'e' + -d)) || 0; };
  const cut = (n, d) => { const f = 10 ** Math.abs(d); return clean(d >= 0 ? Math.trunc(clean(n * f)) / f : Math.trunc(clean(n / f)) * f) || 0; };
  const WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  const isoWeek = ms => { const d = new Date(ms), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + (4 - (d.getUTCDay() || 7)) * 864e5; return [new Date(t).getUTCFullYear(), Math.ceil(((t - Date.UTC(new Date(t).getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)]; };
  const FMT = /"([^"]*)"|YYYY|RRRR|YY|RR|MONTH|MON|MM|MI|DDD|DD|DAY|DY|D|HH24|HH12|HH|SS|AM|PM|IW|IYYY|WW|W|Q|FF\d?|[^A-Za-z"]/gy;
  function dateChar(v, f) {
    const m = DATE.exec(v), ms = toMs(v), d = new Date(ms);
    let fm = /^FM/i.test(f), out = '';
    f = f.replace(/^FM/i, '');
    const u = f.replace(/"[^"]*"|[a-z]+/g, x => x[0] === '"' ? x : x.toUpperCase());
    const yday = Math.floor((Date.UTC(+m[1], m[2] - 1, +m[3]) - Date.UTC(+m[1], 0, 1)) / 864e5) + 1, z = s => fm ? String(+s) : s;
    FMT.lastIndex = 0;
    while (FMT.lastIndex < u.length) {
      const at = FMT.lastIndex, x = FMT.exec(u);
      if (!x) raise('01821', `형식: '${f.slice(at)}'`);
      const k = x[0];
      out += x[1] != null ? x[1] : ({
        YYYY: () => m[1], RRRR: () => m[1], YY: () => m[1].slice(2), RR: () => m[1].slice(2), MM: () => z(m[2]), MON: () => +m[2] + '월', MONTH: () => +m[2] + '월', DD: () => z(m[3]), DDD: () => String(yday).padStart(3, '0'), D: () => d.getUTCDay() + 1,
        DAY: () => WEEK[d.getUTCDay()], DY: () => WEEK[d.getUTCDay()][0], HH24: () => z(m[4]), HH12: () => z(P(m[4] % 12 || 12)), HH: () => z(P(m[4] % 12 || 12)), MI: () => m[5], SS: () => m[6],
        AM: () => m[4] < 12 ? '오전' : '오후', PM: () => m[4] < 12 ? '오전' : '오후', Q: () => Math.ceil(m[2] / 3), IW: () => P(isoWeek(ms)[1]), IYYY: () => isoWeek(ms)[0], WW: () => P(Math.ceil(yday / 7)), W: () => Math.ceil(m[3] / 7)
      }[k] || (() => /^FF/.test(k) ? '000000' : k))();
    }
    return out;
  }
  function numChar(n, f) {
    const fm = /^FM/i.test(f);
    f = f.replace(/^FM/i, '').toUpperCase();
    const cur = /^[L$]/.test(f) ? (f[0] === 'L' ? '₩' : '$') : '';
    f = f.replace(/^[L$]/, '');
    if (!/^[09,.GD]+$/.test(f)) raise('00932', `숫자 형식이 아닙니다: '${f}'. 날짜가 아니라 글자에 TO_CHAR를 썼는지 보세요.`);
    const [ip, dp = ''] = f.replace(/G/g, ',').replace('D', '.').split('.');
    const s = Math.abs(round(n, dp.length)).toFixed(dp.length), [a, b = ''] = s.split('.');
    const slots = ip.replace(/,/g, '').length, body = a === '0' && slots && !ip.includes('0') && dp ? '' : a;
    if (body.length > slots) return '#'.repeat(f.length + 1);
    let out = '', k = body.length - 1, pad = false;
    for (let i = ip.length - 1; i >= 0; i--) {
      if (ip[i] === ',') { out = (k >= 0 || ip.slice(0, i).includes('0') ? ',' : ' ') + out; continue; }
      if (k >= 0) out = body[k--] + out;
      else { pad = ip.slice(0, i + 1).includes('0'); out = (pad ? '0' : ' ') + out; }
    }
    if (dp) out += '.' + (fm ? b.replace(/0+$/, x => dp.slice(b.length - x.length).includes('0') ? x : '') : b);
    const lead = out.match(/^ */)[0];
    out = lead + (n < 0 ? '-' : fm ? '' : ' ') + cur + out.slice(lead.length);
    return fm ? out.replace(/\s/g, '') : out;
  }
  function toDate(s, f) {
    s = String(s).trim();
    if (!f) {
      const m = s.match(/^(\d{4})[-/.]?(\d\d)[-/.]?(\d\d)(?:[ T](\d\d):?(\d\d)(?::?(\d\d))?)?$/);
      if (!m) raise('01861', `값: '${s}'. TO_DATE(글자, 'YYYY-MM-DD')처럼 형식을 적으세요.`);
      return make(m[1], m[2], m[3], m[4], m[5], m[6], s);
    }
    const p = {}, u = f.toUpperCase();
    let i = 0, pm = null;
    const re = /YYYY|RRRR|YY|RR|MM|MI|DD|HH24|HH12|HH|SS|AM|PM|FF\d?|"[^"]*"|[^A-Z]/gy;
    while (re.lastIndex < u.length) {
      const x = re.exec(u);
      if (!x) raise('01821', `형식: '${f}'`);
      const k = x[0];
      if (i >= s.length) { if (/^[A-Z]/.test(k)) raise('01840', `값: '${s}', 형식: '${f}'`); continue; }
      if (/^[^A-Z]/.test(k)) { if (/[\d]/.test(s[i])) { if (k !== ' ') continue; raise('01861', `값: '${s}', 형식: '${f}'`); } i += k[0] === '"' ? k.length - 2 : 1; continue; }
      if (k === 'AM' || k === 'PM') { const a = s.slice(i, i + 2).toUpperCase(); pm = a === 'PM' || a === '오후'; i += 2; continue; }
      const m = s.slice(i).match(new RegExp(`^\\d{1,${/^(YYYY|RRRR)$/.test(k) ? 4 : /^FF/.test(k) ? 9 : 2}}`));
      if (!m) raise('01861', `값: '${s}', 형식: '${f}'`);
      p[k] = m[0]; i += m[0].length;
    }
    if (i < s.length) raise('01861', `값 '${s}'이(가) 형식 '${f}'보다 깁니다.`);
    const now = new Date(), yy = p.YY ?? p.RR;
    let h = p.HH24 ?? p.HH ?? p.HH12;
    if (pm != null && h != null) h = (h % 12) + (pm ? 12 : 0);
    return make(p.YYYY ?? p.RRRR ?? (yy != null ? 2000 + +yy : now.getFullYear()), p.MM ?? now.getMonth() + 1, p.DD ?? 1, h, p.MI, p.SS, s);
  }
  function make(y, m, d, h = 0, mi = 0, s = 0, raw) {
    if (m < 1 || m > 12) raise('01843', `값: '${raw}'`);
    if (d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) raise('01847', `값: '${raw}'`);
    if (h > 23 || mi > 59 || s > 59) raise('01861', `값: '${raw}'`);
    return `${String(y).padStart(4, '0')}-${P(+m)}-${P(+d)} ${P(+h)}:${P(+mi)}:${P(+s)}`;
  }
  function floorDate(v, f = 'DD') {
    const m = DATE.exec(v), y = +m[1], mo = m[2] - 1, d = +m[3], w = new Date(Date.UTC(y, mo, d)).getUTCDay(), day = (y, mo, d) => fromMs(Date.UTC(y, mo, d));
    switch (f.toUpperCase()) {
      case 'DD': case 'DDD': case 'J': return day(y, mo, d);
      case 'MM': case 'MON': case 'MONTH': return day(y, mo, 1);
      case 'YYYY': case 'YEAR': case 'YY': case 'Y': return day(y, 0, 1);
      case 'Q': return day(y, mo - mo % 3, 1);
      case 'D': case 'DAY': case 'DY': return day(y, mo, d - w);
      case 'IW': return day(y, mo, d - (w || 7) + 1);
      case 'HH': case 'HH24': case 'HH12': return v.slice(0, 13) + ':00:00';
      case 'MI': return v.slice(0, 16) + ':00';
      default: raise('01821', `TRUNC 형식: '${f}'`);
    }
  }
  const cmp = (a, b) => typeof a === 'number' || typeof b === 'number' ? num(a) - num(b) : a < b ? -1 : a > b ? 1 : 0;
  const reg = (p, f = '') => { try { return new RegExp(String(p).replace(/\[\[:(\w+):\]\]/g, (_, k) => `[${CLS[k] || ''}]`).replace(/\[:(\w+):\]/g, (_, k) => CLS[k] || ''), 'g' + (/i/.test(f || '') ? 'i' : '') + 'u'); } catch { raise('00932', `정규식을 읽을 수 없습니다: ${p}`); } };
  const CLS = { digit: '0-9', alpha: 'A-Za-z\u3131-\uD79D', alnum: '0-9A-Za-z\u3131-\uD79D', space: '\\s', upper: 'A-Z', lower: 'a-z', punct: '!-\\/:-@\\[-`{-~' };
  const all = f => (...a) => a.some(x => x == null) ? null : f(...a);   // 하나라도 NULL이면 NULL
  const bytes = s => new TextEncoder().encode(s).length;
  const FN = {
    ONUM: num,
    OADD: all((a, b) => {
      if (isDate(b) && !isDate(a)) [a, b] = [b, a];
      if (!isDate(a)) return clean(num(a) + num(b));
      if (isDate(b)) raise('00932', '날짜끼리는 더할 수 없습니다.');
      return /^~M/.test(b) ? addMonths(a, +b.slice(2)) : fromMs(toMs(a) + num(b) * 864e5);
    }),
    OSUB: all((a, b) => {
      if (isDate(a)) return isDate(b) ? clean((toMs(a) - toMs(b)) / 864e5) : /^~M/.test(b) ? addMonths(a, -b.slice(2)) : fromMs(toMs(a) - num(b) * 864e5);
      return clean(num(a) - num(b));
    }),
    ODIV: all((a, b) => num(b) === 0 ? raise('01476') : clean(num(a) / num(b))),
    OCAT: (a, b) => nz(str(a) + str(b)),
    CONCAT: (a, b) => nz(str(a) + str(b)),
    SYSDATE_: () => { const d = new Date(); return `${d.getFullYear()}-${P(d.getMonth() + 1)}-${P(d.getDate())} ${P(d.getHours())}:${P(d.getMinutes())}:${P(d.getSeconds())}`; },
    EXTRACT_: all((u, v) => +DATE.exec(date(v))[['YEAR', 'MONTH', 'DAY', 'HOUR', 'MINUTE', 'SECOND'].indexOf(u) + 1]),
    NVL: (a, b) => a ?? b, NVL2: (a, b, c) => a != null ? b : c,
    DECODE: (v, ...a) => { let i = 0; for (; i + 1 < a.length; i += 2) if (v == null ? a[i] == null : a[i] != null && cmp(v, a[i]) === 0) return a[i + 1]; return i < a.length ? a[i] : null; },
    GREATEST: all((...a) => a.reduce((x, y) => cmp(y, x) > 0 ? y : x)), LEAST: all((...a) => a.reduce((x, y) => cmp(y, x) < 0 ? y : x)),
    SUBSTR: all((s, p, n = Infinity) => { const c = [...str(s)]; p = Math.trunc(num(p)); n = Math.trunc(num(n)) || (n === Infinity ? n : 0); if (n < 1) return null; const i = p > 0 ? p - 1 : p < 0 ? c.length + p : 0; return i < 0 ? null : nz(c.slice(i, i + n).join('')); }),
    INSTR: all((s, t, p = 1, n = 1) => { s = str(s); t = str(t); if (p < 0) { let i = s.length + p + 1; while (n-- > 0) { i = s.lastIndexOf(t, i - 1); if (i < 0) return 0; } return i + 1; } let i = p - 2; while (n-- > 0) { i = s.indexOf(t, i + 1); if (i < 0) return 0; } return i + 1; }),
    REPLACE: (s, a, b) => s == null ? null : a == null ? str(s) : nz(str(s).split(str(a)).join(str(b))),
    TRANSLATE: all((s, a, b) => { const x = [...str(a)], y = [...str(b)]; return nz([...str(s)].map(c => { const i = x.indexOf(c); return i < 0 ? c : y[i] ?? ''; }).join('')); }),
    TRIM: all(s => nz(str(s).replace(/^ +| +$/g, ''))),
    LTRIM: all((s, c = ' ') => { const a = [...str(s)]; while (a.length && str(c).includes(a[0])) a.shift(); return nz(a.join('')); }),
    RTRIM: all((s, c = ' ') => { const a = [...str(s)]; while (a.length && str(c).includes(a[a.length - 1])) a.pop(); return nz(a.join('')); }),
    UPPER: all(s => str(s).toUpperCase()), LOWER: all(s => str(s).toLowerCase()), INITCAP: all(s => str(s).toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())),
    LPAD: all((s, n, c = ' ') => { s = [...str(s)]; n = num(n); return nz(s.length >= n ? s.slice(0, n).join('') : [...str(c).repeat(n)].slice(0, n - s.length).join('') + s.join('')); }),
    RPAD: all((s, n, c = ' ') => { s = [...str(s)]; n = num(n); return nz(s.length >= n ? s.slice(0, n).join('') : s.join('') + [...str(c).repeat(n)].slice(0, n - s.length).join('')); }),
    LENGTH: all(s => [...str(s)].length), LENGTHB: all(s => bytes(str(s))), CHR: all(n => String.fromCodePoint(num(n))), ASCII: all(s => str(s).codePointAt(0)),
    TO_CHAR: all((v, f) => isDate(v) ? (f ? nz(dateChar(v, f)) : v.replace(/ 00:00:00$/, '')) : f ? (typeof v === 'string' && !/^\s*[-+]?[\d.]+\s*$/.test(v) ? raise('01722', `값: '${v}'. 글자를 날짜 형식으로 바꾸려면 TO_DATE를 먼저 쓰세요.`) : numChar(num(v), f)) : nz(str(v))),
    TO_DATE: all((s, f) => isDate(s) ? (f && !/HH/i.test(f) ? floorDate(s) : s) : toDate(str(s), f)), TO_TIMESTAMP: all((s, f) => isDate(s) ? s : toDate(str(s), f)),
    TO_NUMBER: all((s, f) => num(f && typeof s === 'string' ? s.replace(/[,₩$]/g, '') : s)),
    ADD_MONTHS: all((d, n) => addMonths(date(d), num(n))), LAST_DAY: all(d => { const m = DATE.exec(date(d)); return fromMs(Date.UTC(+m[1], +m[2], 0, +m[4], +m[5], +m[6])); }),
    MONTHS_BETWEEN: all((a, b) => { const x = DATE.exec(date(a)), y = DATE.exec(date(b)), last = m => new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate() === +m[3], mon = (x[1] - y[1]) * 12 + (x[2] - y[2]); if (x[3] === y[3] || (last(x) && last(y))) return mon; const t = m => +m[3] + (m[4] * 3600 + m[5] * 60 + +m[6]) / 86400; return clean(mon + (t(x) - t(y)) / 31); }),
    NEXT_DAY: all((d, w) => { d = date(d); const i = typeof w === 'number' ? w - 1 : WEEK.findIndex(x => x === w || x[0] === w); if (i < 0) raise('01861', `요일: ${w}`); const n = (i - new Date(toMs(d)).getUTCDay() + 7) % 7 || 7; return fromMs(toMs(d) + n * 864e5); }),
    ROUND: all((v, f) => isDate(v) ? floorDate(fromMs(toMs(v) + (f ? 0 : 432e5)), f) : round(num(v), f == null ? 0 : num(f))),
    TRUNC: all((v, f) => isDate(v) ? floorDate(v, f) : cut(num(v), f == null ? 0 : num(f))),
    CEIL: all(n => Math.ceil(clean(num(n)))), FLOOR: all(n => Math.floor(clean(num(n)))), ABS: all(n => Math.abs(num(n))), SIGN: all(n => Math.sign(num(n))), POWER: all((a, b) => clean(num(a) ** num(b))), SQRT: all(n => Math.sqrt(num(n))),
    MOD: all((a, b) => { a = num(a); b = num(b); return b === 0 ? a : clean(a % b) || 0; }),
    REGEXP_LIKE: all((s, p, f) => reg(p, f).test(str(s)) ? 1 : 0), REGEXP_COUNT: all((s, p) => (str(s).match(reg(p)) || []).length), REGEXP_INSTR: all((s, p) => str(s).search(reg(p)) + 1),
    REGEXP_SUBSTR: all((s, p, at = 1, n = 1, f = '') => nz([...str(s).slice(at - 1).matchAll(reg(p, f))][n - 1]?.[0] ?? '')),
    REGEXP_REPLACE: (s, p, r) => s == null ? null : nz(str(s).replace(reg(p), str(r).replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1')))
  };
  const variance = a => { if (a.length < 2) return a.length ? 0 : null; const m = a.reduce((x, y) => x + y) / a.length; return clean(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
  const AG = {
    ONE_: a => a.length > 1 ? raise('01427') : a.length ? a[0] : null,
    MEDIAN_: a => { a = a.filter(x => x != null).map(num).sort((x, y) => x - y); const h = a.length >> 1; return a.length ? (a.length % 2 ? a[h] : clean((a[h - 1] + a[h]) / 2)) : null; },
    VARIANCE_: a => variance(a.filter(x => x != null).map(num)), STDDEV_: a => { const v = variance(a.filter(x => x != null).map(num)); return v == null ? null : clean(Math.sqrt(v)); }
  };

  // ================================================================ 데이터베이스
  const TYPE = t => /^(NUMBER|INT|FLOAT)/.test(t) ? 'NUMERIC' : 'TEXT';
  function open(SQL) {
    const db = new SQL.Database();
    for (const [k, f] of Object.entries(FN)) { const g = (...a) => f(...a); Object.defineProperty(g, 'length', { value: -1 }); db.create_function(k, g); }   // -1: 값 개수를 가리지 않는다
    for (const [k, f] of Object.entries(AG)) db.create_aggregate(k, { init: () => [], step: (s, v) => { s.push(v); return s; }, finalize: s => f(s) });
    db.run('PRAGMA case_sensitive_like = ON; CREATE TABLE DUAL (DUMMY TEXT); INSERT INTO DUAL VALUES (\'X\')');
    let schema = { DUAL: ['DUMMY'] }, mine = [], info = {};
    return {
      /* tables: { 이름: { cols: [[컬럼, 자료형, …]], rows: [[…]] } } */
      load(tables) {
        mine.forEach(t => db.run(`DROP TABLE ${id(t)}`));
        mine = Object.keys(tables);
        info = tables;
        schema = { DUAL: ['DUMMY'] };
        db.run('BEGIN');
        for (const [t, { cols, rows }] of Object.entries(tables)) {
          schema[t] = cols.map(c => c[0]);
          db.run(`CREATE TABLE ${id(t)} (${cols.map(c => `${id(c[0])} ${TYPE(c[1])}`).join(', ')})`);
          const st = db.prepare(`INSERT INTO ${id(t)} VALUES (${cols.map(() => '?').join(', ')})`);
          for (const r of rows) st.run(r);
          st.free();
        }
        db.run('COMMIT');
      },
      sql: toks => translate(toks, schema),
      /* 문장 하나 실행. toks는 split()이 준 것 */
      run(toks, max = 5000) {
        const f = toks[0];
        if (is(f, 'DESC') || f.t === 'DESCRIBE') {   // 골든·SQL*Plus의 DESC 테이블
          const n = toks[1]?.t;
          if (toks.length !== 2 || !info[n]) fail('00942', toks[1] || f, `쓸 수 있는 테이블: ${mine.join(', ')}`, n ? `"${n}"` : '');
          return { columns: ['NAME', 'NULL?', 'TYPE', '설명'], rows: info[n].cols.map(c => [c[0], c[2] === false ? 'NOT NULL' : null, c[1], c[3] || null]), more: false, desc: true };
        }
        if (!is(f, 'SELECT', 'WITH') && !(f.k === 'op' && f.t === '(')) {
          if (f.k === 'id' && /^(INSERT|UPDATE|DELETE|MERGE|CREATE|DROP|ALTER|TRUNCATE|COMMIT|ROLLBACK|EXEC|EXECUTE|BEGIN|DECLARE)$/.test(f.t)) cannot(f, '조회 문제라서 SELECT(또는 WITH … SELECT)만 실행할 수 있습니다.');
          fail('00900', f, `'${f.t}'(으)로 시작했습니다. SELECT로 시작해야 합니다.`);
        }
        const sql = translate(toks, schema);
        let st;
        try {
          st = db.prepare(sql);
          const columns = st.getColumnNames(), rows = [];
          let more = false;
          while (st.step()) { if (rows.length >= max) { more = true; break; } rows.push(st.get().map(clean)); }
          return { columns, rows, more };
        } catch (e) { throw explain(e, toks); } finally { if (st) st.free(); }
      }
    };
  }
  /* SQLite 에러를 오라클 에러로 바꾼다 */
  function explain(e, toks) {
    if (e instanceof OraError) return e;
    const m = String(e.message || e), o = m.match(/ORA-(\d{5})\|([\s\S]*)/);
    const at = w => { const l = toks.filter(t => t.t === String(w).toUpperCase() || t.t === w); return l.length === 1 ? l[0].line : 0; };
    if (o) return new OraError(o[1], 0, o[2]);
    let x;
    if ((x = m.match(/no such column: (.+)/))) return new OraError('00904', at(x[1].split('.').pop()), '', `"${x[1]}"`);
    if ((x = m.match(/ambiguous column name: (.+)/))) return new OraError('00918', at(x[1].split('.').pop()), '', `"${x[1]}"`);
    if (/has \d+ values for 1 columns|sub-select returns/.test(m)) return new OraError('00913', 0, '비교하는 자리의 서브쿼리는 컬럼 하나만 조회해야 합니다.');
    if (/misuse of (aggregate|window)/.test(m)) return new OraError('00934', 0);
    if ((x = m.match(/near "(.+?)": syntax error/))) return new OraError('00933', at(x[1].replace(/^\[|\]$/g, '')), `'${x[1].replace(/^\[|\]$/g, '')}' 근처의 문법을 확인하세요. 쉼표·괄호·예약어 순서를 보세요.`);
    if (/incomplete input/.test(m)) return new OraError('00936', 0, '문장이 끝까지 적히지 않았습니다.');
    return new OraError('', 0, 'SQL을 실행하지 못했습니다: ' + m);
  }
  return { split, open, OraError };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Ora;
