// 작품 공간: 글과 세계를 한 작품 안에서. 주소 #/s/<id> = 책장, #/s/<id>/<작품 id> = 작품, 뒤에 /<세계 파일 id>가 붙으면 그 세계부터
// #/s/<id>/new, new-world = 새로 만들기 창을 바로 엶. #/s/<id>/diary/<날짜> = 그날 일기, #/s/<id>/books = 읽은 책
import { createData } from './data.js';
import { createUI } from './ui.js';
import { renderList, showFirst, showPieces, showTab } from './list.js';
import { renderStudio } from './studio.js';

let leave = null, turn = Promise.resolve();

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const app = Object.assign(Object.create(ctx), createUI(ctx, root));      // ctx에 이 앱의 창(ask, sure, toast)을 덧씌움
  const data = createData(ctx);
  app.worlds = await ctx.borrow('world');      // 세계를 다루는 도구 (없으면 null)
  try { if (app.worlds) await data.moveWorlds(app.worlds); } catch (e) { console.warn('세계 옮기기를 다음에 다시 함', e); }
  showFirst();

  // 화면 바꾸기는 차례로. 앞 화면의 저장이 끝난 뒤 다음 화면을 그림
  const show = path => (turn = turn.catch(() => {}).then(async () => {
    const off = leave; leave = null;
    await off?.();
    if (!root.isConnected) return;
    const make = { new: 'text', 'new-world': 'world' }[path];
    if (make) ctx.go('', { quiet: true });
    const [id, world] = make ? [] : (path ?? '').split('/');
    // #/s/<id>/diary(/날짜), #/s/<id>/books = 그 칸을 바로 (홈 달력에서 누를 때)
    if (id === 'diary' || id === 'books') { showTab(id, world); ctx.go('', { quiet: true }); leave = await renderList(root, app, data); return; }
    if (id && app.worlds) await data.gather(app.worlds);
    const piece = id && await data.find(id);
    if (id && !piece) { ctx.go(); return; }
    if (world) ctx.go(id, { quiet: true });
    if (piece) showPieces();
    const reopen = () => show(ctx.path);
    leave = !piece ? await renderList(root, app, data, make) : await renderStudio(root, app, data, piece, reopen, world);
  }));
  ctx.onRoute(show);
  await show(ctx.path);
}

export async function unmount() {
  await turn.catch(() => {});
  const off = leave; leave = null;
  await off?.();
}
