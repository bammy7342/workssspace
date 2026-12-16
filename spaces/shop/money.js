// 정산 화면 두 가지
//   moneyHome  가게 첫 화면의 '정산' 칸: 연도 → 1~12월 카드, 고른 달을 합친 표
//   openMonth  한 달 정산: 왼쪽 목록(월 정산, 1일~말일) / 가운데 표 (매뉴얼 편집과 같은 모양)
// 칸은 눌러서 바로 씀. 숫자 칸은 쉼표가 붙어 보이고, 시간 칸은 0930처럼 쳐도 09:30이 됨
// Enter·↑↓ = 위아래 칸, Tab = 옆 칸. 고치고 0.6초 뒤 자동 저장
import { config } from './config.js';
import { newId } from './data.js';
import { monthId, daysIn, weekday, readTime, fromMin, workOf, stateOf, newDay, written, daySum, monthSum, combine } from './money-data.js';

const C = config.money;
const won = n => (n ? Math.round(n).toLocaleString('ko-KR') : '-');
const hm = n => fromMin(n || 0);
const svg = d => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const PRINT = svg('<path d="M7 9V4h10v5"/><rect x="3.500" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6H7z"/>');
const SUM = svg('<path d="M17 5H7l6 7-6 7h10"/>');

// ── 표 조각 (일보·월 정산·연도 화면이 같이 씀) ──
function parts(h) {
  const block = (title, cls, ...kids) => h('section.s-block.mo-block' + (cls ? '.' + cls : ''), {}, h('div.s-bhead', {}, h('div.s-btitle', { text: title })), ...kids);
  const table = (head, rows, cols) => h('table', {},
    cols ? h('colgroup', {}, ...cols.map(w => h('col', { style: w ? `width:${w}` : null }))) : null,
    head ? h('thead', {}, h('tr', {}, ...head.map(t => h('th', { text: t })))) : null,
    h('tbody', {}, ...rows));
  const td = (text, cls) => h('td' + (cls ? '.' + cls : ''), { text });
  // 읽기만 하는 요약 표들
  const sumTable = s => block('매상 요약', 'mo-key', table(null, C.summary.map(r => h('tr' + (r.strong ? '.mo-strong' : ''), {},
    td(r.name), td(won(s[r.id].n), 'mo-n'), td('₩', 'mo-cur'), td(won(s[r.id].w), 'mo-w'))), ['30%', '18%', '8%', '']));
  const payTable = p => block('매출 현황', '', table(null, C.pays.map(r => h('tr' + (r.sum ? '.mark-b' : ''), {},
    td(r.name, r.tone ? 'mo-tone' : ''), td(won(p[r.id].n), 'mo-n'), td(won(p[r.id].w), 'mo-w'))), ['36%', '18%', '']));
  const discTable = d => block('할인 및 서비스 내역', '', table(null, C.discounts.map(r => h('tr', {},
    td(r.name), td(won(d[r.id].n), 'mo-n'), td(won(d[r.id].w), 'mo-w'))), ['36%', '18%', '']));
  return { block, table, td, sumTable, payTable, discTable };
}

// ── 가게 첫 화면의 '정산' 칸 ──
// 주소: 첫 가게 = money/<YYYY-MM>, 다른 가게 = money/<가게 id>/<YYYY-MM>
export const monthPath = (sid, id) => 'money/' + (sid ? sid + '/' : '') + id;
const ALL = '*';      // '모든 가게' 보기

