// 세계관 공간에서 바꿀 만한 값
export const config = {
  font: 'dodum',          // 화면 글꼴 (core/fonts.js의 id)
  titleFont: 'batang',    // 제목 글꼴

  // 처음에 고르는 모양. 구조는 모두 같고 생김새와 이름만 다름
  // 새 모양 추가: 여기에 한 줄 + shapes.js에 같은 이름으로 가운데 물체 만들기
  // levels = 깊이마다 부르는 이름 (마지막 것은 그 아래로 계속), base = 생각이 놓이는 바탕(paint.js의 BASES), tag = 이름이 놓이는 높이
  shapes: {
    planet: { name: '행성', note: '행성에서 지역으로, 지역에서 작은 지역으로', base: 'island', tag: .9, land: true,  levels: ['행성', '지역', '작은 지역', '장소'], marks: ['forest', 'mountain', 'house', 'castle', 'tower', 'sea'] },
    earth:  { name: '지구', note: '실제 대륙 모양 그대로',                  base: 'island', tag: .9,  levels: ['지구', '지역', '작은 지역', '장소'], marks: ['forest', 'mountain', 'house', 'castle', 'tower', 'sea'] },
    brain:  { name: '뇌',   note: '생각이 생각을 물고 뻗어 나가요',           base: 'cloud', tag: .64, levels: ['뇌', '생각', '이어진 생각'],       marks: ['none'] },
  },

  // 행성을 만들 때 고르는 지형 (land: true인 모양만). 자리는 랜덤, 여기서 고르는 것은 양. start = 처음 값
  land: {
    sea:  { name: '바다와 땅', levels: ['바다 많이', '보통', '땅 많이'], start: 1 },
    wood: { name: '숲',        levels: ['없음', '적게', '보통', '많이'], start: 2 },
    peak: { name: '산지',      levels: ['없음', '적게', '보통', '많이'], start: 2 },
    sand: { name: '사막',      levels: ['없음', '적게', '보통', '많이'], start: 1 },
    ice:  { name: '얼음',      levels: ['없음', '적게', '보통', '많이'], start: 1 },
  },

  // 생각에 얹는 그림 (그리는 법은 paint.js의 MARKS)
  marks: { none: '없음', forest: '숲', mountain: '산', house: '집', castle: '성', tower: '등대', sea: '바다', person: '사람', heart: '마음', star: '별', moon: '달', fire: '불', key: '열쇠', question: '궁금한 것' },

  // 물감. 첫 가지마다 차례로 쓰고, 그 아래는 같은 색을 이어받음 (노란색은 안 씀)
  colors: { sage: '#9fc0a0', sky: '#9bbfd9', lilac: '#b7a5d6', rose: '#e0a6b4', teal: '#86bcb9', coral: '#e5a593', slate: '#9aa6bd' },

  // 소설 매니지먼트를 켰을 때 쓰는 분류. 글쓰기툴의 긴 글도 이것을 그대로 씀
  // mark = 처음 얹는 그림, paint = 처음 칠하는 색(colors의 이름), color가 있는 것만 글쓰기툴 관계도에 점으로 나옴
  kinds: {
    back:   { name: '세계 배경', icon: 'photo', hint: '시대, 규칙, 분위기',  mark: 'mountain', paint: 'slate' },
    story:  { name: '스토리',    icon: 'files', hint: '줄거리, 복선, 결말',  mark: 'star',     paint: 'coral' },
    person: { name: '인물',      color: '#b7a3f0', hint: '성격, 습관, 과거', mark: 'person',   paint: 'lilac' },
    place:  { name: '장소',      color: '#5b9cf5', hint: '모습, 소리, 냄새', mark: 'house',    paint: 'sky' },
    idea:   { name: '개념',      color: '#ea8fb4', hint: '이 세계에만 있는 것', mark: 'key',   paint: 'rose' },
  },
  versions: 20,           // 파일 하나에 남겨 두는 지난 버전 수

  // 크기와 거리. 한 단계 깊어질 때마다 shrink만큼 작아짐
  size: 0.72, reach: 1.95, shrink: 0.74,
  fade: 0.2,              // 지금 보는 곳과 상관없는 것의 진하기
};
