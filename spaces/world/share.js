// 다른 공간(작품)에 빌려주는 것. 세계는 혼자 열리는 화면이 없고 늘 작품 안에서 열림. 다른 공간은 이 폴더를 모르고 ctx.borrow('world')로만 받음
import { config } from './config.js';
import { createData } from './data.js';
import { freeSpot } from './place.js';
// 세계를 여는 코드(doc.js, ui.js)는 열 때만 불러옴. 홈은 목록만 보므로 빨리 끝남
const ui = async () => (await import('./ui.js')).createUI;

export function share(ctx) {
  const data = createData(ctx.store);
  let styled = false;
  const style = () => { if (!styled) { styled = true; ctx.loadCss(new URL('./style.css', import.meta.url)); } };
  return {
    kinds: config.kinds,
    shapes: Object.entries(config.shapes).map(([id, s]) => ({ id, name: s.name, note: s.note, land: !!s.land })),      // land = 만들 때 지형을 고름
    list: async () => (await data.list()).filter(f => config.shapes[f.shape]).map(f => ({ ...f, title: f.name.trim() || `이름 없는 ${config.shapes[f.shape].name}` })),
    portrait: async (shape, land) => (await import('./scene.js')).portrait(shape, land),
    // 지형 고르기 창을 layer 위에 띄움. 고른 지형 또는 null
    async pickLand(layer, shape) {
      style();
      const { pickLand } = await import('./land.js');
      const root = ctx.h('div'), box = ctx.h('div.space-world.wo-float', {}, root);
      layer.append(box);
      try { const createUI = await ui(); return await pickLand(Object.assign(Object.create(ctx), createUI(ctx, root)), shape); } finally { box.remove(); }
    },
    // 글에 이은 파일은 비어 있어도 저절로 지우지 않음 (stay)
    create: ({ shape, name = '', novel = false, land }) => data.create(shape, { name, novel, stay: true, ...(land ? { land } : {}) }),
    tie: id => data.patch(id, { stay: true }),
    open: async id => (await import('./doc.js')).openDoc(data, id),
    // 예전에 글 안에 저장하던 세계 { items, links }를 행성 파일로. 같은 id가 이미 있으면 그대로 둠
    async adopt({ id, name, at, items, links }) {
      if (await data.find(id)) return id;
      const nodes = [{ id: 'root', parent: null, name: '', text: '', p: [0, 0, 0] }];
      for (const i of items) {
        const k = config.kinds[i.kind];
        nodes.push({ id: i.id, parent: 'root', name: i.name ?? '', text: i.text ?? '', mark: k?.mark ?? 'none', color: k?.paint ?? 'slate', p: freeSpot(nodes, 'root'), ...(k ? { kind: i.kind } : {}), x: i.x, y: i.y });
      }
      await data.put(id, { nodes, links: links.map(l => ({ ...l })) });
      await data.create('planet', { id, name, novel: true, stay: true, at, count: items.length });
      return id;
    },
    // el 안에 3D 화면을 엶. { go(생각 id), off() }. more = map.js의 places, onHere
    async mount(el, hold, more) {
      style();
      const { renderMap } = await import('./map.js'), createUI = await ui();
      const root = ctx.h('div.space-root'), box = ctx.h('div.space-world.wo-embed', {}, root);
      el.replaceChildren(box);
      const app = Object.assign(Object.create(ctx), createUI(ctx, root));
      return renderMap(root, app, hold, more);
    },
    remove: id => data.remove(id),      // 되돌리는 함수를 돌려줌
  };
}
