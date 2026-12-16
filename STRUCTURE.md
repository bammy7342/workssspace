# worksspace — 구조 설계서

생각을 작업으로 키우는 개인 작업공간. 공간은 **서재 · 가게 · 시장** 3개.
1단계 혼자 사용 → 2단계 서버와 계정 → 그 뒤 프로필·공유·소통.

- 기술: HTML / CSS / JS 그대로 (프레임워크, 빌드 도구, 설치할 것 없음)
- 저장: 먼저 브라우저 localStorage. 구글로 로그인하면 서버(Supabase)에도 (7장). 관리자가 허락한 계정만
- 실행: 웹사이트(GitHub Pages)로 열거나, 크롬에서 설치해 앱으로 열기. 둘은 같은 파일이고 같은 브라우저면 저장된 글도 같음 (ES 모듈이라 `file://`로는 안 열림)
- 2026-12-12에 구조와 디자인을 새로 짬. 그 전 버전은 git 태그 `old-version-1`에 그대로 있음

## 1. 바꾸고 싶을 때 볼 곳

| 바꿀 것 | 파일 |
|---|---|
| 이름, 인사말, 로고, 메뉴, 날씨 도시, 환율 종류 | `core/config.js` (탭 이름은 `index.html`의 `<title>`도) |
| 색 (밝게·어둡게·포인트 색) | `core/core.css` 맨 위 변수. 포인트 색은 `[data-accent]` + `core/config.js`의 `accents` |
| 작업공간의 이름, 그림, 순서 | `core/registry.js` |
| 처음 테마 / 포인트 색 / 글꼴 | `core/config.js`의 `theme` / `accent` / `font`. 설정에서 고른 것이 먼저 |
| 글꼴 목록 | `core/fonts.js`, `core/fonts.css` |
| 홈 오른쪽 '오늘' 칸의 종류 / 처음 켜진 것 | `core/widgets.js` / `core/config.js`의 `info` |
| 컨트롤 센터 기능 | `core/memo-panel.js`의 `tiles` |
| 작품 종류, 표지 색, 정리하는 글의 틀, 글쓰기 공부 내용 | `spaces/writing/config.js` |
| 세계 모양, 얹는 그림, 분류(인물·장소 …), 지형 | `spaces/world/config.js` |

색은 직접 쓰지 말고 `core.css`의 변수로 (`--base` 바탕, `--card` 흰 칸, `--ink`, `--dim`, `--press` 옅은 칸, `--up` 고른 버튼, `--main` 포인트). 그래야 어둡게와 포인트 색이 모든 화면에서 같이 바뀜.

## 2. 폴더 구조

