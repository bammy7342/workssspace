# worksspace — 구조 설계서

떠오른 아이디어를 적고, 주제별 공간에서 구체화하는 개인 작업공간.
1단계 혼자 사용 → 2단계 모두가 쓰는 앱(계정별) → 그 뒤 프로필·공유·소통.

- 기술: HTML / CSS / JS 그대로 (프레임워크, 빌드 도구, 설치할 것 없음)
- 저장: 브라우저 localStorage (서버 없음, 로그인 없음)
- 실행: `index.html`을 로컬 서버나 GitHub Pages로 열기 (ES 모듈이라 `file://`로는 안 열림)

## 1. 바꾸고 싶을 때 볼 곳

| 바꿀 것 | 파일 |
|---|---|
| 이름, 문구, 로고, 배경 사진, 메뉴 | `core/config.js` (탭 이름은 `index.html`의 `<title>`도) |
| 색, 표지 크기 | `core/core.css` 맨 위 변수 |
| 글꼴 목록 / 처음 글꼴 | `core/fonts.js`, `core/fonts.css` / `core/config.js`의 `font` |
| 밝게/어둡게 색 / 처음 테마 | `core/core.css` 맨 위 `:root`와 `[data-theme="dark"]` / `core/config.js`의 `theme`. 새 화면은 색을 직접 쓰지 말고 이 변수로 |
| 주제 색 (내 주제 위젯) | `core/registry.js`의 `PALETTE` |
| 아이디어 카드 사진, 크기 | 사진은 `core/config.js`의 `covers`(파일은 `assets/covers`), 어느 페이지에 쓸지와 물들일 색은 `core/registry.js`의 `photo`, 크기는 `core/core.css`의 `--cover-w`. 앱에서 카드의 카메라 버튼으로 바꾼 사진은 `ws:_core:cover:<id>`이고 그게 먼저 |
| 떠 있는 유리(컨트롤 버튼, 컨트롤 센터, 포스트잇)의 투명도 | `core/core.css`의 `--float` 변수들. 새로 띄우는 것도 같은 변수를 씀 |
| 컨트롤 센터 기능 추가 | `core/memo-panel.js`의 `tiles` |
| 위젯 종류 | `core/widgets.js`의 `widgets` |
| 바퀴 카드의 이름·사진 (예제 ideapage 1~5). 이름은 홈 위젯, 프로필에도 같이 나옴 | `core/registry.js`의 `spaces` |
| 앱 전체에서 쓰는 이름 (페이지, 메모, 포스트잇, 대시보드) | `core/config.js`의 `names` |
| 위젯 투명도 | `core/core.css`의 `--board-glass`, `--card-glass` |
| 프로필 화면의 예제(왼쪽 메뉴, 카드, 선) | `core/profile-example.js` |
| 아이콘 | `core/icons.js`. 페이지 그림으로 고를 수 있는 것은 `PAGE_ICONS`, 처음 그림은 `core/registry.js`의 `icon`, 사용자가 바꾼 것은 `ws:_core:pageIcons` |

## 2. 폴더 구조

