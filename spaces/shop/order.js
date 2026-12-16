// 발주 화면 세 가지
//   orderHome  가게 첫 화면의 '발주' 칸: 가게 고르기, 새 발주서(업체 고르기), 품목표 버튼, 발주서 목록, 이 달 업체별 합계
//   openItems  품목표: 왼쪽 업체 목록 / 가운데 품목 표(품목·단위·단가·적정량)
//   openOrder  발주서 한 장: 남은 양·주문 수량(직접 적기, 옆에 '추천' = 적정량 − 남은 양)·금액, 상태(작성 중 → 보냄 → 받음),
//              카톡용 글 복사, 인쇄. 받음 = 정산 일보 지출에 더함
// 칸 모양·키보드는 정산과 같음 (Enter·↑↓ 위아래, ←→ 옆 칸)
import { config } from './config.js';
import { newId } from './data.js';
import { totals, kakao, suggest, gotOf, today, book, unbook } from './order-data.js';

// 사용법 버튼 + 안내 창 (매뉴얼의 조작법과 같은 모양). 바깥을 누르거나 Esc면 닫힘
function helpButton(h) {
  const box = h('div.s-menu.s-help', { hidden: '' },
    h('div.s-helphead', {}, h('b', { text: '발주 사용법' }), h('button.s-tool', { icon: 'close', title: '닫기', 'aria-label': '닫기', onclick: () => { box.hidden = true; } })),
    ...O.help.map(sec => h('section', {}, h('small', { text: sec.title }),
      ...sec.steps.map(([k, t]) => h('p', {}, h('kbd', { text: k }), h('span', { text: t }))))));
  const btn = h('button.s-btn.s-helpbtn', { icon: 'note', onclick: () => { box.hidden = !box.hidden; } }, h('span', { text: '사용법' }));
  const wrap = h('div.s-helpwrap.or-help', {}, btn, box);
  const close = e => {
    if (!wrap.isConnected) { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); return; }
    if (!box.hidden && !e.target.closest?.('.or-help')) box.hidden = true;
  };
  const esc = e => { if (e.key === 'Escape') box.hidden = true; };
  document.addEventListener('mousedown', close);
  document.addEventListener('keydown', esc);
  return wrap;
}

const O = config.order;
const won = n => (n ? Math.round(n).toLocaleString('ko-KR') : '-');
const dayText = s => { const [y, m, d] = s.split('-').map(Number); return `${m}월 ${d}일 (${config.money.week[new Date(y, m - 1, d).getDay()]})`; };
const svg = d => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const PRINT = svg('<path d="M7 9V4h10v5"/><rect x="3.500" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6H7z"/>');
const COPY = svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>');
export const orderPath = (sid, id) => 'order/' + (sid ? sid + '/' : '') + id;

// 가게 고르기 (정산과 같은 가게, 같은 고른 가게를 씀. 가게 더하기·이름 바꾸기는 정산에서)
async function shopNow(ctx, money) {
  const shops = await money.stores();
  const sid = await ctx.local.get('mstore', '');
  return { shops, shop: shops.find(s => s.id === sid) || shops[0] };
}

