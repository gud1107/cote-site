# 코테 연습장

서버 없이 브라우저 안에서 자바와 오라클 SQL을 실행·채점하는 코딩테스트 연습 사이트.

- 웹: https://cote-practice-iota.vercel.app (기본은 일반 화면. 오른쪽 위에서 이클립스·골든 모양을 고를 수 있다)
- 회사용: `dist/company/index.html` 파일 하나 (인터넷 불필요. 자바는 이클립스, SQL은 골든 모양)

## 고치고 다시 올리기

코딩테스트 문제의 지문·정답·숨은 테스트는 이 저장소에 없다. 그래서 내려받기만 해서는 빌드되지 않는다. `local.example.json`을 `local.json`으로 복사하고 문제 폴더를 적어야 한다(`local.json`은 깃에 올리지 않는다). 실습 다섯 가지(자바 문법·카드 공부·튜닝·장애 대응·ERP 조회)의 내용과 채점 코드는 모두 여기 있다.

    node build.mjs                         # 웹 폴더 + 회사용 파일을 함께 만든다(회사용은 `local.json`의 company 폴더에도 놓인다)
    node test/node-judge.mjs               # 정답이 모두 통과하는지 확인
    node test/java-features.mjs            # 자주 쓰는 자바 기능이 되는지 확인
    node test/ora.mjs                      # 오라클 문법·함수·에러가 예상대로인지 확인
    node test/sql-judge.mjs                # SQL 정답이 돌고, 흔한 오답이 걸러지는지 확인
    node test/tune.mjs                     # SQL 튜닝 정답은 통과하고 오답은 걸러지는지 확인
    node test/syntax.mjs                   # 자바 문법 연습의 정답은 통과하고 빈칸·다른 방법은 걸러지는지 확인
    node test/cards.mjs                    # 카드가 온전한지, 카드의 자바가 컴파일되는지 확인
    node test/labs.mjs                     # 장애 시나리오의 모양, ERP 규칙 엔진·사전·평가 확인 (vv를 붙이면 못 푼 질문의 SQL도 보여 준다)
    node test/ui-qr.mjs <폴더>              # QR로 보내기 확인. 그 폴더에서 먼저 npm i playwright-core jsqr
    cd dist/web && npx vercel deploy --prod

문제·정답·숨은 테스트의 원본은 옵시디언 볼트의 `java-codingtest`, `oracle-codingtest` 폴더다(경로는 `local.json`).
대비 카테고리(코테 기본, 결제·정산 등)의 문제 번호와 순서는 `sets.mjs`에 있다. 회사 이름은 적지 않는다(적으면 빌드가 멈춘다).
SQL 숨은 데이터를 만드는 규칙과 걸러야 할 오답은 `oracle-codingtest/3_사이트/hidden.mjs`에 있다.

| 파일 | 하는 일 |
|---|---|
| `src/app.js`, `src/style.css` | 화면 (웹·회사용 공통) |
| `src/ide.js`, `src/ide.css` | IDE 모양 틀·메뉴·단축키·옵시디언 공유(회사용은 늘, 웹은 고른 브라우저만 읽는다) |
| `src/keys.js` | 이클립스와 같은 편집 단축키 (웹·회사용 공통). 한 줄 더하면 안내 창에도 나온다. 시험은 `test/ui-keys.js` |
| `src/wrong.js` | 풀이 시간, 틀린 실행 이력, 오답노트 (웹·회사용 공통) |
| `src/tune-data.js`, `src/tune.js` | SQL 튜닝 10문제(실행계획·채점 규칙)와 그 화면. 문제 원본은 볼트가 아니라 `tune-data.js`다 |
| `src/syntax-data.js`, `src/syntax.js` | 자바 문법 연습 10개와 그 화면(보고 치기·안 보고 치기) |
| `src/card-data.js`, `src/cards.js` | 개념 카드 84장과 그 화면(카드 넘기기·자바 고르기·뜻 고르기·직접 쓰기, 문제 보고 답 떠올리기) |
| `src/account.js`, `src/login.js` | 로그인과 기록 맞추기, 이 사이트에서 무엇을 읽고 쓰는지 |
| `src/labs.js` | 실습 등록표. 메뉴·탐색기·이전/다음·기록 옮기기가 이 목록을 돈다 |
| `src/incident-data.js`, `src/incident.js` | 장애 대응 시나리오 5개와 그 화면 |
| `src/erp-data.js`, `src/erp.js` | ERP 조회의 연습 데이터·기본 사전·규칙 엔진·평가 30문제와 그 화면 |
| `src/engine.js` | 컴파일·실행·채점·기록 저장 |
| `src/ora.js` | 오라클 SQL을 SQLite에서 돌리는 층(문법 변환, 함수, ORA- 에러) |
| `src/qr.js` | QR로 보내기(회사용은 인터넷 없이)와 휴대폰에서 받는 화면. 그리는 코드는 `vendor/qrcode.js` |
| `java/Main.java` | 브라우저 안에서 도는 채점기 |
| `vendor/` | TeaVM 자바 컴파일러, sql.js(SQLite) |
| `test/ui-*.js` | 웹판·회사용·SQL과 골든 화면 확인(Playwright, 127.0.0.1:8399에 띄우고 실행) |

