'use strict';
/* 개념 카드. 문제는 problems.mjs가 읽어 온 것을 그대로 쓴다.
   GROUPS 도구 하나. setup은 카드가 시작하는 상태, rows는 [id, 하고 싶은 것, 자바, 결과]
   FORMS  통째로 익힐 틀 [id, 이름, 코드, 쓰는 문제]
   THEMES 공부하는 묶음. 개념(cards, forms)을 익힌 뒤 그 유형(kits)의 문제로 간다
   id는 바꾸지 않는다. 외운 기록이 id로 남는다. 카드를 더하면 node test/cards.mjs로 확인한다 */
const Cards = (() => {
  const GROUPS = [
    { key: "map", name: "HashMap: 이름표가 붙은 표", when: "몇 개, 이름별, 이미 나왔는지, 짝 찾기", sql: "키 하나에 값 하나인 테이블이다. 개수를 세면 GROUP BY와 같다.",
      setup: "Map<String, Integer> map = new HashMap<>();   // 지금 {kim=3, lee=1}",
      trap: ["없는 키를 get하면 null이고, 그걸 int에 담으면 에러가 난다. getOrDefault를 쓴다.", "HashMap에서 꺼내는 순서는 넣은 순서가 아니다.", "값끼리 비교할 때 map.get(a) == map.get(b)는 128 이상에서 틀린다. equals를 쓴다."],
      rows: [
        ["map01", "넣기, 바꾸기", "map.put(\"park\", 5);", "park=5"],
        ["map02", "꺼내기", "int n = map.get(\"kim\");", "3"],
        ["map03", "없으면 0으로 꺼내기 (NVL)", "int n = map.getOrDefault(\"choi\", 0);", "0"],
        ["map04", "개수 세기", "map.put(\"kim\", map.getOrDefault(\"kim\", 0) + 1);", "kim=4"],
        ["map05", "개수 세기 (짧게)", "map.merge(\"kim\", 1, Integer::sum);", "kim=4"],
        ["map06", "키가 있는지", "boolean b = map.containsKey(\"lee\");", "true"],
        ["map07", "지우기", "map.remove(\"lee\");", "{kim=3}"],
        ["map08", "키를 하나씩 보기", "int sum = 0;\nfor (String key : map.keySet()) sum += map.get(key);", "4"],
        ["map09", "값만 하나씩 보기", "int sum = 0;\nfor (int v : map.values()) sum += v;", "4"],
        ["map10", "키와 값을 같이 보기", "String who = \"\";\nfor (Map.Entry<String, Integer> e : map.entrySet())\nif (e.getValue() == 3) who = e.getKey();", "kim"],
        ["map11", "키 순서대로 두기", "Map<String, Integer> t = new TreeMap<>(map);", "{kim=3, lee=1}"]] },
    { key: "set", name: "HashSet: 중복 없는 모음", when: "중복 빼기, 한 번이라도 나왔는지", sql: "SELECT DISTINCT, 있는지만 볼 때는 EXISTS와 같다.",
      setup: "Set<Integer> set = new HashSet<>();   // 지금 {3, 5}",
      trap: ["개수는 세지 못한다. 같은 이름이 두 번 나올 수 있으면 HashMap으로 센다. 완주하지 못한 선수가 그런 문제다."],
      rows: [
        ["set01", "넣기 (이미 있으면 그대로)", "set.add(3);", "2개 그대로"],
        ["set02", "새로 들어갔는지 알기", "boolean isNew = set.add(3);", "false"],
        ["set03", "있는지", "boolean b = set.contains(5);", "true"],
        ["set04", "지우기", "set.remove(3);", "[5]"],
        ["set05", "하나씩 보기", "int sum = 0;\nfor (int n : set) sum += n;", "8"]] },
    { key: "stack", name: "스택: 마지막에 넣은 것부터", when: "괄호 짝, 바로 앞의 것과 비교, 되돌리기", sql: "비슷한 것이 없다. 접시를 쌓고 맨 위부터 집는 모양이다.",
      setup: "Deque<Integer> stack = new ArrayDeque<>();   // 1, 2 순서로 넣음",
      trap: ["비었을 때 pop하면 에러가 난다. 꺼내기 전에 isEmpty()를 먼저 본다.", "Stack 클래스도 되지만 ArrayDeque가 더 빠르다. 하나만 외운다."],
      rows: [
        ["stack01", "위에 넣기", "stack.push(3);", "맨 위가 3"],
        ["stack02", "위에서 꺼내기 (빠짐)", "int top = stack.pop();", "2, 남은 개수 1"],
        ["stack03", "위를 보기만 (안 빠짐)", "int top = stack.peek();", "2, 남은 개수 2"],
        ["stack04", "비었는지", "boolean b = stack.isEmpty();", "false"]] },
    { key: "queue", name: "큐: 먼저 온 순서대로", when: "먼저 온 순서대로 처리, 최단거리(BFS)", sql: "접수 순서대로 처리하는 대기열이다. ORDER BY 접수시각으로 맨 앞 한 건씩 꺼낸다.",
      setup: "Queue<Integer> q = new ArrayDeque<>();   // 1, 2 순서로 넣음",
      trap: ["스택은 push·pop, 큐는 offer·poll이다. 섞어 쓰면 순서가 뒤집힌다.", "비었을 때 poll은 에러 대신 null을 준다."],
      rows: [
        ["queue01", "뒤에 넣기", "q.offer(3);", "[1, 2, 3]"],
        ["queue02", "앞에서 꺼내기 (빠짐)", "int first = q.poll();", "1, 남은 [2]"],
        ["queue03", "앞을 보기만", "int first = q.peek();", "1"],
        ["queue04", "빌 때까지 돌기", "int sum = 0;\nwhile (!q.isEmpty()) sum += q.poll();", "3"],
        ["queue05", "여러 값을 한 번에 넣기", "Queue<int[]> q2 = new ArrayDeque<>();\nq2.offer(new int[]{0, 5});", "5"]] },
    { key: "heap", name: "우선순위 큐: 가장 작은 것부터", when: "계속 넣고 빼면서 가장 작은(큰) 것이 필요할 때", sql: "ORDER BY 값으로 맨 위 한 건을 꺼내는 일을 되풀이할 때 쓴다.",
      setup: "PriorityQueue<Integer> pq = new PriorityQueue<>();   // 5, 1, 3을 넣음",
      trap: ["for문으로 돌면 정렬된 순서가 아니다. poll로 꺼내야 순서대로 나온다."],
      rows: [
        ["heap01", "가장 작은 것 꺼내기", "int min = pq.poll();", "1"],
        ["heap02", "가장 큰 것부터 꺼내기", "PriorityQueue<Integer> big = new PriorityQueue<>(Collections.reverseOrder());\nbig.offer(5); big.offer(9);", "9 (가장 큰 것)"],
        ["heap03", "배열의 0번 값 순서로", "PriorityQueue<int[]> p = new PriorityQueue<>((a, b) -> a[0] - b[0]);\np.offer(new int[]{7, 1}); p.offer(new int[]{2, 9});", "9 ({2, 9}가 먼저)"]] },
    { key: "list", name: "ArrayList: 크기가 늘어나는 목록", when: "답이 몇 개일지 모를 때", sql: "임시 테이블에 INSERT를 계속하는 것과 같다.",
      setup: "List<Integer> list = new ArrayList<>();   // 지금 [7, 2]",
      trap: ["< > 안에는 int가 아니라 Integer를 적는다.", "list.remove(1)은 값 1이 아니라 1번째 칸을 지운다."],
      rows: [
        ["list01", "뒤에 넣기", "list.add(9);", "[7, 2, 9]"],
        ["list02", "i번째 꺼내기", "int n = list.get(0);", "7"],
        ["list03", "i번째 바꾸기", "list.set(0, 8);", "[8, 2]"],
        ["list04", "개수", "int size = list.size();", "2"],
        ["list05", "작은 순서로 정렬", "Collections.sort(list);", "[2, 7]"],
        ["list06", "int 배열로 바꾸기", "int[] arr = new int[list.size()];\nfor (int i = 0; i < arr.length; i++) arr[i] = list.get(i);", "[7, 2]"]] },
    { key: "arr", name: "배열", when: "거의 모든 문제", sql: "크기가 정해진 한 컬럼짜리 표다. 번호는 0부터다.",
      setup: "int[] arr = {5, 2, 9};",
      trap: ["arr[arr.length]는 없는 칸이라 에러다. 마지막은 arr.length - 1이다.", "System.out.println(arr)은 이상한 글자가 나온다. Arrays.toString(arr)로 찍는다."],
      rows: [
        ["arr01", "빈 배열 만들기 (0으로 채워짐)", "int[] a = new int[3];", "[0, 0, 0]"],
        ["arr02", "길이", "int n = arr.length;", "3"],
        ["arr03", "마지막 칸", "int last = arr[arr.length - 1];", "9"],
        ["arr04", "정렬 (작은 것부터)", "Arrays.sort(arr);", "[2, 5, 9]"],
        ["arr05", "일부 자르기 (끝 번호는 빠짐)", "int[] part = Arrays.copyOfRange(arr, 0, 2);", "[5, 2]"],
        ["arr06", "한 값으로 채우기", "Arrays.fill(arr, -1);", "[-1, -1, -1]"],
        ["arr07", "화면에 찍어 보기", "String s = Arrays.toString(arr);", "[5, 2, 9]"],
        ["arr08", "2차원 배열 (행 2, 열 3)", "int[][] map = new int[2][3];\nmap[1][2] = 7;", "2행 3열"],
        ["arr09", "갔던 곳 표시", "boolean[] visited = new boolean[3];\nvisited[1] = true;", "true, false"]] },
    { key: "str", name: "문자열", when: "글자 세기, 자르기, 뒤집기", sql: "SUBSTR, INSTR, REPLACE와 거의 같다. 다만 번호가 0부터다.",
      setup: "String s = \"banana\";",
      trap: ["문자열은 ==가 아니라 equals로 비교한다. 글자 하나(char)는 ==가 맞다.", "문자열은 바뀌지 않는다. s.replace(...)만 쓰면 s는 그대로이니 결과를 담아야 한다."],
      rows: [
        ["str01", "길이", "int n = s.length();", "6"],
        ["str02", "i번째 글자", "char c = s.charAt(0);", "b"],
        ["str03", "글자를 하나씩 보기", "int cnt = 0;\nfor (char c : s.toCharArray()) if (c == 'a') cnt++;", "3"],
        ["str04", "같은지", "boolean b = s.equals(\"banana\");", "true"],
        ["str05", "자르기 (끝 번호는 빠짐)", "String t = s.substring(0, 3);", "ban"],
        ["str06", "들어 있는지", "boolean b = s.contains(\"nan\");", "true"],
        ["str07", "~로 시작하는지", "boolean b = s.startsWith(\"ba\");", "true"],
        ["str08", "바꾸기", "String t = s.replace(\"a\", \"o\");", "bonono"],
        ["str09", "나누기", "String[] p = \"kim,lee\".split(\",\");", "2개, lee"],
        ["str10", "글자를 숫자로", "int n = Integer.parseInt(\"42\");", "42"],
        ["str11", "숫자를 글자로", "String t = String.valueOf(42);", "\"42\""],
        ["str12", "글자 하나 '7'을 숫자 7로", "int n = '7' - '0';", "7"],
        ["str13", "이어 붙이기 (반복문 안)", "StringBuilder sb = new StringBuilder();\nfor (int i = 0; i < 3; i++) sb.append(i);", "012"],
        ["str14", "뒤집기", "String t = new StringBuilder(s).reverse().toString();", "ananab"]] },
    { key: "sort", name: "정렬", when: "몇 번째, 큰 순서, 가까운 것끼리", sql: "ORDER BY와 같다.",
      setup: "Integer[] nums = {3, 9, 1};\nString[] names = {\"park\", \"lee\", \"jo\"};\nint[][] rows = {{1, 50}, {2, 30}};   // {번호, 점수}",
      trap: ["a - b는 작은 것부터, b - a는 큰 것부터다.", "큰 것부터 정렬은 int[]에는 안 되고 Integer[]에만 된다."],
      rows: [
        ["sort01", "큰 것부터", "Arrays.sort(nums, Collections.reverseOrder());", "[9, 3, 1]"],
        ["sort02", "글자 길이 순서", "Arrays.sort(names, (a, b) -> a.length() - b.length());", "[jo, lee, park]"],
        ["sort03", "1번 값(점수)이 작은 순서", "Arrays.sort(rows, (a, b) -> a[1] - b[1]);", "맨 앞이 2번 {2, 30}"],
        ["sort04", "점수 큰 순서, 같으면 번호 작은 순서", "Arrays.sort(rows, (a, b) -> a[1] != b[1] ? b[1] - a[1] : a[0] - b[0]);", "맨 앞이 1번 {1, 50}"]] },
    { key: "loop", name: "기본 문법: 반복과 조건", when: "모든 문제", sql: "커서로 한 행씩 돌며 IF를 쓰는 것과 같다.",
      setup: "int[] arr = {5, 2, 9};",
      trap: ["=는 넣기, ==는 비교다.", "while은 안에서 값이 바뀌지 않으면 끝나지 않는다."],
      rows: [
        ["loop01", "번호로 돌기", "int sum = 0;\nfor (int i = 0; i < arr.length; i++) sum += arr[i];", "16"],
        ["loop02", "값만 돌기", "int sum = 0;\nfor (int n : arr) sum += n;", "16"],
        ["loop03", "조건이 맞는 동안 돌기", "int n = 10, cnt = 0;\nwhile (n > 0) { n -= 3; cnt++; }", "4"],
        ["loop04", "두 개씩 짝지어 보기", "int pair = 0;\nfor (int i = 0; i < arr.length; i++)\nfor (int j = i + 1; j < arr.length; j++) pair++;", "3"],
        ["loop05", "여러 갈래 조건", "String g;\nif (arr[0] >= 9) g = \"A\"; else if (arr[0] >= 5) g = \"B\"; else g = \"C\";", "B"],
        ["loop06", "한 줄 조건 (CASE WHEN)", "String g = arr[0] > 3 ? \"크다\" : \"작다\";", "크다"],
        ["loop07", "그리고, 또는", "boolean b = arr[0] > 3 && arr[1] > 3 || arr[2] == 9;", "true"],
        ["loop08", "반복 멈추기", "int at = -1;\nfor (int i = 0; i < arr.length; i++) if (arr[i] == 2) { at = i; break; }", "1"],
        ["loop09", "이번 것만 건너뛰기", "int sum = 0;\nfor (int n : arr) { if (n == 2) continue; sum += n; }", "14"]] },
    { key: "num", name: "숫자 계산", when: "몫과 나머지, 최댓값 찾기", sql: "MOD, CEIL, ABS, GREATEST와 같다. 정수끼리 나누면 소수가 버려지는 것만 다르다.",
      setup: "int a = 7, b = 2;",
      trap: ["7 / 2는 3.5가 아니라 3이다.", "합이나 곱이 21억을 넘을 수 있으면 처음부터 long으로 한다."],
      rows: [
        ["num01", "몫 (소수는 버려짐)", "int q = a / b;", "3"],
        ["num02", "나머지 (MOD)", "int r = a % b;", "1"],
        ["num03", "소수까지 나누기", "double d = (double) a / b;", "3.5"],
        ["num04", "올림", "int up = (int) Math.ceil((double) a / b);", "4"],
        ["num05", "큰 것, 작은 것", "int big = Math.max(a, b), small = Math.min(a, b);", "7, 2"],
        ["num06", "절댓값", "int n = Math.abs(b - a);", "5"],
        ["num07", "최댓값 찾기 시작값", "int max = Integer.MIN_VALUE;\nfor (int n : new int[]{-3, -8}) max = Math.max(max, n);", "-3"],
        ["num08", "큰 수 (약 21억 넘을 때)", "long total = 3000000000L;", "3000000000"],
        ["num09", "int끼리 곱해 넘칠 때", "long total = (long) 100000 * 100000;", "10000000000"]] }
  ];
  const FORMS = [
    ["form01", "개수 세기 (HashMap)", "String count(String[] names) {\n    Map<String, Integer> map = new HashMap<>();\n    for (String name : names) {\n        map.put(name, map.getOrDefault(name, 0) + 1);   // 세기\n    }\n    for (String key : map.keySet()) {\n        if (map.get(key) == 2) return key;              // 조건에 맞는 것 찾기 (HAVING)\n    }\n    return \"\";\n}", "완주하지 못한 선수, 의상"],
    ["form02", "괄호 짝 (스택)", "boolean pair(String s) {\n    Deque<Character> stack = new ArrayDeque<>();\n    for (char c : s.toCharArray()) {\n        if (c == '(') stack.push(c);               // 여는 것은 쌓기\n        else {\n            if (stack.isEmpty()) return false;     // 짝이 없음\n            stack.pop();                           // 짝을 찾아 빼기\n        }\n    }\n    return stack.isEmpty();                        // 남은 것이 없어야 함\n}", "괄호 유효성 검사, 묶음 문자열 풀기"],
    ["form03", "순서대로 처리 (큐)", "List<Integer> order(int[] arr) {          // 3보다 작은 첫 값은 한 번 뒤로 보내는 예\n    Queue<Integer> q = new ArrayDeque<>();\n    for (int n : arr) q.offer(n);\n    List<Integer> done = new ArrayList<>();\n    boolean moved = false;\n    while (!q.isEmpty()) {                // 빌 때까지\n        int now = q.poll();               // 맨 앞 꺼내기\n        if (now < 3 && !moved) {\n            moved = true;\n            q.offer(now);                 // 다시 뒤로\n        } else done.add(now);             // 처리 끝\n    }\n    return done;\n}", "기능개발, 프로세스"],
    ["form04", "최단거리 (큐로 하는 BFS)", "int bfs(int[][] map) {                    // 1은 길, 0은 벽. 왼쪽 위에서 오른쪽 아래까지 칸 수\n    int n = map.length, m = map[0].length;\n    int[] dx = {1, -1, 0, 0}, dy = {0, 0, 1, -1};   // 아래, 위, 오른쪽, 왼쪽\n    int[][] dist = new int[n][m];         // 0이면 아직 안 간 곳\n    Queue<int[]> q = new ArrayDeque<>();\n    q.offer(new int[]{0, 0});\n    dist[0][0] = 1;\n    while (!q.isEmpty()) {\n        int[] now = q.poll();\n        for (int d = 0; d < 4; d++) {\n            int x = now[0] + dx[d], y = now[1] + dy[d];\n            if (x < 0 || y < 0 || x >= n || y >= m) continue;   // 지도 밖\n            if (map[x][y] == 0 || dist[x][y] > 0) continue;     // 벽이거나 이미 간 곳\n            dist[x][y] = dist[now[0]][now[1]] + 1;\n            q.offer(new int[]{x, y});\n        }\n    }\n    return dist[n - 1][m - 1] == 0 ? -1 : dist[n - 1][m - 1];\n}", "게임 맵 최단거리, 불량 구역 묶음 세기"],
    ["form05", "모두 해 보기 (재귀)", "int ways(int[] nums, int i, int sum, int target) {   // 더하거나 빼서 target을 만드는 방법 수\n    if (i == nums.length) return sum == target ? 1 : 0;   // 끝까지 왔으면 확인\n    return ways(nums, i + 1, sum + nums[i], target)       // 더하기\n         + ways(nums, i + 1, sum - nums[i], target);      // 빼기\n}", "타겟 넘버"]
  ];
  const THEMES = [
    { id: 'base', title: '반복·배열·계산', cards: ['loop', 'arr', 'num'], forms: [], kits: ['완전탐색', '구현', '탐욕법'] },
    { id: 'hash', title: '해시 (HashMap, HashSet)', cards: ['map', 'set'], forms: ['form01'], kits: ['해시'] },
    { id: 'sort', title: '목록과 정렬', cards: ['list', 'sort'], forms: [], kits: ['정렬'] },
    { id: 'stack', title: '스택과 큐', cards: ['stack', 'queue'], forms: ['form02', 'form03'], kits: ['스택/큐'] },
    { id: 'text', title: '문자열', cards: ['str'], forms: [], kits: [] },
    { id: 'heap', title: '우선순위 큐', cards: ['heap'], forms: [], kits: ['힙'] },
    { id: 'search', title: '탐색 (BFS, 재귀)', cards: [], forms: ['form04', 'form05'], kits: ['DFS/BFS', '그래프'] },
    { id: 'range', title: '구간과 나눠 찾기', cards: [], forms: [], kits: ['투포인터/누적합', '이분탐색'] },
    { id: 'dp', title: '동적계획법', cards: [], forms: [], kits: ['동적계획법'] },
    { id: 'work', title: '실무형', cards: [], forms: [], kits: ['실무형'] },
    { id: 'sql', title: 'SQL', cards: [], forms: [], kits: [] }
  ];
  /* '무엇으로 풀까'의 보기. 구현과 실무형은 도구 이름이 아니라서 묻지 않는다 */
  const TOOLS = { '해시': '몇 개인지, 이름별로, 이미 나왔는지', '정렬': '몇 번째, 큰 순서, 가까운 것끼리', '스택/큐': '바로 앞과 짝 맞추기, 먼저 온 순서대로', '힙': '넣고 빼면서 가장 작은(큰) 것', '완전탐색': '경우가 적어서 모두 해 보기', '탐욕법': '지금 가장 좋은 것을 골라도 되는 경우', 'DFS/BFS': '이어진 곳 따라가기, 최단거리', '그래프': '순서나 비용이 있는 연결', '이분탐색': '정렬된 것에서 반씩 줄이기, 답을 정해 놓고 되는지 보기', '동적계획법': '작은 답을 적어 두고 다음 답에 쓰기', '투포인터/누적합': '이어진 구간의 합이나 길이' };
  /* 헷갈릴 만해서 한 문제의 보기에 같이 두지 않는다 */
  const NEAR = [['DFS/BFS', '그래프'], ['완전탐색', 'DFS/BFS'], ['탐욕법', '정렬'], ['해시', '정렬']];
  const all = [
    ...GROUPS.flatMap(g => g.rows.map(([id, want, code, out]) => ({ id, want, code, out, group: g }))),
    ...FORMS.map(([id, want, code, use]) => ({ id, want, code, use, form: true }))
  ];
  /* 띄어쓰기와 끝의 세미콜론, 담는 변수 이름은 보지 않는다 */
  const flat = c => c.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, '').replace(/;+$/, '');
  const right = c => flat(c).replace(/^[\w<>[\],]+=(?!=)/, '');
  const same = (mine, code) => !!flat(mine) && (flat(mine) === flat(code) || right(mine) === right(code));
  return { GROUPS, FORMS, THEMES, TOOLS, NEAR, all, byId: Object.fromEntries(all.map(c => [c.id, c])), same };
})();
