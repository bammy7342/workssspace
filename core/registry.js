// 작업공간 목록. 한 줄 = 왼쪽 메뉴 하나, 위에서부터 차례로
// id는 저장된 내용과 이어져 있어서 이름을 바꿔도 그대로 둠. icon = core/icons.js
// soon = 아직 안 만든 공간. 메뉴에 '준비 중'으로 나옴
// home = 홈에 보여 줄 것(최근 작업, 쓰던 글)을 내주는 파일. share = 다른 공간에 빌려주는 기능 (ctx.borrow로 받음)
// hidden = 메뉴에 안 나오는 저장 자리. 세계 내용은 작품이 빌려 씀
const basic = { kind: 'basic', soon: true, load: () => import('../spaces/_basic/space.js') };
export const spaces = [
  { id: 'ideacard-1', title: '서재', icon: 'book', kind: 'writing', load: () => import('../spaces/writing/space.js'), home: () => import('../spaces/writing/home.js') },
  { id: 'ideacard-4', title: '가게', icon: 'cart', ...basic },
  { id: 'ideacard-3', title: '시장', icon: 'pie', ...basic },
  { id: 'ideacard-2', title: '세계', kind: 'world', hidden: true, into: 'ideacard-1', share: () => import('../spaces/world/share.js') },
];

// 홈 가운데의 지구 (세계의 3D를 같이 씀)
export const globe = () => import('../spaces/world/globe.js');
