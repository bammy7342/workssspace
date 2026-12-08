import { spaces } from './registry.js';
import { createStore } from './store.js';

const store = createStore('_core');
const GAP = 11;       // 표지 사이 각도(도)
const STEP_PX = 90;   // 드래그 몇 px에 한 칸 회전하는지

// 바퀴를 그리고, 정리 함수를 돌려줌
export async function renderWheel(app) {
  const last = spaces.length - 1;
  const clamp = (v, pad = 0) => Math.min(Math.max(v, -pad), last + pad);
  let pos = clamp((await store.get('wheel', { pos: Math.floor(last / 2) })).pos);

  const main = document.createElement('main');
  main.className = 'wheel';
  main.innerHTML = '<h1 class="wheel-title"></h1><div class="wheel-ring"></div>';
  main.firstChild.textContent = document.title;   // 홈페이지 이름 = index.html의 <title>
  const ring = main.lastChild;

  const arms = spaces.map((s, i) => {
    const arm = document.createElement('div');
    arm.className = 'wheel-arm';
    arm.innerHTML = `
      <a class="wheel-item" href="#/s/${s.id}">
        <div class="wheel-label"><b></b><span></span></div>
        <div class="wheel-cover"></div>
      </a>`;
    const [b, span] = arm.querySelectorAll('b, span');
    b.textContent = s.label[0] || '';
    span.textContent = s.label[1] || '';
    const cover = arm.querySelector('.wheel-cover');
    cover.textContent = s.title;
    cover.style.background = s.cover.bg;
    cover.style.color = s.cover.fg;
    arm.dataset.i = i;
    ring.append(arm);
    return arm;
  });

  const layout = () => arms.forEach((arm, i) => {
    const d = i - pos;
    arm.style.transform = `rotate(${d * GAP}deg)`;
    arm.style.setProperty('--d', Math.min(Math.abs(d), 4));
    arm.classList.toggle('center', Math.round(pos) === i);
  });
  const snap = () => { pos = clamp(Math.round(pos)); layout(); store.set('wheel', { pos }); };

  app.innerHTML = '';
  app.append(main);
  layout();

  const ac = new AbortController();
  const on = (t, ev, fn, o = {}) => t.addEventListener(ev, fn, { ...o, signal: ac.signal });

  // 드래그 회전
  let startX = 0, startPos = 0, dragging = false, moved = false;
  on(main, 'pointerdown', e => {
    dragging = true; moved = false; startX = e.clientX; startPos = pos;
  });
  on(window, 'pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 5 && !moved) { moved = true; main.classList.add('dragging'); }
    if (moved) { pos = clamp(startPos - dx / STEP_PX, 0.4); layout(); }
  });
  on(window, 'pointerup', () => {
    if (!dragging) return;
    dragging = false;
    main.classList.remove('dragging');
    if (moved) snap();
  });
  on(main, 'dragstart', e => e.preventDefault());

  // 휠, 화살표로 한 칸씩
  let lock = 0;
  const step = dir => { pos = clamp(Math.round(pos) + dir); snap(); };
  on(main, 'wheel', e => {
    e.preventDefault();
    const now = Date.now();
    if (now - lock < 180) return;
    lock = now;
    step(Math.sign(e.deltaY || e.deltaX));
  }, { passive: false });
  on(window, 'keydown', e => {
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Enter') arms[Math.round(pos)]?.querySelector('a').click();
  });

  // 클릭하면 확대 전환 후 공간으로
  on(main, 'click', e => {
    const a = e.target.closest('.wheel-item');
    if (!a) return;
    e.preventDefault();
    if (moved) return;
    const arm = a.parentElement;
    pos = +arm.dataset.i;
    store.set('wheel', { pos });
    layout();
    arm.classList.add('opening');
    main.classList.add('opening');
    setTimeout(() => { location.hash = a.getAttribute('href'); }, 320);
  });

  return () => ac.abort();
}
