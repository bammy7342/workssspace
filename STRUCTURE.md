# worksspace — 구조 설계서

메인 화면은 반원 바퀴이고, 표지 하나가 공간(작업공간) 하나입니다.
공간들은 서로 완전히 독립적으로 동작합니다.

- 기술: HTML / CSS / JS 그대로 (프레임워크, 빌드 도구, 설치할 것 없음)
- 저장: 브라우저 localStorage (서버 없음, 로그인 없음)
- 실행: `index.html`을 로컬 서버로 열기 (ES 모듈이라 `file://`로는 안 열림)

---

## 1. 폴더 구조

```
worksspace/
├─ index.html              앱 껍데기 (<div id="app">) + core/shell.js 로드
├─ CLAUDE.md               작업 규칙 요약 (짧게 유지)
├─ STRUCTURE.md            이 문서
│
├─ core/                   메인 셸. 공간의 내부는 모름
│  ├─ shell.js             시작점: 주소를 보고 바퀴 또는 공간을 띄움
│  ├─ router.js            #주소 해석 → { space, path }
│  ├─ wheel.js             반원 바퀴 그리기, 회전, 클릭하면 확대 전환
│  ├─ registry.js          공간 목록 (여기에 한 줄 = 바퀴에 표지 하나)
│  ├─ store.js             공간별로 나눈 localStorage 래퍼
│  ├─ ctx.js               공간에 넘겨줄 ctx 객체 생성
│  └─ core.css             색·글꼴 변수, 배경, 바퀴, 라벨, 뒤로가기 버튼
│
├─ spaces/                 공간마다 폴더 하나, 자기 안에서 완결
│  ├─ _template/           새 공간을 만들 때 복사하는 빈 틀
│  │  ├─ space.js          meta + mount + unmount
│  │  └─ style.css         .space-<id> 아래로만 적용
│  └─ <id>/                실제 공간 (내부 구조는 공간마다 자유)
│
└─ assets/
   ├─ covers/              표지 이미지 (선택)
   └─ fonts/               세리프 제목용 글꼴 (선택)
```

**규칙**
- `core/`는 `spaces/` 안의 파일을 import하지 않습니다. 예외는 `registry.js`의 동적 import 경로뿐입니다.
- `spaces/A`는 `spaces/B`를 절대 import하지 않습니다.
- 공간이 쓸 수 있는 바깥 기능은 `ctx`가 전부입니다.

---

## 2. 주소(라우팅)

| 주소 | 화면 |
|---|---|
| `#/` 또는 빈 주소 | 메인 바퀴 |
| `#/s/<id>` | 공간 `<id>`의 첫 화면 (`path = ""`) |
| `#/s/<id>/<path...>` | 공간 안 하위 화면 (`path = "note/3"` 등) |
| 없는 `<id>` | 바퀴로 돌아가기 |

**흐름**
1. `hashchange`가 일어나면 `router.parse()`가 `{ space, path }`를 돌려줍니다.
2. 공간이 바뀌었으면 이전 공간을 `unmount()`하고, 새 공간을 `import()`해서 `mount()`합니다.
3. 같은 공간 안에서 path만 바뀌었으면 `ctx.onRoute` 콜백만 호출합니다. 공간을 다시 mount하지 않습니다.

---

## 3. 메인과 공간 사이의 약속

### registry.js
```js
export const spaces = [
  {
    id: 'notes',                 // 주소·저장소 키·CSS 클래스에 쓰임 (영문 소문자)
    title: 'Notes',              // 표지 큰 제목
    label: ['notes', 'daily'],   // 표지 위 회전 라벨 두 줄 (제목 / 부제)
    cover: { bg: '#2f9e44', fg: '#fff', image: null }, // 표지 디자인
    load: () => import('../spaces/notes/space.js'),
  },
  // ...
];
```
표지는 registry의 `cover` 값만으로 그립니다. 공간 코드를 불러오지 않아도 바퀴가 그려지므로 첫 화면이 가볍습니다.

