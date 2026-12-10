// ex 세계관. 돌려 보는 3D 마인드맵을 그림책처럼. 주소 #/s/<id> = 파일 목록, #/s/<id>/<파일 id> = 세계
// 홈페이지와 상관없는 독립된 앱 모양: 색은 style.css, 바꿀 값은 config.js
import { config } from './config.js';
import { createData } from './data.js';
import { createUI } from './ui.js';
import { renderList } from './list.js';
import { openDoc } from './doc.js';
import { renderMap } from './map.js';

let leave = null, turn = Promise.resolve();

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const app = Object.assign(Object.create(ctx), createUI(ctx, root));
  const data = createData(ctx.store);
  // 앞 화면의 저장이 끝난 뒤 다음 화면을 그림
  const show = path => (turn = turn.catch(() => {}).then(async () => {
    const before = leave; leave = null;
    await before?.();
    if (!root.isConnected) return;
    const hold = path && await openDoc(data, path);
    if (path && !hold) { ctx.go(); return; }
    if (!hold) { leave = (await renderList(root, app, data)) ?? null; return; }
    const off = await renderMap(root, app, hold);
    leave = async () => {
      off();
      await hold.close();
      const { file, doc } = hold;      // 열어만 본 새 파일은 남기지 않음
      if (!file.stay && !file.land && !file.name.trim() && doc.nodes.length === 1 && !doc.nodes[0].text.trim()) await data.remove(file.id);
    };
  }));
  ctx.onRoute(show);
  await show(ctx.path);
}

export async function unmount() {
  await turn.catch(() => {});
  const off = leave; leave = null;
  await off?.();
}
