// 지형 고르기 창. 처음에 한 번만 고르고, 정한 지형은 파일의 land에 저장
import { config } from './config.js';
import { createGlobe } from './scene.js';

const KEYS = Object.entries(config.land);
const newSeed = () => [0, 0, 0].map(() => Math.round(Math.random() * 4000) / 100);

// 고른 지형 { seed, sea, wood, peak, sand, ice } 또는 null (그만두기)
export async function pickLand(app, shape) {
  const { h, ic } = app;
  const land = { seed: newSeed(), ...Object.fromEntries(KEYS.map(([k, v]) => [k, v.start])) };
  const host = h('div.wo-globe'), past = [];
  let globe = null;
  const back = app.tool('back', '앞의 지형으로', () => { Object.assign(land, past.pop()); draw(); });
  const keep = () => { past.push(structuredClone(land)); if (past.length > 30) past.shift(); };
  const rows = h('div.wo-landrows');
  function draw() {
    back.disabled = !past.length;
    globe?.set(land);
    rows.replaceChildren(...KEYS.map(([k, v]) => h('div.wo-landrow', {}, h('b', { text: v.name }),
      h('div.wo-kinds', { role: 'group', 'aria-label': v.name }, ...v.levels.map((name, i) =>
        h('button.wo-kind', { text: name, 'aria-pressed': String(land[k] === i), onclick: () => { if (land[k] === i) return; keep(); land[k] = i; draw(); } }))))));
  }
  const ok = await app.modal('.wo-land', '지형 고르기', end => {
    const start = h('button.wo-btn.main', { text: '이 행성으로 시작', onclick: () => end(true) });
    return [h('b', { text: '어떤 행성인가요?' }), h('p', { text: '양을 고르면 자리는 랜덤으로 정해져요. 시작한 뒤에는 지형을 바꿀 수 없어요.' }),
      h('div.wo-landbody', {},
        h('div.wo-landleft', {}, host, h('div.wo-landmix', {}, back, h('button.wo-btn', { onclick: () => { keep(); land.seed = newSeed(); draw(); } }, ic('mix'), h('span', { text: '다시 섞기' })))),
        rows),
      h('div.wo-buttons', {}, h('button.wo-btn', { text: '취소', onclick: () => end(null) }), start)];
  }, () => { try { globe = createGlobe(host, shape, land); } catch { host.textContent = '3D를 켤 수 없어서 미리 볼 수 없어요'; } draw(); });
  globe?.destroy();
  return ok ? land : null;
}