## 기록 옮기기

로그인하지 않으면 기록은 브라우저마다 따로 남는다. [기록 복사]가 만드는 글은 `COTE1.(gzip을 base64로).END`이고 [기록 붙여넣기]가 합친다(`engine.pack`, `engine.unpack`, `engine.restore`). 여러 번 넣어도 겹치지 않는다. 같은 문제의 코드가 두 기기에서 다르면 받는 쪽 코드를 남기고 몇 개인지 알려 준다. 단, 전에 받은 뒤 고치지 않은 코드·메모·오답 원인은 새것으로 바꾼다(`came`).

**QR로 보내기**: 보내는 PC에는 인터넷이 필요 없다. 새로 생기거나 바뀐 것만(`engine.packNew`, 보낸 표시는 `qr.sent`) gzip으로 줄여 `웹주소#/in/묶음.번호.장수.숫자`로 만들고 QR로 그린다. 휴대폰이 그 주소를 열면 조각을 모아(`qr.in`) 합친다. `#` 뒤는 서버로 가지 않는다. 웹 주소가 바뀌면 `src/qr.js`의 `HOME`도 바꾸고, 이 모양을 바꾸면 회사용과 웹을 함께 새로 올린다.

## 실습 늘리기

| 늘리고 싶은 것 | 고칠 곳 |
|---|---|
| 새 실습(메뉴에 하나 더) | `src/이름.js`에서 `Labs.add({...})`를 부르고 `build.mjs`의 `LAB_FILES`에 파일 이름을 적는다. 칸의 뜻은 `src/labs.js` 맨 위 |
| 자바 문법 | `src/syntax-data.js`의 목록에 하나 더한다. id는 바꾸지 않는다 |
| 개념 카드 | `src/card-data.js`의 `GROUPS`에 줄을 더한다. id는 바꾸지 않는다 |
| 장애 시나리오 | `src/incident-data.js`의 목록에 하나 더한다. `node test/labs.mjs`가 빠진 칸을 알려 준다 |
| 장애 자료의 새 모양(그래프 등) | `src/incident.js`의 `VIEW`와 `src/incident-data.js`의 `check`에 있는 종류 이름 |
| ERP 테이블 | `src/erp-data.js`의 `TABLES`와 `ROWS` |
| 사전에 등록할 수 있는 종류 | `src/erp-data.js`의 `KINDS`(등록 창의 칸이 저절로 생긴다)와 `ask` |
| 질문을 SQL로 바꾸는 방법(예: AI API) | `src/erp-data.js`의 `ENGINES`. API 키는 공개 주소에 올라가므로 이 파일에 적지 않는다 |
| 평가 문제 | 화면의 "이 질문을 평가에 추가", 또는 `src/erp-data.js`의 `EVAL` |

연습 데이터는 모두 지어낸 것이다. 회사 실데이터는 넣지 않는다.

## 로그인

아이디 하나로 영어 연습장, 코테 연습장, 하루 한 생각, 면접 말하기에 모두 로그인한다. 서버와 DB는 영어 연습장 것 하나이고, `vercel.json`의 `rewrites`가 `/api`를 그리로 넘긴다. 그래서 이 사이트에는 비밀 값이 없다.

- `src/account.js`: 로그인 칸과 기록 맞추기. 세 사이트가 똑같은 파일을 쓴다. 고치면 `thought-site`, `interview-site`, `cote-site`에 같이 넣는다.
- `src/scope.js`, `src/scope.css`: [기록] 맨 위의 '기록되는 범위' 판(언제부터, 어디까지 저장, 무엇이 남나). 네 사이트(영어 포함)가 똑같은 파일을 쓴다. 고치면 네 곳에 같이 넣는다. 무엇을 세는지는 `src/app.js`의 `recordKinds`에 있고, 저장하는 것을 바꾸면 거기 설명도 맞춘다.
- 기록은 이 브라우저에 먼저 저장하고 계정에 뒤따라 올린다. 항목마다 마지막으로 맞춘 때의 표시(`base`)를 두어, 한쪽만 고치거나 지운 것은 그쪽을 따르고 양쪽이 고친 것만 합친다.
- 로그인하기 전에 공부한 기록은 계정에 합쳐지고, 겹치는 것은 한 번만 남는다. 로그아웃하면 이 브라우저의 기록은 비우고 계정에는 남는다.
- 구글·카카오·네이버·깃허브 단추는 영어 연습장의 Vercel 환경변수에 열쇠를 넣으면 저절로 나온다(영어 연습장 README).
