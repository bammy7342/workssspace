// 발주 자료. 저장 자리 (ctx.store, 서버에도 같이 올라감). 가게(정산의 가게 목록)마다 따로
//   order:items[:<가게 id>]  품목표 { vendors: [{ id, name, items: [{ id, name, unit, price(단가), par(적정량) }] }] }
//   orders[:<가게 id>]       발주서 목록 [{ id, date, vendor(업체 이름), status, count, total, at }]
//   order:<발주서 id>        발주서 하나
//     { id, sid(가게 id), date('YYYY-MM-DD' 발주한 날), vendorId, vendor(업체 이름), status: draft|sent|got, memo,
//       lines: [{ itemId, name, unit, price, par, left(남은 양), qty(주문 수량), got(받은 수량, 없으면 주문 수량) }],
//       booked: { month: 'YYYY-MM', day, w } 받음으로 정산 일보 지출에 더한 것 (되돌릴 때 빼려고) }
// 첫 가게(id '')는 뒤에 :<가게 id>가 붙지 않음 (정산과 같은 방식)
import { config } from './config.js';
import { newId } from './data.js';
import { pad, newDay } from './money-data.js';

const O = config.order;
const num = v => (Number.isFinite(+v) && v !== '' && v != null ? +v : 0);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// 줄 계산
export const qtyOf = l => num(l.qty);
export const gotOf = l => (l.got == null || l.got === '' ? num(l.qty) : num(l.got));
export const suggest = l => Math.max(0, num(l.par) - num(l.left));           // 추천 수량 = 적정량 − 남은 양
export function totals(o) {
  const done = o.status !== 'draft';      // 보낸 뒤에는 받은 수량(안 고치면 주문 수량)으로
  let count = 0, total = 0;
  for (const l of o.lines) {
    const q = done ? gotOf(l) : qtyOf(l);
    if (q > 0) { count++; total += q * num(l.price); }
  }
  return { count, total };
}

// 카톡으로 보낼 글
export function kakao(o, shopName) {
  const [, m, d] = o.date.split('-').map(Number);
  const head = O.kakaoHead.replace('{가게}', shopName).replace('{월}', m).replace('{일}', d).replace('{업체}', o.vendor);
  const lines = o.lines.filter(l => qtyOf(l) > 0).map(l => `${l.name} ${qtyOf(l)}${l.unit || ''}`);
  return [head, ...lines, ...(o.memo ? ['', o.memo] : []), O.kakaoTail].join('\n');
}

export function fixOrder(o) {
  o.date ??= today();
  o.status = O.states.some(s => s.id === o.status) ? o.status : 'draft';
  o.memo ??= '';
  o.lines = Array.isArray(o.lines) ? o.lines : [];
  return o;
}

export function createOrders(store) {
  return {
    of(sid = '') {
      const tail = sid ? ':' + sid : '';
      const list = () => store.get('orders' + tail, []);
      const saveList = l => store.set('orders' + tail, l);
      const entry = o => { const t = totals(o); return { id: o.id, date: o.date, vendor: o.vendor, status: o.status, count: t.count, total: t.total, at: o.at }; };
      return {
        sid,
        async items() {
          const it = await store.get('order:items' + tail, null);
          return it && Array.isArray(it.vendors) ? it : null;
        },
        saveItems: it => store.set('order:items' + tail, it),
        // 품목표가 없으면 정산 업체 이름으로 시작 (품목은 빈 채로)
        async startItems(names) {
          const it = { vendors: names.filter(n => n && !O.skipVendors.includes(n)).map(name => ({ id: newId(), name, items: [] })) };
          await store.set('order:items' + tail, it);
          return it;
        },
        list: async () => (await list()).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at),
        async get(id) {
          const o = await store.get('order:' + id, null);
          return o ? fixOrder(o) : null;
        },
        // 새 발주서: 그 업체의 품목을 줄로. 주문 수량은 비워 둠 (직접 적거나 '추천' 버튼)
        async create(vendor, date = today()) {
          const o = fixOrder({ id: newId(), sid, date, vendorId: vendor.id, vendor: vendor.name, status: 'draft',
            lines: vendor.items.map(i => ({ itemId: i.id, name: i.name, unit: i.unit, price: num(i.price), par: num(i.par), left: null, qty: null, got: null })) });
          await this.save(o);
          return o;
        },
        async save(o) {
          o.at = Date.now();
          await store.set('order:' + o.id, o);
          const l = await list();
          const i = l.findIndex(e => e.id === o.id);
          if (i < 0) l.push(entry(o)); else l[i] = entry(o);
          await saveList(l);
        },
        async remove(id) {
          await store.del('order:' + id);
          await saveList((await list()).filter(e => e.id !== id));
        },
      };
    },
  };
}

// ── 정산과 연결 ── 받음: 받은 날 일보의 지출 세부 내역에서 같은 이름 업체에 금액을 더함 (그달 정산·업체가 없으면 만듦)
export async function book(moneyOfShop, o, date = today()) {
  const [y, m, d] = date.split('-').map(Number);
  const id = `${y}-${pad(m)}`;
  const doc = (await moneyOfShop.get(id)) || await moneyOfShop.create(y, m);
  let v = doc.vendors.find(x => x.name.trim() === o.vendor.trim());
  if (!v) { v = { id: newId(), name: o.vendor }; doc.vendors.push(v); }
  const day = doc.days[d] ??= newDay();
  const w = totals(o).total;
  const s = day.spend[v.id] ??= {};
  s.w = num(s.w) + w;
  if (!String(s.note || '').includes(O.note)) s.note = s.note ? `${s.note}, ${O.note}` : O.note;
  await moneyOfShop.save(doc);
  o.booked = { month: id, day: d, vendorId: v.id, w };
}
// 받음을 취소하면 더했던 금액을 뺌
export async function unbook(moneyOfShop, o) {
  const b = o.booked;
  if (!b) return;
  const doc = await moneyOfShop.get(b.month);
  const s = doc?.days[b.day]?.spend?.[b.vendorId];
  if (s) {
    s.w = Math.max(0, num(s.w) - b.w) || null;
    if (!s.w && s.note) s.note = s.note.split(", ").filter(x => x !== O.note).join(", ");
    await moneyOfShop.save(doc);
  }
  delete o.booked;
}

// '예시 보기'로 여는 발주서. 지어낸 내용, 저장하지 않음
// 남은 양만 채워 두어서 '추천' 버튼을 눌러 볼 수 있게 (주문 수량은 비워 둠)
export function sampleOrder() {
  const line = (name, unit, price, par, left) => ({ itemId: name, name, unit, price, par, left, qty: null, got: null });
  return fixOrder({ id: 'sample', sid: '', sample: true, date: today(), vendor: '식자재 (예시)', status: 'draft', memo: '오전에 와 주세요',
    lines: [line('치즈', '봉', 10000, 10, 3), line('토마토 소스', '통', 5000, 4, 1), line('밀가루', '포대', 20000, 2, 2), line('올리브', '캔', 3000, 6, 0)] });
}
