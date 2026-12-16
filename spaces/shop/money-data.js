// 정산 자료와 계산. 저장 자리 (ctx.store, 서버에도 같이 올라감)
//   settles            정산 목록 [{ id: 'YYYY-MM', at }]
//   settle:<YYYY-MM>   한 달 { id, y, m, who, staff, vendors, mon, days, at }
//     staff   = [{ id, name, kind: 'staff'|'ar', pay(월급 또는 시급) }]   달마다 따로(지난달 것을 이어받음)
//     vendors = [{ id, name }]                                           지출 업체, 달마다 따로
//     mon     = { [직원 id]: { bonus(월차수당·수당), adv(가불), note } }  월 정산에서 직접 쓰는 칸
//     days    = { [날짜 숫자]: 일보 }
//   일보 = { who, work: { [직원 id]: { t: [출근, 퇴근, 외출, 복귀, 외출, 복귀] ('HH:MM'), st(근무·휴무…), note } },
//            pay: { [매출 줄 id]: { n(건수), w(금액), memo } }, disc: { [할인 id]: { n, w, memo } },
//            spend: { [업체 id]: { w, note } }, cash: { [권종]: 수량 }, rev: { [리뷰 id]: 수 }, revNote, note }
// 숫자는 숫자로(비면 없음). 계산한 값은 저장하지 않고 그때그때 계산
import { config } from './config.js';
import { newId } from './data.js';

const C = config.money;
export const pad = n => String(n).padStart(2, '0');
export const monthId = (y, m) => `${y}-${pad(m)}`;
export const daysIn = (y, m) => new Date(y, m, 0).getDate();
export const weekday = (y, m, d) => C.week[new Date(y, m - 1, d).getDay()];
const num = v => (Number.isFinite(+v) && v !== '' && v != null ? +v : 0);
// 할인 금액. each가 있는 줄(쿠폰&리뷰)은 건수 × each로 자동
const discW = (r, o) => (r.each ? num(o?.n) * r.each : num(o?.w));

// ── 시간 ── 'HH:MM' ↔ 분
export const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
export const fromMin = n => `${Math.floor(n / 60)}:${pad(n % 60)}`;
// 친 글자를 'HH:MM'으로 (0930, 930, 9:30, 9 → 09:30·09:00). 못 읽으면 ''
export function readTime(s) {
  s = String(s || '').trim().replace(/[.;]/, ':');
  if (!s) return '';
  let h, m;
  if (s.includes(':')) [h, m] = s.split(':').map(x => +x || 0);
  else if (/^\d{1,2}$/.test(s)) { h = +s; m = 0; }
  else if (/^\d{3,4}$/.test(s)) { h = +s.slice(0, -2); m = +s.slice(-2); }
  else return '';
  if (!(h >= 0 && h <= 29 && m >= 0 && m < 60)) return '';
  return `${pad(h % 24)}:${pad(m)}`;
}
// a부터 b까지 몇 분 (자정을 넘기면 다음 날로)
const span = (a, b) => { const x = toMin(a), y = toMin(b); return x == null || y == null ? 0 : (y - x + 1440) % 1440; };
// 하루 근무: gross 근무시간(출근~퇴근), rest 휴게(외출~복귀), net 실근무
export function workOf(w) {
  const t = w?.t || [];
  const gross = span(t[0], t[1]), rest = span(t[2], t[3]) + span(t[4], t[5]);
  return { gross, rest, net: Math.max(0, gross - rest) };
}
export const stateOf = w => w?.st || (w?.t?.[0] ? C.states[0] : C.states[1]);

// ── 만들기·바로잡기 ──
export const newDay = () => ({ who: '', work: {}, pay: {}, disc: {}, spend: {}, cash: {}, rev: {}, revNote: '', note: '' });
export function fixMonth(doc) {
  const [y, m] = doc.id.split('-').map(Number);
  doc.y = y; doc.m = m;
  doc.who ??= '';
  doc.staff = Array.isArray(doc.staff) ? doc.staff : [];
  for (const s of doc.staff) { s.id ??= newId(); s.name ??= ''; s.kind = s.kind === 'ar' ? 'ar' : 'staff'; s.pay = num(s.pay); }
  doc.vendors = Array.isArray(doc.vendors) ? doc.vendors : C.vendors.map(name => ({ id: newId(), name }));
  for (const v of doc.vendors) { v.id ??= newId(); v.name ??= ''; }
  doc.mon = doc.mon && typeof doc.mon === 'object' ? doc.mon : {};
  doc.days = doc.days && typeof doc.days === 'object' ? doc.days : {};
  for (const [d, day] of Object.entries(doc.days)) {
    if (!(+d >= 1 && +d <= daysIn(y, m)) || !day || typeof day !== 'object') { delete doc.days[d]; continue; }
    const fresh = newDay();
    for (const k in fresh) day[k] ??= fresh[k];
  }
  return doc;
}
// 그날에 쓴 것이 있는지 (왼쪽 목록의 점)
export function written(day) {
  if (!day) return false;
  const any = o => Object.values(o || {}).some(v => v && typeof v === 'object' ? Object.values(v).some(x => (Array.isArray(x) ? x.some(Boolean) : x !== '' && x != null)) : v !== '' && v != null && v !== 0);
  return !!(day.who || day.note || day.revNote || any(day.pay) || any(day.disc) || any(day.spend) || any(day.cash) || any(day.rev) || any(day.work));
}

