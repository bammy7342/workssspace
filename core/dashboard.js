// 홈 아래쪽 3분의 1에 보이다가 누르면 올라오는 대시보드(위젯 모음). 큰 네모 바깥을 누르면 내려감
// 열림 = #/board, 닫힘 = #/home
import { config } from './config.js';
import { h } from './dom.js';
import { createBoard } from './board.js';

export async function createDashboard(setHidden) {
  const board = await createBoard();
  let open = false;
  const el = h('section.sheet', { 'aria-label': config.names.board }, board.grid, board.add);

  const setOpen = v => {
    open = v;
    el.classList.toggle('open', v);
    board.grid.inert = board.add.inert = !v;     // 내려가 있을 땐 안쪽이 선택되지 않게
    if (!v) { board.closeMenu(); board.grid.scrollTop = 0; }
    setHidden(v);
  };

  const inside = e => e.composedPath().some(n => n.matches?.('.sheet, .nav, .panel, .tools, .stickies, dialog, .toast'));
  let pressedIn = false;      // 글씨를 끌어 선택하다 바깥에서 놓은 경우는 무시
  const onDown = e => { pressedIn = inside(e) || !!document.querySelector('.panel'); };
  const onClick = e => {
    if (!open) { if (e.composedPath().includes(el)) location.hash = '#/board'; return; }
    if (!pressedIn && !inside(e)) location.hash = '#/home';
  };
  const onKey = e => {
    if (e.key !== 'Escape' || !open || document.querySelector('.panel, dialog[open]')) return;
    if (!board.closeMenu()) location.hash = '#/home';
  };
  addEventListener('pointerdown', onDown, true);
  addEventListener('click', onClick);
  addEventListener('keydown', onKey);
  return { el, setOpen, dispose: () => {
    board.dispose();
    removeEventListener('pointerdown', onDown, true);
    removeEventListener('click', onClick);
    removeEventListener('keydown', onKey);
  } };
}