```
index.html            앱 껍데기
core/                 메인. 공간의 내부는 모름
  config.js           바꿀 수 있는 값 모음
  shell.js            시작점: 주소를 보고 화면이나 공간을 띄움
  router.js           주소 해석
  nav.js              위쪽 메뉴
  intro.js            처음 켤 때 한 번만 나오는 모션
  home.js             홈: 이름, 문구
  dashboard.js        홈 아래에서 올라오는 대시보드(위젯만). 바깥을 누르면 내려감
  profile.js          프로필 화면: 왼쪽 이름·소개·메뉴 + 오른쪽 선으로 이어진 카드(profile-example.js의 예제)
  board.js            위젯 추가, 옮기기, 크기 바꾸기, 빼기
  widgets.js          위젯 종류 (시계, 사진, 달력, 메모 적기, 최근 메모, 내 페이지, 할 일, 한 줄 다짐)
  wheel.js            아이디어: 주제 바퀴
  custom.js           커스텀: 테마, 배경, 글꼴 고르기
  fonts.js, fonts.css 고를 수 있는 글꼴 8개와 글꼴 파일. 고른 것은 `ws:_core:font`
  theme.js            밝게 / 어둡게. 고른 것은 `ws:_core:theme` (index.html이 켤 때 먼저 읽어 번쩍임을 막음)
  scene.js            배경 풍경. 목록은 config의 `backgrounds`, 고른 것은 `ws:_core:scene`
  settings.js         설정: 백업 저장, 백업 불러오기
  backup.js           백업 파일 만들기·읽기 (ws: 로 시작하는 것 전부)
  draft.js            아직 안 만든 메뉴 화면의 틀
  tools.js            컨트롤 버튼 (모든 화면). ideapage 안에서는 뒤로가기와 같이 숨어 있다가 커서가 가까이 오면 나옴, 옮기면 늘 보임. 꾹 눌러 옮긴 자리는 `ws:_core:toolsPos`
  memo-data.js        메모와 포스트잇 저장 (목록 두 개)
  memo-panel.js       컨트롤 센터 팝업: 첫 화면(tiles), 메모, 포스트잇
  stickies.js         화면에 붙이는 포스트잇
  registry.js         맞춤 공간 목록, 표지 색
  topics.js           바퀴에 올라가는 주제 = 맞춤 공간 + 앱에서 만든 주제
  icon-picker.js      누른 것 옆에 뜨는 작은 창 (페이지 그림 고르기, 짧은 메뉴)
  photo.js            내 사진 고르기. 줄이고 잘라서 저장 (사진 위젯, 아이디어 카드)
  ctx.js              공간에 빌려주는 기능
  store.js            저장소 고르기 → store.local.js
  dom.js, icons.js    화면 만들기 도우미
spaces/
  _template/          맞춤 공간을 만들 때 복사하는 빈 틀
  writing/            ex 글쓰기툴 (바퀴의 첫 카드)
  _basic/             아직 안 만든 ideapage가 같이 쓰는 빈 화면
  <id>/               맞춤 공간 (안쪽 구조는 자유)
assets/fonts, assets/scenes, assets/covers
```

- `core/`는 `spaces/` 파일을 import하지 않음. 예외는 `registry.js`의 동적 import
- 공간끼리 import 금지. 공간은 `ctx`만 사용

## 3. 화면과 주소

| 주소 | 화면 |
|---|---|
| `#/home` (또는 빈 주소, 모르는 주소) | 홈 |
| `#/ideas` | 아이디어 (바퀴). |
| `#/board` | 홈에서 대시보드가 올라온 상태. 위젯 목록 `ws:_core:board3` (내 페이지를 한 번 올렸는지 `boardPages`), 위젯 내용 `ws:_core:card:<id>` |
| `#/profile` | 프로필 화면. 이름·소개만 저장 `ws:_core:profile`, 나머지는 예제 |
| `#/custom` `#/settings` | 커스텀(테마, 배경, 글꼴), 설정(백업) |
| `#/s/<id>/<path>` | 주제 공간. 없는 id면 아이디어로. 뒤로가기는 안쪽(path)이면 그 공간의 첫 화면, 첫 화면이면 아이디어로 |

틀만 있는 화면을 실제로 만들 때: 그리는 함수를 만들어 `shell.js`의 `pages`에 연결.

## 4. 주제 공간

- 표지 하나 = 주제 하나(작문, 장사, 경제 …). 그 안에 주제에 맞는 도구를 모음
- **앱 안에서 주제를 새로 만드는 기능은 없음.** 공간은 하나씩 상의해서 만들고 `registry.js`에 한 줄 추가
- **기본 공간:** 아직 안 만든 ideapage가 같이 쓰는 빈 화면 (내용은 2026-12-10에 비움)
- **맞춤 공간:** `_template`을 복사하고 `registry.js`의 예제 한 줄을 바꿈. 만들기 전에 JS / React를 상의해서 결정
- 공간 CSS는 `.space-<id>` 아래로만. 기본 공간은 `.space-basic`

```js
export function mount(root, ctx) {}   // 화면 그리기
export function unmount() {}          // 타이머, 전역 이벤트 해제
```

```js
ctx.id, ctx.title, ctx.path, ctx.names
ctx.go(path)  ctx.back()  ctx.onRoute(fn)  ctx.loadCss(url)
await ctx.store.get(key, def) / set(key, val) / del(key) / keys()
await ctx.memos.list() / add({ title, text })     이 페이지의 메모
await ctx.memos.list({ all: true })                앱의 모든 메모
ctx.memos.open(id)  ctx.memos.onChange(fn)
ctx.h(...)  ctx.toast(글, 버튼, 함수)  ctx.fonts  ctx.fontsCss
await ctx.ask(제목, { value, hint, ok })  await ctx.sure(제목, 설명, 확인)
```

React 공간은 `mount`에서 `createRoot(root).render(...)`, `unmount`에서 해제. 설치 없이 쓰려면 esm.sh + htm.