// ── 계산 ──
// 하루(또는 여러 날을 더한 것)의 매출 표 → 매상 요약
function summarize(pay, disc) {
  const p = {};
  for (const r of C.pays) {
    if (r.sum) {
      p[r.id] = { n: 0, w: 0 };
      for (const id of r.sum) { p[r.id].n += num(pay[id]?.n); p[r.id].w += num(pay[id]?.w); }
    } else p[r.id] = { n: num(pay[r.id]?.n), w: num(pay[r.id]?.w) };
  }
  const s = { card: { n: 0, w: 0 }, deli: { n: 0, w: 0 }, cash: { n: 0, w: 0 }, disc: { n: 0, w: 0 } };
  for (const r of C.pays) if (r.to) { s[r.to].n += p[r.id].n; s[r.to].w += p[r.id].w; }
  for (const r of C.discounts) { s.disc.n += num(disc[r.id]?.n); s.disc.w += discW(r, disc[r.id]); }
  s.net = { n: s.card.n + s.deli.n + s.cash.n, w: s.card.w + s.deli.w + s.cash.w };
  s.total = { n: s.net.n + s.disc.n, w: s.net.w + s.disc.w };
  return { pay: p, sum: s };
}
export function daySum(doc, day = newDay()) {
  const { pay, sum } = summarize(day.pay, day.disc);
  const disc = Object.fromEntries(C.discounts.map(r => [r.id, { n: num(day.disc[r.id]?.n), w: discW(r, day.disc[r.id]) }]));
  const spend = doc.vendors.reduce((t, v) => t + num(day.spend[v.id]?.w), 0);
  const cash = C.cash.reduce((t, u) => t + u * num(day.cash[u]), 0);
  return { pay, disc, sum, spend, cash };
}

// 한 달: 모든 날을 더함 + 직원별 근무·인건비
export function monthSum(doc) {
  const pay = {}, disc = {}, spend = {}, rev = {};
  for (const r of C.pays) pay[r.id] = { n: 0, w: 0 };
  for (const r of C.discounts) disc[r.id] = { n: 0, w: 0 };
  for (const v of doc.vendors) spend[v.id] = 0;
  for (const r of C.reviews) rev[r.id] = 0;
  const staff = Object.fromEntries(doc.staff.map(s => [s.id, { gross: 0, rest: 0, net: 0, leave: 0, days: 0 }]));
  for (const day of Object.values(doc.days)) {
    for (const r of C.pays) if (!r.sum) { pay[r.id].n += num(day.pay[r.id]?.n); pay[r.id].w += num(day.pay[r.id]?.w); }
    for (const r of C.discounts) { disc[r.id].n += num(day.disc[r.id]?.n); disc[r.id].w += discW(r, day.disc[r.id]); }
    for (const v of doc.vendors) spend[v.id] += num(day.spend[v.id]?.w);
    for (const r of C.reviews) rev[r.id] += num(day.rev[r.id]);
    for (const s of doc.staff) {
      const w = day.work[s.id];
      if (!w) continue;
      const k = workOf(w), a = staff[s.id];
      a.gross += k.gross; a.rest += k.rest; a.net += k.net;
      if (w.t?.[0]) a.days++;
      if (C.leave.includes(w.st)) a.leave++;
    }
  }
  const out = summarize(pay, disc);
  // 인건비: 직원 = 월급 + 월차수당, A.R = 시급 × 실근무 + 수당
  let ar = 0, all = 0;
  for (const s of doc.staff) {
    const mo = doc.mon[s.id] || {}, a = staff[s.id];
    a.cost = s.kind === 'ar' ? Math.round(s.pay * a.net / 60) + num(mo.bonus) : s.pay + num(mo.bonus);
    if (s.kind === 'ar') ar += a.cost;
    all += a.cost;
  }
  const spendAll = Object.values(spend).reduce((t, v) => t + v, 0);
  return { ...out, disc, spend, spendAll, rev, staff, labor: { ar, all }, left: out.sum.net.w - spendAll - all };
}