### spaces/<id>/space.js
```js
export function mount(root, ctx) {
  // root: 이 공간 전용 <div class="space space-<id>">
  // 여기서 화면 그리기, 이벤트 연결
  ctx.onRoute(path => { /* 공간 안 하위 화면 전환 */ });
}
export function unmount() {
  // 타이머, 전역 이벤트 해제 (root는 셸이 비움)
}
```

### ctx (셸이 공간에 빌려주는 것)
```js
ctx.id                 // 'notes'
ctx.path               // 현재 하위 경로 ''
ctx.go(path)           // 공간 안 이동 → #/s/notes/<path>
ctx.back()             // 바퀴로 → #/
ctx.onRoute(fn)        // 하위 경로가 바뀔 때 호출
await ctx.store.get(key, def)   // 저장 함수는 전부 async (Promise 반환)
await ctx.store.set(key, val)
await ctx.store.del(key)
await ctx.store.keys()          // 이 공간의 키 목록
ctx.loadCss(url)       // 공간 style.css 로드 (나갈 때 셸이 제거)
```

---

## 4. 저장소 (core/store.js)

- localStorage 키 형식: `ws:<spaceId>:<key>`. 예: `ws:notes:items`
- 값은 JSON으로 저장합니다. 공간당 키 몇 개에 배열이나 객체를 통째로 넣습니다.
- 공간을 지울 때는 `ws:<id>:` 접두어가 붙은 키만 지우면 됩니다.
- 앱 전체 설정은 `ws:_core:*`에 둡니다. 예: 바퀴 회전 위치 기억
- 백업: 나중에 `ws:` 키를 전부 JSON 파일로 내보내고 가져오는 기능 하나만 추가

용량 한도는 약 5MB입니다. 텍스트 위주라면 충분하고, 이미지는 저장하지 않고 파일 경로만 남깁니다.

### 나중에 로그인 + Supabase 붙이기

지금 localStorage는 바로 값을 돌려주지만, `store`의 모든 함수는 처음부터 **async**로 만듭니다.
Supabase는 네트워크를 거쳐서 기다려야 하기 때문입니다. 이렇게 해 두면 나중에 공간 코드는 한 줄도 바꾸지 않습니다.

```
core/store.js            어떤 저장소를 쓸지 고르기만 함
core/store.local.js      지금: localStorage
core/store.supabase.js   나중: Supabase (get/set/del/keys 같은 이름)
core/auth.js             나중: 로그인 화면 (셸이 바퀴보다 먼저 띄움)
core/config.js           나중: Supabase 주소·키. 비어 있으면 local 사용
```

Supabase 테이블은 하나면 충분합니다. 키-값 구조를 그대로 옮깁니다.
```
kv( user_id, space, key, value jsonb, updated_at )   기본키 = (user_id, space, key)
RLS: 본인 행만 읽기·쓰기
```

로그인 후 처음 한 번 `ws:*` 로컬 데이터를 Supabase로 올리는 "가져오기" 버튼을 둡니다.

---

## 5. 메인 바퀴 (core/wheel.js + core.css)

참고 화면은 밝은 회색 배경과, 화면 아래쪽에 중심을 둔 큰 원의 위쪽 호를 따라 펼쳐진 표지들입니다.

**구조**
```
<main class="wheel">
  <div class="wheel-ring">              ← 회전하는 원판 (transform: rotate)
    <a class="wheel-item" href="#/s/notes" style="--i:0">
      <div class="wheel-label">
        <b>notes</b><span>daily</span>
      </div>
      <div class="wheel-cover">Notes</div>
    </a>
    ...
  </div>
</main>
```

