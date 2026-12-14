// 가게 공간. 위쪽 칸 '매뉴얼 | 정산 | 장사 흐름' (정산·장사 흐름은 아직 준비 중)
// 주소: #/s/shop = 첫 화면, #/s/shop/m/<매뉴얼 id> = 매뉴얼 하나 편집
// 바깥 기능은 ctx만 사용
import { config } from './config.js';
import { createData } from './data.js';
import { openManual } from './manual.js';

let off = null;

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const { h } = ctx;
  const data = createData(ctx.store);
  let editor = null;

  const tabNow = async () => {
    const t = await ctx.local.get('tab', 'manual');
    return config.tabs.some(x => x.id === t) ? t : 'manual';
  };

  async function show(path) {
    editor?.close();
    editor = null;
    const m = /^m\/([\w-]+)$/.exec(path || '');
    if (m) {
      const doc = await data.get(m[1]);
      if (!doc) { ctx.go(''); return; }
      editor = await openManual(ctx, data, doc, () => ctx.go(''));
      root.replaceChildren(editor.el);
      return;
    }
    root.replaceChildren(await home(await tabNow()));
  }

  // 첫 화면
  async function home(tab) {
    const heads = h('div.s-heads', { role: 'tablist' }, ...config.tabs.map(t =>
      h('button', { text: t.title, role: 'tab', 'aria-pressed': String(t.id === tab), onclick: async () => {
        await ctx.local.set('tab', t.id);
        root.replaceChildren(await home(t.id));
      } })));
    const def = config.tabs.find(t => t.id === tab);
    const head = h('header', {}, heads);
    const page = h('div.s-home', {}, head);
    if (def.soon) {
      page.append(h('div.s-soon', {}, h('b', { text: def.title }), h('p', { text: def.soon })));
      return page;
    }
    head.append(
      h('button.s-btn.quiet.s-idea', { icon: 'leaf', title: '생각을 가지로 펼치기 (공용 도구, 가게 이름표가 붙어요)', onclick: () => ctx.idea.start() }, h('span', { text: ctx.names.idea })),
      h('button.s-btn.quiet', { icon: 'book', onclick: () => make(config.sample) }, h('span', { text: '예시 보기' })),
      h('button.s-btn.ink', { icon: 'plus', onclick: makeNew }, h('span', { text: '새 매뉴얼' })));
    const shelf = h('div.s-shelf');
    page.append(shelf);
    const list = await data.list();
    if (!list.length) shelf.append(h('p.s-empty', { text: config.manual.empty }));
    for (const e of list) shelf.append(card(e));
    return page;
  }

  function card(e) {
    const day = new Date(e.at);
    const tools = h('div.s-cardtools', {},
      h('button.s-tool', { icon: 'brush', title: '이름 바꾸기', 'aria-label': '이름 바꾸기', onclick: async ev => {
        ev.stopPropagation();
        const t = await ctx.ask('매뉴얼 이름', { value: e.title, ok: '바꾸기' });
        if (!t) return;
        const doc = await data.get(e.id);
        doc.title = t;
        await data.save(doc);
        show('');
      } }),
      h('button.s-tool', { icon: 'layers', title: '복사본 만들기', 'aria-label': '복사본 만들기', onclick: async ev => {
        ev.stopPropagation();
        const doc = await data.get(e.id);
        await data.create({ ...doc, title: doc.title + ' 복사본' });
        show('');
      } }),
      h('button.s-tool', { icon: 'trash', title: '지우기', 'aria-label': '지우기', onclick: async ev => {
        ev.stopPropagation();
        if (!await ctx.sure(`'${e.title}' 지우기`, '이 매뉴얼의 모든 페이지가 지워져요.')) return;
        const doc = await data.get(e.id);
        await data.remove(e.id);
        show('');
        ctx.toast('매뉴얼을 지웠어요', '되돌리기', async () => { await data.save(doc); show(''); });
      } }));
    return h('div.s-card', { role: 'button', tabindex: '0', onclick: () => ctx.go('m/' + e.id),
      onkeydown: ev => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) ctx.go('m/' + e.id); } },
      h('div.s-cover', {}, h('i'), h('i'), h('i')),
      h('b', { text: e.title || '이름 없음' }),
      h('small', { text: `${e.pages}쪽 · ${day.getMonth() + 1}월 ${day.getDate()}일 고침` }),
      tools);
  }

  async function makeNew() {
    const t = await ctx.ask('새 매뉴얼 이름', { hint: '예: 메뉴 규격표', ok: '만들기' });
    if (!t) return;
    make({ title: t, pages: [{ title: t, blocks: [] }] });
  }
  async function make(from) {
    const doc = await data.create(from);
    ctx.go('m/' + doc.id);
  }

  ctx.onRoute(show);
  off = () => editor?.close();
  await show(ctx.path);
}

export function unmount() {
  off?.();
  off = null;
}