```
index.html            앱 껍데기. 테마와 포인트 색을 먼저 읽어 번쩍임을 막음
manifest.webmanifest  설치하는 앱의 이름, 그림(assets/app-*.png), 창 색
sw.js                 인터넷 없이도 열리게 앱 파일을 기억해 둠. 인터넷이 되면 새 파일이 먼저. 새 파일은 import를 따라가며 저절로 찾음
core/                 메인. 공간의 내부는 모름
  config.js           바꿀 수 있는 값 모음
  registry.js         작업공간 목록
  shell.js            시작점: 왼쪽 메뉴 + 화면. 주소를 보고 화면이나 공간을 띄움
  boot.js             켤 때 서버 준비(로그인 확인·동기화)가 끝났는지 (ready). 셸은 테마·글꼴 → 메뉴·홈의 틀을 먼저 그리고, 서버 준비는 뒤에서 함. 자료를 읽는 곳(홈의 쓰던 글·최근 작업·정보 칸, 포스트잇, 다른 화면과 작업공간)은 ready를 기다림. 준비 뒤 받아 온 테마·글꼴·프로필로 다시 맞춤
  router.js           주소 해석
  nav.js              왼쪽 메뉴, 어둡게 버튼, 컨트롤 버튼, 내 카드. 작품 하나를 열면 그림만 남음
  home.js             홈 가운데: 지구, 쓰던 글, 새로 만들기, 최근 작업
  globe.js            홈의 지구: 나라마다 환율과 뉴스 한 줄 (나라·신문사는 config.js의 `world`)
  net.js              인터넷에서 가져오기: 날씨, 환율, 뉴스
  info.js, widgets.js 홈 오른쪽 '오늘': 날씨, 환율, 할 일, 달력 …
  profile.js, profile-data.js   프로필
  settings.js         설정: 테마, 포인트 색, 글꼴, 앱 설치, 백업
  install.js          앱으로 설치하기 (버튼은 설정에 있음)
  theme.js            밝게·어둡게와 포인트 색
  fonts.js, fonts.css 고를 수 있는 글꼴 8개
  backup.js           백업 파일 만들기·읽기 (ws: 로 시작하는 것 전부. wsl:은 빠짐)
  migrate.js          저장 형식 맞추기 (켤 때 가장 먼저. 예전 자료 옮기기는 모두 여기에)
  server.js           서버(Supabase): 구글 로그인, 허락된 계정인지, 서버 함수 부르기
  sync.js             이 컴퓨터와 서버의 자료 맞추기
  account.js          설정의 계정 칸 (로그인, 로그아웃, 탈퇴)
  memo-data.js, memo-panel.js, stickies.js   메모, 컨트롤 센터, 포스트잇
  topics.js           메뉴에 나오는 공간
  photo.js            내 사진 고르기. config.photos 크기(WebP, 긴 쪽 800px, 화질 70%)로 줄임
  photosync.js        사진을 서버 보관함(Supabase Storage의 photos)과 맞추기
  idea.js, idea-data.js, idea.css   공용 도구 브레인스토밍 (작업공간 아님). 위에서 아래로 뻗는 가지 트리, 오른쪽 자세히 칸, 미니맵·확대. 저장 `ws:_idea:` `list`, `tree:<id>` (가지는 parentId로 이어진 평평한 목록), 보던 자리 `wsl:_idea:view:<id>`, 목록 칸 `wsl:_idea:filter`. 공간은 `ctx.idea.start()`로 시작(어디서 시작했는지 이름표 from이 붙음)
  ctx.js              공간에 빌려주는 기능
  store.js            저장소: store.local.js에 저장하고, 고친 것을 sync.js에 알림
  dom.js, icons.js    화면 만들기 도우미
spaces/
  writing/            서재 (글, 세계, 읽은 책)
  shop/               가게 (매뉴얼. 정산·장사 흐름은 칸만)
  world/              세계를 다루는 도구. 혼자 열리는 화면은 없고 작품이 빌려 씀
  _basic/             '준비 중' 화면 (시장)
  _template/          새 공간을 만들 때 복사하는 빈 틀
assets/fonts, assets/logo.svg (흰 그림, 바탕은 포인트 색), assets/app-*.png (앱·탭 아이콘, 주황 바탕)
```

- `core/`는 `spaces/` 파일을 import하지 않음. 예외는 `registry.js`의 동적 import
- 공간끼리 import 금지. 공간은 `ctx`만 사용

## 3. 화면과 주소

| 주소 | 화면 |
|---|---|
| `#/home` (또는 빈 주소, 모르는 주소) | 홈 |
| `#/profile` `#/settings` | 프로필, 설정 |
| `#/idea` | 브레인스토밍 목록 (홈 위쪽 버튼, 서재 쓰는 글의 폴더 줄, 가게 매뉴얼 목록에서 시작) |
| `#/idea/<id>` | 브레인스토밍 하나 (왼쪽 메뉴가 좁아짐) |
| `#/s/library` | 서재 첫 화면(책장) |
| `#/s/library/<작품 id>` | 작품 하나. 뒤에 `/<세계 파일 id>`가 붙으면 그 세계부터 |
| `#/s/library/new` `new-world` | 책장에서 새로 만들기 창을 바로 엶 |
| `#/s/shop` | 가게 첫 화면(위쪽 '매뉴얼 | 정산 | 장사 흐름', 고른 칸은 `wsl:shop:tab`) |
| `#/s/shop/m/<매뉴얼 id>` | 매뉴얼 하나 편집 |
| `#/s/market` | 시장 (준비 중) |

