// 열어 둔 세계 하나. 3D 화면과 작품 화면이 같은 것을 보고 고침 (저장, 지난 버전, 바뀐 것 알리기)
import { config } from './config.js';
import { uid } from './data.js';
import { freeSpot, placeAll } from './place.js';

const COLORS = Object.keys(config.colors);

export async function openDoc(data, id) {
  const file = await data.find(id);
  if (!config.shapes[file?.shape]) return null;
  const shape = config.shapes[file.shape], doc = await data.doc(id);
  const ears = new Set(), stateEars = new Set();
  let timer = 0, closed = false, saving = Promise.resolve();
  const say = text => stateEars.forEach(f => f(text));
  const tell = from => ears.forEach(f => f(from));

  const node = x => doc.nodes.find(n => n.id === x);
  const kids = x => doc.nodes.filter(n => n.parent === x);
  const path = x => { const out = []; for (let n = node(x); n; n = node(n.parent)) out.unshift(n); return out; };
  const level = depth => shape.levels[Math.min(depth, shape.levels.length - 1)];
  const title = () => file.name.trim() || `이름 없는 ${shape.name}`;
  const nameOf = n => n.id === 'root' ? title() : n.name.trim() || `이름 없는 ${level(path(n.id).length - 1)}`;

  function flush() {
    if (!timer) return saving;
    clearTimeout(timer); timer = 0;
    const snap = structuredClone(doc);
    return saving = saving.then(() => data.save(id, snap)).then(() => { if (!timer) say('저장됨'); return true; }, () => { say('저장하지 못했어요'); return false; });
  }
  // from = 고친 화면의 이름. 고친 쪽은 스스로 다시 그리므로 나머지에게만 쓸모 있음
  function touch(from) {
    if (closed) return;
    say(''); clearTimeout(timer); timer = setTimeout(flush, 400);
    tell(from);
  }
  addEventListener('pagehide', flush);

  const hold = {
    file, doc, shape, node, kids, path, level, title, nameOf, touch, flush,
    here: file.here ?? 'root',      // 3D에서 마지막으로 보던 생각
    items: () => doc.nodes.filter(n => n.id !== 'root'),
    get closed() { return closed; },
    on: fn => { ears.add(fn); return () => ears.delete(fn); },
    onState: fn => { stateEars.add(fn); return () => stateEars.delete(fn); },
    async set(props, from) { Object.assign(file, props); tell(from); await data.patch(id, props); },      // 이름(name), 소설 매니지먼트(novel)
    // 새 생각. kind = 소설용 분류, dir·face는 place.js
    add({ parent = 'root', kind = null, dir, face, ...more }, from) {
      const k = config.kinds[kind], used = kids('root').length;
      const n = { id: uid(), parent, name: '', text: '', mark: k?.mark ?? shape.marks[doc.nodes.length % shape.marks.length],
        color: parent !== 'root' ? null : k?.paint ?? COLORS[used % COLORS.length], p: freeSpot(doc.nodes, parent, { dir, face }), ...(k ? { kind } : {}), ...more };
      doc.nodes.push(n);
      touch(from);
      return n;
    },
    // 분류 바꾸기. 그림을 직접 고른 적이 없으면 분류에 맞는 그림으로
    setKind(n, kind, from) {
      if (kind) n.kind = kind; else delete n.kind;
      const k = config.kinds[kind];
      if (k && !n.own) { n.mark = k.mark; if (n.parent === 'root') n.color = k.paint; }
      delete n.fresh;
      touch(from);
    },
    below(n) { const all = [n]; for (let i = 0; i < all.length; i++) all.push(...kids(all[i].id)); return all; },      // 자기와 그 아래 전부
    // 가지 옮기기. to = 새로 이을 생각의 id, null이면 끊어서 따로 떠 있게(loose). close = 이은 곳 가까이로 옮김, 아니면 제자리
    // 되돌리는 함수를 돌려줌. 자기 아래에는 이을 수 없어서 null
    move(n, to, { close = false, face } = {}, from) {
      const up = node(to ?? 'root');
      if (!up || hold.below(n).includes(up)) return null;
      const old = { parent: n.parent, p: n.p, loose: n.loose, color: n.color };
      const all = placeAll(doc.nodes), at = all.get(n.id).at, base = all.get(up.id).at;
      if (!n.color) n.color = path(n.id).findLast(x => x.color)?.color ?? null;      // 위에서 받던 색을 그대로
      n.p = close ? freeSpot(doc.nodes.filter(x => x !== n), up.id, { face }) : at.map((v, i) => Math.round((v - base[i]) * 1000) / 1000);
      n.parent = up.id;
      if (to) delete n.loose; else n.loose = true;
      delete n.fresh;
      touch(from);
      return () => {
        const back = node(old.parent);
        if (closed || node(n.id) !== n || !back || hold.below(n).includes(back)) return false;
        Object.assign(n, old); if (!old.loose) delete n.loose;
        touch(from);
        return true;
      };
    },
    // 아래로 이어진 것까지 지움. 되돌리는 함수를 돌려줌 (되돌렸으면 true)
    drop(n, from) {
      const all = hold.below(n), has = new Set(all.map(x => x.id)), links = doc.links.filter(l => has.has(l.a) || has.has(l.b));
      doc.nodes = doc.nodes.filter(x => !has.has(x.id));
      doc.links = doc.links.filter(l => !links.includes(l));
      touch(from);
      return () => {
        if (closed || !node(n.parent) || node(n.id)) return false;
        doc.nodes.push(...all); doc.links.push(...links.filter(l => node(l.a) && node(l.b)));
        touch(from);
        return true;
      };
    },
    // 지난 버전. 바로 앞과 같으면 안 남김
    async keep() { const ok = await flush(); if (ok === false) throw new Error('저장하지 못함'); await data.keep(id, { name: file.name, ...structuredClone(doc) }); },
    olds: () => data.olds(id),
    async restore(v, from) {
      await hold.keep();
      doc.nodes = structuredClone(v.nodes); doc.links = structuredClone(v.links);
      await hold.set({ name: v.name }, from);
      touch(from);
    },
    async close() { if (closed) return; if (file.here !== hold.here) await data.patch(id, { here: hold.here }); await flush(); closed = true; removeEventListener('pagehide', flush); ears.clear(); stateEars.clear(); },
  };
  return hold;
}
