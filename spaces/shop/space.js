// 가게 공간. 위쪽 칸 '매뉴얼 | 정산 | 발주 | 장사 흐름' (장사 흐름은 아직 준비 중)
// 주소: #/s/shop = 첫 화면, #/s/shop/m/<매뉴얼 id> = 매뉴얼 하나 편집, #/s/shop/money/<YYYY-MM> = 첫 가게의 한 달 정산(다른 가게는 money/<가게 id>/<YYYY-MM>), #/s/shop/money/sample = 예시 정산(저장 안 함)
//       #/s/shop/order/[<가게 id>/]items = 품목표, #/s/shop/order/[<가게 id>/]<발주서 id> = 발주서 한 장, #/s/shop/order/sample = 예시 발주서(저장 안 함)
// 바깥 기능은 ctx만 사용
import { config } from './config.js';
import { createData } from './data.js';
import { openManual } from './manual.js';
import { createMoney } from './money-data.js';
import { moneyHome, openMonth } from './money.js';
import { sampleMonth, SAMPLE } from './money-sample.js';
import { createOrders, sampleOrder } from './order-data.js';
import { orderHome, openItems, openOrder } from './order.js';
import { importButton } from './import.js';

let off = null;

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const { h } = ctx;
  const data = createData(ctx.store);
  const money = createMoney(ctx.store);
  const orders = createOrders(ctx.store);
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
    // 정산: money/<YYYY-MM> = 첫 가게, money/<가게 id>/<YYYY-MM> = 다른 가게, money/sample = 예시
    const mo = /^money\/(?:([\w-]+)\/)?(\d{4}-\d{2}|sample)$/.exec(path || '');
    if (mo) {
      const sid = mo[1] || '', shops = await money.stores(), shop = shops.find(s => s.id === sid);
      const m = money.of(sid);
      const doc = mo[2] === SAMPLE ? sampleMonth() : shop ? await m.get(mo[2]) : null;
      if (!doc) { ctx.go(''); return; }
      editor = await openMonth(ctx, m, doc, () => ctx.go(''), shops.length > 1 && !doc.sample ? shop.name : '');
      root.replaceChildren(editor.el);
      return;
    }
    // 발주
    const or = /^order\/(?:([\w-]+)\/)?([\w-]+)$/.exec(path || '');
    if (or) {
      const sid = or[1] || '', shops = await money.stores(), shop = shops.find(s => s.id === sid);
      if (!shop) { ctx.go(''); return; }
      const mine = orders.of(sid), name = shops.length > 1 ? shop.name : '';
      if (or[2] === 'items') editor = await openItems(ctx, mine, money, name, () => ctx.go(''));
      else {
        const o = or[2] === 'sample' ? sampleOrder() : await mine.get(or[2]);
        if (!o) { ctx.go(''); return; }
        editor = await openOrder(ctx, mine, money.of(sid), o, name, () => ctx.go(''));
      }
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
    head.append(importButton(ctx, () => show('')));      // 매장 앱 백업 가져오기 (import.js)
    if (tab === 'money') {
      page.append(await moneyHome(ctx, money));
      return page;
    }
    if (tab === 'order') {
      page.append(await orderHome(ctx, orders, money));
      return page;
    }
    head.append(
      h('button.s-btn.quiet.s-idea', { icon: 'leaf', title: '가게에서 시작한 브레인스토밍 보기', onclick: () => ctx.idea.list() }, h('span', { text: ctx.names.idea })),
      h('button.s-btn.quiet', { icon: 'book', onclick: () => make(config.sample) }, h('span', { text: '예시 보기' })),
      h('button.s-btn.ink', { icon: 'plus', onclick: makeNew }, h('span', { text: '새 매뉴얼' })));
    const shelf = h('div.s-shelf');
    page.append(shelf);
    const list = await data.list();
    if (!list.length) shelf.append(h('div.s-empty', {}, h('p', { text: config.manual.empty }),      // 비어 있으면 가운데에 시작 버튼을 크게
      h('div.s-emptybtns', {}, h('button.s-btn.quiet', { icon: 'book', onclick: () => make(config.sample) }, h('span', { text: '예시 보기' })),
        h('button.s-btn.ink', { icon: 'plus', onclick: makeNew }, h('span', { text: '새 매뉴얼' })))));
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