공간 id는 저장 자리 이름과 같음 (`library`, `world`, `shop`, `market`). 화면 이름(서재 등)은 바꿔도 되지만 id를 바꾸면 `migrate.js`에서 옮겨야 함. 예전 id(`ideacard-N`)의 주소는 `router.js`가 새 주소로 바꿔 줌 (`registry.js`의 `oldIds`).

**날씨와 환율**은 열쇠가 필요 없는 무료 주소(Open-Meteo, Frankfurter)에서 바로 가져옴. 보내는 것은 고른 도시의 위치뿐. 잠깐 저장해 두고(`ws:_net:`), 못 가져오면 전에 받은 것을 보여 줌. 주가는 서버가 생긴 뒤에.

**뉴스**는 국내 신문사들의 공개 RSS를 무료 중계 주소(rss2json)로 읽음. 여러 신문사가 같이 다룬 소식을 나라마다 하나 고르고, 같은 소식은 두 나라에 나오지 않음. 한 줄은 신문사 제목 그대로(AI 요약 아님)이고 누르면 원래 기사로 감.

## 4. 작업공간

공간은 하나씩 사용자와 상의해서 만듦. `_template`을 복사하고 `registry.js`의 한 줄을 바꿈. 만들기 전에 JS / React 결정.

```js
export function mount(root, ctx) {}   // 화면 그리기
export function unmount() {}          // 타이머, 전역 이벤트 해제
```

```js
ctx.id, ctx.title, ctx.path, ctx.names
ctx.go(path, { quiet })  ctx.back()  ctx.onRoute(fn)  ctx.loadCss(url)  ctx.onTheme(fn)
await ctx.store.get(key, def) / set(key, val) / del(key) / keys()     내 자료 (백업·서버에 들어감)
ctx.local                                          같은 함수. 이 컴퓨터에만 (화면 상태, 열쇠)
ctx.photos                                         같은 함수. 사진(data URL)만
ctx.server.ready()  await ctx.server.call(이름, 내용)   서버 함수 (로그인하고 허락된 계정일 때만)
await ctx.memos.list() / list({ all: true }) / add({ title, text })
ctx.memos.open(id)  ctx.memos.onChange(fn)
await ctx.borrow(종류)                             다른 공간이 빌려주는 것 (registry의 share). 없으면 null
await ctx.canBorrow(종류)                          빌려줄 공간이 있는지만 (그 공간 코드는 안 불러옴. 홈의 새로 만들기 버튼처럼 빨라야 할 때)
ctx.pickPhoto(onPick, { max, ratio })              내 사진 고르기 (줄인 사진을 돌려줌)
ctx.full(true / false)                             왼쪽 메뉴와 포스트잇을 숨기고 넓게
ctx.h(...)  ctx.toast(글, 버튼, 함수)  ctx.fonts  ctx.fontsCss
await ctx.ask(제목, { value, hint, ok })  await ctx.sure(제목, 설명, 확인)
```

- 공간 CSS는 `.space-<kind>` 아래로만, 색은 `core.css` 변수로. 크기는 cqw/cqh(왼쪽 메뉴를 뺀 화면 기준)나 `--u`
- `registry.js`의 `home` = 홈에 보여 줄 것을 내주는 파일 (최근 작업, 쓰던 글)
- React 공간은 `mount`에서 `createRoot(root).render(...)`, `unmount`에서 해제. 설치 없이 쓰려면 esm.sh + htm

### 서재 (`spaces/writing/`, id는 `library`)

화면에서는 작품을 '글'이라고 부름 (칸 이름 '쓰는 글', '새 글', '글 찾기'). 코드와 이 설명서에서는 작품(piece). 글과 세계를 한 작품 안에서. 종류는 긴 글 / 짧은 글 / 정리하는 글 / 세계만. 글에 세계를, 세계에 글을 언제든 더할 수 있음.

