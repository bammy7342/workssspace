# worksspace

앱 이름은 **궁리공방** (폴더·저장소 이름은 worksspace 그대로). 생각을 작업으로 키우는 개인 작업공간. 왼쪽 메뉴(홈 / 내 작업공간: 서재·가게·시장 / 프로필·설정). 작업공간은 이 3개뿐이고 가게·시장은 아직 '준비 중'. 상세 설계는 STRUCTURE.md 참고.

- HTML/CSS/JS 그대로 (프레임워크·빌드 없음), 저장은 localStorage: 내 자료 `ws:<spaceId>:<key>`, 사진 `ws:_photo:`, 이 컴퓨터에만 `wsl:` (STRUCTURE.md 6장). 저장 형식을 바꾸면 core/migrate.js에 단계 추가
- ctx.store 함수는 전부 async — 서버와 맞추는 일은 core(store.js·sync.js)가 하므로 공간 코드는 서버를 몰라도 됨
- core/는 공간 내부를 모름. 공간끼리 import 금지. 공간은 ctx만 사용.
- 공간 하나를 작업할 때는 그 공간 폴더와 core/ctx.js만 읽기 (서재(writing)는 세계(world)를 ctx.borrow로 빌려 쓰므로 둘이 한 묶음)
- 공간 CSS는 `.space-<kind>` 아래로만 작성. 디자인은 앱 전체가 하나로: 색은 core/core.css 맨 위 변수만 써서 밝게·어둡게와 포인트 색이 같이 바뀌게
- 이름·문구·메뉴처럼 바꿀 만한 값은 core/config.js에 모으기
- 서버는 Supabase (STRUCTURE.md 7장). config에는 주소와 공개 키만. 비밀 키·카카오 키는 코드·대화에 절대 넣지 않기. 공간은 ctx.server만 사용
- 컴퓨터 앱 창 기준 디자인 (핸드폰은 지원하지 않기로 함). 웹사이트와 크롬 설치형 앱이 같은 파일: 웹사이트의 #app = 얇은 여백 안의 둥근 화면(창에 맞춰 늘어나고 옆으로는 16:9까지), 앱 = 창을 꽉 채움. 크기는 px/vw 대신 cqw/cqh나 `--u` 사용
- 메인(core/)은 항상 그냥 JS. 공간은 만들기 전에 사용자와 상의해서 JS / React 결정 (STRUCTURE.md 4장)
- bammy17_2026(기존 앱)과 코드·데이터를 공유하지 않음
- 개편 전 버전은 git 태그 `old-version-1`
