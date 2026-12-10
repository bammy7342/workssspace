// 컨트롤 버튼(점 네 개). 누르면 컨트롤 센터 팝업, 꾹 누르면 들어서 원하는 곳에 놓음
// 컨트롤 센터에 기능 추가 = memo-panel.js의 tiles
import { config } from './config.js';
import { h } from './dom.js';
import { createStore } from './store.js';
import { openPanel, closePanel, isPanelOpen } from './memo-panel.js';

const store = createStore('_core');
const HOLD = 400;     // 이만큼(ms) 누르고 있으면 들림
const DOCK = 40;      // 원래 자리에서 이만큼(px) 안에 놓으면 제자리로

// 모든 화면에 있음. topic: ideapage 안이면 그 id (메모가 그 페이지 메모로 저장됨), 아니면 null
export async function mountTools(host, topic = null) {
  const btn = h('button.tools-btn', { icon: 'control', 'aria-label': config.names.control, title: `${config.names.control} (꾹 누르면 옮길 수 있어요)` });
  const box = h('div.tools', {}, btn);

  // 놓은 자리: 화면 크기에 대한 비율(0~1). 메뉴 화면들과 ideapage 안을 따로 기억. 옮긴 적 없으면 core.css의 기본 자리
  const spot = topic ? 'space' : 'main';
  const put = p => {
    box.classList.add('moved');
    box.style.setProperty('--x', p.x);
    box.style.setProperty('--y', p.y);
  };
  const saved = (await store.get('toolsPos', {}))[spot];
  if (saved) put(saved);

  // 꾹 누르기
  let timer = 0, from = null, pos = null, held = false;
  const lift = () => { held = true; box.classList.add('held'); };
  btn.addEventListener('pointerdown', e => {
    if (e.button) return;
    held = false; pos = null; from = { x: e.clientX, y: e.clientY };
    btn.setPointerCapture(e.pointerId);
    timer = setTimeout(lift, HOLD);
  });
  btn.addEventListener('pointermove', e => {
    if (!from) return;
    if (!held) { if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) clearTimeout(timer); return; }
    const v = host.getBoundingClientRect();
    pos = { x: (e.clientX - v.left) / v.width, y: (e.clientY - v.top) / v.height };
    put(pos);
  });
  const drop = async () => {
    clearTimeout(timer);
    from = null;
    box.classList.remove('held');
    if (!held || !pos) return;
    // 원래 자리 가까이에 놓으면 제자리로 돌아감
    const at = { x: box.offsetLeft, y: box.offsetTop };
    box.classList.remove('moved');
    const home = Math.hypot(box.offsetLeft - at.x, box.offsetTop - at.y) < DOCK;
    if (!home) box.classList.add('moved');
    const all = await store.get('toolsPos', {});
    if (home) delete all[spot]; else all[spot] = pos;
    await store.set('toolsPos', all);
  };
  btn.addEventListener('pointerup', drop);
  btn.addEventListener('pointercancel', drop);
  btn.addEventListener('contextmenu', e => { if (held) e.preventDefault(); });
  btn.addEventListener('click', () => {
    if (held) { held = false; return; }     // 옮기고 놓은 것은 누른 게 아님
    if (isPanelOpen()) closePanel(); else openPanel({ tab: 'control', topic });
  });

  host.append(box);
  return () => { clearTimeout(timer); box.remove(); };
}