- `list.js` 책장: 마지막에 쓴 작품은 큰 카드(고르거나 찾는 중에는 숨김), 나머지는 표지. 종류·폴더·태그, 내용까지 찾기, 새 작품. 표지는 세계 그림이나 색이 저절로 정해지고, 색이나 사진으로 바꿀 수 있음
- `books.js` **읽은 책**: 책장 위의 '읽은 책 | 쓰는 글 | 일기'로 바꿈. 서재에 들어가면 읽은 책이 먼저(config.first). 표지를 연도별로 꽂고 상태·읽은 날·별점·느낌·문장을 적음. 읽은 날은 `daypick.js`(누르면 펼쳐지는 작은 달력, 오늘·어제·날은 몰라요·날짜 모름. 월까지만이면 `at` = 'YYYY-MM'). 만화 같은 시리즈는 표지 하나로 묶고 읽은 권수(`vol`)를 적음. 표지는 주소만 저장하고, 안 열리면 작은 표지 → 색 표지. `bookfind.js` = 책 찾기: 카카오 키가 있으면 카카오(다음), 없으면 오픈 라이브러리. 키는 코드에 넣지 않고 `wsl:library:bookKey`로 이 컴퓨터에만 저장
- `diary.js` **일기**: 위쪽의 '일기' 칸. 왼쪽 달력·이달의 일기, 오른쪽 쓰는 칸. 날짜 하나에 일기 하나(`diary:<날짜>`). 주소 `#/s/library/diary/<날짜>`로 그날 일기를 바로 엶
- `days.js` **홈 달력에 내주는 것**: 일기, 글을 쓴 날(`days` = { 날짜: { 글 id: 글자 수 } }), 다 읽은 책·읽기 시작한 책. 저장된 날짜를 읽기만 함
- **날짜 모음 (core/days.js)**: 홈 달력이 registry의 `days` 파일에 "이달에 무슨 일이?"를 물어서 모음 (날짜를 따로 한 벌 더 저장하지 않음). core의 할 일도 끝낸 날(`doneOn`)로 같이 나옴. 날짜는 앱 전체가 'YYYY-MM-DD'(월까지만이면 'YYYY-MM'), 고친 시각은 숫자(ms)
- `study.js` 책장 오른쪽 **공부** 칸: 하루에 하나씩 나오는 글쓰기 공부(`config.js`의 `lessons`) + 공부 노트(제목, 내용, 주소)
- `studio.js` 작품 하나: 위쪽의 **글 | 세계**로 가운데를 바꿈. 다녀와도 보던 자리 그대로
  - 글: 왼쪽 챕터·세계·찾기(긴 글만) / 가운데 원고 / 오른쪽 첨삭·세계·메모·지난 버전·AI(자리만)
  - 세계: 왼쪽 이 작품의 세계들과 생각 목록 / 가운데 3D + 메모 칸
  - 원고 위 줄의 **글씨**(`look.js`: 크기·줄 간격·너비, 모든 작품에 같이 쓰임, 범위는 `config.js`의 `look`)와 **집중**(글만 남김. `ctx.full`로 왼쪽 메뉴까지 숨기고 Esc로 돌아옴)
- 글과 세계가 이어지는 곳: 글 속의 이름에 점선(CSS Custom Highlight라 글 내용에는 남지 않음) → 누르면 오른쪽에 그 생각. 글에서 고른 낱말 → '세계에 추가'. 세계의 메모 칸 → '나오는 글'
- 나머지: `body.js` 본문 쓰는 칸 / `graph.js` 관계도 / `panels.js` 오른쪽 칸들 / `saver.js` 자동 저장 / `data.js` 저장소 / `text.js` 글 내용 / `export.js` 파일 만들기 / `home.js` 홈에 내주는 것 / `ui.js` 그림·작은 창
- 저장 `ws:library:` `list`(작품 목록. `worlds` = 세계 파일 id들), `doc:<id>`(챕터와 첨삭), `old:<id>`(지난 버전 20개), `study`(공부 노트), `books`(읽은 책), `folders`, `goal`, `days`. 사진은 `ws:_photo:library:<작품·책 id>`, 이 컴퓨터에만 두는 것은 `wsl:library:` `ui:<id>`(보던 자리)·`ui:cat`·`ui:_look`(글씨)·`bookKey`
- 첨삭은 본문에 `<a href="#n-첨삭id">` 밑줄로 남고, 의견은 챕터의 `notes`에. 내보낼 때는 빠짐
- 저장 버튼(`Ctrl+S`): 글과 세계를 바로 저장 + 지난 버전 남기기. 자동 저장은 따로 계속 됨

### 세계 (`spaces/world/`, id는 `world`)

