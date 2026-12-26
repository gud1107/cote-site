'use strict';
/* 장애 대응 시뮬레이터의 시나리오. 화면은 incident.js, 확인은 test/labs.mjs.
   시나리오는 데이터만 있다(함수 없음). 새로 만들려면 아래 모양으로 list에 하나 더 넣으면 된다.
     files: 열어 볼 자료 { key, group, name, kind, min(여는 데 드는 분), body 또는 columns·rows, clue(원인을 알려 주는 자료), note(끝난 뒤 보여 줄 설명) }
     steps: 차례로 고르는 단계 { key, ask, options: [[글, 맞나, 이유]] }. 단계 수는 자유다.
   kind는 incident.js의 VIEW 표에 있는 것: log(찾기 됨), text, java, sql, table.
   공개 주소에 올라가므로 실제 회사 이름과 실제 장애 내용은 적지 않는다. 모두 지어낸 상황이다. */
const Incident = (() => {
  /* 평소 로그 사이에 중요한 줄을 끼운다. lines: ['02:03:11 …'] 를 시각 순서로 섞는다 */
  const noisy = (day, from, to, every, make, lines) => {
    const sec = t => { const [h, m, s = 0] = t.split(':').map(Number); return h * 3600 + m * 60 + s; }, z = n => String(n).padStart(2, '0');
    const out = lines.map(l => [sec(l.slice(0, 8)), l.slice(9)]);
    for (let t = sec(from), i = 0; t < sec(to); t += every, i++) out.push([t, make(i)]);
    return out.map((x, i) => [...x, i]).sort((a, b) => a[0] - b[0] || a[2] - b[2]).map(([t, l]) => `${day} ${z(Math.floor(t / 3600))}:${z(Math.floor(t / 60) % 60)}:${z(t % 60)} ${l}`).join('\n');
  };
  const list = [
    {
      id: 'I01', level: 1, title: '새벽 정산 배치가 멈췄다', start: '02:40', par: 25,
      alert: '[알림] 정산 배치(SETTLE_DAILY)가 40분째 끝나지 않습니다. 평소에는 6분 걸립니다. 에러 알림은 없습니다.',
      impact: '06:00까지 끝나지 않으면 아침 정산 화면에 어제 금액이 나오지 않습니다.',
      files: [
        { key: 'batch', group: '애플리케이션', name: 'settle-batch.log', kind: 'log', min: 2, clue: true, note: '에러 없이 UPDATE 시작에서 멈췄습니다. 죽은 것이 아니라 기다리는 중이라는 뜻입니다.',
          body: noisy('2026-12-22', '01:58:00', '02:01:30', 15, i => `INFO  [batch-1] c.e.common.HealthCheck - ping ok (${i + 1})`, ['02:00:00 INFO  [batch-1] c.e.settle.SettleDailyJob - ==== SETTLE_DAILY 시작 (기준일 2026-12-21)', '02:00:04 INFO  [batch-1] c.e.settle.SettleReader - 대상 거래 48,211건 읽음', '02:01:52 INFO  [batch-1] c.e.settle.SettleWriter - 1/3 임시 테이블 적재 완료', '02:01:53 INFO  [batch-1] c.e.settle.SettleWriter - 2/3 가맹점 잔액 UPDATE 시작 (MERCHANT_BALANCE)']) },
        { key: 'server', group: '서버', name: 'top (배치 서버)', kind: 'text', min: 2, note: 'CPU와 메모리가 한가합니다. 계산하느라 느린 것이 아닙니다.',
          body: 'top - 02:41:10 up 87 days,  load average: 0.08, 0.05, 0.07\n%Cpu(s):  1.3 us,  0.4 sy, 98.1 id,  0.0 wa\nMiB Mem :  15884 total,   7210 free,   5102 used\n\n  PID USER   %CPU %MEM     TIME+ COMMAND\n 4127 batch   0.3 12.1   1:58.40 java -jar settle-batch.jar' },
        { key: 'session', group: 'DB', name: 'DB 세션과 대기', kind: 'table', min: 3, clue: true, note: 'SID 412(배치)가 SID 88을 기다립니다. SID 88은 5시간 넘게 아무것도 안 하면서 트랜잭션을 열어 둔 개인 PC입니다.',
          columns: ['SID', 'USERNAME', 'PROGRAM', 'STATUS', 'EVENT', 'BLOCKING_SESSION', 'LAST_CALL_ET'],
          rows: [[412, 'BATCH', 'JDBC Thin Client', 'ACTIVE', 'enq: TX - row lock contention', 88, 2358], [88, 'DEV_KIM', 'SQL 조회 도구 (개인 PC)', 'INACTIVE', 'SQL*Net message from client', null, 19140], [301, 'WEB', 'JDBC Thin Client', 'INACTIVE', 'SQL*Net message from client', null, 4], [305, 'WEB', 'JDBC Thin Client', 'INACTIVE', 'SQL*Net message from client', null, 11]] },
        { key: 'lock', group: 'DB', name: '잠긴 테이블', kind: 'table', min: 3, clue: true, note: 'SID 88이 어제 21:22부터 MERCHANT_BALANCE의 행을 잡고 있습니다.',
          columns: ['SID', 'OBJECT_NAME', 'LOCKED_MODE', 'START_TIME', 'USED_UNDO_REC'], rows: [[88, 'MERCHANT_BALANCE', 'Row-X (SX)', '2026-12-21 21:22:03', 3], [412, 'MERCHANT_BALANCE', 'Row-X (SX)', '2026-12-22 02:01:53', 1877]] },
        { key: 'disk', group: '서버', name: 'df -h', kind: 'text', min: 1, note: '디스크는 여유가 있습니다.', body: 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda2       100G   41G   59G  41% /\n/dev/sdb1       500G  212G  288G  43% /data' },
        { key: 'deploy', group: '변경 이력', name: '최근 배포', kind: 'table', min: 2, note: '최근 2주 동안 배치에 바뀐 것이 없습니다.', columns: ['일시', '대상', '내용', '담당'], rows: [['2026-12-18 20:10', '웹', '공지사항 팝업 문구 수정', '박'], ['2026-12-05 19:40', '배치', '정산 로그 문구 추가', '이']] }
      ],
      steps: [
        { key: 'cause', ask: '원인은 무엇인가요?', options: [
          ['처리할 거래가 평소보다 훨씬 많다', false, '48,211건을 읽는 일은 4초에 끝났습니다. 서버 CPU도 98%가 놀고 있습니다.'],
          ['배치 프로그램이 죽었다', false, '프로세스는 살아 있고 로그에 에러도 없습니다. 멈춘 자리가 UPDATE 시작이라는 점을 보세요.'],
          ['누군가 커밋하지 않은 수정이 같은 행을 잠그고 있다', true, '맞습니다. 배치(SID 412)가 SID 88의 행 잠금을 기다립니다. SID 88은 어젯밤 3행을 고치고 커밋도 롤백도 하지 않았습니다.'],
          ['디스크가 가득 차서 쓰지 못한다', false, '디스크는 41~43%만 쓰고 있습니다. 가득 찼다면 에러가 남습니다.']] },
        { key: 'action', ask: '지금 무엇을 먼저 하나요?', options: [
          ['배치를 강제로 끄고 다시 실행한다', false, '잠금이 그대로라 같은 자리에서 다시 멈춥니다. 배치가 하던 1,877행을 되돌리는 시간까지 듭니다.'],
          ['SID 88의 주인에게 확인해 커밋이나 롤백을 받고, 연락이 안 되면 승인을 받아 그 세션을 끊는다', true, '잠금이 풀리면 배치는 기다리던 자리에서 저절로 이어집니다. 세션을 끊으면 그 사람이 고친 3행은 취소되므로 먼저 확인하고 기록을 남깁니다.'],
          ['DB를 재기동한다', false, '잠금은 풀리지만 모든 서비스가 멈춥니다. 세션 하나 때문에 고를 방법이 아닙니다.'],
          ['끝날 때까지 기다린다', false, '행 잠금에는 기본 제한 시간이 없습니다. SID 88이 놓을 때까지 계속 기다립니다.']] },
        { key: 'prevent', ask: '다시 안 생기게 하려면 무엇이 가장 효과적인가요?', options: [
          ['배치 시각을 03시로 옮긴다', false, '밤새 열려 있는 세션이면 3시에도 똑같습니다.'],
          ['배치 서버의 CPU를 늘린다', false, 'CPU는 원인이 아니었습니다.'],
          ['개발자에게 조심하라고 공지한다', false, '필요하지만 그것만으로는 다시 생깁니다. 사람이 잊어도 막히는 장치가 필요합니다.'],
          ['운영 DB 직접 수정 권한을 줄이고, 잠금 대기가 5분을 넘으면 막은 세션까지 알림을 보낸다', true, '수정할 수 있는 사람을 줄이고, 생기더라도 40분이 아니라 5분 만에 알 수 있습니다. 배치의 UPDATE에 대기 제한 시간을 두는 방법도 함께 씁니다.']] }
      ],
      why: '에러가 없는데 멈췄다면 죽은 것이 아니라 기다리는 것일 때가 많습니다. 로그의 마지막 줄에서 무엇을 하다 멈췄는지 보고, DB라면 대기 이벤트와 막고 있는 세션을 확인합니다.',
      say: '배치가 에러 없이 멈춘 것을 보고 DB 대기 이벤트를 확인해, 커밋하지 않은 세션의 행 잠금을 찾아 해소했습니다.'
    },
    {
      id: 'I02', level: 1, title: '배치는 성공인데 결과가 0건', start: '08:50', par: 20,
      alert: '[문의] 회계팀: "어제 매출이 화면에 하나도 없어요." 배치 관리 화면에는 SUCCESS로 나옵니다.',
      impact: '10:00 매출 회의 자료를 만들 수 없습니다.',
      files: [
        { key: 'batch', group: '애플리케이션', name: 'sales-batch.log', kind: 'log', min: 2, clue: true, note: '마지막 실행의 기준일이 2027-12-27입니다. 1년 뒤 날짜라 0건이 나왔고, 0건도 성공으로 처리됐습니다.',
          body: ['2026-12-26 02:00:00 INFO  SalesDailyJob - 시작 기준일=2026-12-25', '2026-12-26 02:00:09 INFO  SalesDailyJob - 대상 1,187건', '2026-12-26 02:00:31 INFO  SalesDailyJob - 종료 SUCCESS (1,187건)', '2026-12-27 02:00:00 INFO  SalesDailyJob - 시작 기준일=2026-12-26', '2026-12-27 02:00:08 INFO  SalesDailyJob - 대상 1,204건', '2026-12-27 02:00:30 INFO  SalesDailyJob - 종료 SUCCESS (1,204건)', '2026-12-28 02:00:00 INFO  SalesDailyJob - 시작 기준일=2027-12-27', '2026-12-28 02:00:00 INFO  SalesDailyJob - 대상 0건', '2026-12-28 02:00:00 INFO  SalesDailyJob - 종료 SUCCESS (0건)'].join('\n') },
        { key: 'src', group: '소스', name: 'SalesDailyJob.java', kind: 'java', min: 4, clue: true, note: '대문자 YYYY는 달력 연도가 아니라 "그 주가 속한 연도"입니다. 12월 마지막 주는 다음 해 첫 주로 칩니다.',
          body: 'public class SalesDailyJob {\n\n    private static final SimpleDateFormat FMT = new SimpleDateFormat("YYYY-MM-dd", Locale.KOREA);\n\n    public void run() {\n        Calendar cal = Calendar.getInstance();\n        cal.add(Calendar.DATE, -1);                 // 어제\n        String baseDate = FMT.format(cal.getTime());\n        log.info("시작 기준일={}", baseDate);\n\n        List<Sales> list = mapper.selectSales(baseDate);\n        log.info("대상 {}건", list.size());\n        list.forEach(writer::write);\n        log.info("종료 SUCCESS ({}건)", list.size());\n    }\n}' },
        { key: 'data', group: 'DB', name: '원본 매출 건수', kind: 'table', min: 3, clue: true, note: '원본에는 12-27 매출 1,093건이 있습니다. 데이터가 없어서 0건인 것이 아닙니다.', columns: ['SALE_DATE', 'CNT'], rows: [['2026-12-25', 1187], ['2026-12-26', 1204], ['2026-12-27', 1093]] },
        { key: 'deploy', group: '변경 이력', name: '최근 배포', kind: 'table', min: 2, note: '이 배치는 3월 이후 바뀐 적이 없습니다. 코드가 아니라 날짜가 바뀌어 드러난 문제입니다.', columns: ['일시', '대상', '내용'], rows: [['2026-12-24 19:00', '웹', '연말 배너 등록'], ['2026-03-11 20:30', '배치', '매출 배치 신규 배포']] },
        { key: 'clock', group: '서버', name: 'date, 시각 동기화', kind: 'text', min: 1, note: '서버 시각은 맞습니다.', body: '$ date\nMon Dec 28 08:52:17 KST 2026\n$ chronyc tracking | grep "System time"\nSystem time     : 0.000012 seconds fast of NTP time' }
      ],
      steps: [
        { key: 'cause', ask: '원인은 무엇인가요?', options: [
          ['날짜 형식의 YYYY가 연말에 다음 해를 돌려줘서, 기준일이 1년 뒤가 됐다', true, '맞습니다. 2026-12-27은 일요일이고 그 주에 2027년 1월 1일이 들어 있습니다. YYYY(주 기준 연도)는 그 주를 2027년으로 봅니다. 달력 연도는 소문자 yyyy입니다.'],
          ['일요일이라 매출이 없었다', false, '원본 테이블에 12-27 매출이 1,093건 있습니다.'],
          ['서버 시각이 틀렸다', false, 'date 결과가 정확합니다. 로그의 시각도 맞는데 기준일만 틀렸습니다.'],
          ['최근 배포에서 매출 배치가 깨졌다', false, '매출 배치는 3월 이후 바뀌지 않았습니다.']] },
        { key: 'action', ask: '지금 무엇을 먼저 하나요?', options: [
          ['코드를 고쳐 배포한 뒤 내일 배치를 기다린다', false, '10시 회의에 쓸 수 없습니다. 급한 데이터부터 채웁니다.'],
          ['화면에 매출을 손으로 입력한다', false, '원본과 어긋나고, 나중에 다시 돌리면 두 번 들어갈 수 있습니다.'],
          ['기준일 2026-12-27을 직접 지정해 배치를 다시 돌리고, 1,093건이 맞는지 원본과 비교한다', true, '날짜를 밖에서 받을 수 있으면 코드 수정 없이 바로 복구됩니다. 원본 건수와 맞춰 보는 것까지가 복구입니다.'],
          ['배치 서버를 재시작한다', false, '다시 돌려도 같은 코드라 같은 날짜가 나옵니다.']] },
        { key: 'prevent', ask: '다시 안 생기게 하려면 무엇이 가장 효과적인가요?', options: [
          ['12월 마지막 주에는 사람이 직접 확인한다', false, '1년 뒤에 기억하기 어렵습니다.'],
          ['yyyy로 고치고 연말 날짜 테스트를 넣고, 대상이 0건이면 실패로 알림을 보낸다', true, '원인을 고치고, 다른 이유로 0건이 되어도 회계팀보다 먼저 압니다. 같은 YYYY를 쓴 곳이 더 있는지 전체 소스도 찾아봅니다.'],
          ['배치를 하루 두 번 돌린다', false, '두 번 다 같은 틀린 날짜로 돕니다.'],
          ['로그를 더 자세히 남긴다', false, '이번에도 로그에는 답이 있었습니다. 아무도 보지 않은 것이 문제였습니다.']] }
      ],
      why: 'SUCCESS는 "에러가 안 났다"는 뜻이지 "맞게 처리했다"는 뜻이 아닙니다. 건수와 기준일을 같이 봅니다. 아무것도 안 바꿨는데 생긴 문제라면 날짜, 데이터 양, 인증서 만료처럼 시간이 지나며 바뀌는 것을 의심합니다.',
      say: '성공으로 끝난 배치의 기준일을 확인해 날짜 형식(YYYY) 오류를 찾고, 0건이면 알림이 가도록 바꿨습니다.'
    },
    {
      id: 'I03', level: 2, title: '정산 금액이 정확히 두 배', start: '09:10', par: 25,
      alert: '[문의] 가맹점: "오늘 받을 정산금이 두 배로 나와요." 비슷한 문의가 3건 더 들어왔습니다.',
      impact: '11:00에 정산금이 자동으로 이체됩니다. 그 전에 막아야 합니다.',
      files: [
        { key: 'batch', group: '애플리케이션', name: 'settle-batch.log', kind: 'log', min: 2, clue: true, note: '첫 실행은 저장까지 끝낸 뒤 메일에서 실패했습니다. 재시도가 처음부터 다시 돌며 한 번 더 저장했습니다.',
          body: ['2026-12-22 02:00:00 INFO  SettleDailyJob - 시작 기준일=2026-12-21 (시도 1)', '2026-12-22 02:03:40 INFO  SettleWriter   - SETTLE 테이블에 320건 저장, 커밋', '2026-12-22 02:03:41 INFO  MailSender     - 결과 메일 발송', '2026-12-22 02:04:11 ERROR MailSender     - java.net.SocketTimeoutException: connect timed out', '2026-12-22 02:04:11 ERROR SettleDailyJob - 실패. 5분 뒤 다시 시도합니다', '2026-12-22 02:09:11 INFO  SettleDailyJob - 시작 기준일=2026-12-21 (시도 2)', '2026-12-22 02:12:55 INFO  SettleWriter   - SETTLE 테이블에 320건 저장, 커밋', '2026-12-22 02:12:56 INFO  MailSender     - 결과 메일 발송', '2026-12-22 02:12:57 INFO  SettleDailyJob - 종료 SUCCESS'].join('\n') },
        { key: 'settle', group: 'DB', name: '정산 테이블', kind: 'table', min: 3, clue: true, note: '같은 가맹점, 같은 기준일의 행이 두 개씩 있고 만든 시각만 다릅니다.', columns: ['SETTLE_ID', 'MERCHANT_ID', 'BASE_DATE', 'AMOUNT', 'CREATED_AT'], rows: [[90011, 'M001', '2026-12-21', 1250000, '2026-12-22 02:03:40'], [90331, 'M001', '2026-12-21', 1250000, '2026-12-22 02:12:55'], [90012, 'M002', '2026-12-21', 430000, '2026-12-22 02:03:40'], [90332, 'M002', '2026-12-21', 430000, '2026-12-22 02:12:55'], [90013, 'M003', '2026-12-21', 88000, '2026-12-22 02:03:40'], [90333, 'M003', '2026-12-21', 88000, '2026-12-22 02:12:55']] },
        { key: 'tx', group: 'DB', name: '원본 거래 합계', kind: 'table', min: 3, clue: true, note: '원본 거래 합계는 한 배입니다. 거래가 두 번 들어온 것이 아닙니다.', columns: ['MERCHANT_ID', 'TX_DATE', 'SUM_AMOUNT', 'CNT'], rows: [['M001', '2026-12-21', 1250000, 41], ['M002', '2026-12-21', 430000, 17], ['M003', '2026-12-21', 88000, 6]] },
        { key: 'src', group: '소스', name: 'SettleMapper.xml', kind: 'sql', min: 4, clue: true, note: 'INSERT만 있습니다. 이미 있는 날짜인지 보지 않아 돌릴 때마다 쌓입니다.', body: "INSERT INTO SETTLE (SETTLE_ID, MERCHANT_ID, BASE_DATE, AMOUNT, CREATED_AT)\nSELECT SETTLE_SEQ.NEXTVAL, MERCHANT_ID, #{baseDate}, AMT, SYSDATE\n  FROM (SELECT MERCHANT_ID, SUM(AMOUNT) AS AMT\n          FROM TX\n         WHERE TX_DATE = #{baseDate}\n         GROUP BY MERCHANT_ID)" },
        { key: 'web', group: '애플리케이션', name: '정산 화면 접속 기록', kind: 'text', min: 2, note: '화면은 조회만 했습니다.', body: '09:02:11 GET /settle?merchant=M001 200 41ms\n09:04:37 GET /settle?merchant=M002 200 38ms\n09:05:02 GET /settle?merchant=M001 200 40ms' }
      ],
      steps: [
        { key: 'cause', ask: '원인은 무엇인가요?', options: [
          ['거래가 두 번씩 들어왔다', false, '원본 거래 합계(M001 1,250,000원)는 정상입니다. 정산 테이블에만 두 줄씩 있습니다.'],
          ['화면이 금액을 두 번 더한다', false, '테이블에 이미 두 줄씩 저장돼 있습니다. 화면은 있는 대로 보여 줬습니다.'],
          ['저장까지 끝난 배치가 메일 때문에 실패로 처리돼, 처음부터 다시 돌며 한 번 더 저장했다', true, '맞습니다. 시도 1이 02:03:40에 커밋했고, 시도 2가 02:12:55에 같은 320건을 또 저장했습니다.'],
          ['가맹점이 정산을 두 번 신청했다', false, '정산은 배치가 만듭니다. 접속 기록에도 조회만 있습니다.']] },
        { key: 'action', ask: '지금 무엇을 먼저 하나요?', options: [
          ['11:00 자동 이체를 먼저 멈추고, 두 번째로 저장된 320건을 확인해 지운다', true, '돈이 나가면 되돌리기 어렵습니다. 이체를 막아 시간을 번 다음, 지울 행을 SELECT로 먼저 확인하고 원본 합계와 맞춰 봅니다.'],
          ['중복된 행부터 바로 DELETE 한다', false, '확인하다 11시가 지나면 두 배가 이체됩니다. 먼저 이체를 막고, 지우기 전에 대상을 확인합니다.'],
          ['배치를 한 번 더 돌린다', false, 'INSERT만 있는 배치라 세 배가 됩니다.'],
          ['메일 서버를 고친다', false, '필요한 일이지만 지금 급한 것은 11시 이체입니다.']] },
        { key: 'prevent', ask: '다시 안 생기게 하려면 무엇이 가장 효과적인가요?', options: [
          ['재시도 기능을 없앤다', false, '일시적인 문제에도 사람이 새벽에 일어나야 합니다. 다시 돌려도 괜찮게 만드는 편이 낫습니다.'],
          ['메일 제한 시간을 30초에서 5분으로 늘린다', false, '메일이 완전히 막히면 똑같이 실패하고 다시 저장합니다.'],
          ['가맹점에 금액을 확인하라고 안내한다', false, '문제를 고객이 찾게 됩니다.'],
          ['그날 결과를 지우고 다시 넣는 방식으로 바꾸고, (가맹점, 기준일)에 UNIQUE를 걸고, 메일 실패는 정산 실패로 보지 않는다', true, '몇 번을 돌려도 결과가 같아집니다(멱등성). 코드가 틀려도 UNIQUE가 마지막으로 막습니다.']] }
      ],
      why: '정확히 두 배라면 "같은 일을 두 번 했다"를 먼저 의심합니다. 배치는 언젠가 다시 돌게 되므로 처음부터 두 번 돌려도 같은 결과가 나오게 만듭니다. 그리고 원인을 찾기 전에 피해가 커지는 것부터 멈춥니다.',
      say: '재실행으로 중복 저장된 정산을 찾아 이체를 먼저 멈췄고, 삭제 후 재집계와 UNIQUE 제약으로 다시 돌려도 결과가 같게 만들었습니다.'
    },
    {
      id: 'I04', level: 2, title: '점심 뒤부터 화면이 점점 안 열린다', start: '14:20', par: 30,
      alert: '[알림] 웹 응답 시간 30초 초과. 13시쯤부터 느려지다가 지금은 대부분의 화면이 에러입니다.',
      impact: '전 직원이 ERP를 쓰지 못하고 있습니다.',
      files: [
        { key: 'app', group: '애플리케이션', name: 'erp-web.log', kind: 'log', min: 2, clue: true, note: '커넥션 풀이 바닥났습니다. 그 전에 나온 leak 경고가 ExcelService를 가리킵니다.',
          body: noisy('2026-12-22', '13:00:00', '14:20:00', 97, i => `INFO  [exec-${i % 9 + 1}] AccessLog - GET /${['slip/list', 'vendor/list', 'main', 'budget'][i % 4]} 200`, ['13:12:45 WARN  [housekeeper] HikariPool-1 - Connection leak detection triggered for conn12 on thread exec-7, stack trace follows', '13:12:45 WARN      at com.example.erp.excel.ExcelService.download(ExcelService.java:22)', '13:41:03 WARN  [housekeeper] HikariPool-1 - Connection leak detection triggered for conn31 on thread exec-2, stack trace follows', '13:41:03 WARN      at com.example.erp.excel.ExcelService.download(ExcelService.java:22)', '14:11:20 ERROR [exec-4] HikariPool-1 - Connection is not available, request timed out after 30000ms.', '14:11:52 ERROR [exec-8] HikariPool-1 - Connection is not available, request timed out after 30000ms.', '14:19:30 ERROR [exec-1] HikariPool-1 - Connection is not available, request timed out after 30000ms.']) },
        { key: 'session', group: 'DB', name: 'DB 세션 요약', kind: 'table', min: 3, clue: true, note: '웹이 쓰는 50개가 모두 INACTIVE입니다. DB는 한가하고, 웹이 빌려 간 연결을 돌려주지 않는 것입니다.', columns: ['USERNAME', 'STATUS', 'CNT', 'MAX_LAST_CALL_ET'], rows: [['WEB', 'INACTIVE', 50, 4310], ['BATCH', 'INACTIVE', 2, 600]] },
        { key: 'server', group: '서버', name: 'top (웹 서버)', kind: 'text', min: 2, note: 'CPU와 메모리는 여유가 있습니다.', body: 'top - 14:21:40 up 31 days,  load average: 0.42, 0.51, 0.47\n%Cpu(s):  4.1 us,  1.0 sy, 94.6 id\nMiB Mem :  32010 total,  12044 free,  15320 used' },
        { key: 'deploy', group: '변경 이력', name: '최근 배포', kind: 'table', min: 2, clue: true, note: '오늘 12:30에 엑셀 다운로드를 고쳐 배포했습니다. 느려지기 시작한 시각과 맞습니다.', columns: ['일시', '대상', '내용', '담당'], rows: [['2026-12-22 12:30', '웹', '전표 엑셀 다운로드 속도 개선 (ExcelService)', '최'], ['2026-12-15 20:00', '웹', '예산 화면 문구 수정', '박']] },
        { key: 'src', group: '소스', name: 'ExcelService.java', kind: 'java', min: 4, clue: true, note: '22번째 줄에서 연결을 직접 빌리고 close가 없습니다. 다운로드 한 번마다 연결이 하나씩 사라집니다.',
          body: 'package com.example.erp.excel;\n\nimport java.io.IOException;\nimport java.io.OutputStream;\nimport java.sql.*;\nimport javax.sql.DataSource;\n\n/** 전표 엑셀 다운로드 */\npublic class ExcelService {\n\n    private final DataSource dataSource;\n    private final ExcelWriter writer;\n\n    public ExcelService(DataSource dataSource, ExcelWriter writer) {\n        this.dataSource = dataSource;\n        this.writer = writer;\n    }\n\n    public void download(String month, OutputStream out) throws SQLException, IOException {\n        String sql = "SELECT SLIP_NO, SLIP_DATE, AMOUNT FROM SLIP WHERE SLIP_MONTH = ?";\n        // 한 건씩 바로 쓰려고 매퍼 대신 직접 조회한다\n        Connection con = dataSource.getConnection();\n        PreparedStatement ps = con.prepareStatement(sql);\n        ps.setString(1, month);\n        ResultSet rs = ps.executeQuery();\n        while (rs.next()) {\n            writer.row(out, rs.getString(1), rs.getDate(2), rs.getLong(3));\n        }\n        out.flush();\n    }\n}' }
      ],
      steps: [
        { key: 'cause', ask: '원인은 무엇인가요?', options: [
          ['DB가 느려서 조회가 밀렸다', false, 'WEB 세션 50개가 모두 INACTIVE입니다. DB는 할 일이 없습니다.'],
          ['접속자가 갑자기 늘었다', false, 'CPU는 94%가 놀고, 접속 기록의 간격도 평소와 같습니다.'],
          ['메모리가 부족하다', false, '12GB가 남아 있고 OutOfMemoryError도 없습니다.'],
          ['엑셀 다운로드가 DB 연결을 빌리고 돌려주지 않아 풀이 바닥났다', true, '맞습니다. 12:30 배포 뒤로 다운로드할 때마다 연결이 하나씩 새서 50개가 다 찼습니다. 남은 화면은 연결을 30초 기다리다 에러가 납니다.']] },
        { key: 'action', ask: '지금 무엇을 먼저 하나요?', options: [
          ['연결 수를 50개에서 200개로 늘린다', false, '새는 구멍은 그대로라 몇 시간 뒤 다시 막힙니다. DB에 부담도 커집니다.'],
          ['12:30 배포를 이전 버전으로 되돌리고 웹을 재기동한다', true, '원인으로 보이는 변경을 되돌리는 것이 가장 빠르고 안전합니다. 재기동하면 새어 나간 연결도 회수됩니다. 수정본은 확인한 뒤에 올립니다.'],
          ['ExcelService를 바로 고쳐 운영에 올린다', false, '전 직원이 기다리는 중에 확인 안 된 코드를 올리면 두 번째 장애가 될 수 있습니다. 되돌린 뒤에 고칩니다.'],
          ['DB를 재기동한다', false, 'DB는 정상입니다. 다른 시스템까지 멈춥니다.']] },
        { key: 'prevent', ask: '다시 안 생기게 하려면 무엇이 가장 효과적인가요?', options: [
          ['매일 새벽 웹 서버를 재기동한다', false, '새는 속도가 빨라지면 낮에 다시 막힙니다. 원인을 숨길 뿐입니다.'],
          ['엑셀 다운로드 기능을 없앤다', false, '업무에 필요한 기능입니다. 고치면 됩니다.'],
          ['try-with-resources로 닫고, 풀 사용량 80%와 leak 경고에 알림을 걸고, 업무 시간 배포를 피한다', true, '예외가 나도 닫히고, 이번처럼 13:12에 이미 나온 경고를 한 시간 먼저 알 수 있습니다.'],
          ['제한 시간을 30초에서 5분으로 늘린다', false, '사용자가 5분을 기다린 뒤 에러를 보게 됩니다.']] }
      ],
      why: '"점점" 느려지면 무언가 새고 있을 때가 많습니다(연결, 메모리, 디스크). 언제부터인지와 그때 무엇이 바뀌었는지를 나란히 놓으면 빨리 좁혀집니다. 복구는 고치기보다 되돌리기가 먼저입니다.',
      say: '풀 고갈 로그와 배포 시각을 맞춰 보고 커넥션 누수를 찾아, 먼저 배포를 되돌려 복구한 뒤 코드를 고쳤습니다.'
    },
    {
      id: 'I05', level: 3, title: '거래처에 같은 돈이 두 번 나갔다', start: '16:05', par: 35,
      alert: '[문의] 자금팀: "한 거래처에 3,000,000원이 두 번 이체됐어요. ERP에는 한 건만 있어요."',
      impact: '오늘 예약된 이체가 아직 214건 남아 있고, 16:30에 다음 묶음이 나갑니다.',
      files: [
        { key: 'app', group: '애플리케이션', name: 'transfer.log', kind: 'log', min: 2, clue: true, note: '첫 요청은 응답을 못 받았을 뿐 실패했다는 뜻이 아닙니다. 3초 뒤 새 요청번호로 다시 보냈습니다.',
          body: noisy('2026-12-22', '15:28:00', '15:36:00', 41, i => `INFO  TransferClient - 이체 응답 reqNo=${77100 + i} result=OK 0.8s`, ['15:31:02 INFO  TransferClient - 이체 요청 payId=P5512 reqNo=88201 amount=3000000', '15:31:12 WARN  TransferClient - payId=P5512 reqNo=88201 응답 없음(10초). 다시 시도합니다', '15:31:15 INFO  TransferClient - 이체 요청 payId=P5512 reqNo=88202 amount=3000000', '15:31:16 INFO  TransferClient - 이체 응답 payId=P5512 reqNo=88202 result=OK', '15:31:16 INFO  PaymentService - payId=P5512 상태 변경 지급완료']) },
        { key: 'pay', group: 'DB', name: 'ERP 지급 내역', kind: 'table', min: 3, note: 'ERP에는 마지막으로 성공한 요청번호만 남았습니다. 그래서 한 건으로 보입니다.', columns: ['PAY_ID', 'VENDOR_ID', 'AMOUNT', 'STATUS', 'REQ_NO'], rows: [['P5511', 'V020', 450000, '지급완료', 88200], ['P5512', 'V031', 3000000, '지급완료', 88202], ['P5513', 'V007', 1200000, '예약', null]] },
        { key: 'bank', group: '외부 기관', name: '은행 거래 내역', kind: 'table', min: 5, clue: true, note: '은행은 88201도 15:31:13에 처리했습니다. 우리가 포기한 지 1초 뒤입니다.', columns: ['거래시각', '요청번호', '받는 곳', '금액', '결과'], rows: [['15:30:40', 88200, 'V020', 450000, '정상'], ['15:31:13', 88201, 'V031', 3000000, '정상'], ['15:31:16', 88202, 'V031', 3000000, '정상']] },
        { key: 'src', group: '소스', name: 'TransferClient.java', kind: 'java', min: 4, clue: true, note: '재시도할 때마다 nextReqNo()로 새 번호를 만듭니다. 은행은 같은 이체인지 알 수 없습니다.', body: 'public Result transfer(Payment p) {\n    for (int i = 0; i < 3; i++) {\n        long reqNo = seq.nextReqNo();          // 요청마다 새 번호\n        try {\n            return bank.send(reqNo, p.getAccount(), p.getAmount(), TIMEOUT_10S);\n        } catch (TimeoutException e) {\n            log.warn("payId={} reqNo={} 응답 없음(10초). 다시 시도합니다", p.getId(), reqNo);\n            sleep(3000);\n        }\n    }\n    throw new TransferFailedException(p.getId());\n}' },
        { key: 'net', group: '서버', name: '은행 연계 응답 시간', kind: 'table', min: 2, clue: true, note: '15:31에 은행 응답이 11초까지 늘었습니다. 우리 제한 시간 10초보다 깁니다.', columns: ['시각', '평균(초)', '최대(초)'], rows: [['15:29', 0.8, 1.4], ['15:30', 0.9, 2.1], ['15:31', 2.7, 11.0], ['15:32', 1.0, 3.2]] },
        { key: 'user', group: '애플리케이션', name: '지급 화면 클릭 기록', kind: 'text', min: 2, note: '담당자는 한 번만 눌렀습니다.', body: '15:30:58 user=finance02 POST /payments/execute payId=P5512 (1회)\n15:31:16 user=finance02 GET  /payments/P5512 200' }
      ],
      steps: [
        { key: 'cause', ask: '원인은 무엇인가요?', options: [
          ['담당자가 이체 버튼을 두 번 눌렀다', false, '클릭 기록은 1회입니다. 요청 두 개는 프로그램이 만들었습니다.'],
          ['응답이 늦은 요청을 실패로 보고, 새 번호로 다시 보냈다', true, '맞습니다. 첫 요청도 은행에서는 15:31:13에 처리됐습니다. 번호가 달라 은행은 별개의 이체로 봤습니다.'],
          ['은행이 같은 요청을 두 번 처리했다', false, '은행 내역의 요청번호가 88201과 88202로 다릅니다. 은행은 받은 대로 처리했습니다.'],
          ['ERP에 같은 지급이 두 건 등록됐다', false, 'ERP에는 P5512 한 건뿐입니다.']] },
        { key: 'action', ask: '지금 무엇을 먼저 하나요?', options: [
          ['거래처에 전화해 3,000,000원을 돌려받는다', false, '필요한 일이지만 25분 뒤 214건이 더 나갑니다. 같은 일이 또 생기는 것부터 막습니다.'],
          ['제한 시간을 60초로 늘려 바로 배포한다', false, '61초 걸리면 같은 일이 생깁니다. 확인 없이 급하게 배포하는 위험도 있습니다.'],
          ['P5512를 ERP에서 취소 처리한다', false, '실제로는 두 번 나갔는데 ERP에는 0건이 되어 더 어긋납니다.'],
          ['16:30 이체를 멈추고, 오늘 응답이 없었던 요청을 모두 은행 내역과 맞춰 본다', true, '더 나가는 것을 막고, 다른 거래처에도 두 번 나갔는지 찾습니다. 그다음 자금팀과 함께 돌려받는 절차를 밟습니다.']] },
        { key: 'prevent', ask: '다시 안 생기게 하려면 무엇이 가장 효과적인가요?', options: [
          ['지급 건마다 번호 하나를 고정해 재시도에도 같은 번호를 쓰고, 응답이 없으면 결과 조회부터 한다', true, '같은 번호면 은행이 중복을 알아볼 수 있습니다(멱등키). 응답 없음은 실패가 아니라 "모름"이므로 다시 보내기 전에 조회합니다. 매일 은행 내역과 맞춰 보는 대사도 함께 둡니다.'],
          ['재시도 횟수를 3번에서 2번으로 줄인다', false, '이번에도 두 번째 요청에서 생겼습니다.'],
          ['이체 담당자를 두 명으로 늘린다', false, '사람이 두 번 누른 문제가 아닙니다.'],
          ['ERP 화면에 요청번호를 보여 준다', false, '알아보기는 쉬워지지만 막지는 못합니다.']] }
      ],
      why: '외부 요청의 결과는 성공, 실패, 모름 세 가지입니다. 응답이 없으면 "모름"이고, 돈이 걸린 요청에서 모름을 실패로 다루면 두 번 나갑니다. 번호를 고정하고, 조회로 확인하고, 하루에 한 번 서로의 기록을 맞춰 봅니다.',
      say: '응답이 없는 요청을 실패로 보고 다시 보낸 것이 원인임을 은행 내역과 맞춰 찾았고, 지급 건마다 고정된 요청번호와 결과 조회를 넣는 방향으로 재발을 막았습니다.'
    }
  ];
  const byId = Object.fromEntries(list.map(p => [p.id, p]));
  /* 시나리오 모양 검사. 틀린 점을 글로 돌려준다. 나중에 직접 만든 시나리오를 받을 때도 쓴다 */
  function check(s) {
    const no = [], need = (ok, t) => { if (!ok) no.push(t); };
    need(['id', 'title', 'start', 'alert', 'impact', 'why', 'say'].every(k => typeof s[k] === 'string' && s[k]), '글자 칸이 비었음');
    need(/^\d\d:\d\d$/.test(s.start), '시작 시각'); need(s.par > 0, '목표 시간');
    need(Array.isArray(s.files) && s.files.length >= 3 && new Set(s.files.map(f => f.key)).size === s.files.length, '자료 3개 이상, 이름 겹침 없음');
    for (const f of s.files || []) need(['log', 'text', 'java', 'sql', 'table'].includes(f.kind) && f.min > 0 && (f.kind === 'table' ? f.rows.every(r => r.length === f.columns.length) : typeof f.body === 'string') && f.note, '자료 ' + f.key);
    need((s.files || []).some(f => f.clue), '단서 자료'); need(s.steps?.length > 0, '단계');
    for (const t of s.steps || []) need(t.options.length > 1 && t.options.filter(o => o[1]).length === 1 && t.options.every(o => o[0] && o[2]), '단계 ' + t.key);
    return no;
  }
  return { list, byId, check };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Incident;
