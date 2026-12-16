// 브레인스토밍 저장 (공용 도구. 서재·가게 어디서 시작해도 여기 한곳에)
//   ws:_idea:list        목록 [{ id, title, from, count(가지 수), at(고친 시간 ms) }]
//   ws:_idea:tree:<id>   트리 하나 { id, from, root(맨 위 가지 id), nodes: { 가지 id: 가지 }, at }
//     가지 = { id, parentId(맨 위는 null), title, summary(카드에 보이는 한 줄), memo, tags: [], collapsed, order(형제 사이 순서) }
//     트리 제목 = 맨 위 가지의 제목
//   from = 시작한 곳 ('home' 또는 작업공간 id). 목록에서 이름표로만 씀
import { createStore } from './store.js';

const store = createStore('_idea');
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const newNode = (parentId, title = '', order = 0) => ({ id: newId(), parentId, title, summary: '', memo: '', tags: [], collapsed: false, order });

// 모양이 어긋난 것 바로잡기 (예전 자료, 서버에서 받은 것). 부모가 없어진 가지는 맨 위 가지 밑으로
export function fix(t) {
  t.nodes = t.nodes && typeof t.nodes === 'object' ? t.nodes : {};
  if (!t.nodes[t.root]) { const r = newNode(null, '새 생각'); t.root = r.id; t.nodes[r.id] = r; }
  for (const n of Object.values(t.nodes)) {
    n.title = String(n.title ?? '');
    n.summary = String(n.summary ?? '');
    n.memo = String(n.memo ?? '');
    n.tags = Array.isArray(n.tags) ? n.tags.map(String) : [];
    n.collapsed = !!n.collapsed;
    n.order = Number.isFinite(n.order) ? n.order : 0;
    if (n.id === t.root) n.parentId = null;
    else if (!t.nodes[n.parentId] || n.parentId === n.id) n.parentId = t.root;
  }
  t.from ??= 'home';
  return t;
}

const entry = t => ({ id: t.id, title: t.nodes[t.root].title, from: t.from, count: Object.keys(t.nodes).length, at: t.at });
const list = () => store.get('list', []);

export const ideas = {
  list: async () => (await list()).sort((a, b) => b.at - a.at),
  async get(id) {
    const t = await store.get('tree:' + id, null);
    return t ? fix(t) : null;
  },
  async create(title, from) {
    const root = newNode(null, title);
    const t = { id: newId(), from, root: root.id, nodes: { [root.id]: root }, at: Date.now() };
    await store.set('tree:' + t.id, t);
    await store.set('list', [...(await list()), entry(t)]);
    return t;
  },
  async save(t) {
    t.at = Date.now();
    await store.set('tree:' + t.id, t);
    const l = await list();
    const i = l.findIndex(e => e.id === t.id);
    if (i < 0) l.push(entry(t)); else l[i] = entry(t);
    await store.set('list', l);
  },
  // 다른 곳에서 만든 트리를 그대로 넣음 (매장 앱 백업 가져오기). 같은 id가 있으면 바꿈. 고친 시간은 그대로
  async put(t) {
    t = fix({ ...t, id: String(t.id ?? newId()), at: Number.isFinite(t.at) ? t.at : Date.now() });
    await store.set('tree:' + t.id, t);
    const l = await list();
    const i = l.findIndex(e => e.id === t.id);
    if (i < 0) l.push(entry(t)); else l[i] = entry(t);
    await store.set('list', l);
  },
  async remove(id) {
    await store.del('tree:' + id);
    await store.set('list', (await list()).filter(e => e.id !== id));
  },
};
