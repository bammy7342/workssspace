// 홈 달력에 내주는 것: 이달에 쓴 일기, 글을 쓴 날, 다 읽은 책·읽기 시작한 책. 날짜는 data.js에 있는 그대로 읽기만 함
import { createData, nameOf, num } from './data.js';
import { config } from './config.js';
import { toText } from './text.js';

export async function days(ctx, month) {
  const data = createData(ctx), out = [], all = await data.list(), d = config.diary;
  for (const day of await data.diaryDays()) {
    if (!day.startsWith(month)) continue;
    const e = await data.diary(day);
    if (e) out.push({ day, kind: d.title, title: toText(e.html).replace(/\s+/g, ' ').trim().slice(0, 40), note: `${num(e.chars)}자`, path: 'diary/' + day });
  }
  for (const [day, by] of Object.entries(await data.dayLog())) {
    if (!day.startsWith(month)) continue;
    for (const [id, n] of Object.entries(typeof by === 'number' ? { '': by } : by)) {
      if (n <= 0) continue;
      const p = all.find(x => x.id === id);
      out.push({ day, kind: '글', title: p ? nameOf(p) : '글을 썼어요', note: `${num(n)}자`, path: p?.id });
    }
  }
  for (const b of await data.books()) {
    if (b.state === 'done' && b.at?.startsWith(month)) out.push({ day: b.at, kind: '다 읽은 책', title: b.title, path: 'books' });
    if (b.state === 'now' && b.start?.startsWith(month)) out.push({ day: b.start, kind: '읽기 시작한 책', title: b.title, path: 'books' });
  }
  return out;
}
