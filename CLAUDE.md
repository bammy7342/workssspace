# worksspace

반원 바퀴 메인 + 서로 독립된 공간들로 이루어진 개인 작업공간. 상세 설계는 STRUCTURE.md 참고.

- HTML/CSS/JS 그대로 (프레임워크·빌드 없음), 저장은 localStorage(`ws:<spaceId>:<key>`)
- ctx.store 함수는 전부 async — 나중에 Supabase로 교체할 때 공간 코드 수정 없도록
- core/는 공간 내부를 모름. 공간끼리 import 금지. 공간은 ctx만 사용.
- 공간 하나를 작업할 때는 그 공간 폴더와 core/ctx.js만 읽기 (다른 공간은 읽지 않음)
- 공간 CSS는 `.space-<id>` 아래로만 작성
- 핸드폰 기준 디자인: #app = 앱 화면(핸드폰·태블릿 전체, 컴퓨터 1024px 이상에선 가운데 가로 4:3 화면, 나머지는 같은 배경의 빈 공간). 크기는 px/vw 대신 cqw/cqh(#app 기준) 사용
- 메인(core/)은 항상 그냥 JS. 공간은 만들기 전에 사용자와 상의해서 JS / React 결정 (STRUCTURE.md 7장)
- bammy17_2026(기존 앱)과 코드·데이터를 공유하지 않음
