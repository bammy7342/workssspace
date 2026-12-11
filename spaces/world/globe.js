// 홈 가운데의 지구. 돌려 보고 가까이·멀리만 됨. 나라 자리(경도, 위도)가 화면의 어디인지 알려 줌
import * as THREE from './lib/three.module.min.js';
import { SHAPES } from './shapes.js';
import { makeRenderer, shared, scrap } from './scene.js';

const RAD = Math.PI / 180, TURN = 68.4;      // TURN = shapes.js의 earth가 지도를 돌려 놓은 만큼(.19바퀴)
const FAR = 4.5, ROOM = 1.6, FOV = Math.atan(Math.tan(15 * RAD) * ROOM) * 2 / RAD;      // ROOM = 가까이 볼 때 잘리지 않게 그림을 자리보다 넉넉히

// view = 처음에 가운데로 볼 곳 [위도, 경도]. onFrame(자리 찾기) = 다시 그릴 때마다, onTap(x, y) = 끌지 않고 눌렀을 때
export function createEarth(host, { view, onFrame, onTap }) {
  const canvas = document.createElement('canvas');
  host.prepend(canvas);
  const r = makeRenderer(canvas), ratio = Math.min(devicePixelRatio || 1, 2), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .1, 20);
  r.setPixelRatio(ratio);
  const body = SHAPES.earth(shared(ratio));
  scene.add(body);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const aim = ([lat, lon]) => ({ a: (lon - TURN) * RAD, b: lat * RAD });
  const now = { ...aim(view), d: FAR }, goal = { ...now };
  let frame = 0, last = 0, size = 1, drag = null;

  const p = new THREE.Vector3(), out = new THREE.Vector3();
  // { x, y: 그림 안의 자리(px), front: 앞쪽에 보이는지 }
  const find = ([lat, lon]) => {
    const { a, b } = aim([lat, lon]);
    p.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b));
    const front = p.dot(cam.position) > 1.06;      // 1 = 지구의 테두리
    out.copy(p).project(cam);
    return { x: (out.x + 1) / 2 * size, y: (1 - out.y) / 2 * size, front };
  };
  function tick(time) {
    const k = still ? 1 : 1 - Math.exp(-Math.min(.05, Math.max(.001, (time - last) / 1000)) * 5); last = time;
    const moving = Math.abs(goal.a - now.a) > .001 || Math.abs(goal.b - now.b) > .001 || Math.abs(goal.d - now.d) > .003;
    for (const c of ['a', 'b', 'd']) now[c] = moving ? now[c] + (goal[c] - now[c]) * k : goal[c];
    cam.position.set(Math.sin(now.a) * Math.cos(now.b), Math.sin(now.b), Math.cos(now.a) * Math.cos(now.b)).multiplyScalar(now.d);
    cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    r.render(scene, cam);
    onFrame(find);
    frame = moving ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const fit = new ResizeObserver(() => { size = Math.round(Math.max(1, Math.min(host.clientWidth, host.clientHeight)) * ROOM); r.setSize(size, size, false); canvas.style.width = canvas.style.height = size + 'px'; wake(); });
  fit.observe(host);

  canvas.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, a: goal.a, b: goal.b, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    goal.a = drag.a - dx * .007; goal.b = Math.max(-1.35, Math.min(1.35, drag.b + dy * .007));
    wake();
  });
  canvas.addEventListener('pointerup', e => { const d = drag; drag = null; if (d && !d.moved) onTap(e.offsetX, e.offsetY); });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const zoom = k => { goal.d = Math.max(2.75, Math.min(7, goal.d * k)); wake(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
  return {
    zoom,
    // 이곳이 가운데로 오게. 가까운 쪽으로 돎
    turn(spot) { const t = aim(spot); goal.a = now.a + Math.atan2(Math.sin(t.a - now.a), Math.cos(t.a - now.a)); goal.b = t.b; wake(); },
    off() { cancelAnimationFrame(frame); fit.disconnect(); scrap(body); r.dispose(); r.forceContextLoss(); canvas.remove(); },
  };
}
