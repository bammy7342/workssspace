// 주제 공간 목록. 한 줄 = 바퀴의 표지 하나, 위에서부터 차례로
// 공간을 만들면 예제 한 줄을 바꾸거나 새 줄을 추가
// id는 저장된 메모와 이어져 있어서 이름을 바꿔도 그대로 둠
// icon = 처음 그림 (core/icons.js의 PAGE_ICONS 중 하나). 사용자가 앱에서 바꾸면 그게 먼저
// app = 홈페이지와 다른 모양을 가진 앱 같은 공간. 바탕색(bg)과 뒤로가기 버튼 색(ink)
// share = 다른 공간에 빌려주는 기능 (ctx.borrow로 받음). 공간끼리는 서로 직접 부르지 않음
// photo = 표지 사진. cover는 config.covers의 이름, tint는 사진을 물들일 색(없어도 됨). 사용자가 앱에서 바꾼 사진이 있으면 그게 먼저
// 예: { id: 'writing', title: '작문', color: '라벤더', load: () => import('../spaces/writing/space.js') },
const example = { kind: 'basic', load: () => import('../spaces/_basic/space.js') };   // 아직 안 만든 공간이 같이 쓰는 기본 화면
export const spaces = [
  { id: 'ideacard-1', title: 'ex 글쓰기툴', icon: 'book', color: '코랄', photo: { cover: 'writing' }, kind: 'writing', app: { bg: '#181818', ink: '#cccccc' }, load: () => import('../spaces/writing/space.js') },
  { id: 'ideacard-2', title: 'ex 세계관', icon: 'moon', color: '버터', photo: { cover: 'world' }, kind: 'world', app: { bg: '#f1f0f6', ink: '#443d52' }, load: () => import('../spaces/world/space.js'), share: () => import('../spaces/world/share.js') },
  { id: 'ideacard-3', title: 'ideapage 3', icon: 'leaf', color: '씨폼', photo: { cover: 'wall', tint: '#b4cdea' }, ...example },
  { id: 'ideacard-4', title: 'ideapage 4', icon: 'pie', color: '하늘', photo: { cover: 'wall', tint: '#b5d6c2' }, ...example },
  { id: 'ideacard-5', title: 'ideapage 5', icon: 'note', color: '라벤더', photo: { cover: 'wall', tint: '#edc0cb' }, ...example },
];

// 주제 색. 내 주제 위젯에 씀
// 탁해지기 쉬운 올리브·연두는 건너뜀. 민트·페리윙클·바이올렛은 사용자가 빼기로 함
export const PALETTE = [
  { name: '코랄',   h: 25 },
  { name: '피치',   h: 45 },
  { name: '살구',   h: 65,  l: .84 },
  { name: '버터',   h: 92,  l: .92, c: .12 },
  { name: '씨폼',   h: 182, l: .87, c: .11 },
  { name: '아쿠아', h: 205 },
  { name: '하늘',   h: 230 },
  { name: '코발트', h: 255, l: .74 },
  { name: '라벤더', h: 295, l: .78 },
  { name: '마젠타', h: 335 },
  { name: '핑크',   h: 355 },
];
export function tint(name) {
  const { h, l = .8, c = .15 } = PALETTE.find(p => p.name === name) || PALETTE[0];
  return `oklch(${l} ${c} ${h})`;
}