// 칸 하나 (정산과 같은 방식). kind: won / num / text
function makeField(h, changed) {
  return (kind, get, set, label = '', ph = '') => {
    const show = () => { const v = get(); return kind === 'won' ? (v ? Number(v).toLocaleString('ko-KR') : '') : (v ?? '') + ''; };
    const el = h('input.mo-in' + (kind === 'text' ? '' : '.mo-' + kind), { 'aria-label': label, placeholder: ph || null,
      inputmode: kind === 'text' ? null : 'decimal', autocomplete: 'off', maxlength: kind === 'text' ? 80 : 12 });
    el.value = show();
    el.addEventListener('focus', () => { if (kind === 'won') el.value = get() ?? ''; el.select(); });
    el.addEventListener('input', () => {
      if (kind === 'text') set(el.value);
      else { const t = el.value.replace(/[^\d.]/g, ''); set(t === '' ? null : +t); }
      changed();
    });
    el.addEventListener('blur', () => { el.value = show(); });
    el.refresh = () => { el.value = show(); };
    return el;
  };
}
// 표 안에서 화살표·Enter로 칸 옮기기 (정산과 같음)
function arrowKeys(area) {
  const editable = td => td?.querySelector('input.mo-in, select.mo-in');
  area.addEventListener('keydown', e => {
    const inp = e.target.closest?.('.mo-in');
    if (!inp || !['Enter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key) || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const td = inp.closest('td'), tr = td?.parentElement;
    if (!tr || tr.parentElement.tagName !== 'TBODY') return;
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (side && inp.tagName === 'INPUT') {
      const a = inp.selectionStart, b = inp.selectionEnd, n = inp.value.length;
      if (!(a === 0 && b === n) && !(a === b && (side < 0 ? a === 0 : a === n))) return;
    }
    let next = null;
    if (side) { let c = td; while ((c = side < 0 ? c.previousElementSibling : c.nextElementSibling)) if ((next = editable(c))) break; }
    else { let row = tr; while ((row = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling)) if ((next = editable(row.children[td.cellIndex]))) break; }
    e.preventDefault();
    next?.focus();
  });
}
// 자동 저장 표시
function saver(h, run, wait = O.saveWait) {
  const el = h('small.s-save', { text: '저장됨' });
  let timer = null;
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer); timer = null;
    run().then(() => { if (!timer) el.textContent = '저장됨'; }, e => { console.warn('발주를 저장하지 못함', e); el.textContent = '저장하지 못했어요'; el.classList.add('bad'); });
  };
  return { el, flush, save() { el.textContent = '저장 중…'; el.classList.remove('bad'); clearTimeout(timer); timer = setTimeout(flush, wait); } };
}
const block = (h, title, ...kids) => h('section.s-block.mo-block', {}, h('div.s-bhead', {}, h('div.s-btitle', { text: title })), ...kids);
const table = (h, head, rows, cols) => h('table', {},
  cols ? h('colgroup', {}, ...cols.map(w => h('col', { style: w ? `width:${w}` : null }))) : null,
  head ? h('thead', {}, h('tr', {}, ...head.map(t => h('th', { text: t })))) : null, h('tbody', {}, ...rows));
const stateName = id => O.states.find(s => s.id === id)?.name || '';

// ── 가게 첫 화면의 '발주' 칸 ──
export async function orderHome(ctx, orders, money) {
  const { h } = ctx;
  const wrap = h('div.mo-home');
  // 바깥을 누르면 업체 고르기 창을 닫음. 화면을 떠나면 스스로 빠짐
  let openMenu = null;
  const outside = e => {
    if (!wrap.isConnected) { document.removeEventListener('mousedown', outside); return; }
    if (openMenu && !openMenu.hidden && !e.target.closest?.('.s-printwrap')) openMenu.hidden = true;
  };
  document.addEventListener('mousedown', outside);
  async function draw() {
    const { shops, shop } = await shopNow(ctx, money);
    const mine = orders.of(shop.id);
    const items = await mine.items();
    const list = await mine.list();

    const storeBar = shops.length > 1 ? h('div.mo-stores', {}, h('div.s-group', {}, ...shops.map(s => h('button.s-chip', { text: s.name || '이름 없는 가게', 'aria-pressed': String(s.id === shop.id),
      onclick: async () => { await ctx.local.set('mstore', s.id); draw(); } })))) : null;

    // 새 발주서: 업체 고르는 작은 창
    const menu = h('div.s-menu.or-pick', { hidden: '' });
    const vendors = items?.vendors || [];
    menu.append(h('small', { text: '어느 업체에 발주할까요?' }),
      ...vendors.map(v => h('button', { onclick: async () => {
        menu.hidden = true;
        const o = await mine.create(v);
        ctx.go(orderPath(shop.id, o.id));
      } }, h('span', { text: v.name || '이름 없는 업체' }), h('small', { text: v.items.length ? `품목 ${v.items.length}개` : '품목 없음' }))),
      vendors.length ? null : h('small', { text: '품목표에 업체가 없어요. 품목표부터 만들어 주세요.' }));
    const newBtn = h('button.s-btn.ink', { icon: 'plus', onclick: () => { menu.hidden = !menu.hidden; } }, h('span', { text: '새 발주서' }));
    const bar = h('div.mo-years', {},
      shops.length > 1 ? h('b.or-shop', { text: `${shop.name} 발주` }) : null, h('div.s-push'),
      helpButton(h),
      h('button.s-btn.quiet', { icon: 'book', title: '지어낸 발주서. 저장되지 않아요', onclick: () => ctx.go('order/sample') }, h('span', { text: '예시 보기' })),
      h('button.s-btn.quiet', { icon: 'note', onclick: () => ctx.go(orderPath(shop.id, 'items')) }, h('span', { text: '품목표' })),
      h('div.s-printwrap', {}, newBtn, menu));
    openMenu = menu;

    // 발주서 목록 (날짜별)
    const rows = h('div.or-list');
    if (!list.length) rows.append(h('div.s-empty', {}, h('p', { text: O.empty }),
      h('div.s-emptybtns', {}, h('button.s-btn.quiet', { icon: 'note', onclick: () => ctx.go(orderPath(shop.id, 'items')) }, h('span', { text: '품목표 만들기' })))));
    let lastDate = '';
    for (const e of list) {
      if (e.date !== lastDate) { rows.append(h('h3.or-date', { text: dayText(e.date) })); lastDate = e.date; }
      rows.append(h('button.or-row', { onclick: () => ctx.go(orderPath(shop.id, e.id)) },
        h('b', { text: e.vendor || '이름 없는 업체' }), h('small', { text: e.count ? `품목 ${e.count}개` : '아직 수량 없음' }),
        h('span.or-total', { text: won(e.total) + (e.total ? '원' : '') }),
        h('span.or-state.' + e.status, { text: stateName(e.status) })));
    }

    // 이 달 업체별 합계 (받음만)
    const ym = today().slice(0, 7);
    const sums = {};
    for (const e of list) if (e.date.startsWith(ym) && e.status === 'got') sums[e.vendor] = (sums[e.vendor] || 0) + e.total;
    const sumRows = Object.entries(sums).map(([n, w]) => h('tr', {}, h('td', { text: n }), h('td.mo-w', { text: won(w) })));
    const all = Object.values(sums).reduce((a, b) => a + b, 0);
    const side = block(h, `이번 달 받은 발주 (${+ym.slice(5)}월)`, table(h, null, sumRows.length
      ? [...sumRows, h('tr.mark-b', {}, h('td', { text: '합계' }), h('td.mo-w', { text: won(all) }))]
      : [h('tr', {}, h('td.mo-none', { colspan: '2', text: '아직 받은 발주가 없어요' }))], ['50%', '']));

    wrap.replaceChildren(...[storeBar, bar, h('div.or-home', {}, rows, h('div.or-side', {}, side,
      h('p.mo-hint', { text: "발주서에서 '받음'을 누르면 그날 정산 일보의 지출 세부 내역에 금액이 더해져요." })))].filter(Boolean));
  }
  await draw();
  return wrap;
}