### 글쓰기툴 (`spaces/writing/`, id는 `ideacard-1`)

홈페이지와 테마를 맞추지 않는 **독립된 앱**. VS Code 같은 어두운 작업 화면이고, 홈페이지의 테마·글꼴이 바뀌어도 그대로.
`registry.js`의 `app: { bg, ink }`가 있는 공간은 위쪽 버튼 두 개(뒤로가기, 컨트롤)가 그 앱의 색으로 작게, 늘 보임.

- 첫 화면 `list.js`: 짧은 글 / 긴 글 / 정리하는 글 카테고리
- 글 쓰는 화면 `studio.js`. 긴 글은 세 칸: 왼쪽 세계·챕터·찾기·내보내기·글 정보 / 가운데 탭(챕터, 세계 항목, 관계도) / 오른쪽 첨삭·메모·지난 버전·AI(자리만)
- 짧은 글과 정리하는 글은 같은 화면에서 왼쪽만 없는 두 칸(`.w-two`). 내보내기와 글 정보는 오른쪽 위 버튼
- 같이 쓰는 것: `config.js` 바꿀 값(하루 목표, 글 종류, 틀, 세계 종류와 색, 켜지는 화면 시간) / `ui.js` 그림·작은 창·알림 / `body.js` 본문 쓰는 칸 / `graph.js` 관계도 / `panels.js` 메모·지난 버전·내보내기·글 정보 칸 / `saver.js` 자동 저장 / `data.js` 저장소 / `text.js` 글 내용(저장할 때 정해 둔 태그만 남김) / `export.js` 파일 만들기 / `style.css` 색은 맨 위 변수
- 주소: `#/s/ideacard-1` = 첫 화면, `#/s/ideacard-1/<글 id>` = 글 쓰기
- 저장 `ws:ideacard-1:` `list`(글 목록), `doc:<글 id>`(챕터와 첨삭), `world:<글 id>`(세계 항목과 관계), `ui:<글 id>`(열어 둔 탭, 칸 너비), `old:<글 id>`(지난 버전 20개), `folders`, `goal`, `days`(날마다 쓴 글자)
- 첨삭은 본문에 `<a href="#n-첨삭id">` 밑줄로 남고, 의견은 챕터의 `notes`에. 내보낼 때는 빠짐

## 5. 메모와 포스트잇

서로 다른 목록이고 섞이지 않음. 둘 다 **제목(title)과 내용(text)** 이 따로 있고, 컨트롤 센터에서 어느 화면에서나 봄.

| | 메모 | 포스트잇 |
|---|---|---|
| 저장 | `ws:memo:items` | `ws:sticky:items` |
| 붙는 곳 | 페이지(topic). 그 ideapage 안에도 보임 | 화면(place). 화면마다 따로 붙고 바퀴와 같이 돌지 않음 |
| 모아 보기 | 컨트롤 센터의 메모 | 컨트롤 센터의 포스트잇 |

- 새 포스트잇은 **ideapage 안에서만** 붙일 수 있음. 이미 붙은 것은 어느 화면이든 그대로 보임
- 포스트잇 **닫기** = 작은 표시로 줄이기, **떼기** = 끌어서 아래에 나오는 휴지통에 놓으면 삭제(잠깐 되돌리기). 팝업에서는 제목·위치·시간만 보이고, 화살표를 누르면 붙어 있는 화면으로 감
- 예전 저장 방식에서 옮기기는 `memo-data.js`의 `ready`가 처음 한 번만 함 (첫 줄 → 제목). 2026-12-10까지 붙인 포스트잇은 지웠고 사본은 `ws:memo:stickiesOld`
- 예전 메모장(`ws:space1:*`)의 원본 키는 남겨 둠 → `space1`을 새 공간 id로 다시 쓰지 않기

## 6. 저장소

키 = `ws:<이름>:<key>`, 값 = JSON. `store` 함수는 전부 async라 나중에 `store.supabase.js`로 바꿔도 다른 코드는 그대로.
```
kv( user_id, space, key, value jsonb, updated_at )   기본키 = (user_id, space, key), 본인 행만 읽기·쓰기
```
용량 한도 약 5MB. 사진 위젯만 긴 쪽 1000px로 줄여서 저장(약 5장).

## 7. 다음에 할 것

맞춤 공간 하나씩. 자동 백업은 따로 만들지 않고, 2단계에서 로그인 + 서버 저장(Supabase)으로. 프로필은 나중에 "나의 생각의 지도"로 키움
