// 날짜 모음: 홈 달력이 "이달에 무슨 일이 있었나요?"라고 각 작업공간에 묻는 통로
// 날짜를 따로 한 벌 더 저장하지 않고, 물어볼 때마다 각자 자기 자료에서 찾아 줌 (정보는 한곳에)
// 작업공간: registry의 days 파일이 days(ctx, month) → [{ day, kind, title, note, path }]
//   day = 'YYYY-MM-DD' 또는 월까지만 'YYYY-MM', kind = '일기'·'글' 같은 종류 이름, path = 눌렀을 때 갈 곳 (#/s/<id>/<path>)
// core 것: 할 일을 끝낸 날
import { spaces } from './registry.js';
import { createCtx } from './ctx.js';
import { createStore } from './store.js';

const pad = n => String(n).padStart(2, '0');
// 날짜 → 'YYYY-MM-DD' (이 컴퓨터의 시간 기준)
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// month = 'YYYY-MM'. 하나가 실패해도 나머지는 보이게
export async function daysIn(month) {
  const out = [];
  for (const s of spaces.filter(s => s.days)) {
    const ctx = createCtx(s, '');
    try {
      const got = await (await s.days()).days(ctx, month);
      out.push(...got.map(x => ({ ...x, href: `#/s/${s.id}${x.path ? '/' + x.path : ''}` })));
    } catch (e) { console.warn(`${s.title}의 날짜를 못 읽음`, e); }
    ctx._dispose();
  }
  const store = createStore('_core');
  for (const c of (await store.get('info', [])).filter(c => c.type === 'todo'))
    for (const t of (await store.get('card:' + c.id, null)) ?? []) if (t.done && t.doneOn?.startsWith(month)) out.push({ day: t.doneOn, kind: '할 일', title: t.text });
  return out;
}
