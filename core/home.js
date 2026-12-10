// 홈: 큰 이름, 짧은 문구 + 아래에서 올라오는 대시보드
import { config } from './config.js';
import { h } from './dom.js';
import { createDashboard } from './dashboard.js';

// id: 'home' 또는 'board'(대시보드가 올라온 상태)
export async function renderHome(view, id) {
  const main = h('main.home', {},
    h('h1', { text: config.name }),
    h('p', { text: config.tagline }));
  const board = await createDashboard(up => main.classList.toggle('away', up));
  board.setOpen(id === 'board');
  view.append(main, board.el);

  // 홈 ↔ 대시보드는 화면을 새로 그리지 않고 판만 움직임
  return Object.assign(() => board.dispose(), {
    route: next => {
      if (next !== 'home' && next !== 'board') return false;
      board.setOpen(next === 'board');
      return true;
    },
  });
}
