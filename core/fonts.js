// 고를 수 있는 글꼴과 지금 글꼴. 새 글꼴 = 파일을 assets/fonts에 넣고, core/fonts.css에 @font-face, 여기에 한 줄
import { config } from './config.js';
import { createStore } from './store.js';

const store = createStore('_core');

export const fonts = [
  { id: 'supermagic', name: '슈퍼매직',         family: 'Cafe24 Supermagic',   note: '개성 있고 귀여운' },
  { id: 'suit',       name: '수트',             family: 'SUIT',                note: '깔끔하고 둥근' },
  { id: 'pretendard', name: '프리텐다드',       family: 'Pretendard',          note: '또렷하고 힘 있는' },
  { id: 'plex',       name: '플렉스 산스',      family: 'IBM Plex Sans KR',    note: '단정한 사무실 느낌' },
  { id: 'round',      name: '나눔스퀘어라운드', family: 'NanumSquareRound',    note: '부드럽고 친근한' },
  { id: 'dodum',      name: '고운돋움',         family: 'Gowun Dodum',         note: '따뜻한 손맛' },
  { id: 'batang',     name: '고운바탕',         family: 'Gowun Batang',        note: '책 같은' },
  { id: 'coding',     name: '나눔고딕코딩',     family: 'Nanum Gothic Coding', note: '글자 폭이 일정한' },
];

export const stack = f => `'${f.family}', system-ui, 'Malgun Gothic', sans-serif`;
const find = id => fonts.find(f => f.id === id) ?? fonts.find(f => f.id === config.font) ?? fonts[0];

export const currentFont = async () => find(await store.get('font', config.font));
// 앱 전체(공간 포함)가 --font-ui 하나를 같이 씀
export const applyFont = f => document.documentElement.style.setProperty('--font-ui', stack(f));
export async function setFont(id) {
  applyFont(find(id));
  await store.set('font', id);
}
