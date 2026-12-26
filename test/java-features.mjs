// 코테에서 자주 쓰는 자바 기능이 브라우저용 자바에서 되는지 본다. 사용: node test/java-features.mjs
import fs from 'node:fs';
import { load } from '../vendor/compiler.wasm-runtime.mjs';
import { readProblems } from '../problems.mjs';
const i8 = p => new Int8Array(fs.readFileSync(new URL('../vendor/' + p, import.meta.url)));
const { problems, shared } = readProblems();
const C = (await load(new Uint8Array(i8('compiler.wasm').buffer))).exports.createCompiler();
C.setSdk(i8('compile-classlib-teavm.bin'));
C.setTeaVMClasslib(i8('runtime-classlib-teavm.bin'));
let diag = [];
C.onDiagnostic(d => diag.push(d.message));
const p = problems.find(x => x.id === 'P4_01');
const T = {
  'int[] clone': ['int[] a={5};int[] b=a.clone();a[0]=1;return ""+b[0];', '5'],
  'boolean[] clone': ['boolean[] a={true};boolean[] b=a.clone();a[0]=false;return ""+b[0];', 'true'],
  'long[] clone': ['long[] a={5};return ""+a.clone()[0];', '5'],
  'double[] clone': ['double[] a={1.5};return ""+a.clone()[0];', '1.5'],
  '2차원 clone': ['boolean[][] a={{true}};boolean[][] b=a.clone();b[0]=a[0].clone();return ""+b[0][0];', 'true'],
  'Arrays': ['int[] a={3,1,2};Arrays.sort(a);int[] b=Arrays.copyOfRange(a,1,3);long[] c=new long[2];Arrays.fill(c,7);return Arrays.toString(b)+Arrays.binarySearch(a,2)+c[1]+Arrays.equals(a,b)+Arrays.deepToString(new int[][]{{1}});', '[2, 3]17false[[1]]'],
  'Integer[] 역순 정렬': ['Integer[] a={1,3,2};Arrays.sort(a,Collections.reverseOrder());return Arrays.toString(a);', '[3, 2, 1]'],
  'Comparator': ['List<String> l=new ArrayList<>(Arrays.asList("bb","a","cc"));l.sort(Comparator.comparing(String::length).thenComparing(Comparator.reverseOrder()));return l.toString();', '[a, cc, bb]'],
  'comparingInt': ['int[][] a={{2,1},{1,5}};Arrays.sort(a,Comparator.comparingInt(x->x[0]));return ""+a[0][1];', '5'],
  'IntStream': ['return ""+Arrays.stream(new int[]{1,2,3}).filter(x->x>1).map(x->x*2).sum()+java.util.stream.IntStream.rangeClosed(1,4).max().getAsInt();', '104'],
  'mapToInt/toArray': ['List<Integer> l=Arrays.asList(3,1);int[] a=l.stream().mapToInt(Integer::intValue).toArray();return ""+a[0]+a.length;', '32'],
  'boxed/sorted': ['return Arrays.stream(new int[]{1,3,2}).boxed().sorted(Collections.reverseOrder()).map(String::valueOf).collect(java.util.stream.Collectors.joining(","));', '3,2,1'],
  'groupingBy': ['return new TreeMap<>(Arrays.asList("a","b","a").stream().collect(java.util.stream.Collectors.groupingBy(x->x,java.util.stream.Collectors.counting()))).toString();', '{a=2, b=1}'],
  'distinct/toList': ['return Arrays.asList(1,1,2).stream().distinct().collect(java.util.stream.Collectors.toList()).toString();', '[1, 2]'],
  'chars()': ['return ""+"banana".chars().filter(c->c==(int)\'a\').count();', '3'],
  'String.format': ['return String.format("%02d-%s-%.2f-%5d",3,"x",1.5,42);', '03-x-1.50-   42'],
  '문자열': ['return String.join("-","a,b".split(","))+"abc".replaceAll("[ab]","x")+"Ab".toLowerCase()+" t ".trim()+"abc".contains("bc")+"abab".lastIndexOf("ab");', 'a-bxxcabttrue2'],
  'StringBuilder': ['StringBuilder b=new StringBuilder("abc");b.insert(0,"z").deleteCharAt(1).reverse().setCharAt(0,\'q\');b.setLength(2);return b.toString();', 'qb'],
  'Map': ['Map<String,Integer> m=new HashMap<>();m.merge("a",1,Integer::sum);m.merge("a",1,Integer::sum);m.putIfAbsent("b",5);m.computeIfAbsent("c",k->9);m.compute("b",(k,v)->v+1);return new TreeMap<>(m).toString()+m.getOrDefault("z",0);', '{a=2, b=6, c=9}0'],
  'TreeMap': ['TreeMap<Integer,String> m=new TreeMap<>();m.put(1,"a");m.put(5,"b");return ""+m.floorKey(4)+m.ceilingKey(2)+m.firstEntry().getValue()+m.headMap(5).size()+m.descendingMap().firstKey();', '15a15'],
  'TreeSet': ['TreeSet<Integer> s=new TreeSet<>(Arrays.asList(3,1,2));return ""+s.first()+s.higher(2)+s.lower(1)+s.pollLast();', '13null3'],
  'LinkedHashMap/Entry': ['Map<String,Integer> m=new LinkedHashMap<>();m.put("b",1);m.put("a",2);List<Map.Entry<String,Integer>> l=new ArrayList<>(m.entrySet());l.sort(Map.Entry.comparingByKey());return l.get(0).getKey()+l.get(1).getValue();', 'a1'],
  'PriorityQueue 역순': ['PriorityQueue<Integer> q=new PriorityQueue<>(Collections.reverseOrder());q.addAll(Arrays.asList(1,3,2));q.remove(3);return ""+q.poll();', '2'],
  'Deque/LinkedList': ['Deque<Integer> d=new LinkedList<>();d.offerFirst(1);d.offerLast(2);d.push(0);return d.toString()+d.pollLast()+new ArrayDeque<>(d).peekFirst();', '[0, 1, 2]20'],
  'Stack': ['Stack<Integer> s=new Stack<>();s.push(1);s.push(2);return ""+s.peek()+s.search(1)+s.pop()+s.isEmpty();', '222false'],
  'Collections': ['List<Integer> l=new ArrayList<>(Arrays.asList(1,2,3));Collections.swap(l,0,2);Collections.reverse(l);return ""+l+Collections.max(l)+Collections.frequency(l,1)+Collections.nCopies(2,"x");', '[1, 2, 3]31[x, x]'],
  '진법·비트': ['return Integer.toBinaryString(10)+Integer.parseInt("ff",16)+Integer.bitCount(7)+Integer.toString(9,3)+Long.parseLong("123456789012");', '10102553100123456789012'],
  'BigInteger': ['return new java.math.BigInteger("99999999999999999999").add(java.math.BigInteger.ONE).toString();', '100000000000000000000'],
  'Math': ['return ""+Math.floorMod(-1,5)+(int)Math.pow(2,10)+(int)Math.ceil(1.2)+Math.round(2.5)+(int)Math.sqrt(17)+Math.abs(-3);', '410242343'],
  'BitSet/Iterator': ['BitSet b=new BitSet();b.set(3);Iterator<Integer> i=new ArrayList<>(Arrays.asList(1,2)).iterator();i.next();return ""+b.cardinality()+i.next();', '12'],
  '새 문법(var·switch·record)': ['record P(int x){} var q=new P(3);return switch(q.x()){case 3->"three";default->"no";};', 'three'],
  'List.of·repeat': ['return List.of(1,2).toString()+"ab".repeat(2)+" ".isBlank();', '[1, 2]ababtrue'],
  'Stream.toList': ['return java.util.stream.Stream.of(1,2).toList().toString();', '[1, 2]'],
  'Set 연산': ['Set<Integer> a=new HashSet<>(Arrays.asList(1,2,3));a.retainAll(Arrays.asList(2,3,4));a.removeIf(x->x==2);return a.toString();', '[3]'],
  'LocalDate': ['return java.time.LocalDate.of(2026,2,28).plusDays(1).toString();', '2026-03-01'],
};
let bad = 0;
for (const [n, [e, want]] of Object.entries(T)) {
  C.clearSourceFiles(); C.clearOutputFiles(); diag = [];
  const code = 'import java.util.*;\nclass Solution { public String solution(String z) { ' + e + ' } }';
  for (const [f, s] of Object.entries({ ...shared, ...p.java, 'Solution.java': code })) C.addSourceFile(f, s);
  let got;
  if (!C.compile() || !await C.generateWebAssembly({ outputName: 'app', mainClass: 'Main', asyncEnabled: false })) got = '컴파일 안 됨: ' + diag[0];
  else {
    const lines = []; let b = '';
    const m = await load(C.getWebAssemblyOutputFile('app.wasm'), { installImports(o) { o.teavmConsole.putcharStdout = c => { if (c === 10) { lines.push(b); b = ''; } else b += String.fromCharCode(c); }; o.teavmConsole.putcharStderr = () => {}; } });
    try { m.exports.main(['run', '0', '2000', JSON.stringify({ samples: [{ args: ['1'], expected: want }] }), '0']); } catch (x) { lines.push('{"status":"' + x.message + '"}'); }
    const r = JSON.parse(lines.pop());
    got = r.status === 'pass' ? 'pass' : JSON.stringify(r);
  }
  if (got !== 'pass') { bad++; console.log('안 됨  ' + n + '  ' + got.slice(0, 220)); }
}
console.log(`${Object.keys(T).length}개 중 ${Object.keys(T).length - bad}개 됨`);