export async function moneyHome(ctx, money) {
  const { h } = ctx;
  const P = parts(h);
  const wrap = h('div.mo-home');
  const now = new Date();
  let year = await ctx.local.get('myear', now.getFullYear());
  let sid = await ctx.local.get('mstore', '');

  async function draw() {
    const shops = await money.stores();
    if (sid !== ALL && !shops.some(s => s.id === sid) || (sid === ALL && shops.length < 2)) sid = shops[0].id;
    const all = sid === ALL;
    const shop = shops.find(s => s.id === sid);
    // 이 해의 달별 자료: docs[월] = [{ shop, doc }]  (한 가게 보기면 하나뿐)
    const docs = {}, years = new Set([now.getFullYear(), year]);
    for (const s of all ? shops : [shop]) {
      const m = money.of(s.id);
      for (const e of await m.list()) {
        years.add(+e.id.slice(0, 4));
        if (e.id.startsWith(year + '-')) (docs[+e.id.slice(5)] ??= []).push({ shop: s, doc: await m.get(e.id) });
      }
    }
    const have = Object.keys(docs).map(Number);
    const pickKey = `mpick:${sid ? sid + ':' : ''}${year}`;
    let pick = (await ctx.local.get(pickKey, null)) ?? have;
    pick = pick.filter(m => have.includes(m));
    const setPick = async p => { await ctx.local.set(pickKey, p); draw(); };
    const yearList = [...years].sort();

    // 가게 고르기 줄
    const storeBar = h('div.mo-stores', {},
      h('div.s-group', {}, ...shops.map(s => h('button.s-chip', { text: s.name || '이름 없는 가게', 'aria-pressed': String(s.id === sid), onclick: () => pickStore(s.id) })),
        shops.length > 1 ? h('button.s-chip.mo-all', { text: '모든 가게', title: '모든 가게를 합쳐서 보기', 'aria-pressed': String(all), onclick: () => pickStore(ALL) }) : null),
      h('button.s-tool', { icon: 'plus', title: '가게 더하기', 'aria-label': '가게 더하기', onclick: addStore }),
      all ? null : h('button.s-tool', { icon: 'brush', title: '이 가게 이름 바꾸기', 'aria-label': '이 가게 이름 바꾸기', onclick: async () => {
        const t = await ctx.ask('가게 이름', { value: shop.name, ok: '바꾸기' });
        if (!t) return;
        await money.renameStore(shop.id, t);
        draw();
      } }),
      all || shops.length < 2 ? null : h('button.s-tool', { icon: 'trash', title: '이 가게 지우기', 'aria-label': '이 가게 지우기', onclick: async () => {
        if (!await ctx.sure(`'${shop.name}' 지우기`, '이 가게의 모든 달 정산이 같이 지워져요.')) return;
        const gone = await money.removeStore(shop.id);
        sid = (await money.stores())[0].id;
        await ctx.local.set('mstore', sid);
        draw();
        ctx.toast('가게를 지웠어요', '되돌리기', async () => { await money.restoreStore(gone); sid = gone.shop.id; await ctx.local.set('mstore', sid); draw(); });
      } }));

    const yearBar = h('div.mo-years', {},
      h('button.s-tool', { icon: 'prev', title: '앞 해', 'aria-label': '앞 해', onclick: () => go(year - 1) }),
      h('b', { text: `${year}년` }),
      h('button.s-tool', { icon: 'next', title: '다음 해', 'aria-label': '다음 해', onclick: () => go(year + 1) }),
      yearList.length > 1 ? h('div.s-group', {}, ...yearList.map(y => h('button.s-chip', { text: String(y), 'aria-pressed': String(y === year), onclick: () => go(y) }))) : null,
      h('div.s-push'),
      h('button.s-btn.quiet', { icon: 'book', title: '지어낸 숫자로 채운 예시. 저장되지 않아요', onclick: () => ctx.go('money/sample') }, h('span', { text: '예시 보기' })));

    const cards = h('div.mo-months');
    for (let m = 1; m <= 12; m++) {
      const here = docs[m];
      if (!here) {
        cards.append(all
          ? h('div.mo-month.none.off', {}, h('b', { text: `${m}월` }), h('small', { text: '정산 없음' }))
          : h('button.mo-month.none', { onclick: () => start(m) }, h('b', { text: `${m}월` }), h('span', { icon: 'plus' }), h('small', { text: '정산 시작' })));
        continue;
      }
      const t = combine(here.map(x => x.doc)), on = pick.includes(m);
      const check = h('button.mo-check', { icon: 'check', title: on ? '합계에서 빼기' : '합계에 넣기', 'aria-pressed': String(on), onclick: e => {
        e.stopPropagation(); setPick(on ? pick.filter(x => x !== m) : [...pick, m]);
      } });
      const money3 = h('dl', {}, h('dt', { text: '지출' }), h('dd', { text: won(t.spendAll) }), h('dt', { text: '인건비' }), h('dd', { text: won(t.labor.all) }),
        h('dt', { text: '남은 돈' }), h('dd', { text: won(t.left) }));
      if (all) {
        // 모든 가게: 합친 숫자 + 가게별 순 매상(누르면 그 가게의 그 달로)
        cards.append(h('div.mo-month.all' + (on ? '.on' : ''), {},
          h('div.mo-mhead', {}, h('b', { text: `${m}월` }), h('small', { text: `가게 ${here.length}곳` }), check),
          h('p.mo-big', { text: won(t.sum.net.w) }), h('small', { text: '순 매상 합계' }), money3,
          h('div.mo-shops', {}, ...here.map(({ shop: s, doc }) => h('button', { title: `${s.name} ${m}월 정산 열기`, onclick: () => ctx.go(monthPath(s.id, doc.id)) },
            h('span', { text: s.name || '이름 없는 가게' }), h('b', { text: won(monthSum(doc).sum.net.w) }))))));
        continue;
      }
      const doc = here[0].doc, open = () => ctx.go(monthPath(sid, doc.id));
      const n = Object.values(doc.days).filter(written).length;
      cards.append(h('div.mo-month' + (on ? '.on' : ''), { role: 'button', tabindex: '0', onclick: open,
        onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); } },
        h('div.mo-mhead', {}, h('b', { text: `${m}월` }), h('small', { text: `일보 ${n}일` }), check),
        h('p.mo-big', { text: won(t.sum.net.w) }), h('small', { text: '순 매상' }), money3,
        h('button.s-tool.sm.mo-del', { icon: 'trash', title: '이 달 정산 지우기', 'aria-label': '이 달 정산 지우기', onclick: async e => {
          e.stopPropagation();
          if (!await ctx.sure(`${shop.name} ${year}년 ${m}월 정산 지우기`, '이 달의 일보와 월 정산이 모두 지워져요.')) return;
          const mm = money.of(sid);
          await mm.remove(doc.id);
          draw();
          ctx.toast('정산을 지웠어요', '되돌리기', async () => { await mm.save(doc); draw(); });
        } })));
    }

    // 고른 달 합계
    const quick = [['전체', have], ['1분기', [1, 2, 3]], ['2분기', [4, 5, 6]], ['3분기', [7, 8, 9]], ['4분기', [10, 11, 12]], ['상반기', [1, 2, 3, 4, 5, 6]], ['하반기', [7, 8, 9, 10, 11, 12]]];
    const sorted = [...pick].sort((a, b) => a - b);
    const total = h('section.mo-total');
    const who = all ? '모든 가게 ' : shops.length > 1 ? shop.name + ' ' : '';
    const label = !sorted.length ? '고른 달이 없어요' : `${who}${year}년 ${sorted.map(m => m + '월').join(' · ')} 합계`;
    total.append(h('header', {}, h('h2', { text: label }), h('div.s-push'),
      h('div.s-group', {}, h('small', { text: '빨리 고르기' }), ...quick.map(([t, ms]) => h('button.s-chip', { text: t, disabled: ms.some(m => have.includes(m)) ? null : '', onclick: () => setPick(ms.filter(m => have.includes(m))) })),
        h('button.s-chip', { text: '모두 빼기', disabled: pick.length ? null : '', onclick: () => setPick([]) }))));
    if (sorted.length) {
      const t = combine(sorted.flatMap(m => docs[m].map(x => x.doc)));
      const spendRows = Object.entries(t.spend).map(([name, w]) => h('tr', {}, P.td(name), P.td(won(w), 'mo-w')));
      // 모든 가게면 가게별 순 매상도
      const byShop = all ? P.block('가게별', '', P.table(['가게', '순 매상', '남은 돈'], shops.map(s => {
        const mine = combine(sorted.flatMap(m => docs[m].filter(x => x.shop.id === s.id).map(x => x.doc)));
        return h('tr', {}, P.td(s.name || '이름 없는 가게'), P.td(won(mine.sum.net?.w), 'mo-w'), P.td(won(mine.left), 'mo-w'));
      }), ['34%', '33%', ''])) : null;
      total.append(h('div.mo-cols', {},
        h('div.mo-col', {}, P.sumTable(t.sum),
          P.block('남은 돈', 'mo-key', P.table(null, [
            h('tr', {}, P.td('순 매상'), P.td(won(t.sum.net.w), 'mo-w')),
            h('tr', {}, P.td('지출'), P.td(won(t.spendAll), 'mo-w')),
            h('tr', {}, P.td('인건비'), P.td(won(t.labor.all), 'mo-w')),
            h('tr.mo-strong', {}, P.td('남은 돈'), P.td(won(t.left), 'mo-w'))], ['40%', ''])), byShop),
        h('div.mo-col', {}, P.payTable(t.pay)),
        h('div.mo-col', {}, P.discTable(t.disc),
          P.block('지출 세부 내역', '', P.table(null, [...spendRows, h('tr.mark-b', {}, P.td('합계'), P.td(won(t.spendAll), 'mo-w'))], ['50%', ''])))));
    } else total.append(h('p.mo-hint', { text: have.length ? '달 카드 오른쪽 위의 동그라미를 눌러 합칠 달을 골라 주세요.' : all ? '이 해에는 아직 정산이 없어요.' : C.empty }));

    wrap.replaceChildren(storeBar, yearBar, cards, total);
  }
  async function go(y) { year = y; await ctx.local.set('myear', y); draw(); }
  async function pickStore(id) { sid = id; await ctx.local.set('mstore', id); draw(); }
  async function addStore() {
    const t = await ctx.ask('새 가게 이름', { hint: '예: 2호점', ok: '더하기' });
    if (!t) return;
    const s = await money.addStore(t);
    pickStore(s.id);
  }
  async function start(m) {
    const doc = await money.of(sid).create(year, m);
    const key = `mpick:${sid ? sid + ':' : ''}${year}`;
    const pick = await ctx.local.get(key, null);
    if (pick) await ctx.local.set(key, [...pick, m]);
    ctx.go(monthPath(sid, doc.id));
  }
  await draw();
  return wrap;
}

