'use strict';
/* 실습 묶음. 자바 문법·SQL 튜닝·장애 대응·ERP 조회가 여기에 등록된다. 메뉴, 실습 첫 화면, 탐색기, 이전·다음, 기록 옮기기가 모두 이 목록을 돈다.
   새 실습을 더하는 법: 파일을 하나 만들어 아래 모양으로 Labs.add를 부르고, build.mjs의 LAB_FILES에 파일 이름을 적는다.
     key      주소(#/key)와 저장 이름의 앞부분
     name, short, desc   화면 이름, 짧은 이름, 한 줄 설명
     lang     'java'(이클립스 모양) 또는 'sql'(골든 모양)
     items()  탐색기와 이전·다음에 나올 것들 [{ id, title, level }]. 주소는 #/key/id
     status(id)   { k: 'pass'|'doing', t: 글, c: 색 이름 } 또는 null
     open(id)     화면을 그린다. id가 없으면 첫 화면
     progress()   실습 첫 화면에 보일 진행 상태
     timed    문제를 열면 풀이 시간을 재는가
     saves    { 저장 이름: 합치는 방법(지금 값, 가져온 값) => 새 값 }. 기록 내보내기·가져오기에 쓴다 */
const Labs = (() => {
  const list = [], by = {};
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  return {
    list, by, isObj,
    add(l) { list.push(l); by[l.key] = l; },
    of: to => by[(to || '').split('/')[1]],                                   // '#/tune/T01' -> tune
    item(to) { const l = this.of(to), id = (to || '').split('/')[2]; return l && id ? l.items().find(p => p.id === id) : null; },
    dump: () => Object.fromEntries(list.flatMap(l => Object.keys(l.saves)).map(k => [k, store.get(k, null)]).filter(([, v]) => v != null)),
    /* 가져온 파일은 믿지 않는다. 합치는 함수가 모양을 확인하고, 하나가 틀려도 나머지는 가져온다 */
    restore(d) { if (isObj(d)) for (const l of list) for (const [k, merge] of Object.entries(l.saves)) if (d[k] != null) try { store.set(k, merge(store.get(k, null), d[k])); } catch { /* 모양이 다르면 건너뛴다 */ } },
    /* 이 기기에 없는 것만 채운다. ok(값, 이름)로 모양을 본다 */
    fill: ok => (now, got) => { const r = { ...(now || {}) }; if (isObj(got)) for (const [k, v] of Object.entries(got)) if (!(k in r) && ok(v, k)) r[k] = v; return r; }
  };
})();
/* 실습 화면 위의 이동 단추 */
const labTabs = key => h('div.langs.labs', { role: 'group', 'aria-label': '실습' }, Labs.list.map(l => h('button', { class: l.key === key ? 'on' : '', 'aria-pressed': String(l.key === key), onclick: () => location.hash = '#/' + l.key }, l.name)));
function labPage() {
  header('lab');
  put(app, h('div.page', {}, h('h1', {}, '실습'), h('p.lead', {}, '자바 문법 연습과, 코딩테스트 밖의 실무 연습입니다.'),
    h('div.cards', {}, Labs.list.map(l => h('div.card', {}, h('h3', {}, l.name), h('p', {}, l.desc), h('p.num', {}, l.progress()), h('button.main', { onclick: () => location.hash = '#/' + l.key }, '열기'))))));
}
