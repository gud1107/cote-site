import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/*
 * 브라우저 안에서 도는 채점기. 문제마다 Glue.java(타입이 맞는 호출 코드)를 build.mjs가 붙인다.
 * 인자: run|submit  시작번호  기본제한ms  입력JSON  0|1(1이면 테스트 하나만)
 * 한 줄에 JSON 하나씩: {"start":{...}} 다음에 결과.
 */
public class Main {

    static final int OUT_LIMIT = 8000;

    static class Case { Object[] args; Object expected; boolean has; String kind; }

    public static void main(String[] a) {
        boolean submit = a[0].equals("submit");
        int start = Integer.parseInt(a[1]);
        long base = Long.parseLong(a[2]);
        Map<String, Object> in = SiteJson.obj(a[3]);
        PrintStream proto = System.out;
        SiteCases.scale = 4;
        if (keepClone() == 0) return;

        List<Case> cases = new ArrayList<>();
        read(cases, (List<?>) in.get("samples"), "sample");
        if (submit) {
            for (SiteCases.Hidden h : SiteCases.hidden(Glue.ID)) {
                Case c = new Case();
                c.args = h.args;
                c.kind = h.eff ? "eff" : "hidden";
                cases.add(c);
            }
        } else read(cases, (List<?>) in.get("custom"), "custom");

        int end = a[4].equals("1") ? Math.min(cases.size(), start + 1) : cases.size();
        for (int i = start; i < end; i++) {
            Case c = cases.get(i);
            long refMs = 0;
            if (!c.has && submit) {
                Object[] x = copy(c.args);
                long t = System.nanoTime();
                c.expected = Glue.ref(x);
                refMs = (System.nanoTime() - t) / 1000000;
                c.has = true;
            }
            long limit = Math.max(base, refMs * 6);   // 느린 폰에서도 정답 풀이는 통과하게
            Object[] args = copy(c.args);
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("i", i);
            r.put("kind", c.kind);
            List<String> input = new ArrayList<>();
            for (Object o : c.args) input.add(SiteJson.brief(o, 400));
            r.put("input", input);
            if (c.has) r.put("expected", SiteJson.brief(c.expected, 400));
            r.put("limit", limit);
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("start", r);
            proto.println(SiteJson.write(s));

            Capture cap = new Capture();
            PrintStream ps = new PrintStream(cap, true);
            System.setOut(ps);
            Object got = null;
            Throwable err = null;
            long t = System.nanoTime();
            try { got = Glue.run(args); } catch (Throwable e) { err = e; }
            long ns = System.nanoTime() - t;
            ps.flush();
            System.setOut(proto);

            r = new LinkedHashMap<>();
            r.put("i", i);
            r.put("out", cap.text());
            r.put("ms", Math.round(ns / 10000.0) / 100.0);
            if (ns / 1000000 > limit) r.put("status", "timeout");
            else if (err != null) {
                r.put("status", "error");
                r.put("error", describe(err));
            } else {
                r.put("got", SiteJson.brief(got, 400));
                r.put("status", !c.has ? "done" : SiteJson.write(got).equals(SiteJson.write(c.expected)) ? "pass" : "fail");
            }
            proto.println(SiteJson.write(r));
        }
    }

    /* TeaVM은 Object로 다뤄진 적 없는 기본형 배열의 clone()을 빼먹어, 제출 코드의 int[].clone()이 null 오류로 죽는다.
       여기서 한 번씩 거치게 해 두면 제출 코드에서도 된다. 지우지 말 것(test/java-features.mjs로 확인) */
    static int keepClone() {
        Object[] k = { new int[1], new boolean[1], new long[1], new double[1], new float[1], new short[1], new byte[1], new char[1] };
        int n = 0;
        for (Object o : k) if (o.getClass().isArray()) n++;
        return n + ((int[]) k[0]).clone().length + ((boolean[]) k[1]).clone().length + ((long[]) k[2]).clone().length + ((double[]) k[3]).clone().length
            + ((float[]) k[4]).clone().length + ((short[]) k[5]).clone().length + ((byte[]) k[6]).clone().length + ((char[]) k[7]).clone().length;
    }

    static void read(List<Case> to, List<?> from, String kind) {
        if (from == null) return;
        for (Object o : from) {
            Map<?, ?> m = (Map<?, ?>) o;
            Case c = new Case();
            c.kind = kind;
            c.args = Glue.args((List<?>) m.get("args"));
            if (m.containsKey("expected")) { c.has = true; c.expected = m.get("expected"); }
            to.add(c);
        }
    }

    static Object[] copy(Object[] a) {
        Object[] r = new Object[a.length];
        for (int i = 0; i < a.length; i++) r[i] = one(a[i]);
        return r;
    }

    static Object one(Object o) {
        if (o instanceof int[]) return ((int[]) o).clone();
        if (o instanceof long[]) return ((long[]) o).clone();
        if (o instanceof String[]) return ((String[]) o).clone();
        if (o instanceof int[][]) {
            int[][] x = ((int[][]) o).clone();
            for (int i = 0; i < x.length; i++) x[i] = x[i].clone();
            return x;
        }
        if (o instanceof String[][]) {
            String[][] x = ((String[][]) o).clone();
            for (int i = 0; i < x.length; i++) x[i] = x[i].clone();
            return x;
        }
        return o;
    }

    static String describe(Throwable e) {
        String n = "실행 중 오류", ko = "";
        if (e instanceof NullPointerException) { n = "NullPointerException"; ko = "값이 null인데 사용했습니다. map.get()이 없는 키를 돌려줬는지 보세요."; }
        else if (e instanceof IndexOutOfBoundsException) { n = "IndexOutOfBoundsException"; ko = "배열·문자열 범위를 벗어났습니다. 반복문의 끝 번호를 보세요."; }
        else if (e instanceof NumberFormatException) { n = "NumberFormatException"; ko = "숫자로 바꿀 수 없는 문자열이거나 int 범위를 넘는 수입니다."; }
        else if (e instanceof ArithmeticException) { n = "ArithmeticException"; ko = "0으로 나눴습니다."; }
        else if (e instanceof StackOverflowError) { n = "StackOverflowError"; ko = "재귀가 끝나지 않거나 너무 깊습니다. 멈추는 조건을 보세요."; }
        else if (e instanceof java.util.NoSuchElementException) { n = "NoSuchElementException"; ko = "비어 있는 큐·목록에서 꺼냈습니다."; }
        else if (e instanceof java.util.ConcurrentModificationException) { n = "ConcurrentModificationException"; ko = "반복하는 도중에 그 목록을 고쳤습니다."; }
        else if (e instanceof ClassCastException) { n = "ClassCastException"; ko = "타입이 맞지 않습니다."; }
        String m = e.getMessage();
        return n + (m == null || m.isEmpty() ? "" : ": " + m) + (ko.isEmpty() ? "" : "\n→ " + ko);
    }

    static class Capture extends OutputStream {
        private final ByteArrayOutputStream b = new ByteArrayOutputStream();
        private boolean cut;
        public void write(int c) { if (b.size() < OUT_LIMIT) b.write(c); else cut = true; }
        String text() {
            try { return new String(b.toByteArray(), "UTF-8") + (cut ? "\n… (출력이 길어서 잘랐습니다)" : ""); }
            catch (java.io.UnsupportedEncodingException e) { return ""; }
        }
    }
}
