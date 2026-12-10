// 홈페이지에서 바꾸고 싶은 값은 모두 여기. 이 파일만 고치면 화면에 반영됨

export const config = {
  name: 'ex works space',              // 홈의 큰 이름, 브라우저 탭 이름
  tagline: '떠오른 생각을 현실로',       // 이름 아래 짧은 문구
  logo: 'assets/logo.png',             // 왼쪽 위 로고. ''로 비우면 숨김
  logoWhite: true,                     // true = 하얀 로고, false = 원래 파란색
  font: 'supermagic',                  // 처음 글꼴 (core/fonts.js의 id). 커스텀에서 고르면 그게 먼저
  theme: 'light',                      // 처음 테마: light(밝게) / dark(어둡게). 커스텀에서 고르면 그게 먼저
  intro: true,                         // 처음 켤 때 로고, 메뉴, 이름, 대시보드가 차례로 나타남. false = 바로 보임

  scene: 'lilac',                      // 처음 배경 (아래 scenes 중 하나). 커스텀에서 고르면 그게 먼저
  scenes: {
    lilac: 'assets/scenes/lilac.jpg',  // 연보라 하늘과 언덕 (사진: Jared Erondu, CC0)
    green: 'assets/scenes/green.jpg',  // 안개 낀 초록 언덕 (사진: Jeremy Cai, CC0)
    sea:   'assets/scenes/sea.jpg',    // 맑은 바닷가 (사진: Paul Jarvis, Unsplash 무료 사진)
  },
  // 아이디어 카드의 표지 사진 (세로 사진, 가로:세로 = 0.73). 어떤 페이지에 쓸지는 core/registry.js의 photo
  covers: {
    writing: 'assets/covers/writing.jpg',  // 나무 책상 위 노트와 펜 (사진: Kira auf der Heide, Unsplash 무료 사진)
    world:   'assets/covers/world.jpg',    // 세계관 공간에서 그린 행성 그림
    wall:    'assets/covers/wall.jpg',     // 벽에 비친 풀 그림자. 아직 주제가 없는 페이지 (Unsplash 무료 사진 uWVh-OSEEZo)
  },
  // 커스텀 > 배경에 나오는 것. 사진을 위 scenes에 넣고 여기에 한 줄
  backgrounds: [
    { id: 'lilac', name: '연보라 언덕', note: '해 질 무렵' },
    { id: 'green', name: '초록 들판',   note: '안개 낀 산' },
    { id: 'sea',   name: '맑은 바다',   note: '시원한 아침' },
  ],

  // 앱 전체에서 같이 쓰는 이름. 여기서 바꾸면 모든 화면에 반영됨 (메뉴 이름은 아래 menu, ideapage 이름은 core/registry.js)
  names: {
    topic:  '페이지',     // 아이디어 화면의 카드 하나 (ideapage)
    memo:   '메모',
    write:  '메모 적기',  // 대시보드 위젯
    control: '컨트롤 센터',  // 점 네 개 버튼을 누르면 나오는 팝업
    sticky: '포스트잇',   // 화면에 붙이는 메모
    board:  '대시보드',   // 홈 아래에서 올라오는 판. 그 안의 칸은 위젯
  },

  // 위쪽 메뉴. 순서 = 화면 순서. id는 주소(#/id)에 쓰임. icon은 core/icons.js
  menu: [
    { id: 'home',     label: '홈',       icon: 'home' },
    { id: 'ideas',    label: '아이디어', icon: 'idea' },
    { id: 'profile',  label: '프로필',   icon: 'user' },
    { id: 'custom',   label: '커스텀',   icon: 'brush' },
    { id: 'settings', label: '설정',     icon: 'gear' },
  ],

  // 홈 대시보드에 처음 올라가 있는 위젯과 순서 (종류는 core/widgets.js). 빈틈없이 맞물려 채워짐
  board: ['photo', 'clock', 'calendar', 'memo', 'todo', 'recent', 'topics', 'motto'],
  recent: 5,                                        // 최근 메모 위젯에 보이는 개수

  // 아직 틀만 있는 화면. 실제로 만들면 여기서 빼고 core/shell.js의 pages에 연결
  drafts: {
    custom:   { text: '내 취향대로 꾸미는 공간이에요.',   rows: [] },
    settings: { text: '앱을 관리하는 공간이에요.',        rows: [] },
  },
};

export const menuName = id => config.menu.find(m => m.id === id)?.label ?? id;
