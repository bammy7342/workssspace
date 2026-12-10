// ex 글쓰기툴. 주소 #/s/<id> = 첫 화면, #/s/<id>/<글 id> = 글 쓰기
// 홈페이지와 상관없는 독립된 앱처럼 보임: 색과 글꼴은 style.css, 창과 알림은 ui.js
import { config } from './config.js';
import { createData } from './data.js';
import { createUI } from './ui.js';
import { renderList } from './list.js';
import { renderStudio } from './studio.js';

let leave = null, turn = Promise.resolve();

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const app = Object.assign(Object.create(ctx), createUI(ctx, root));      // ctx에 이 앱의 창(ask, sure, toast)을 덧씌움
  const data = createData(ctx.store);
  app.worlds = await ctx.borrow('world');      // ex 세계관이 빌려주는 것 (없으면 null)
  try { if (app.worlds) await data.moveWorlds(app.worlds); } catch (e) { console.warn('세계 옮기기를 다음에 다시 함', e); }
  app.layer.style.setProperty('--w-ui', ctx.fonts.find(f => f.id === config.uiFont)?.css ?? 'sans-serif');

  // 앱이 켜지는 화면
  if (config.launch) {
    const splash = ctx.h('div.w-launch', { 'aria-hidden': 'true' }, app.ic('pen'), ctx.h('b', { text: ctx.title }), ctx.h('i.w-load'));
    splash.style.setProperty('--time', config.launch + 'ms');
    app.layer.append(splash);
    setTimeout(() => splash.remove(), config.launch + 300);
  }

  // 화면 바꾸기는 차례로. 앞 화면의 저장이 끝난 뒤 다음 화면을 그림
  const show = path => (turn = turn.catch(() => {}).then(async () => {
    const off = leave; leave = null;
    await off?.();
    if (!root.isConnected) return;
    const piece = path && await data.find(path);
    if (path && !piece) { ctx.go(); return; }
    const reopen = () => show(ctx.path);
    leave = !piece ? await renderList(root, app, data) : await renderStudio(root, app, data, piece, reopen);
  }));
  ctx.onRoute(show);
  await show(ctx.path);
}

export async function unmount() {
  await turn.catch(() => {});
  const off = leave; leave = null;
  await off?.();
}