돌려 보는 3D 마인드맵인데 보이는 모습은 수채화 그림책. 세계 내용은 **세계 파일 한곳에만** 있고 작품은 파일 id만 가짐. 그래서 같은 세계를 여러 작품에서 같이 쓸 수 있음.

- `share.js` = 작품에 빌려주는 것 전부 (`ctx.borrow('world')`). 세계를 여는 코드(doc.js, ui.js)는 열 때만 불러옴(홈은 목록만 보므로 빠름). `doc.js`의 `openDoc` = 열어 둔 세계 하나. 3D와 작품 화면이 같은 것을 고치고 `on`으로 서로 알림
- `map.js` 세계 화면 / `globe.js` 홈의 지구(세계 자료와는 상관없음) / `scene.js` 3D / `look.js` 생각마다의 색과 그림 / `shapes.js` 가운데 물체 / `land.js` 지형 고르기 창 / `earth.js` 지구 / `paint.js` 얹는 그림 / `place.js` 자리 계산 / `lib/` three.js 0.170 (MIT)
- 어느 작품에도 없는 세계는 '세계만' 작품으로 책장에 나옴(`writing/data.js`의 `gather`). 글이 있는 작품을 지우면 세계는 책장에 남고, '세계만' 작품을 지우면 세계도 지워짐(되돌리기 있음)
- 잇기·끊기: 생각에 커서를 올리면 나오는 버튼을 끌거나 메모 칸에서. 끊으면 `loose`(따로 떠 있음)
- **소설 매니지먼트**(파일의 `novel`): 켜면 세계 배경·스토리·인물·장소·개념 분류가 나옴. 꺼도 붙인 분류는 남음
- **모양 추가:** `config.js`의 `shapes`에 한 줄 + `shapes.js`의 `SHAPES`에 같은 이름의 함수. 그림 추가: `config.js`의 `marks` + `paint.js`의 `MARKS`
- **행성 지형:** 만들 때 양을 고르고 자리는 랜덤(`seed`), 시작한 뒤에는 못 바꿈. `land`가 없는 옛 행성은 한 번만 고를 수 있음
- 저장 `ws:world:` `list`, `doc:<파일 id>`, `old:<파일 id>`
- 예전 긴 글 안의 세계(`world:<글 id>`)는 파일 `from-<글 id>`로 한 번만 옮김. 원본은 사본으로 남김

## 5. 메모와 포스트잇

서로 다른 목록이고 섞이지 않음. 둘 다 **제목(title)과 내용(text)** 이 따로 있고, 컨트롤 센터에서 어느 화면에서나 봄.

| | 메모 | 포스트잇 |
|---|---|---|
| 저장 | `ws:memo:items` | `ws:sticky:items` |
| 붙는 곳 | 작업공간(topic) | 화면(place). 화면마다 따로 붙음 |
| 모아 보기 | 컨트롤 센터의 메모 | 컨트롤 센터의 포스트잇 |

- 새 포스트잇은 **작업공간 안에서만** 붙일 수 있음. 이미 붙은 것은 어느 화면이든 그대로 보임
- 포스트잇 **닫기** = 작은 표시로 줄이기, **떼기** = 끌어서 아래에 나오는 휴지통에 놓으면 삭제(잠깐 되돌리기). 팝업에서는 제목·위치·시간만 보이고, 화살표를 누르면 붙어 있는 화면으로 감
- 예전 메모장(`space1`)과 예전 메모 형식은 `migrate.js`가 지금 형식으로 옮기고 원본은 정리함 → `space1`을 새 공간 id로 다시 쓰지 않기

## 6. 저장소

값 = JSON. `store` 함수는 전부 async라 나중에 서버 저장소로 바꿔도 다른 코드는 그대로. 저장 자리는 세 가지:

| 앞부분 | 무엇 | 백업 | 서버 (나중에) |
|---|---|---|---|
| `ws:<이름>:<key>` | 내 자료: 글, 세계, 책, 메모, 공부 노트, 프로필, 테마 | 들어감 | 올림 |
| `ws:_photo:<이름>:<id>` | 내 사진 (표지 사진) | 들어감 | 사진 보관함 `photos/<계정 id>/<이름>__<id>` (photosync.js) |
| `wsl:<이름>:<key>` | 이 컴퓨터에만: 날씨·뉴스·환율(`_net`), 화면 상태(`ui:`), 카카오 키, 마지막 백업 때, 정리한 옛 자료(`_core:oldData`) | 빠짐 | 안 올림 |

