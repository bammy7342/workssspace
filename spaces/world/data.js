// 저장. ctx.store만 씀
// list     = [{ id, shape, name, at, made, count, novel, stay }]      파일 목록. count = 생각 수, novel = 소설 매니지먼트 켜짐, land = 고른 지형(land.js), stay = 글에 이은 파일
// doc:<id> = { nodes: [{ id, parent, name, text, mark, color, p: [x, y, z], kind, own, loose, x, y }], links: [{ id, a, b, label }] }
//            첫 노드(id 'root')가 가운데 물체. p = 부모에서 떨어진 자리, links = 가지 말고 따로 이은 것
//            kind = 소설용 분류(config.kinds), own = 그림을 직접 고름, loose = 끊어서 따로 떠 있음(가지를 안 그림), x·y = 글쓰기툴 관계도의 자리, label = 관계 이름
// old:<id> = [{ at, name, nodes, links }]      지난 버전 (최근 것이 앞)
import { config } from './config.js';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function createData(store) {
  let line = Promise.resolve();      // 목록을 고치는 일은 차례로
  const change = fn => (line = line.catch(() => {}).then(async () => store.set('list', fn(await store.get('list', [])))));
  const list = async () => { await line.catch(() => {}); return (await store.get('list', [])).sort((a, b) => b.at - a.at); };
  const find = async id => (await list()).find(f => f.id === id);
  const patch = (id, props) => change(all => all.map(f => f.id === id ? { ...f, ...props } : f));
  const olds = id => store.get('old:' + id, []);
  return {
    list, find, patch, olds,
    async keep(id, v) {
      const all = await olds(id), same = all[0] && JSON.stringify([all[0].name, all[0].nodes, all[0].links]) === JSON.stringify([v.name, v.nodes, v.links]);
      if (!same) await store.set('old:' + id, [{ at: Date.now(), ...v }, ...all].slice(0, config.versions));
    },
    doc: async id => ({ links: [], ...await store.get('doc:' + id, { nodes: [{ id: 'root', parent: null, name: '', text: '', p: [0, 0, 0] }] }) }),
    async save(id, doc) {
      await store.set('doc:' + id, doc);
      await patch(id, { at: Date.now(), count: doc.nodes.length - 1 });
    },
    put: (id, doc) => store.set('doc:' + id, doc),
    async create(shape, more = {}) {
      const f = { id: uid(), shape, name: '', at: Date.now(), made: Date.now(), count: 0, ...more };
      await change(all => [...all, f]);
      return f;
    },
    // 지운 파일을 그대로 되돌리는 함수를 돌려줌
    async remove(id) {
      const f = await find(id), doc = await store.get('doc:' + id, null), old = await olds(id);
      await change(all => all.filter(x => x.id !== id));
      await store.del('doc:' + id); await store.del('old:' + id);
      return async () => { if (doc) await store.set('doc:' + id, doc); if (old.length) await store.set('old:' + id, old); await change(all => [...all, f]); };
    },
  };
}
