// 작업공간 목록. 한 줄 = 왼쪽 메뉴 하나, 위에서부터 차례로
// id = 저장 자리와 주소(#/s/<id>)의 이름. 바꾸면 저장된 내용과 끊기므로, 바꿀 때는 core/migrate.js에서 옮기기. icon = core/icons.js
// soon = 아직 안 만든 공간. 메뉴에 '준비 중'으로 나옴
// home = 홈에 보여 줄 것(최근 작업, 쓰던 글)을 내주는 파일. days = 홈 달력에 그달에 한 일을 내주는 파일 (core/days.js). share = 다른 공간에 빌려주는 기능 (ctx.borrow로 받음)
// hidden = 메뉴에 안 나오는 저장 자리. 세계 내용은 서재가 빌려 씀
const basic = { kind: 'basic', soon: true, load: () => import('../spaces/_basic/space.js') };
export const spaces = [
  { id: 'library', title: '서재', icon: 'book', kind: 'writing', load: () => import('../spaces/writing/space.js'), home: () => import('../spaces/writing/home.js'), days: () => import('../spaces/writing/days.js') },
  { id: 'shop', title: '가게', icon: 'cart', kind: 'shop', load: () => import('../spaces/shop/space.js') },
  { id: 'market', title: '시장', icon: 'pie', ...basic },
  { id: 'world', title: '세계', kind: 'world', hidden: true, share: () => import('../spaces/world/share.js') },
];

// 예전 id → 지금 id. 저장된 자료는 core/migrate.js가 옮기고, 예전 주소(#/s/ideacard-1)는 router가 바꿔 줌
export const oldIds = { 'ideacard-1': 'library', 'ideacard-2': 'world', 'ideacard-3': 'market', 'ideacard-4': 'shop' };

// 홈 가운데의 지구 (세계의 3D를 같이 씀)
export const globe = () => import('../spaces/world/globe.js');
