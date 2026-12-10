// 첫 화면: 파일 목록과 새 파일 만들기
import { config } from './config.js';
import { portrait } from './scene.js';
import { pickLand } from './land.js';
import { topBar, day } from './ui.js';

// 물체 그림. 3D를 못 그리는 컴퓨터면 빈 동그라미
const photo = (app, shape, land) => {
  let src = '';
  try { src = portrait(shape, land); } catch { /* 3D를 켤 수 없음 */ }
  return src ? app.h('img', { src, alt: '', draggable: 'false' }) : app.h('i.wo-noimg');
};

// 모양 고르기 창. 고른 모양 이름 또는 null
const pickShape = app => app.modal('.wo-pick', '새 파일 만들기', end => [
  app.h('b', { text: '무엇에서 시작할까요?' }),
  app.h('p', { text: '구조는 같고 모양만 달라요' }),
  app.h('div.wo-shapes', {}, ...Object.entries(config.shapes).map(([k, s]) =>
    app.h('button.wo-shape', { onclick: () => end(k) }, photo(app, k), app.h('b', { text: s.name }), app.h('small', { text: s.note })))),
]);

export async function renderList(root, app, data) {
  const { h } = app;
  const box = h('div.wo-files');
  const make = async () => {
    const shape = await pickShape(app);
    if (!shape) return;
    const land = config.shapes[shape].land ? await pickLand(app, shape) : undefined;
    if (land === null) return;
    app.go((await data.create(shape, land ? { land } : {})).id);
  };
  async function draw() {
    const files = (await data.list()).filter(f => config.shapes[f.shape]);
    const name = f => f.name || `이름 없는 ${config.shapes[f.shape].name}`;
    box.replaceChildren(...files.map(f => h('div.wo-file', {},
      h('button.wo-open', { onclick: () => app.go(f.id) }, photo(app, f.shape, f.land), h('b', { text: name(f) }), h('small', { text: `${f.novel ? '소설 · ' : ''}생각 ${f.count}개 · ${day(f.at)}` })),
      h('div.wo-filetools', {},
        app.tool('pen', '이름 바꾸기', async () => {
          const v = await app.ask('파일 이름', f.name, '예: 안개 대륙');
          if (v !== null) { await data.patch(f.id, { name: v }); draw(); }
        }),
        app.tool('trash', '지우기', async () => {
          if (!await app.sure(`'${name(f)}' 파일을 지울까요?`, `안에 있는 생각 ${f.count}개가 모두 지워져요.${f.stay ? ' 이어 둔 글에서도 안 보여요.' : ''}`)) return;
          const undo = await data.remove(f.id);
          draw();
          app.toast('파일을 지웠어요', '되돌리기', async () => { await undo(); draw(); });
        })))),
      ...(files.length ? [] : [h('p.wo-empty', { text: '아직 파일이 없어요. 새 파일을 만들어 첫 세계를 시작해 보세요.' })]));
  }
  root.replaceChildren(topBar(app, h('span.wo-app', { text: app.title })), h('main.wo-list', {},
    h('header', {}, h('h1', { text: '나의 세계들' }), h('button.wo-btn.main.big', { onclick: make }, app.ic('plus'), h('span', { text: '새 파일 만들기' }))), box));
  await draw();
}
