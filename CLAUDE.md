# worksspace

아이디어를 적고 주제별 공간에서 키우는 개인 작업공간. 메뉴 5개(홈·아이디어·프로필·커스텀·설정) + 서로 독립된 주제 공간. 상세 설계는 STRUCTURE.md 참고.

- HTML/CSS/JS 그대로 (프레임워크·빌드 없음), 저장은 localStorage(`ws:<spaceId>:<key>`)
- ctx.store 함수는 전부 async — 나중에 Supabase로 교체할 때 공간 코드 수정 없도록
- core/는 공간 내부를 모름. 공간끼리 import 금지. 공간은 ctx만 사용.
- 공간 하나를 작업할 때는 그 공간 폴더와 core/ctx.js만 읽기 (다른 공간은 읽지 않음)
- 공간 CSS는 `.space-<id>` 아래로만 작성
- 이름·문구·배경·메뉴처럼 바꿀 만한 값은 core/config.js에 모으기
- 컴퓨터 앱 창 기준 디자인 (핸드폰은 지원하지 않기로 함, 나중에 설치형 웹앱 예정): #app = 가운데 둥근 3:2 화면, 남는 곳은 같은 풍경을 흐리게. 크기는 px/vw 대신 cqw/cqh(#app 기준) 사용
- 메인(core/)은 항상 그냥 JS. 공간은 만들기 전에 사용자와 상의해서 JS / React 결정 (STRUCTURE.md 4장)
- bammy17_2026(기존 앱)과 코드·데이터를 공유하지 않음