// 여러 달을 합침 (연도 화면). 업체는 이름이 같으면 한 줄로
export function combine(docs) {
  const t = { pay: {}, disc: {}, sum: {}, spend: {}, spendAll: 0, labor: { ar: 0, all: 0 }, left: 0 };
  const add = (to, k, v) => { to[k] ??= { n: 0, w: 0 }; to[k].n += v.n; to[k].w += v.w; };
  for (const doc of docs) {
    const s = monthSum(doc);
    for (const k in s.pay) add(t.pay, k, s.pay[k]);
    for (const k in s.disc) add(t.disc, k, s.disc[k]);
    for (const k in s.sum) add(t.sum, k, s.sum[k]);
    for (const v of doc.vendors) { const n = v.name.trim() || '이름 없음'; t.spend[n] = (t.spend[n] || 0) + s.spend[v.id]; }
    t.spendAll += s.spendAll; t.labor.ar += s.labor.ar; t.labor.all += s.labor.all; t.left += s.left;
  }
  return t;
}

// ── 저장 ──
// 가게가 여러 개일 수 있음. 가게 목록은 stores = [{ id, name }]
// 첫 가게(id '')는 예전 자리 그대로(settles, settle:<YYYY-MM>) → 예전 자료를 옮길 필요 없음
// 다른 가게는 settles:<가게 id>, settle:<가게 id>:<YYYY-MM>
export function createMoney(store) {
  const stores = async () => {
    const l = await store.get('stores', null);
    return Array.isArray(l) && l.length ? l : [{ id: '', name: C.store }];
  };
  // 가게 하나의 정산들
  function of(sid = '') {
    const pre = sid ? sid + ':' : '';
    const list = () => store.get('settles' + (sid ? ':' + sid : ''), []);
    return {
      sid,
      list: async () => (await list()).sort((a, b) => a.id.localeCompare(b.id)),
      async get(id) {
        const doc = await store.get('settle:' + pre + id, null);
        return doc ? fixMonth(doc) : null;
      },
      // 새 달: 같은 가게의 바로 앞 달에서 직원 명단·업체·정산책임자를 이어받음 (근무 기록은 빈 채로)
      async create(y, m) {
        const id = monthId(y, m);
        const before = (await list()).map(e => e.id).filter(x => x < id).sort().pop();
        const prev = before ? await this.get(before) : null;
        const doc = fixMonth({
          id, who: prev?.who || '',
          staff: prev ? prev.staff.map(s => ({ ...s })) : [],
          vendors: prev ? prev.vendors.map(v => ({ ...v })) : undefined,
          mon: {}, days: {},
        });
        await this.save(doc);
        return doc;
      },
      async save(doc) {
        doc.at = Date.now();
        await store.set('settle:' + pre + doc.id, doc);
        const l = await list();
        const i = l.findIndex(e => e.id === doc.id);
        if (i < 0) l.push({ id: doc.id, at: doc.at }); else l[i] = { id: doc.id, at: doc.at };
        await store.set('settles' + (sid ? ':' + sid : ''), l);
      },
      async remove(id) {
        await store.del('settle:' + pre + id);
        await store.set('settles' + (sid ? ':' + sid : ''), (await list()).filter(e => e.id !== id));
      },
    };
  }
  return {
    stores,
    of,
    async addStore(name) {
      const l = await stores();
      const s = { id: newId(), name };
      await store.set('stores', [...l, s]);
      return s;
    },
    async renameStore(id, name) {
      await store.set('stores', (await stores()).map(s => (s.id === id ? { ...s, name } : s)));
    },
    // 가게 지우기: 그 가게의 모든 달도 지움. 되돌리기용으로 지운 것을 돌려줌
    async removeStore(id) {
      const l = await stores(), at = l.findIndex(s => s.id === id);
      const m = of(id), docs = [];
      for (const e of await m.list()) { docs.push(await m.get(e.id)); await m.remove(e.id); }
      await store.set('stores', l.filter(s => s.id !== id));
      return { shop: l[at], at, docs };
    },
    async restoreStore({ shop, at, docs }) {
      const l = await stores();
      l.splice(Math.min(at, l.length), 0, shop);
      await store.set('stores', l);
      for (const d of docs) await of(shop.id).save(d);
    },
  };
}
