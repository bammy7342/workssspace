// 관계도. 점을 끌면 옮기기, 빈 곳을 끌면 화면 옮기기, 휠은 확대, 점 옆의 +를 다른 점으로 끌면 관계 잇기
import { config } from './config.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, props = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) if (k === 'text') el.textContent = v; else el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

// world = { items, links }, onMove() = 자리를 옮긴 뒤, onLink(a, b) = 두 점을 이은 뒤
export function createGraph(app, world, { onOpen, onMove, onLink }) {
  const svg = s('svg', { class: 'w-graph', role: 'img', 'aria-label': '관계도' });
  const empty = app.h('p.w-empty', { text: '인물이나 장소를 만들면 여기에 점으로 나와요' });
  const el = app.h('div.w-graphbox', {}, svg, empty);
  let view = null, size = { w: 1, h: 1 }, drag = null;      // view = 가운데 좌표와 배율
  const nodes = () => world.items.filter(i => config.kinds[i.kind]?.color);
  const at = n => [(n.x - view.x) * view.k + size.w / 2, (n.y - view.y) * view.k + size.h / 2];
  const toWorld = (px, py) => [(px - size.w / 2) / view.k + view.x, (py - size.h / 2) / view.k + view.y];

  // 점이 모두 보이게
  function fit() {
    const all = nodes();
    if (!all.length) { view = { x: 0, y: 0, k: 1 }; return; }
    const xs = all.map(n => n.x), ys = all.map(n => n.y);
    const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    view = { x: (l + r) / 2, y: (t + b) / 2, k: Math.min(1.5, (size.w - 90) / Math.max(1, r - l), (size.h - 80) / Math.max(1, b - t)) };
    view.k = Math.max(.25, view.k);
  }
  function draw() {
    if (!view) return;
    const all = nodes(), by = Object.fromEntries(all.map(n => [n.id, n]));
    empty.hidden = !!all.length;
    const links = world.links.filter(l => by[l.a] && by[l.b]);
    svg.replaceChildren(
      ...links.flatMap(l => {
        const [x1, y1] = at(by[l.a]), [x2, y2] = at(by[l.b]);
        let deg = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
        if (deg > 90 || deg < -90) deg += 180;       // 글씨가 뒤집히지 않게
        // 줄이 짧으면 이름과 겹치므로 관계 글씨는 뺌 (크게 보면 나옴)
        return [s('line', { x1, y1, x2, y2, class: 'w-g-line' }),
          ...(l.label && Math.hypot(x2 - x1, y2 - y1) > l.label.length * 11 + 50 ? [s('text', { class: 'w-g-label', transform: `translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${deg})`, dy: 4, text: l.label })] : [])];
      }),
      ...(drag?.to ? [s('line', { x1: at(drag.node)[0], y1: at(drag.node)[1], x2: drag.to[0], y2: drag.to[1], class: 'w-g-new' })] : []),
      ...all.map(n => {
        const [x, y] = at(n), c = config.kinds[n.kind].color;
        const r = 7 + Math.min(5, links.filter(l => l.a === n.id || l.b === n.id).length * 1.3);
        return s('g', { class: 'w-g-node', 'data-id': n.id, transform: `translate(${x} ${y})` },
          s('circle', { r: r + 14, fill: 'transparent' }), s('circle', { r: r + 4, fill: c, opacity: .25 }), s('circle', { r, fill: c }),
          s('text', { class: 'w-g-name', y: -r - 9, text: n.name || '이름 없음' }),
          s('g', { class: 'w-g-plus', 'data-plus': '', transform: `translate(${r + 9} ${r + 5})` },
            s('title', { text: '끌어서 관계 잇기' }), s('circle', { r: 8 }), s('path', { d: 'M-3.500 0h7M0-3.500v7' })));
      }));
  }

  const local = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  svg.addEventListener('pointerdown', e => {
    if (e.button || !view) return;
    const g = e.target.closest('[data-id]');
    const node = g && world.items.find(i => i.id === g.dataset.id);
    drag = { node, link: !!e.target.closest('[data-plus]'), from: local(e), start: { ...view }, moved: false };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = local(e), dx = p[0] - drag.from[0], dy = p[1] - drag.from[1];
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.link) drag.to = p;
    else if (drag.node) [drag.node.x, drag.node.y] = toWorld(...p).map(Math.round);
    else { view.x = drag.start.x - dx / view.k; view.y = drag.start.y - dy / view.k; }
    draw();
  });
  const end = e => {
    const d = drag; drag = null;
    if (!d) return;
    draw();
    if (d.link) {
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.w-g-node')?.dataset.id;
      if (d.moved && over && over !== d.node.id) onLink(d.node.id, over);
    } else if (d.node) d.moved ? onMove() : onOpen(d.node.id);
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', () => { drag = null; draw(); });
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    if (!view) return;
    const p = local(e), [wx, wy] = toWorld(...p);
    view.k = Math.max(.2, Math.min(4, view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    view.x = wx - (p[0] - size.w / 2) / view.k; view.y = wy - (p[1] - size.h / 2) / view.k;
    draw();
  }, { passive: false });

  const ro = new ResizeObserver(() => {
    size = { w: el.clientWidth, h: el.clientHeight };
    svg.setAttribute('width', size.w); svg.setAttribute('height', size.h);
    if (size.w > 1) { if (!drag) fit(); draw(); }
  });
  ro.observe(el);
  return { el, draw, refit: () => { fit(); draw(); }, destroy: () => ro.disconnect() };
}

// 새 점의 자리: 가운데에서 소용돌이 모양으로, 겹치지 않는 첫 자리
export function freeSpot(items) {
  for (let i = 0; i < 400; i++) {
    const r = 46 * Math.sqrt(i), a = i * 2.4;
    const x = Math.round(r * Math.cos(a) * 1.15), y = Math.round(r * Math.sin(a));
    if (!items.some(n => n.x != null && Math.hypot(n.x - x, n.y - y) < 80)) return { x, y };
  }
  return { x: 0, y: 0 };
}
