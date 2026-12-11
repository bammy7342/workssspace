// 홈 가운데: 지구 + 나라마다 환율과 주요 뉴스 한 줄. 나라와 신문사는 config의 world
import { config } from './config.js';
import { h } from './dom.js';
import { globe } from './registry.js';
import { rates, news } from './net.js';

const svg = (tag, props) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) el.setAttribute(k, props[k]); return el; };

// { stage: 지구, cards: { left, right }, zoom(배), off() }
export function createWorld() {
  const { places, view } = config.world;
  const stage = h('div.earth'), lines = svg('svg', { class: 'earth-lines', 'aria-hidden': 'true' }), sides = { left: h('div.lands.left'), right: h('div.lands.right') };
  let earth = null, gone = false, picked = null, find = null;

  const lands = places.map(p => {
    const rate = h('b'), text = h('div.land-news'), line = svg('path', {}), dot = svg('circle', { r: 4.5 });
    const head = h('button.land-head', { title: `지구에서 ${p.name} 보기`, onclick: () => pick(p.id, true) }, h('span', { text: p.name }), rate);
    const el = h('section.glass.land', {}, head, text);
    lines.append(line, dot);
    sides[p.side].append(el);
    return { ...p, el, rate, text, line, dot, head };
  });
  function pick(id, turn) {
    picked = picked === id && !turn ? null : id;
    for (const l of lands) { const on = l.id === picked; l.el.classList.toggle('on', on); l.line.classList.toggle('on', on); l.dot.classList.toggle('on', on); l.head.setAttribute('aria-pressed', String(on)); }
    if (turn) earth?.turn(lands.find(l => l.id === id).at);
  }
  // 칸에서 지구 위의 자리까지 선. 지구 뒤로 넘어가면 숨김
  function draw() {
    if (!find || !lines.isConnected) return;
    const box = lines.getBoundingClientRect(), ball = stage.querySelector('canvas').getBoundingClientRect();
    for (const l of lands) {
      const s = find(l.at), c = l.el.getBoundingClientRect(), x = s.x + ball.left - box.left, y = s.y + ball.top - box.top;
      const from = l.side === 'left' ? c.right - box.left : c.left - box.left, mid = c.top + Math.min(26, c.height / 2) - box.top, way = l.side === 'left' ? 1 : -1;
      l.line.setAttribute('d', `M${from} ${mid}C${from + way * 34} ${mid} ${x - way * 30} ${y} ${x} ${y}`);
      l.dot.setAttribute('cx', x); l.dot.setAttribute('cy', y);
      for (const el of [l.line, l.dot]) el.classList.toggle('back', !s.front);
      l.front = s.front; l.x = s.x; l.y = s.y;
    }
  }
  const fit = new ResizeObserver(draw);
  for (const l of lands) fit.observe(l.el);

  async function fillRates() {
    const r = await rates();
    if (gone) return;
    for (const l of lands) {
      const [code, unit, label] = l.money, list = r?.of(code === 'KRW' ? 'USD' : code, unit) ?? [], now = list.at(-1);
      // 우리나라는 원을 달러로
      l.rate.textContent = now == null ? '' : code === 'KRW' ? `${label} ${(unit / r.of('USD').at(-1)).toFixed(2)}달러` : `${label} ${now.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}원`;
    }
  }
  async function fillNews() {
    const n = await news();
    if (gone) return;
    for (const l of lands) {
      const i = n?.[l.id];
      l.text.replaceChildren(i ? h('a', { href: i.link, target: '_blank', rel: 'noopener noreferrer', title: `${i.title} (${i.from}에서 읽기)` }, h('span', { text: i.title }), h('small', { text: i.from }))
        : h('button', { text: '뉴스를 가져올 수 없어요. 다시 해 보기', onclick: fillNews }));
    }
  }
  for (const l of lands) l.text.append(h('span.land-wait', { text: '뉴스를 가져오는 중' }));
  fillRates(); fillNews();
  const timer = setInterval(() => { fillRates(); fillNews(); }, 30 * 60000);

  globe().then(({ createEarth }) => {
    if (gone) return;
    earth = createEarth(stage, { view, onFrame: f => { find = f; draw(); }, onTap: (x, y) => {
      const near = lands.filter(l => l.front).map(l => [l, Math.hypot(l.x - x, l.y - y)]).sort((a, b) => a[1] - b[1])[0];
      if (near?.[1] < 30) pick(near[0].id); else if (picked) pick(picked);
    } });
  }).catch(e => { console.warn('지구를 켜지 못함', e); lines.remove(); });

  return { stage, lines, sides, zoom: k => earth?.zoom(k), off() { gone = true; clearInterval(timer); fit.disconnect(); earth?.off(); } };
}
