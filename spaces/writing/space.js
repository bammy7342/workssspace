// ex 글쓰기툴. 주소 #/s/<id> = 글 목록, #/s/<id>/<글 id> = 글 쓰기
import { createData } from './data.js';
import { renderList } from './list.js';
import { renderEditor } from './editor.js';

let leave = null, turn = Promise.resolve();

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const data = createData(ctx.store);
  // 화면 바꾸기는 차례로. 앞 화면의 저장이 끝난 뒤 다음 화면을 그림
  const show = path => (turn = turn.catch(() => {}).then(async () => {
    const off = leave; leave = null;
    await off?.();
    if (!root.isConnected) return;
    leave = path ? await renderEditor(root, ctx, data, path) : await renderList(root, ctx, data);
  }));
  ctx.onRoute(show);
  await show(ctx.path);
}

export async function unmount() {
  await turn.catch(() => {});
  const off = leave; leave = null;
  await off?.();
}
