// 생각 하나의 색과 생김새, 3D 화면에 넘길 목록. 세계 화면(map.js)이 씀
import { config } from './config.js';
import { mix, random } from './paint.js';

// 색을 따로 안 고른 생각은 위의 색을 이어받음
export const colorOf = (hold, n) => { for (let x = n; x && x.id !== 'root'; x = hold.node(x.parent)) if (config.colors[x.color]) return config.colors[x.color]; return config.colors.sage; };
export const lookOf = id => Math.floor(random(id)() * 3);
export const depthOf = (hold, n) => hold.path(n.id).length - 1;
export const toScene = hold => hold.doc.nodes.map(n => {
  const color = colorOf(hold, n);
  return { id: n.id, parent: n.parent, p: [...n.p], depth: depthOf(hold, n), mark: n.mark, color, loose: n.loose, line: mix(color, '#4a4358', .42), kind: lookOf(n.id) };
});
