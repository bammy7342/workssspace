// 프로필 화면에 채워 둔 예제. 나중에 실제 내용으로 바꿀 곳
// ideapage의 이름·개수는 여기가 아니라 core/registry.js에서 가져옴
export const example = {
  lock: false,   // 오른쪽 위 잠금 스위치 보이기
  // 왼쪽 메뉴 (누르면 선택 표시와 제목만 바뀜). pages = 이 아래에 ideapage들이 폴더처럼 들어감
  side: [
    { icon: 'home',   label: '프로필홈' },
    { icon: 'search', label: '검색' },
    { icon: 'work',   label: '작업공간', on: true, pages: true },
  ],
  // 카드. page = 몇 번째 ideapage인지, x·y·w = 오른쪽 칸 크기에 대한 %
  cards: [
    { id: 'a', page: 1, x: 52, y: 17, w: 28, image: 'green', tags: ['구체화 중'], title: '첫 번째 아이디어' },
    { id: 'b', page: 2, x: 5,  y: 49, w: 18, title: '메모 정리하기', done: 12 },
    { id: 'c', page: 3, x: 24, y: 77, w: 18, title: '자료 조사하기', done: 48 },
    { id: 'd', page: 4, x: 76, y: 72, w: 18, title: '마무리하기', done: 90 },
  ],
  // 선. 앞 카드의 from 쪽에서 나와 한 번 꺾어 뒤 카드의 to 쪽으로
  links: [
    { a: 'b', from: 'top',    b: 'a', to: 'left' },
    { a: 'a', from: 'bottom', b: 'c', to: 'right' },
    { a: 'a', from: 'right',  b: 'd', to: 'top' },
  ],
};
