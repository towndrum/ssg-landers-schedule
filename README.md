# SSG 랜더스 2027 경기 일정 사이트

지인끼리 보는 SSG 랜더스 일정 사이트예요. GitHub 하나로 무료로 돌아가요.

- **사이트**: GitHub Pages (무료 호스팅)
- **자동 업데이트**: GitHub Actions가 정해진 시간마다 아래를 받아와요
  - KBO 전체 경기 결과 → 달력 결과, 리그 순위, SSG 순위 추이 (시즌 중 매일 밤 3번)
  - SSG 랜더스 소식 (구단 유튜브 + 뉴스 헤드라인), 랜더스필드 10일 날씨 (매일 2번, 오전 8:20 · 오후 4:20)
  - 날씨는 사이트를 열 때마다 실시간 예보도 직접 받아 와요
  - 캘린더 구독 파일 `ssg-landers-2027.ics`
- **순위·시즌 전적**은 2027 시즌 첫 경기가 끝나기 전까지 2026 시즌 최종 기록(KBO 공식)을 보여 주고, 첫 경기 결과가 들어오면 자동으로 2027 기록으로 바뀌어요.
- **직관 기록**은 보는 사람 각자의 휴대폰·PC 브라우저에 저장돼요.

## 폴더 구성

```
index.html                  사이트 (이 파일 하나가 화면 전부)
ssg-landers-2027.ics        캘린더 구독 파일 (자동 생성)
data/schedule.json          SSG 경기 일정 ← 잔여 일정 나오면 여기에 추가
data/overrides.json         직접 고치는 값 (틀린 결과, 중계, 투수, 메모)
data/league.json            리그 전체 경기 결과 (자동)
data/news.json              구단 소식 (자동)
data/weather.json           구장 날씨 (자동, 사이트가 실시간 예보를 못 받을 때 대신 써요)
data/lastseason.json        2026 시즌 최종 기록 (2027 첫 경기 전까지 순위·전적에 보여 줘요)
scripts/update-data.mjs     자동 업데이트 스크립트
.github/workflows/update-results.yml   자동 실행 시간표
```

## 처음 한 번만 하는 설정 (10분)

1. **GitHub 가입** 후 오른쪽 위 `+` → **New repository**
   - 이름 예: `ssg-2027`
   - **Public** 으로 만들어요 (무료 계정은 Public 저장소만 Pages를 쓸 수 있어요)
2. 새 저장소 화면에서 **uploading an existing file** 을 눌러 압축을 푼 폴더 안의 파일과 폴더를 전부 끌어다 놓고 **Commit changes**
   - `.github` 폴더가 꼭 같이 올라가야 자동 업데이트가 돌아요. 안 보이면 탐색기에서 "숨긴 항목 표시"를 켜세요.
   - 그래도 안 올라가면 **Add file → Create new file** 에서 이름 칸에 `.github/workflows/update-results.yml` 을 적고 파일 내용을 붙여 넣으면 돼요.
3. **Settings → Pages** → Source: `Deploy from a branch`, Branch: `main` / `/(root)` → **Save**
   - 1~2분 뒤 `https://내아이디.github.io/ssg-2027/` 주소가 생겨요. 이 주소를 지인들에게 공유하면 돼요.
4. **Settings → Actions → General** → 맨 아래 **Workflow permissions** 를 `Read and write permissions` 로 바꾸고 **Save**
5. **Actions** 탭 → `결과·소식·날씨 자동 업데이트` → **Run workflow** 를 한 번 눌러 잘 도는지 확인해요.
   초록 체크가 뜨고 `data/news.json` 이 채워지면 성공이에요.

## 평소에 할 일

거의 없어요. 필요할 때만 아래처럼 해요.

### 결과가 틀렸거나 빠졌을 때, 중계·투수·메모를 넣고 싶을 때
GitHub에서 `data/overrides.json` 을 열고 연필 아이콘으로 고친 뒤 **Commit changes**. 1~2분 뒤 사이트에 반영돼요.

```json
"games": {
  "2027-03-20": { "st": "end", "ss": 5, "os": 3, "time": "14:00", "tv": "SPOTV", "wp": "김광현", "mvp": "최정", "memo": "개막전 승리" },
  "2027-04-02": { "st": "rain" }
}
```
- `st`: `end` 경기 종료, `rain` 취소
- `ss`: SSG 점수, `os`: 상대 점수
- 여기 적은 값이 자동 결과보다 우선해요. 순위표에도 반영돼요.

### 며칠 동안 결과가 안 들어왔을 때
Actions 탭 → **Run workflow** → `며칠 전 경기까지` 칸에 예: `10` → 실행. 지난 10일치를 다시 받아요.

### 8월 16일 이후 잔여 일정이 나왔을 때
`data/schedule.json` 의 `series` 에 한 줄씩 추가해요 (`opp`: 롯데·두산·한화·KIA·키움·KT·NC·LG·삼성, `venue`: 인천·수원·창원·사직·광주·잠실·고척·대구·대전).
```json
{"from": "2027-08-17", "to": "2027-08-19", "home": true, "opp": "LG", "venue": "인천"}
```
일정표 사진을 Claude에게 주면 이 줄들을 만들어 줄 수 있어요.

## 알아두면 좋은 점

- 경기 결과는 **TheSportsDB 무료 API** 에서 받아요. 무료라 가끔 늦게 올라오거나 빠질 수 있어서, 하루 세 번(밤 10:10, 11:10, 새벽 0:40) 확인하고 지난 3일치도 매번 다시 확인해요. 그래도 틀리면 `overrides.json` 으로 고치면 돼요.
- GitHub의 예약 실행은 몇 분~수십 분 늦게 시작될 때가 있어요.
- 저장소에 60일 동안 아무 변화가 없으면 GitHub가 예약 실행을 멈출 수 있어요. 소식·날씨가 매일 커밋되니 보통은 괜찮지만, 멈췄다면 Actions 탭에서 **Enable workflow** 를 눌러 다시 켜요.
- 소식은 구단 공식 유튜브(SSG랜더스)와 구글 뉴스 검색 결과의 **제목과 링크만** 보여 줘요.
- 날씨는 Open-Meteo 무료 예보예요. 우천 취소 여부는 구단 공지를 확인하세요.
- 팀 엠블럼은 공식 로고가 아닌 팀 컬러 표시예요.
- 컴퓨터에서 `index.html` 을 더블클릭하면 데이터를 못 읽어서 빈 화면이 나와요. 미리 보려면 폴더에서 `python -m http.server` 를 실행하고 `http://localhost:8000` 으로 열거나, 그냥 GitHub Pages 주소로 보세요.