// ── 품목표 ──
export async function openItems(ctx, mine, money, shopName, leave) {
  const { h } = ctx;
  let it = await mine.items();
  if (!it) {
    // 처음: 이 가게의 가장 최근 정산 업체 이름으로 시작
    const ms = money.of(mine.sid), last = (await ms.list()).pop();
    const names = last ? (await ms.get(last.id)).vendors.map(v => v.name) : config.money.vendors;
    it = await mine.startItems(names);
  }
  let vi = Math.min(await ctx.local.get('ovendor', 0), Math.max(0, it.vendors.length - 1));
  const s = saver(h, () => mine.saveItems(it));
  const field = makeField(h, () => { s.save(); drawPages(); });

  const pagesEl = h('nav.s-pages', { 'aria-label': '업체' });
  const sheetEl = h('div');
  const canvas = h('div.s-canvas.mo-canvas', {}, sheetEl);
  arrowKeys(canvas);
  const top = h('header.s-top', {},
    h('button.s-tool', { icon: 'back', title: '발주로', 'aria-label': '발주로', onclick: () => { s.flush(); leave(); } }),
    h('h1.mo-title', { text: (shopName ? shopName + ' · ' : '') + '품목표' }), s.el, h('div.s-push'));
  const el = h('div.s-editor.mo-editor', {}, top, h('div.s-body', {}, pagesEl, canvas));

  function drawPages() {
    pagesEl.replaceChildren(h('small.mo-daylabel', { text: '업체' }), ...it.vendors.map((v, i) => h('div.s-pg' + (i === vi ? '.on' : ''), {},
      h('button.s-pgbtn', { onclick: async () => { vi = i; await ctx.local.set('ovendor', i); drawPages(); drawSheet(); } },
        h('b', { text: String(v.items.length) }), h('span', { text: v.name || '이름 없는 업체' })))),
    h('button.s-addpage', { icon: 'plus', onclick: () => { it.vendors.push({ id: newId(), name: '', items: [] }); vi = it.vendors.length - 1; s.save(); drawPages(); drawSheet(); sheetEl.querySelector('.or-vname input')?.focus(); } },
      h('span', { text: '업체 더하기' })));
  }
  function drawSheet() {
    const v = it.vendors[vi];
    if (!v) { sheetEl.replaceChildren(h('article.s-page.mo-sheet', {}, h('p.mo-hint', { text: '업체를 더해 주세요.' }))); return; }
    const rows = v.items.map(i => h('tr', {},
      h('td.mo-cell', {}, field('text', () => i.name, x => { i.name = x; }, '품목', '품목 이름')),
      h('td.mo-cell', {}, field('text', () => i.unit, x => { i.unit = x; }, '단위', '예: 봉')),
      h('td.mo-cell', {}, field('won', () => i.price, x => { i.price = x; }, '단가')),
      h('td.mo-cell', {}, field('num', () => i.par, x => { i.par = x; }, '적정량')),
      h('td.mo-x', {}, h('button.s-tool.sm', { icon: 'trash', title: '품목 빼기', 'aria-label': `${i.name} 빼기`, onclick: () => {
        const at = v.items.indexOf(i);
        v.items.splice(at, 1); s.save(); drawPages(); drawSheet();
        ctx.toast('품목을 뺐어요', '되돌리기', () => { v.items.splice(at, 0, i); s.save(); drawPages(); drawSheet(); });
      } }))));
    const b = block(h, '품목', table(h, ['품목', '단위', '단가', '적정량', ''], rows.length ? rows : [h('tr', {}, h('td.mo-none', { colspan: '5', text: '아직 품목이 없어요' }))], ['40%', '14%', '20%', '', '36px']));
    b.append(h('button.mo-add', { icon: 'plus', onclick: () => { v.items.push({ id: newId(), name: '', unit: '', price: null, par: null }); s.save(); drawPages(); drawSheet(); sheetEl.querySelector('tbody tr:last-child input')?.focus(); } }, h('span', { text: '품목 더하기' })));
    sheetEl.replaceChildren(h('article.s-page.mo-sheet.or-sheet', {},
      h('header.mo-shead', {}, h('label.or-vname', {}, h('small', { text: '업체' }), field('text', () => v.name, x => { v.name = x; }, '업체 이름', '업체 이름')),
        h('div.s-push'),
        h('button.s-btn.quiet', { icon: 'trash', onclick: async () => {
          if (!await ctx.sure(`'${v.name || '이름 없는 업체'}' 빼기`, '품목표에서 이 업체와 품목이 빠져요. 이미 쓴 발주서는 그대로예요.')) return;
          const at = vi;
          it.vendors.splice(at, 1); vi = Math.max(0, at - 1); s.save(); drawPages(); drawSheet();
          ctx.toast('업체를 뺐어요', '되돌리기', () => { it.vendors.splice(at, 0, v); vi = at; s.save(); drawPages(); drawSheet(); });
        } }, h('span', { text: '업체 빼기' }))),
      h('p.mo-hint', { text: '적정량 = 늘 가게에 있으면 좋은 양. 발주서에서 남은 양을 적고 \'추천\'을 누르면 적정량 − 남은 양이 주문 수량에 들어가요.' }),
      b));
  }
  drawPages();
  drawSheet();
  return { el, close() { s.flush(); } };
}

