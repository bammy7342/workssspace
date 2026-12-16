// 앱에서 바꾸고 싶은 값은 모두 여기. 이 파일만 고치면 화면에 반영됨

export const config = {
  name: '궁리공방',                    // 왼쪽 위 이름, 브라우저 탭 이름
  logo: 'assets/logo.svg',             // 왼쪽 위 로고 (흰 그림, 바탕은 포인트 색)
  hello: ['안녕하세요', '오늘은 어디부터 이어 갈까요?'],      // 홈의 인사. 프로필에 이름을 적으면 첫 줄에 붙음
  font: 'suit',                        // 처음 글꼴 (core/fonts.js의 id). 설정에서 고르면 그게 먼저
  theme: 'light',                      // 처음 테마: light(밝게) / dark(어둡게). 사용자가 바꾸면 그게 먼저
  accent: 'orange',                    // 처음 포인트 색 (아래 accents의 id). 설정에서 고르면 그게 먼저
  // 포인트 색. 실제 색 값은 core/core.css 맨 위의 [data-accent]
  accents: [
    { id: 'orange', name: '살구·주황' },
    { id: 'violet', name: '보라' },
    { id: 'blue',   name: '파랑' },
  ],

  // 시험용: 켤 때 서버 준비를 일부러 이만큼(ms) 늦춤. 홈이 먼저 뜨고 칸이 나중에 채워지는지 볼 때만. 평소에는 0 (올리기 전에 꼭 0으로)
  testWait: 0,

  // 서버 (Supabase). 주소와 공개 키(publishable/anon)만 적음. 둘 다 공개돼도 괜찮음 (자료는 서버의 규칙으로 막혀 있음)
  // 비밀 키(service_role / secret)와 카카오 키는 절대 여기에 적지 않기. 비어 있으면 서버 없이 이 컴퓨터에만 저장
  server: {
    url: 'https://hzmdgnaxhratwktxdptc.supabase.co',   // 예: 'https://abcdefgh.supabase.co'
    key: 'sb_publishable_pvUw4ZmrWzovBIS9vSyPXQ_QaSxrSwU',   // 예: 'sb_publishable_...' 또는 'eyJ...'(anon)
    lib: 'https://esm.sh/@supabase/supabase-js@2.120.0',     // 서버와 이야기하는 도구 (설치 없이 받아 씀)
    every: 5,                            // 몇 분마다 다른 컴퓨터에서 바꾼 것이 있는지 볼지
  },
  // 사진: 서버가 무료(보관함 1GB)라서 최대한 작게. WebP로 긴 쪽 max px, 화질 quality. 서버에 올릴 때도 다시 이 크기로 줄임
  // sync = 사진을 서버 보관함(Supabase Storage의 photos)에도 올릴지. 보관함 설정은 supabase/schema.sql 맨 아래
  photos: { max: 800, quality: .7, sync: true },

  // 앱 전체에서 같이 쓰는 이름. 작업공간의 이름은 core/registry.js
  names: {
    topic:  '작업공간',
    memo:   '메모',
    control: '컨트롤 센터',  // 점 네 개 버튼을 누르면 나오는 팝업
    sticky: '포스트잇',   // 화면에 붙이는 메모
    info:   '오늘',       // 홈 오른쪽의 정보 칸
    idea:   '브레인스토밍',  // 생각을 가지로 펼치는 공용 도구 (#/idea). 홈·서재·가게에서 시작
  },

  // 왼쪽 메뉴에서 작업공간 말고 나머지. id는 주소(#/id)에 쓰임. icon은 core/icons.js. side = 아래쪽 '나' 묶음
  menu: [
    { id: 'home',     label: '홈',     icon: 'home' },
    { id: 'profile',  label: '프로필', icon: 'user', side: true },
    { id: 'settings', label: '설정',   icon: 'gear', side: true },
  ],

  // 홈 오른쪽에 처음 켜져 있는 정보와 순서 (종류는 core/widgets.js)
  info: ['weather', 'rate', 'todo', 'calendar'],
  recent: 4,                           // '최근 메모' 칸에 보이는 개수
  works: 3,                            // 홈 아래 '최근 작업'에 보이는 개수

  // 날씨를 볼 수 있는 곳 [이름, 위도, 경도]. 첫 줄이 처음 값
  cities: [
    ['서울', 37.57, 126.98], ['인천', 37.46, 126.71], ['수원', 37.26, 127.03], ['춘천', 37.88, 127.73], ['강릉', 37.75, 128.88],
    ['청주', 36.64, 127.49], ['대전', 36.35, 127.38], ['세종', 36.48, 127.29], ['천안', 36.81, 127.11], ['전주', 35.82, 127.15],
    ['광주', 35.16, 126.85], ['목포', 34.81, 126.39], ['대구', 35.87, 128.60], ['포항', 36.02, 129.34], ['울산', 35.54, 129.31],
    ['부산', 35.18, 129.08], ['창원', 35.23, 128.68], ['제주', 33.50, 126.53],
  ],
  // 홈의 지구. view = 처음에 가운데로 보이는 곳 [위도, 경도] (다섯 곳이 다 보이는 자리)
  world: {
    view: [50, 140],
    // side = 칸이 놓이는 쪽(위에서부터 차례로), at = 지구 위의 점 [위도, 경도], money = [기호, 몇 단위로, 이름]
    // words = 뉴스 제목에 이 말이 먼저 나오면 그 나라 소식
    places: [
      { id: 'eu', name: '유럽', side: 'left',  at: [50, 10],    money: ['EUR', 1, '1유로'],   words: '유럽|EU|英|佛|獨|영국|프랑스|독일|이탈리아|스페인|마크롱|나토|NATO|ECB|네덜란드|벨기에|스웨덴|폴란드|그리스' },
      { id: 'cn', name: '중국', side: 'left',  at: [35, 104],   money: ['CNY', 1, '1위안'],   words: '중국|中|시진핑|베이징|상하이|홍콩' },
      { id: 'kr', name: '한국', side: 'left',  at: [36.5, 127.8], money: ['KRW', 1000, '1,000원'] },
      { id: 'us', name: '미국', side: 'right', at: [42, -108],  money: ['USD', 1, '1달러'],   words: '미국|美|(?:^|[ ·])미 |트럼프|백악관|워싱턴|뉴욕|연준' },
      { id: 'jp', name: '일본', side: 'right', at: [36.2, 138.5], money: ['JPY', 100, '100엔'], words: '일본|日|도쿄|다카이치|일왕|후쿠시마|오사카' },
    ],
    // 뉴스를 받아 오는 곳 [신문사, 주소, 한 나라 소식만 있으면 그 나라 id]
    feeds: [
      ['연합뉴스', 'https://www.yna.co.kr/rss/international.xml'], ['경향신문', 'https://www.khan.co.kr/rss/rssdata/kh_world.xml'], ['동아일보', 'https://rss.donga.com/international.xml'],
      ['한겨레', 'https://www.hani.co.kr/rss/international'], ['노컷뉴스', 'https://rss.nocutnews.co.kr/category/world.xml'], ['뉴시스', 'https://www.newsis.com/RSS/international.xml'],
      ['연합뉴스', 'https://www.yna.co.kr/rss/politics.xml', 'kr'], ['연합뉴스', 'https://www.yna.co.kr/rss/economy.xml', 'kr'], ['경향신문', 'https://www.khan.co.kr/rss/rssdata/politic_news.xml', 'kr'],
      ['동아일보', 'https://rss.donga.com/politics.xml', 'kr'], ['한겨레', 'https://www.hani.co.kr/rss/politics', 'kr'], ['뉴시스', 'https://www.newsis.com/RSS/politics.xml', 'kr'],
    ],
  },
  // 환율에 보이는 돈 [기호, 이름, 몇 단위로]
  money: [['USD', '미국 달러', 1], ['JPY', '일본 엔', 100], ['EUR', '유로', 1], ['CNY', '중국 위안', 1]],

  // 브레인스토밍 (core/idea.js). 위에서 아래로 뻗는 트리
  idea: {
    saveWait: 600,        // 고치고 몇 ms 뒤에 저장할지
    undo: 100,            // 되돌리기를 몇 번까지 기억할지
    typingGap: 1200,      // 이 시간 안에 이어서 친 글자는 되돌리기 한 번으로
    card: [200, 74],      // 카드 너비·높이 (px, 확대 100%일 때)
    gap: [26, 64],        // 카드 사이 가로·세로 간격
    zoom: [.3, 2],        // 가장 작게·크게
  },
};

export const menuName = id => config.menu.find(m => m.id === id)?.label ?? id;
