'use strict';
/* 자바 문법 연습 10개. 코테에서 가장 먼저 쓰는 것만 있다.
   goal 하고 싶은 것, line 외울 한 줄, sample 쓰는 모양, sql 비슷한 SQL, trap 자주 틀리는 곳, task 연습, blank 빈칸에 들어갈 정답, must 이 문법을 썼는지 보는 규칙, use 이 문법을 쓰는 코테 문제
   id는 바꾸지 않는다. 푼 기록이 id로 남는다. 문법을 더하면 node test/syntax.mjs로 확인한다 */
const Syntax = (() => {
  const T = {
    int: i => `(Object) Integer.valueOf((int) (long) (Long) l.get(${i}))`, String: i => `l.get(${i})`,
    'int[]': i => `ints((List<?>) l.get(${i}))`, 'String[]': i => `strs((List<?>) l.get(${i}))`
  };
  const ex = (o, head, before, todo, blank, after) => {
    const [, ret, args] = head.match(/^(\S+) \((.*)\)$/), ps = args.split(', ').map(x => x.split(' '));
    const wrap = inner => `import java.util.*;\n\nclass Solution {\n    public ${ret} solution(${args}) {\n${[...before, ...inner, ...after].map(l => l ? '        ' + l : '').join('\n')}\n    }\n}\n`;
    return {
      ...o, level: 1, limit: 2000, params: ps.map(x => x[1]), starter: wrap(['// 여기에 쓰기: ' + todo, '']), code: wrap(blank), blank: blank.join('\n'),
      java: {
        'Glue.java': `import java.util.*;
public class Glue {
    static final String ID = "${o.id}";
    static Object run(Object[] a) { ${ret} r = new Solution().solution(${ps.map(([t], i) => `(${t === 'int' ? 'Integer' : t}) a[${i}]`).join(', ')}); return r; }
    static Object ref(Object[] a) { return null; }
    static Object[] args(List<?> l) { return new Object[]{${ps.map(([t], i) => T[t](i)).join(', ')}}; }
    static int[] ints(List<?> l) { int[] r = new int[l.size()]; for (int i = 0; i < r.length; i++) r[i] = (int) (long) (Long) l.get(i); return r; }
    static String[] strs(List<?> l) { String[] r = new String[l.size()]; for (int i = 0; i < r.length; i++) r[i] = (String) l.get(i); return r; }
}
`,
        'SiteCases.java': `import java.util.*;
public class SiteCases {
    static int scale = 1;
    static class Hidden { Object[] args; boolean eff; }
    static List<Hidden> hidden(String id) { return new ArrayList<>(); }
}
` }
    };
  };
  const s = (expected, ...args) => ({ args, expected });
  const list = [
    ex({ id: 'J01', title: '배열을 처음부터 끝까지', line: 'for (int i = 0; i < arr.length; i++)',
      sample: 'for (int i = 0; i < arr.length; i++) {\n    System.out.println(arr[i]);\n}', sql: '커서로 한 행씩 도는 것과 같습니다. i가 행 번호이고 0부터 셉니다.',
      trap: '번호는 0부터라서 i <= arr.length로 쓰면 마지막에 없는 칸을 읽어 에러가 납니다.', task: '배열 arr의 숫자를 모두 더해 돌려주세요.',
      must: [/\bfor\s*\(\s*(?:int\s+)?\w+\s*=[^;]*;[^;]*;/, 'for (int i = 0; …; i++) 모양으로 써 보세요.'], use: 'P3_03', samples: [s(6, [1, 2, 3]), s(10, [10]), s(0, [5, -5])] },
    'int (int[] arr)', ['int sum = 0;'], 'i를 0부터 1씩 늘리며 arr[i]를 sum에 더하기', ['for (int i = 0; i < arr.length; i++) {', '    sum += arr[i];', '}'], ['return sum;']),
    ex({ id: 'J02', title: '값만 하나씩 꺼내기', line: 'for (int n : arr)',
      sample: 'for (int n : arr) {\n    System.out.println(n);\n}', sql: '행 번호 없이 값만 차례로 읽습니다.',
      trap: '몇 번째 칸인지는 알 수 없습니다. 번호가 필요하면 1번 모양을 씁니다.', task: '배열 arr에서 10보다 큰 숫자가 몇 개인지 돌려주세요.',
      must: [/\bfor\s*\(\s*\w+\s+\w+\s*:/, 'for (int n : arr) 모양으로 써 보세요.'], samples: [s(2, [5, 11, 20]), s(0, [10, 10]), s(1, [100])] },
    'int (int[] arr)', ['int count = 0;'], '값을 하나씩 꺼내 10보다 크면 count를 1 늘리기', ['for (int n : arr) {', '    if (n > 10) count++;', '}'], ['return count;']),
    ex({ id: 'J03', title: '배열 정렬', line: 'Arrays.sort(arr);',
      sample: 'int[] arr = {3, 1, 2};\nArrays.sort(arr);   // arr이 1, 2, 3으로 바뀐다', sql: 'ORDER BY와 같습니다. 작은 것부터 놓입니다.',
      trap: '새 배열을 돌려주지 않고 arr 자체를 바꿉니다. int[] b = Arrays.sort(arr)는 에러입니다.', task: '배열 arr을 작은 순서로 정렬해 돌려주세요.',
      must: [/Arrays\s*\.\s*sort\s*\(/, 'Arrays.sort를 써 보세요.'], use: 'P3_02', samples: [s([1, 2, 3], [3, 1, 2]), s([-1, 0, 7, 7], [7, 0, 7, -1]), s([4], [4])] },
    'int[] (int[] arr)', [], 'arr을 정렬하기', ['Arrays.sort(arr);'], ['return arr;']),
    ex({ id: 'J04', title: '배열 일부 자르기', line: 'Arrays.copyOfRange(arr, 0, 3)',
      sample: 'int[] arr = {10, 20, 30, 40, 50};\nint[] part = Arrays.copyOfRange(arr, 1, 3);   // 20, 30', sql: 'ROWNUM으로 몇 번째부터 몇 번째까지 자르는 것과 비슷합니다.',
      trap: '끝 번호의 칸은 빠집니다. (arr, 0, 3)은 0, 1, 2번 칸입니다.', task: '배열 arr의 앞에서 3개만 잘라 돌려주세요. arr에는 숫자가 3개 이상 있습니다.',
      must: [/Arrays\s*\.\s*copyOfRange\s*\(/, 'Arrays.copyOfRange를 써 보세요.'], use: 'P3_02', samples: [s([1, 5, 2], [1, 5, 2, 6, 3]), s([9, 8, 7], [9, 8, 7]), s([0, 0, 1], [0, 0, 1, 1])] },
    'int[] (int[] arr)', [], '앞의 3개를 잘라 part에 담기', ['int[] part = Arrays.copyOfRange(arr, 0, 3);'], ['return part;']),
    ex({ id: 'J05', title: '문자열의 i번째 글자', line: 'char c = s.charAt(i);',
      sample: 'String s = "java";\nchar c = s.charAt(0);   // \'j\'', sql: 'SUBSTR(s, 1, 1)과 같습니다. 자바는 0부터 셉니다.',
      trap: "글자 하나는 작은따옴표 'a', 문자열은 큰따옴표 \"a\"입니다. 문자열 길이는 s.length()로 괄호가 붙습니다.", task: "문자열 s에 글자 'a'가 몇 번 나오는지 돌려주세요.",
      must: [/\.\s*charAt\s*\(/, 's.charAt(i)를 써 보세요.'], use: 'P4_02', samples: [s(3, 'banana'), s(0, 'java'.replace(/a/g, 'o')), s(1, 'a')] },
    'int (String s)', ['int count = 0;', 'for (int i = 0; i < s.length(); i++) {'], "i번째 글자를 c에 담고, c가 'a'이면 count를 1 늘리기", ["    char c = s.charAt(i);", "    if (c == 'a') count++;"], ['}', 'return count;']),
    ex({ id: 'J06', title: '문자열이 같은지', line: 's.equals("abc")',
      sample: 'if (s.equals("abc")) {\n    System.out.println("같다");\n}', sql: "WHERE NAME = 'abc'와 같습니다. 자바에서는 = 대신 equals를 씁니다.",
      trap: '문자열을 ==로 비교하면 글자가 같아도 false가 나올 수 있습니다. 숫자는 ==, 문자열은 equals입니다.', task: '배열 names에 "kim"이 몇 번 있는지 돌려주세요.',
      must: [/\.\s*equals\s*\(/, 'equals로 비교해 보세요.'], samples: [s(2, ['kim', 'lee', 'kim']), s(0, ['kimm', 'Kim']), s(1, ['kim'])] },
    'int (String[] names)', ['int count = 0;', 'for (String name : names) {'], 'name이 "kim"과 같으면 count를 1 늘리기', ['    if (name.equals("kim")) count++;'], ['}', 'return count;']),
    ex({ id: 'J07', title: '이름표가 붙은 표 만들기', line: 'Map<String, Integer> map = new HashMap<>();',
      sample: 'Map<String, Integer> map = new HashMap<>();\nmap.put("lee", 80);          // 넣기\nint score = map.get("lee");  // 꺼내기', sql: '키 하나에 값 하나인 테이블입니다. put은 MERGE(있으면 고치고 없으면 넣기), get은 키로 조회입니다.',
      trap: '< > 안에는 int가 아니라 Integer를 적습니다. 없는 키를 get하면 null이 나옵니다.', task: 'map을 만들어 name을 키로 score를 넣고, 다시 꺼내 돌려주세요.',
      must: [/new\s+HashMap\s*</, 'new HashMap<>()로 표를 만들어 보세요.'], use: 'P2_01', samples: [s(80, 'lee', 80), s(0, 'kim', 0), s(-5, 'park', -5)] },
    'int (String name, int score)', [], 'map을 만들고, name에 score를 넣기', ['Map<String, Integer> map = new HashMap<>();', 'map.put(name, score);'], ['return map.get(name);']),
    ex({ id: 'J08', title: '이름별로 개수 세기', line: 'map.put(name, map.getOrDefault(name, 0) + 1);',
      sample: 'map.put("lee", map.getOrDefault("lee", 0) + 1);\n// "lee"가 없으면 0에서, 있으면 그 값에서 1을 더해 다시 넣는다', sql: 'SELECT NAME, COUNT(*) … GROUP BY NAME과 같습니다. getOrDefault는 NVL(값, 0)입니다.',
      trap: 'map.get(name) + 1로 쓰면 처음 나온 이름에서 null이라 에러가 납니다.', task: '배열 names를 이름별로 세고, who가 몇 번 나왔는지 돌려주세요.',
      must: [/\.\s*getOrDefault\s*\([^;]*\+\s*1/, 'getOrDefault(name, 0) + 1을 써 보세요.'], use: 'P2_01', samples: [s(2, ['kim', 'lee', 'kim'], 'kim'), s(1, ['kim', 'lee'], 'lee'), s(0, ['kim'], 'park')] },
    'int (String[] names, String who)', ['Map<String, Integer> map = new HashMap<>();', 'for (String name : names) {'], 'map에서 name의 개수를 1 늘리기', ['    map.put(name, map.getOrDefault(name, 0) + 1);'], ['}', 'return map.getOrDefault(who, 0);']),
    ex({ id: 'J09', title: '표를 하나씩 보기', line: 'for (String key : map.keySet())',
      sample: 'for (String key : map.keySet()) {\n    System.out.println(key + " " + map.get(key));\n}', sql: 'GROUP BY 결과를 한 줄씩 읽는 것입니다. 안에 if를 쓰면 HAVING이 됩니다.',
      trap: '나오는 순서는 넣은 순서와 다를 수 있습니다. 순서가 중요하면 따로 정렬합니다.', task: '배열 names에서 두 번 나온 이름을 돌려주세요. 그런 이름은 하나뿐입니다. 이름별로 세는 부분은 이미 적혀 있습니다.',
      must: [/\.\s*keySet\s*\(/, 'map.keySet()으로 하나씩 꺼내 보세요.'], use: 'P2_01', samples: [s('kim', ['kim', 'lee', 'kim']), s('b', ['a', 'b', 'c', 'b']), s('x', ['x', 'x'])] },
    'String (String[] names)', ['Map<String, Integer> map = new HashMap<>();', 'for (String name : names) {', '    map.put(name, map.getOrDefault(name, 0) + 1);', '}'], '이름을 하나씩 꺼내, 개수가 2이면 그 이름을 return하기', ['for (String key : map.keySet()) {', '    if (map.get(key) == 2) return key;', '}'], ['return "";']),
    ex({ id: 'J10', title: '크기가 늘어나는 목록', line: 'List<Integer> list = new ArrayList<>();',
      sample: 'List<Integer> list = new ArrayList<>();\nlist.add(3);               // 맨 뒤에 넣기\nint first = list.get(0);   // 0번째 꺼내기\nint size = list.size();    // 개수', sql: '임시 테이블에 INSERT를 계속하는 것과 같습니다. 배열은 처음 정한 크기가 바뀌지 않습니다.',
      trap: '길이는 셋이 다릅니다. 배열은 arr.length, 문자열은 s.length(), 목록은 list.size()입니다.', task: '배열 arr에서 10보다 큰 숫자만 목록에 담아 돌려주세요.',
      must: [/new\s+ArrayList\s*<[\s\S]*\.\s*add\s*\(/, 'new ArrayList<>()로 만들고 add로 넣어 보세요.'], use: 'P3_03', samples: [s([11, 20], [5, 11, 20]), s([], [1, 2]), s([30], [30, 10])] },
    'List<Integer> (int[] arr)', [], 'list를 만들고, 10보다 큰 숫자만 넣기', ['List<Integer> list = new ArrayList<>();', 'for (int n : arr) {', '    if (n > 10) list.add(n);', '}'], ['return list;'])
  ];
  /* 주석과 따옴표 안에 적은 것은 쓴 것으로 치지 않는다 */
  const bare = c => c.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => m[0] === '/' ? ' ' : m[0] + m[0]);
  return { list, byId: Object.fromEntries(list.map(p => [p.id, p])), used: (p, code) => p.must[0].test(bare(code)) };
})();
