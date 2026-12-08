// 바퀴에 올릴 공간 목록. 한 줄 = 표지 하나, 순서 = 바퀴 순서
// id: 주소·저장 키·CSS 클래스에 쓰임 (영문 소문자, 숫자)
// label: 표지 위 회전 라벨 [제목, 부제] / cover.bg: CSS 배경(색·그라데이션), cover.fg: 글자색

// ── 표지 색 ──
// 무지개를 같은 간격으로 나누지 않고, 예쁜 색상(h)만 골라 순서대로 나열
// 탁해지기 쉬운 올리브·연두 구간(약 100~160)은 건너뜀. 민트·페리윙클·바이올렛은 사용자가 빼기로 함
// l: 밝기(0~1), c: 진하기, dk: 아래쪽 어두워지는 정도 — 생략하면 기본값. 노랑처럼 밝아야 예쁜 색만 따로 지정
const PALETTE = [
  { name: '코랄',     h: 25 },
  { name: '피치',     h: 45 },
  { name: '살구',     h: 65,  l: .84 },
  { name: '버터',     h: 92,  l: .92, c: .12, dk: .07 },
  { name: '씨폼',     h: 182, l: .87, c: .11, dk: .12 },  // 버터→아쿠아 사이를 잇는 밝은 청록
  { name: '아쿠아',   h: 205 },
  { name: '하늘',     h: 230 },
  { name: '코발트',   h: 255, l: .74 },
  { name: '라벤더',   h: 295, l: .78 },
  { name: '마젠타',   h: 335 },
  { name: '핑크',     h: 355 },
];
const SOFT = 40;               // 표지 안 빛 번짐 세기 (0~100)

const mix = (x, y, p) => `color-mix(in oklab, ${x} ${p}%, ${y})`;
const ok = (l, c, h) => `oklch(${Math.min(l, .97)} ${c} ${h})`;
const tone = ({ h, l = .8, c = .15, dk = .2 }) =>
  `radial-gradient(circle at 22% 18%, ${mix(ok(l + .13, c * .7, h + 20), 'transparent', SOFT)} 0, transparent 60%),` +
  `radial-gradient(circle at 82% 85%, ${mix(ok(l - dk, c * 1.3, h - 20), 'transparent', SOFT)} 0, transparent 62%),` +
  `linear-gradient(155deg, ${ok(l, c, h)}, ${mix(ok(l - dk * .6, c * 1.2, h + 10), ok(l, c, h), 50)})`;

export const spaces = [
  { id: 'space1',  title: '메모장', label: ['coral', ''], cover: { bg: tone(PALETTE[0]),  fg: '#fff' }, load: () => import('../spaces/space1/space.js') },
  { id: 'space2',  title: '', label: ['peach', ''], cover: { bg: tone(PALETTE[1]),  fg: '#fff' }, load: () => import('../spaces/space2/space.js') },
  { id: 'space3',  title: '', label: ['apricot', ''], cover: { bg: tone(PALETTE[2]),  fg: '#fff' }, load: () => import('../spaces/space3/space.js') },
  { id: 'space4',  title: '', label: ['butter', ''], cover: { bg: tone(PALETTE[3]),  fg: '#fff' }, load: () => import('../spaces/space4/space.js') },
  { id: 'space5',  title: '', label: ['seafoam', ''], cover: { bg: tone(PALETTE[4]),  fg: '#fff' }, load: () => import('../spaces/space5/space.js') },
  { id: 'space6',  title: '', label: ['aqua', ''], cover: { bg: tone(PALETTE[5]),  fg: '#fff' }, load: () => import('../spaces/space6/space.js') },
  { id: 'space7',  title: '', label: ['sky', ''], cover: { bg: tone(PALETTE[6]),  fg: '#fff' }, load: () => import('../spaces/space7/space.js') },
  { id: 'space8',  title: '', label: ['cobalt', ''], cover: { bg: tone(PALETTE[7]),  fg: '#fff' }, load: () => import('../spaces/space8/space.js') },
  { id: 'space9',  title: '', label: ['lavender', ''], cover: { bg: tone(PALETTE[8]),  fg: '#fff' }, load: () => import('../spaces/space9/space.js') },
  { id: 'space10', title: '', label: ['magenta', ''], cover: { bg: tone(PALETTE[9]),  fg: '#fff' }, load: () => import('../spaces/space10/space.js') },
  { id: 'space11', title: '', label: ['pink', ''], cover: { bg: tone(PALETTE[10]), fg: '#fff' }, load: () => import('../spaces/space11/space.js') },
];
