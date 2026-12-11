// 글 쓰는 화면의 글씨 크기, 줄 간격, 글 너비. 모든 작품에 같이 쓰이고 내보내는 파일은 바뀌지 않음
import { config } from './config.js';

const C = config.look;
const fit = (v, [min, max], first) => Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : first;

// host = 글이 들어 있는 칸. onChange = 모양이 바뀐 뒤. { box: 조절하는 작은 창, toggle() }
export async function createLook(app, data, host, onChange) {
  const { h, tool } = app;
  const saved = await data.ui('_look', {});
  const now = { size: fit(saved.size, C.size, C.first.size), line: fit(saved.line, C.line, C.first.line), wide: C.wide[saved.wide] ? saved.wide : C.first.wide };
  const box = h('div.w-look', { hidden: '', role: 'group', 'aria-label': '글씨 조절' });
  function put() {
    host.style.setProperty('--w-size', now.size + 'px'); host.style.setProperty('--w-lh', now.line); host.style.setProperty('--w-wide', C.wide[now.wide][1] + 'px');
  }
  const set = props => { Object.assign(now, props); put(); draw(); data.setUi('_look', now); onChange(); };
  function draw() {
    const step = (name, key, text) => {
      const [min, max, by] = C[key], to = d => Math.round((now[key] + d * by) * 10) / 10;
      return h('div', {}, h('span', { text: name }), tool('minus', `${name} 줄이기`, () => set({ [key]: to(-1) }), now[key] <= min ? { disabled: '' } : {}), h('b', { text }), tool('plus', `${name} 키우기`, () => set({ [key]: to(1) }), now[key] >= max ? { disabled: '' } : {}));
    };
    box.replaceChildren(step('글씨 크기', 'size', String(now.size)), step('줄 간격', 'line', now.line.toFixed(1)),
      h('div', {}, h('span', { text: '글 너비' }), ...Object.entries(C.wide).map(([k, [name]]) => h('button.w-chip', { text: name, 'aria-pressed': String(k === now.wide), onclick: () => set({ wide: k }) }))),
      ...(Object.keys(C.first).some(k => now[k] !== C.first[k]) ? [h('button.w-link', { text: '처음대로', onclick: () => set({ ...C.first }) })] : []));
  }
  for (const t of ['pointerdown', 'mousedown']) box.addEventListener(t, e => e.preventDefault());      // 글 속의 커서가 그대로 있게
  put(); draw();
  return { box, toggle: (on = box.hidden) => { box.hidden = !on; } };
}