**배치 계산**
- 원 중심: 화면 가로 가운데, 세로는 화면 아래쪽 바깥(약 `100vh + R*0.35`)
- 반지름 R: 화면 너비의 약 0.6배
- 항목 i의 각도: `(i - 현재위치) × 간격` (간격은 약 12~15°). 각 항목을 그 각도로 회전한 뒤 R만큼 위로 이동 → 표지가 원 중심을 향해 기울어짐
- 라벨: 표지 위쪽에 두고, 세로 방향으로 -90° 회전한 회색 소문자 두 줄

**조작**
- 드래그, 휠, 좌우 화살표로 회전합니다. 놓으면 가장 가까운 표지에 맞춰 멈춥니다.
- 가운데 표지는 살짝 크게, 나머지는 거리에 따라 흐리게 보입니다.
- 클릭하면 표지가 화면 가득 커지는 전환(약 300ms) 후 `#/s/<id>`로 이동합니다.
- 공간에서 돌아오면 그 표지가 가운데에 오도록 회전 위치를 복원합니다(`ws:_core:wheel`).

**변수 (core.css)**
```css
:root {
  --bg: #f0f0f0;
  --label: #9a9a9a;
  --cover-w: 220px;
  --cover-h: 300px;
  --gap-deg: 13deg;
  --font-title: var(--font-ui);
  --font-ui: 'Cafe24 Supermagic', system-ui, sans-serif;   /* assets/fonts */
}
```

---

## 6. 공간 화면 공통 틀

셸이 모든 공간에 똑같이 씌웁니다.
```
<section class="space space-<id>">
  <button class="space-back">← 뒤로가기</button>   ← 셸이 넣음
  <div class="space-root"></div>                 ← mount(root)의 root
</section>
```
공간 CSS는 모두 `.space-<id> ...`로 시작해서 다른 공간과 메인에 영향을 주지 않습니다.

---

## 7. 새 공간 추가 순서

1. `spaces/_template/`을 복사해서 `spaces/<id>/`로 만들기
2. `style.css`의 `.space-_template`을 `.space-<id>`로 바꾸기
3. `core/registry.js`에 한 줄 추가 (id, title, label, cover, load)
4. `space.js`의 `mount` 안에 화면 만들기

공간을 없앨 때는 registry에서 한 줄을 지우고 폴더를 지우면 됩니다. 데이터는 `ws:<id>:*` 키를 지웁니다.

### 공간마다 JS / React 선택

메인(`core/`)은 항상 그냥 JS입니다. 공간은 만들기 전에 상의해서 하나씩 정합니다.

- **JS 공간:** `_template`을 그대로 복사해서 씁니다.
- **React 공간:** `space.js`의 `mount`에서 `createRoot(root).render(...)`, `unmount`에서 `root.unmount()`를 호출합니다. 셸 입장에서는 JS 공간과 똑같습니다.
  - 설치 없이 쓰려면 React를 인터넷 주소(esm.sh)에서 불러오고, JSX 대신 `htm`을 씁니다.
  - JSX를 쓰려면 Node.js와 Vite로 그 공간만 빌드하고, 결과물 `space.js`를 registry에 연결합니다.
- 어느 쪽이든 데이터는 `ctx.store`만 쓰므로 저장 방식은 같습니다.

---

## 8. 만들 순서

| 단계 | 내용 | 완료 기준 |
|---|---|---|
| 1 | `index.html`, `core.css`, `router.js`, `shell.js` | 주소에 따라 빈 화면이 바뀜 |
| 2 | `registry.js`(가짜 공간 6~8개), `wheel.js` | 사진처럼 반원 배치, 회전·클릭 동작 |
| 3 | `store.js`, `ctx.js`, `_template` | 템플릿 공간에 들어갔다 나오기, 새로고침해도 값 유지 |
| 4 | 실제 공간 1개 | 첫 공간 완성 |
| 5 | 공간 추가, 백업 기능 | 필요할 때마다 |

---

## 9. 정할 것

- 처음 바퀴에 올릴 공간 목록과 각 라벨(제목 / 부제), 표지 색
- 첫 번째로 만들 공간
