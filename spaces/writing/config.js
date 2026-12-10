// 글쓰기툴에서 바꿀 만한 값은 모두 여기
export const config = {
  goal: 500,          // 처음 하루 목표 (글자)
  font: 'suit',       // 새 글의 본문 글꼴 (core/fonts.js의 id). 글마다 따로 바꿀 수 있음
  versions: 20,       // 글 하나에 남겨 두는 지난 버전 수
  versionEvery: 10,   // 쓰는 동안 지난 버전을 남기는 간격 (분)

  // 글 종류. 나중에 바꿀 수 있음
  types: {
    short: { name: '짧은 글',     note: '일기, 에세이, 블로그', icon: 'memo' },
    long:  { name: '긴 글',       note: '소설, 책. 챕터로 나눠 써요', icon: 'book' },
    plan:  { name: '정리하는 글', note: '기획서, 공부 노트. 틀이 있어요', icon: 'layers' },
  },
  // 정리하는 글의 틀. 한 줄 = 틀 하나, heads = 미리 적혀 있는 제목들
  plans: [
    { name: '기획서',    heads: ['한 줄 요약', '왜 하나요', '무엇을 만드나요', '누가 쓰나요', '할 일과 순서'] },
    { name: '공부 노트', heads: ['오늘 배운 것', '핵심 정리', '헷갈리는 것', '다시 볼 것'] },
    { name: '회의 정리', heads: ['언제, 누구와', '나눈 이야기', '정한 것', '다음에 할 일'] },
    { name: '빈 틀',     heads: ['첫 번째 제목'] },
  ],
};