// ── 발주서 한 장 ──
export async function openOrder(ctx, mine, moneyOfShop, o, shopName, leave) {
  const { h } = ctx;
  const s = saver(h, () => (o.sample ? Promise.resolve() : mine.save(o)));      // 예시는 저장하지 않음
  let calcs = [];
  const changed = () => { s.save(); calcs.forEach(f => f()); };
  const field = makeField(h, changed);
  const calc = (fn, cls) => { const el = h('td' + (cls ? '.' + cls : '')); const run = () => { el.textContent = fn(); }; calcs.push(run); run(); return el; };
  const locked = () => o.status !== 'draft';      // 보낸 뒤에는 주문 수량을 못 고침(받은 수량만)

  // 위쪽: 상태, 카톡 복사, 인쇄
  const stateBtns = h('div.s-group.box.or-states', {}, ...O.states.map(st => h('button.s-tbtn', { text: st.name, 'aria-pressed': String(o.status === st.id), onclick: () => setState(st.id) })));
  const copyBtn = h('button.s-btn', { title: '카톡에 붙여 넣을 글을 복사해요', onclick: copyKakao }, h('span', { text: '카톡용 복사' }));
  copyBtn.insertAdjacentHTML('afterbegin', COPY);
  const printBtn = h('button.s-btn.ink', { title: '인쇄하거나 PDF로 저장', onclick: printOut }, h('span', { text: '인쇄 · PDF' }));
  printBtn.insertAdjacentHTML('afterbegin', PRINT);
  const top = h('header.s-top', {},
    h('button.s-tool', { icon: 'back', title: '발주로', 'aria-label': '발주로', onclick: () => { s.flush(); leave(); } }),
    h('h1.mo-title', { text: `${o.vendor || '이름 없는 업체'} 발주` }), s.el, h('div.s-push'), helpButton(h), stateBtns, copyBtn,
    o.sample ? null : h('button.s-tool', { icon: 'trash', title: '발주서 지우기', 'aria-label': '발주서 지우기', onclick: remove }), printBtn);
  if (o.sample) { s.save = () => {}; s.el.textContent = O.sampleNote; s.el.classList.add('mo-sample'); }
  const sheetEl = h('div');
  const canvas = h('div.s-canvas.mo-canvas.or-canvas', {}, sheetEl);
  arrowKeys(canvas);
  const el = h('div.s-editor.mo-editor', {}, top, canvas);

  function draw() {
    calcs = [];
    stateBtns.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(O.states[i].id === o.status)));
    const done = o.status === 'got', sent = o.status !== 'draft';
    const qtyCell = l => {
      if (locked()) return h('td.mo-n.or-fixed', { text: l.qty ? String(l.qty) : '-' });
      const inp = field('num', () => l.qty, x => { l.qty = x; }, `${l.name} 주문 수량`);
      const tip = () => `추천 ${suggest(l)}`;
      const btn = h('button.or-sug', { title: '적정량 − 남은 양', onclick: () => { l.qty = suggest(l) || null; inp.refresh(); changed(); } });
      calcs.push(() => { btn.textContent = tip(); btn.disabled = l.left == null || l.left === '' || !l.par; });
      return h('td.mo-cell.or-qty', {}, h('div', {}, inp, btn));
    };
    const rows = o.lines.map(l => h('tr' + (l.qty ? '' : '.or-zero'), {},
      h('td.mo-name', { text: l.name || '-' }), h('td.mo-calc', { text: l.unit || '' }),
      h('td.mo-w', { text: won(l.price) }), h('td.mo-n.mo-calc', { text: l.par ? String(l.par) : '-' }),
      locked() ? h('td.mo-n.or-fixed', { text: l.left ?? '-' }) : h('td.mo-cell', {}, field('num', () => l.left, x => { l.left = x; }, `${l.name} 남은 양`)),
      qtyCell(l),
      sent ? (done ? h('td.mo-n.or-fixed', { text: String(gotOf(l)) }) : h('td.mo-cell', {}, field('num', () => l.got ?? l.qty, x => { l.got = x; }, `${l.name} 받은 수량`))) : null,
      calc(() => won((done || sent ? gotOf(l) : +l.qty || 0) * (+l.price || 0)), 'mo-w')));
    const head = ['품목', '단위', '단가', '적정량', '남은 양', '주문 수량', ...(sent ? ['받은 수량'] : []), '금액'];
    const widths = sent ? ['22%', '8%', '12%', '9%', '10%', '12%', '12%', ''] : ['24%', '8%', '13%', '9%', '11%', '17%', ''];
    const b = block(h, `${o.vendor || '이름 없는 업체'} 발주서`, table(h, head, rows.length ? [...rows,
      h('tr.mark-b', {}, h('td', { text: '합계', colspan: String(head.length - 1) }), calc(() => won(totals(o).total), 'mo-w'))]
      : [h('tr', {}, h('td.mo-none', { colspan: String(head.length), text: O.noItems }))], widths));
    const allSug = locked() ? null : h('button.s-btn.quiet', { onclick: () => { for (const l of o.lines) if (l.left != null && l.left !== '' && l.par) l.qty = suggest(l) || null; draw(); changed(); } }, h('span', { text: '모두 추천대로' }));
    sheetEl.replaceChildren(h('article.s-page.mo-sheet.or-sheet', {},
      h('header.mo-shead', {},
        h('label.or-vname', {}, h('small', { text: '발주한 날' }), (() => {
          const d = h('input.or-dateinput', { type: 'date', value: o.date, 'aria-label': '발주한 날' });
          d.addEventListener('change', () => { if (d.value) { o.date = d.value; changed(); } });
          return d;
        })()),
        h('h2', { text: '발 주 서' }),
        h('span.or-state.' + o.status, { text: stateName(o.status) })),
      h('div.or-tools', {}, h('p.mo-hint', { text: locked()
        ? (done ? '받음으로 표시했어요. 정산 일보 지출에 더해졌어요.' : "보낸 뒤에는 받은 수량만 고칠 수 있어요. 다 받으면 위의 '받음'을 눌러 주세요.")
        : '주문 수량은 직접 적어요. 남은 양을 적으면 옆 버튼에 추천 수량이 보이고, 누르면 들어가요.' }), h('div.s-push'), allSug),
      b,
      block(h, '메모', h('div.mo-notewrap', {}, field('text', () => o.memo, x => { o.memo = x; }, '메모', '카톡 글 끝에 같이 보낼 말 (예: 오전 배송 부탁드려요)')))));
    calcs.forEach(f => f());
  }

  async function setState(id) {
    if (id === o.status) return;
    if (o.sample) {      // 예시: 정산에는 손대지 않고 화면만 바꿈
      o.status = id;
      if (id === 'got') ctx.toast('예시라서 정산에는 더하지 않아요. 진짜 발주서에서는 오늘 일보 지출에 더해져요');
      draw();
      return;
    }
    if (o.status === 'got') {
      if (!await ctx.sure('받음 취소', '정산 일보 지출에 더했던 금액을 다시 빼요.')) return;
      await unbook(moneyOfShop, o);
    }
    if (id === 'got') {
      const w = totals({ ...o, status: 'got' }).total;
      if (!await ctx.sure(`'${o.vendor}' 발주 받음`, `오늘 정산 일보의 지출 세부 내역 '${o.vendor}'에 ${won(w)}원을 더해요.`, '받음')) return;
      o.status = 'got';
      await book(moneyOfShop, o);
    } else o.status = id;
    await mine.save(o);
    s.el.textContent = '저장됨';
    draw();
  }
  async function copyKakao() {
    if (!o.lines.some(l => +l.qty > 0)) { ctx.toast('주문 수량을 먼저 적어 주세요'); return; }
    try {
      await navigator.clipboard.writeText(kakao(o, shopName || config.money.store));
      if (o.status === 'draft') ctx.toast('카톡용 글을 복사했어요', '보냄으로 표시', () => setState('sent'));
      else ctx.toast('카톡용 글을 복사했어요');
    } catch { ctx.toast('복사하지 못했어요'); }
  }
  async function remove() {
    if (!await ctx.sure('발주서 지우기', o.status === 'got' ? '정산 일보에 더한 금액도 같이 빠져요.' : '이 발주서가 지워져요.')) return;
    if (o.status === 'got') await unbook(moneyOfShop, o);
    await mine.remove(o.id);
    leave();
  }
  // 인쇄: 화면의 표를 글자로 바꿔 A4 세로에
  function printOut() {
    s.flush();
    const sheet = sheetEl.firstChild.cloneNode(true);
    sheetEl.querySelectorAll('input').forEach((i, k) => { sheet.querySelectorAll('input')[k].setAttribute('value', i.value); });
    sheet.querySelectorAll('input').forEach(i => i.replaceWith(h('span.mo-out', { text: i.getAttribute('value') || '' })));
    sheet.querySelectorAll('.or-tools, .or-sug').forEach(x => x.remove());
    const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${l.href}">`).join('');
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    f.srcdoc = `<!DOCTYPE html><html lang="ko" data-theme="light" data-accent="${document.documentElement.dataset.accent || ''}"><head><meta charset="utf-8"><title>${o.vendor} 발주서</title>
      ${css}<link rel="stylesheet" href="${ctx.fontsCss}"><style>@page{size:A4;margin:12mm}html,body{height:auto;overflow:visible;background:#fff}body{display:block}
      .space-shop{position:static;overflow:visible}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.mo-sheet{box-shadow:none;padding:0;min-width:0}</style></head>
      <body><div class="space-shop">${shopName ? `<p style="margin:0 0 6px;font-weight:700">${shopName}</p>` : ''}${sheet.outerHTML}</div></body></html>`;
    f.onload = async () => {
      await f.contentDocument.fonts.ready;
      f.contentWindow.onafterprint = () => setTimeout(() => f.remove(), 500);
      f.contentWindow.print();
    };
    document.body.append(f);
  }

  draw();
  return { el, close() { s.flush(); } };
}