// ── 한 달 정산 ──
export async function openMonth(ctx, money, start, leave, shopName = '') {      // money = 그 가게의 정산(createMoney().of(가게 id)), shopName = 가게가 둘 이상일 때만
  const { h } = ctx;
  const P = parts(h);
  const doc = start;
  const last = daysIn(doc.y, doc.m);
  const today = new Date();
  const isNow = today.getFullYear() === doc.y && today.getMonth() + 1 === doc.m;
  const pageKey = 'mpage:' + (doc.sample ? 'sample' : (money.sid ? money.sid + ':' : '') + doc.id);      // 예시는 진짜 달과 보던 페이지를 따로
  let at = await ctx.local.get(pageKey, doc.sample ? 1 : isNow ? today.getDate() : 'sum');
  if (at !== 'sum' && !(at >= 1 && at <= last)) at = 'sum';
  let timer = null, calcs = [];

  // ── 저장 ──
  // 예시는 저장하지 않음 (고쳐 봐도 그 자리에서만 바뀌고, 나가면 처음대로)
  const saveEl = h('small.s-save' + (doc.sample ? '.mo-sample' : ''), { text: doc.sample ? '예시라서 저장되지 않아요' : '저장됨' });
  function save() {
    if (doc.sample) return;
    saveEl.textContent = '저장 중…';
    saveEl.classList.remove('bad');
    clearTimeout(timer);
    timer = setTimeout(flush, C.saveWait);
  }
  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    money.save(doc).then(() => { if (!timer) saveEl.textContent = '저장됨'; }, e => {
      console.warn('정산을 저장하지 못함', e);
      saveEl.textContent = '저장하지 못했어요';
      saveEl.classList.add('bad');
    });
  }
  const changed = () => { save(); calcs.forEach(f => f()); drawDots(); };

  // ── 칸 ── kind: won(돈, 쉼표) / num(건수) / time(시간) / text
  function field(kind, get, set, hint = '', ph = '') {
    const show = () => {
      const v = get();
      return kind === 'won' ? (v ? Number(v).toLocaleString('ko-KR') : '') : (v ?? '') + '';
    };
    const el = h('input.mo-in' + (kind === 'text' ? '' : '.mo-' + kind), { 'aria-label': hint, placeholder: ph || null,
      inputmode: kind === 'won' || kind === 'num' ? 'numeric' : null, autocomplete: 'off', maxlength: kind === 'text' ? 80 : 14 });
    el.value = show();
    el.addEventListener('focus', () => { if (kind === 'won') el.value = get() ?? ''; el.select(); });
    el.addEventListener('input', () => {
      if (kind === 'text') set(el.value);
      else if (kind === 'won' || kind === 'num') {
        const t = el.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '');
        set(t === '' || t === '-' ? null : +t);
      } else return;
      changed();
    });
    el.addEventListener('change', () => {
      if (kind !== 'time') return;
      const t = readTime(el.value);
      set(t);
      el.value = t;
      changed();
    });
    el.addEventListener('blur', () => { el.value = show(); });
    return el;
  }
  const cell = (el, cls) => h('td.mo-cell' + (cls ? '.' + cls : ''), {}, el);
  // 계산 칸: 고칠 때마다 다시 계산
  function calc(fn, cls) {
    const el = h('td' + (cls ? '.' + cls : ''));
    const run = () => { el.textContent = fn(); };
    calcs.push(run);
    run();
    return el;
  }

  // ── 위쪽 ──
  const printMenu = h('div.s-menu', { hidden: '' },
    h('button', { text: '이 페이지만', onclick: () => printOut([at]) }),
    h('button', { text: '쓴 날 일보 모두', onclick: () => printOut(days().filter(d => written(doc.days[d]))) }),
    h('button', { text: '월 정산', onclick: () => printOut(['sum']) }),
    h('small', { text: "PDF로 저장하려면 인쇄 창의 '대상'에서 'PDF로 저장'을 고르세요." }));
  const printBtn = h('button.s-btn.ink', { title: '인쇄하거나 PDF로 저장 (Ctrl+P)', onclick: () => { printMenu.hidden = !printMenu.hidden; } }, h('span', { text: '인쇄 · PDF' }));
  printBtn.insertAdjacentHTML('afterbegin', PRINT);
  const top = h('header.s-top', {},
    h('button.s-tool', { icon: 'back', title: '정산 목록', 'aria-label': '정산 목록', onclick: () => { flush(); leave(); } }),
    h('h1.mo-title', { text: doc.sample ? '예시 정산' : `${shopName ? shopName + ' · ' : ''}${doc.y}년 ${doc.m}월 정산` }), saveEl, h('div.s-push'),
    h('div.s-printwrap', {}, printBtn, printMenu));

  // ── 왼쪽 목록 ──
  const days = () => Array.from({ length: last }, (_, i) => i + 1);
  const pagesEl = h('nav.s-pages.mo-pages', { 'aria-label': '날짜' });
  const dots = {};
  function drawPages() {
    const sumBtn = h('div.s-pg' + (at === 'sum' ? '.on' : ''), {}, h('button.s-pgbtn', { onclick: () => goPage('sum'), 'aria-current': at === 'sum' ? 'page' : null },
      h('b.mo-sumicon'), h('span', { text: '월 정산' })));
    sumBtn.querySelector('b').innerHTML = SUM;
    pagesEl.replaceChildren(sumBtn, h('small.mo-daylabel', { text: '일보' }), ...days().map(d => {
      const wd = weekday(doc.y, doc.m, d);
      dots[d] = h('i.mo-dot');
      return h('div.s-pg' + (at === d ? '.on' : ''), {}, h('button.s-pgbtn', { onclick: () => goPage(d), 'aria-current': at === d ? 'page' : null },
        h('b', { text: String(d) }), h('span' + (wd === '일' || wd === '토' ? '.mo-weekend' : ''), { text: `${doc.m}월 ${d}일 (${wd})` }), dots[d]));
    }));
    drawDots();
  }
  function drawDots() { for (const d of days()) dots[d]?.classList.toggle('on', written(doc.days[d])); }
  async function goPage(p) {
    flush();
    at = p;
    await ctx.local.set(pageKey, p);
    drawPages();
    drawSheet();
    canvas.scrollTop = 0;
  }

  // ── 가운데 ──
  const sheetEl = h('div');
  const canvas = h('div.s-canvas.mo-canvas', {}, sheetEl);
  const el = h('div.s-editor.mo-editor', {}, top, h('div.s-body', {}, pagesEl, canvas));
  function drawSheet() {
    calcs = [];
    sheetEl.replaceChildren(at === 'sum' ? monthSheet() : daySheet(at));
  }

  const kindOf = k => doc.staff.filter(s => s.kind === k);
  const emptyStaff = k => h('tr', {}, h('td.mo-none', { colspan: '20' }, h('span', { text: `명단이 비어 있어요. ` }),
    h('button.mo-link', { text: `월 정산에서 ${k === 'ar' ? 'A.R' : '직원'} 더하기`, onclick: () => goPage('sum') })));

  // 일보 하루
  function daySheet(d) {
    const day = () => doc.days[d] ?? newDay();
    const attach = () => (doc.days[d] ??= newDay());
    const slot = (group, id) => attach()[group][id] ??= {};
    const t = d => `${doc.m}월 ${d}일 (${weekday(doc.y, doc.m, d)})`;

    // 출근 현황 (직원·A.R)
    const workBlock = k => {
      const def = C.kinds.find(x => x.id === k);
      const rows = kindOf(k).map(s => {
        const w = () => day().work[s.id];
        const work = () => (slot('work', s.id).t ??= ['', '', '', '', '', '']);
        const st = h('select.mo-in.mo-state', { 'aria-label': `${s.name} 근무 상태` },
          h('option', { value: '', text: '' }), ...C.states.map(x => h('option', { value: x, text: x })));
        st.value = w()?.st || '';
        const auto = () => { st.firstChild.textContent = w()?.st ? '' : `(${stateOf(w())})`; st.classList.toggle('auto', !w()?.st); };
        auto();
        st.addEventListener('change', () => { slot('work', s.id).st = st.value; auto(); changed(); });
        calcs.push(auto);
        return h('tr', {}, h('td.mo-name', { text: s.name || '이름 없음' }),
          ...C.times.map((label, i) => cell(field('time', () => w()?.t?.[i], v => { work()[i] = v; }, `${s.name} ${label}`))),
          calc(() => hm(workOf(w()).rest), 'mo-calc'), calc(() => hm(workOf(w()).gross), 'mo-calc'),
          k === 'ar' ? cell(field('text', () => w()?.note, v => { slot('work', s.id).note = v; }, '특이사항')) : cell(st));
      });
      const last = k === 'ar' ? '특이사항' : '휴무/월차';
      return P.block(def.name, '', P.table(['이름', ...C.times, '휴게', '근무시간', last], rows.length ? rows : [emptyStaff(k)],
        ['12%', ...C.times.map(() => '8.5%'), '8%', '9%', '']));
    };

    const spend = P.block('지출 세부 내역', '', P.table(['업체', '금액', '특이사항'], [
      ...doc.vendors.map(v => h('tr', {}, h('td.mo-name', { text: v.name || '이름 없음' }),
        cell(field('won', () => day().spend[v.id]?.w, x => { slot('spend', v.id).w = x; }, `${v.name} 금액`)),
        cell(field('text', () => day().spend[v.id]?.note, x => { slot('spend', v.id).note = x; }, `${v.name} 특이사항`)))),
      h('tr.mark-b', {}, P.td('합계'), calc(() => won(daySum(doc, day()).spend), 'mo-w'), P.td(''))], ['30%', '30%', '']));
    const cash = P.block('시제현황', '', P.table(['금액', '수량'], [
      ...C.cash.map(u => h('tr', {}, P.td(u.toLocaleString('ko-KR'), 'mo-name'),
        cell(field('num', () => day().cash[u], x => { attach().cash[u] = x; }, `${u}원 수량`)))),
      h('tr.mark-b', {}, P.td('총시제'), calc(() => won(daySum(doc, day()).cash), 'mo-w'))], ['50%', '']));

    // 오른쪽: 매상 요약(자동), 매출 현황, 할인, 리뷰
    const sumRows = C.summary.map(r => h('tr' + (r.strong ? '.mo-strong' : ''), {}, P.td(r.name),
      calc(() => won(daySum(doc, day()).sum[r.id].n), 'mo-n'), P.td('₩', 'mo-cur'), calc(() => won(daySum(doc, day()).sum[r.id].w), 'mo-w')));
    const pays = P.block('매출 현황', '', P.table(['결제', '건수', '금액', '메모'], C.pays.map(r => r.sum
      ? h('tr.mark-b', { title: '아래 줄을 더해 자동으로 채워져요' }, P.td(r.name, 'mo-name'), calc(() => won(daySum(doc, day()).pay[r.id].n), 'mo-n'), calc(() => won(daySum(doc, day()).pay[r.id].w), 'mo-w'), P.td('자동', 'mo-auto'))
      : h('tr', {}, P.td(r.name, 'mo-name' + (r.tone ? '.mo-tone' : '')),
        cell(field('num', () => day().pay[r.id]?.n, x => { slot('pay', r.id).n = x; }, `${r.name} 건수`)),
        cell(field('won', () => day().pay[r.id]?.w, x => { slot('pay', r.id).w = x; }, `${r.name} 금액`)),
        cell(field('text', () => day().pay[r.id]?.memo, x => { slot('pay', r.id).memo = x; }, `${r.name} 메모`)))), ['30%', '14%', '28%', '']));
    const discs = P.block('할인 및 서비스 내역', '', P.table(['내역', '건수', '금액', '메모'], C.discounts.map(r => h('tr', {}, P.td(r.name, 'mo-name'),
      cell(field('num', () => day().disc[r.id]?.n, x => { slot('disc', r.id).n = x; }, `${r.name} 건수`)),
      r.each ? Object.assign(calc(() => won(daySum(doc, day()).disc[r.id].w), 'mo-w.mo-calc'), { title: `건수 × ${r.each.toLocaleString('ko-KR')}원으로 자동 계산` })
        : cell(field('won', () => day().disc[r.id]?.w, x => { slot('disc', r.id).w = x; }, `${r.name} 금액`)),
      cell(field('text', () => day().disc[r.id]?.memo, x => { slot('disc', r.id).memo = x; }, `${r.name} 메모`)))), ['30%', '14%', '28%', '']));
    const rev = P.block('리뷰 확인', '', P.table(C.reviews.map(r => r.name), [
      h('tr', {}, ...C.reviews.map(r => cell(field('num', () => day().rev[r.id], x => { attach().rev[r.id] = x; }, `${r.name} 리뷰 수`)))),
      h('tr', {}, h('td.mo-cell', { colspan: String(C.reviews.length) }, field('text', () => day().revNote, x => { attach().revNote = x; }, '리뷰 특이사항', '리뷰 특이사항 (삭제 후 기재)')))]));
    const note = P.block('하루 특이사항', 'mo-wide', h('div.mo-notewrap', {}, field('text', () => day().note, x => { attach().note = x; }, '하루 특이사항', '근태, 컴플레인, 품절 메뉴 등 하루 일과 기재')));
    note.querySelector('input').maxLength = 400;

    return h('article.s-page.mo-sheet', {},
      head(t(d), '영업일보', field('text', () => day().who, x => { attach().who = x; }, '정산책임자', '이름')),
      h('div.mo-grid', {},
        h('div.mo-col', {}, workBlock('staff'), workBlock('ar'), h('div.mo-pair', {}, spend, cash)),
        h('div.mo-col', {}, P.block('매상 요약', 'mo-key', P.table(null, sumRows, ['30%', '18%', '8%', ''])), pays, discs, rev)),
      note);
  }

  function head(when, title, whoEl) {
    return h('header.mo-shead', {}, h('b.mo-when', {}, shopName ? h('small.mo-shop', { text: shopName }) : null, h('span', { text: when })), h('h2', { text: title }),
      h('label.mo-who', {}, h('small', { text: '정산책임자' }), whoEl));
  }

  // 월 정산: 모든 날을 더한 표 + 명단·월급·시급·업체 고치기
  function monthSheet() {
    const S = () => monthSum(doc);
    const mon = id => (doc.mon[id] ??= {});
    const redraw = () => { save(); drawSheet(); };
    const del = async (s) => {
      if (!await ctx.sure(`'${s.name || '이름 없음'}' 빼기`, '이 달 명단에서 빠져요. 지난 달 기록은 그대로예요.')) return;
      doc.staff = doc.staff.filter(x => x !== s);
      redraw();
    };
    const staffBlock = k => {
      const def = C.kinds.find(x => x.id === k);
      const rows = kindOf(k).map(s => {
        const a = () => S().staff[s.id];
        return h('tr', {},
          cell(field('text', () => s.name, v => { s.name = v; }, '이름', '이름'), 'mo-name'),
          cell(field('won', () => s.pay, v => { s.pay = v ?? 0; }, `${s.name} ${def.pay}`), 'mo-must'),
          calc(() => hm(a().rest), 'mo-calc'), calc(() => hm(a().gross), 'mo-calc'), calc(() => hm(a().net), 'mo-calc'),
          k === 'ar' ? null : calc(() => String(a().leave || '-'), 'mo-calc'),
          cell(field('won', () => mon(s.id).bonus, v => { mon(s.id).bonus = v; }, k === 'ar' ? '수당' : '월차수당')),
          cell(field('won', () => mon(s.id).adv, v => { mon(s.id).adv = v; }, '가불')),
          k === 'ar' ? calc(() => won(a().cost), 'mo-w') : cell(field('text', () => mon(s.id).note, v => { mon(s.id).note = v; }, '특이사항')),
          h('td.mo-x', {}, h('button.s-tool.sm', { icon: 'trash', title: '명단에서 빼기', 'aria-label': `${s.name} 명단에서 빼기`, onclick: () => del(s) })));
      });
      const heads = k === 'ar' ? ['이름', '시급', '휴게', '근무시간', '실 근무시간', '수당', '가불', '인건비', '']
        : ['이름', '월급', '휴게', '근무시간', '실 근무시간', '월차/휴가', '월차수당', '가불', '특이사항', ''];
      const widths = k === 'ar' ? ['14%', '13%', '9%', '10%', '10%', '12%', '12%', '', '36px'] : ['12%', '13%', '8%', '9%', '9%', '7%', '11%', '10%', '', '36px'];
      const b = P.block(def.name, '', P.table(heads, rows.length ? rows : [h('tr', {}, h('td.mo-none', { colspan: '20', text: '아직 아무도 없어요' }))], widths));
      b.append(h('button.mo-add', { icon: 'plus', onclick: () => { doc.staff.push({ id: newId(), name: '', kind: k, pay: 0 }); redraw(); focusLast(b); } },
        h('span', { text: k === 'ar' ? 'A.R 더하기' : '직원 더하기' })));
      return b;
    };
    const focusLast = b => requestAnimationFrame(() => [...sheetEl.querySelectorAll('.mo-block')].find(x => x.querySelector('.s-btitle').textContent === b.querySelector('.s-btitle').textContent)?.querySelector('tbody tr:last-child input')?.focus());

    const spend = P.block('지출 세부 내역', '', P.table(['업체', '금액', ''], [
      ...doc.vendors.map(v => h('tr', {}, cell(field('text', () => v.name, x => { v.name = x; }, '업체 이름', '업체 이름'), 'mo-name'),
        calc(() => won(S().spend[v.id]), 'mo-w'),
        h('td.mo-x', {}, h('button.s-tool.sm', { icon: 'trash', title: '업체 빼기', 'aria-label': `${v.name} 빼기`, onclick: async () => {
          if (S().spend[v.id] && !await ctx.sure(`'${v.name}' 빼기`, '이 달 일보에 적은 이 업체 금액도 합계에서 빠져요.')) return;
          doc.vendors = doc.vendors.filter(x => x !== v); redraw();
        } })))),
      h('tr.mark-b', {}, P.td('합계'), calc(() => won(S().spendAll), 'mo-w'), P.td(''))], ['44%', '', '40px']));
    spend.append(h('button.mo-add', { icon: 'plus', onclick: () => { doc.vendors.push({ id: newId(), name: '' }); redraw(); focusLast(spend); } }, h('span', { text: '업체 더하기' })));
    const cash = P.block('시제현황', '', P.table(['금액', '수량'], [...C.cash.map(u => h('tr', {}, P.td(u.toLocaleString('ko-KR'), 'mo-name'), P.td(''))),
      h('tr.mark-b', {}, P.td('총시제'), P.td(''))], ['50%', '']));
    const labor = P.block('인건비', 'mo-key', P.table(null, [
      h('tr', {}, P.td('A.R 인건비'), calc(() => won(S().labor.ar), 'mo-w')),
      h('tr.mo-strong', {}, P.td('인건비 총계'), calc(() => won(S().labor.all), 'mo-w')),
      h('tr.mark-b', { title: '순 매상 − 지출 − 인건비' }, P.td('남은 돈'), calc(() => won(S().left), 'mo-w'))], ['50%', '']));

    const sumRows = C.summary.map(r => h('tr' + (r.strong ? '.mo-strong' : ''), {}, P.td(r.name),
      calc(() => won(S().sum[r.id].n), 'mo-n'), P.td('₩', 'mo-cur'), calc(() => won(S().sum[r.id].w), 'mo-w')));
    const pays = P.block('매출 현황', '', P.table(null, C.pays.map(r => h('tr' + (r.sum ? '.mark-b' : ''), {}, P.td(r.name, r.tone ? 'mo-tone' : ''),
      calc(() => won(S().pay[r.id].n), 'mo-n'), calc(() => won(S().pay[r.id].w), 'mo-w'))), ['36%', '18%', '']));
    const discs = P.block('할인 및 서비스 내역', '', P.table(null, C.discounts.map(r => h('tr', {}, P.td(r.name),
      calc(() => won(S().disc[r.id].n), 'mo-n'), calc(() => won(S().disc[r.id].w), 'mo-w'))), ['36%', '18%', '']));
    const rev = P.block('리뷰 확인', '', P.table(C.reviews.map(r => r.name), [h('tr', {}, ...C.reviews.map(r => calc(() => won(S().rev[r.id]), 'mo-n')))]));

    return h('article.s-page.mo-sheet', {},
      head(`${doc.m}월 정산`, '영업 일보', field('text', () => doc.who, x => { doc.who = x; }, '정산책임자', '이름')),
      h('p.mo-must-note', { text: 'A.R 시급과 직원 월급을 꼭 넣어 주세요. 인건비가 여기서 계산돼요.' }),
      h('div.mo-grid', {},
        h('div.mo-col', {}, staffBlock('staff'), staffBlock('ar'), h('div.mo-pair', {}, spend, h('div.mo-col', {}, cash, labor))),
        h('div.mo-col', {}, P.block('매상 요약', 'mo-key', P.table(null, sumRows, ['30%', '18%', '8%', ''])), pays, discs, rev)));
  }

  // ── 키보드: Enter·↑↓ = 위아래 칸, ←→ = 옆 칸 (글자 중간에 커서가 있으면 글자 안에서 움직임) ──
  // 빈 칸·쓸 수 없는 칸(계산 칸)은 건너뜀. 칸에 들어가면 글자 전체가 골라져서 바로 덮어 쓸 수 있음
  const ARROWS = ['Enter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
  const editable = td => td?.querySelector('input.mo-in, select.mo-in');
  canvas.addEventListener('keydown', e => {
    const inp = e.target.closest?.('.mo-in');
    if (!inp || !ARROWS.includes(e.key) || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const td = inp.closest('td'), tr = td?.parentElement;
    if (!tr || tr.parentElement.tagName !== 'TBODY') return;
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (side && inp.tagName === 'INPUT') {
      const a = inp.selectionStart, b = inp.selectionEnd, n = inp.value.length;
      const all = a === 0 && b === n;                              // 막 들어와서 전체가 골라진 상태
      if (!all && !(a === b && (side < 0 ? a === 0 : a === n))) return;
    }
    let next = null;
    if (side) {
      let c = td;
      while ((c = side < 0 ? c.previousElementSibling : c.nextElementSibling)) if ((next = editable(c))) break;
    } else {
      let row = tr;
      while ((row = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling)) if ((next = editable(row.children[td.cellIndex]))) break;
    }
    e.preventDefault();      // 끝 칸이면 그대로 (선택 칸이 값이 바뀌지 않게)
    if (!next) return;
    if (inp.classList.contains('mo-time')) inp.dispatchEvent(new Event('change'));
    next.focus();
  });

  // ── 인쇄 ── 화면과 같은 표를 A4 가로에. 칸은 글자로 바꿔서
  function printOut(list) {
    printMenu.hidden = true;
    flush();
    if (!list.length) { ctx.toast('아직 쓴 일보가 없어요'); return; }
    const keep = at;
    const pages = list.map(p => {
      at = p;
      calcs = [];
      const s = p === 'sum' ? monthSheet() : daySheet(p);
      s.querySelectorAll('input, select').forEach(i => {
        const v = i.tagName === 'SELECT' ? (i.value || i.options[0].textContent.replace(/[()]/g, '')) : i.value;
        i.replaceWith(h('span.mo-out', { text: v }));
      });
      s.querySelectorAll('.mo-add, .mo-x, .mo-must-note').forEach(x => x.remove());
      return s.outerHTML;
    });
    at = keep;
    drawSheet();
    const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${l.href}">`).join('');
    const root = document.documentElement;
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    f.srcdoc = `<!DOCTYPE html><html lang="ko" data-theme="light" data-accent="${root.dataset.accent || ''}"><head><meta charset="utf-8"><title>${doc.y}년 ${doc.m}월 정산</title>
      ${css}<link rel="stylesheet" href="${ctx.fontsCss}"><style>@page{size:A4 landscape;margin:7mm}
      html,body{height:auto;overflow:visible;background:#fff}body{display:block;font-size:12px}
      .space-shop{position:static;overflow:visible;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .mo-print{width:1080px}.mo-sheet{box-shadow:none;border-radius:0;padding:0;min-width:0;break-after:page}.mo-sheet:last-child{break-after:auto}</style></head>
      <body><div class="space-shop"><div class="mo-print">${pages.join('')}</div></div></body></html>`;
    f.onload = async () => {
      const d = f.contentDocument;
      await d.fonts.ready;
      // 한 장(A4 가로 ≈ 1080 × 740)에 들어가게 줄임
      d.querySelectorAll('.mo-sheet').forEach(s => { const k = Math.min(1, 730 / s.scrollHeight); if (k < 1) s.style.zoom = k; });
      f.contentWindow.onafterprint = () => setTimeout(() => f.remove(), 500);
      f.contentWindow.print();
    };
    document.body.append(f);
  }

  function onKey(e) {
    if (e.key === 'Escape') printMenu.hidden = true;
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); flush(); }
    else if (k === 'p') { e.preventDefault(); printOut([at]); }
  }
  const outside = e => { if (!printMenu.hidden && !e.target.closest?.('.s-printwrap')) printMenu.hidden = true; };
  document.addEventListener('keydown', onKey);
  document.addEventListener('mousedown', outside);

  drawPages();
  drawSheet();
  return {
    el,
    close() {
      flush();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', outside);
    },
  };
}