- `ws:_core:version` = 자료 형식 번호 (지금 2). 형식을 바꿀 때는 `migrate.js`의 `VERSION`을 올리고 단계를 하나 더함. 예전 형식의 백업을 불러와도 켤 때 맞춰짐
- 목록 안의 항목은 고친 때를 가짐 (작품·세계 `at`, 책 `edited`, 메모·공부 노트 `at`). 두 컴퓨터에서 고쳤을 때 새것을 고르려고
- 아직 사진이 다른 자료 안에 들어 있는 곳: 프로필 사진(`_core:profile`), 홈 정보 칸의 사진 카드(`_core:card:<id>`)
- 용량 한도 약 5MB. 사진은 WebP로 긴 쪽 800px·화질 70%로 줄여서 저장 (보통 한 장 30~80KB, config.photos)

### 가게 (`spaces/shop/`, id는 `shop`)

그냥 JS. 지금은 **매뉴얼**만. 정산·장사 흐름은 위쪽 칸과 '준비 중' 안내만. 스펙차트(규격표, 재료표)도 같은 매뉴얼 틀로 만듦.

- `space.js` 첫 화면: 위쪽 칸, 매뉴얼 표지(이름 바꾸기·복사본·지우기와 되돌리기), 새 매뉴얼, 예시 보기
- `manual.js` 매뉴얼 편집: 위쪽(이름·저장됨·되돌리기·찾기·인쇄) / 표 도구 줄(묶음 상자 4개: 줄 / 칸(합치기 포함) / 줄 색 / 표, 오른쪽 끝에 조작법 버튼 = 누르면 단축키 안내 창) / 왼쪽 페이지 목록(위아래·복사본·지우기·더하기) / 가운데 가로 페이지(제목·버전, 표들, 맨 아래 한 줄)
  - 칸은 눌러서 바로 씀 (`contenteditable="plaintext-only"`, 글자만). Tab 다음 칸(끝이면 새 줄), Enter 아래 칸(끝이면 새 줄), Shift+Enter 칸 안 줄 바꿈, ↑↓ 위아래 칸, Alt+화살표 줄·칸 옮기기, Ctrl+Enter 줄 더하기
  - 엑셀에서 복사한 여러 칸을 붙여 넣으면 고른 칸부터 채우고 모자란 줄·칸을 늘림. '표 복사'는 엑셀에 붙일 수 있는 글(탭 나눔)로
  - 되돌리기: 매뉴얼 전체를 통째로 기억(`config.manual.undo`번). 이어서 친 글자는 한 번으로 묶음. Ctrl+Z / Ctrl+Y(Ctrl+Shift+Z). 표·페이지 지우기, 붙여 넣기는 알림에도 '되돌리기'
  - 찾기(Ctrl+F): 모든 페이지의 제목·표 이름·칸. 목록에서 누르거나 Enter로 다음, Esc로 닫기. 걸린 칸은 밑줄
  - 자동 저장은 고치고 0.6초 뒤 (`config.manual.saveWait`), 목록으로 나갈 때 바로. Ctrl+S도
  - 한 줄에 놓을 표 개수(1~4)는 페이지마다. '넓게'를 켠 표는 한 줄 전체
- `print.js` 인쇄·PDF(Ctrl+P): A4 가로 한 장에 페이지 하나, '이 페이지만 / 매뉴얼 전체'. 인쇄 창에서 'PDF로 저장'. 색은 지금 포인트 색, 종이는 늘 밝게
- `config.js` 위쪽 칸, 표 틀(규격표·재료표·빈 표), 줄 색, 예시 매뉴얼(전부 지어낸 내용). `data.js` 저장소와 자료 바로잡기(`fix`)
- 색: 표 제목 줄은 포인트 색, 이름표 줄은 포인트 색 30%, '강조' 줄은 11%, '옅은 강조'는 회색. 노란색 안 씀
- 저장 `ws:shop:` `manuals`(목록), `manual:<id>`(매뉴얼 하나: 페이지 → 표 → 줄. 줄의 `m` = 그 칸부터 끝까지 합침, `mark` = 줄 색). 이 컴퓨터에만 `wsl:shop:` `tab`, `page:<id>`(보던 페이지)
- 진짜 가게 자료(레시피, 수량)는 코드·깃허브에 넣지 않음. 사용자 계정(이 컴퓨터와 서버)에만

