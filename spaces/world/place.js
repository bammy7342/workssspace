// 생각이 놓이는 자리 계산. 3D를 켜지 않고도 쓸 수 있게 숫자만 다룸
import { config } from './config.js';

export const depthSize = d => d === 0 ? 1 : config.size * config.shrink ** (d - 1);
export const depthReach = d => config.reach * config.shrink ** (d - 1);      // 부모와의 거리
const plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const long = a => Math.hypot(...a);

// 모든 생각의 공간 속 자리 { id → { at: [x, y, z], depth } }. p는 부모에서 떨어진 거리라 위에서부터 더함
export function placeAll(nodes) {
  const kids = new Map(), out = new Map([['root', { at: [0, 0, 0], depth: 0 }]]);
  for (const n of nodes) if (n.parent) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n]);
  for (const todo = ['root']; todo.length;) {
    const id = todo.pop(), up = out.get(id);
    for (const c of kids.get(id) ?? []) { out.set(c.id, { at: plus(up.at, c.p), depth: up.depth + 1 }); todo.push(c.id); }
  }
  return out;
}

// 새 생각의 자리: 부모에서 바깥쪽으로, 다른 것과 가장 먼 곳. dir = 사용자가 누른 방향, face = 가운데 물체에서 먼저 쓸 쪽
export function freeSpot(nodes, parent, { dir, face = [.5, .3, .8] } = {}) {
  const all = placeAll(nodes), { at: from, depth } = all.get(parent), reach = depthReach(depth + 1);
  const round = (d, len) => d.map(v => Math.round(v * len * 1000) / 1000);
  if (dir) return round(dir, reach);
  const far = long(from), out = far > .1 ? from.map(v => v / far) : face;
  const others = [...all].filter(([id]) => id !== parent).map(([, v]) => v.at);
  let best = out, len = reach;
  for (const wide of [1, 1.35, 1.7, 2.1]) {      // 자리가 빽빽하면 조금 더 멀리
    len = reach * wide;
    let score = -1e9, room = 0;
    for (let i = 0; i < 90; i++) {
      const y = 1 - (i + .5) / 45, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = [Math.cos(a) * r, y, Math.sin(a) * r];
      const facing = d[0] * out[0] + d[1] * out[1] + d[2] * out[2];
      if (parent !== 'root' && facing < -.05) continue;
      const p = plus(from, d, len);
      if (long(p) < 1.5) continue;
      const gap = Math.min(len * 1.1, ...others.map(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])));
      const s = gap / len + facing * .35 - Math.abs(d[1]) * .12;
      if (s > score) { score = s; best = d; room = gap; }
    }
    if (room > depthSize(depth + 1) * 1.15) break;
  }
  return round(best, len);
}
