// 처음 켤 때 한 번만 나오는 모션. 순서와 빠르기는 core.css의 '처음 켤 때' 부분
// 새로고침이나 화면 이동 때는 안 나오고, 창을 닫고 다시 켜면 나옴
import { config } from './config.js';

export function playIntro(app) {
  if (!config.intro || sessionStorage.getItem('ws:intro')) return;
  sessionStorage.setItem('ws:intro', '1');
  const end = () => {
    clearTimeout(timer);
    removeEventListener('hashchange', end);
    app.classList.remove('intro');
  };
  const timer = setTimeout(end, 3200);
  addEventListener('hashchange', end);   // 도중에 다른 화면으로 가면 바로 끝냄
  app.classList.add('intro');
}