## 7. 서버 (Supabase)

`core/config.js`의 `server`에 주소와 공개 키만 적음 (비어 있으면 서버 없이 이 컴퓨터에만). 비밀 키(service_role / secret)와 카카오 키는 Supabase 안에만 두고 코드에 절대 넣지 않음.

- **누가**: 구글로 로그인. `allowed` 표에 넣은 이메일만 자료를 저장하고 책을 찾을 수 있음 (Supabase 관리 화면에서 줄을 더함). 각자 자기 자료만 (RLS). 관리 화면에는 프로젝트 주인만 들어감
- **표** (`supabase/schema.sql`): `kv(user_id, key, value jsonb, deleted, updated_at)` = 앱의 `ws:` 키 하나가 한 줄 / `allowed(email)` / `usage(user_id, day, count)` = 책 찾기 횟수
- **서버 함수** (`supabase/functions/`): `book-search` = 카카오 책 검색을 대신 (키는 비밀 설정 `KAKAO_KEY`, 한 사람 하루 200번) / `delete-me` = 탈퇴. 순서는 사진(photos/<계정 id>/를 1,000개씩) → kv → 계정. 사진 목록 보기나 지우기가 한 번이라도 실패하면(지웠는데 안 지워진 경우도) 그 자리에서 멈추고 오류(500)를 돌려줌 → kv와 계정은 그대로, 앱도 이 컴퓨터 자료를 지우지 않음. 다시 탈퇴하면 남은 사진부터
- **맞추는 방법** (`sync.js`): 이 컴퓨터에 먼저 저장 → 2초 뒤 모아서 올림 (`wsl:_sync:dirty`). 켤 때 바뀐 것을 받음. 쓰는 중에는 5분마다·창으로 돌아올 때 보고, 바뀐 것이 있으면 '불러오기'를 물음. 같은 키를 두 곳에서 고쳤으면 나중 것이 남음
- **처음 로그인한 컴퓨터**: 서버가 비어 있으면 이 컴퓨터 자료를 올릴지 물음. 서버에 자료가 있으면 서버 것으로 바꾸고, 이 컴퓨터에 쓴 것은 파일로 먼저 저장
- **로그아웃**: 글·사진을 먼저 다 올려 보고, 못 올린 게 있으면 백업 파일을 만든 뒤 사용자가 "저장됐어요"를 눌러야 이 컴퓨터의 내 자료를 사진까지 모두 지움 (취소하면 아무것도 안 지우고 로그인 그대로). 못 올린 것이 있으면 파일로 먼저 저장
- 사진(`ws:_photo:`)은 photosync.js가 따로: 바뀐 것만 3초 뒤 하나씩 올리고(올리기에 성공한 뒤에만 이 컴퓨터의 사진도 작게 바꿈, 그사이 사진이 바뀌었으면 그대로 두고 다시 올림), 켤 때 이 컴퓨터에 없는 것만 받음. 사진 주인 `wsl:_photo:user`: 처음 로그인할 때 "올리기"를 고르면 이 컴퓨터 사진이 그 계정 것이 되고, 아니면 백업 후 지움 (다른 계정의 사진이 섞여 올라가지 않게). 보관함은 공개 안 함, 한 장 최대 300KB, 자기 폴더만 (schema.sql 맨 아래). 탈퇴하면 폴더째 지움 (delete-me)
- 개인정보 안내: `privacy.html` (구글 로그인 화면에도 이 주소를 적음)

## 8. 다음에 할 것

가게의 나머지(메뉴 사진, 정산, 마케팅 사진, 장사 흐름), 그다음 시장. 정산 파일 같은 것은 공개 저장소(GitHub)에 절대 올리지 않기. 프로필은 나중에 "나의 생각의 지도"로 키움
