// 홈에 내주는 것: 최근 작품, 쓰던 글, 새로 만들기, 숫자. 홈은 이 공간 안을 모름
import { config } from './config.js';
import { createData, nameOf, num } from './data.js';

export async function home(ctx) {
  const data = createData(ctx.store), lib = await ctx.borrow('world');
  if (lib) { await data.moveWorlds(lib); await data.gather(lib); }
  const all = await data.list(), files = lib ? await lib.list() : [], fileOf = p => files.find(f => p.worlds?.includes(f.id));
  const at = p => Math.max(p.at, ...files.filter(f => p.worlds?.includes(f.id)).map(f => f.at));
  const title = p => p.type === 'world' ? fileOf(p)?.title ?? nameOf(p) : nameOf(p);
  const note = p => [config.types[p.type].name, p.type === 'world' ? `생각 ${fileOf(p)?.count ?? 0}개` : p.peek || '아직 내용이 없어요'].join(' · ');
  const draft = all.find(p => p.type !== 'world');
  return {
    recent: all.map(p => ({ title: title(p), note: note(p), at: at(p), path: p.id })),
    draft: draft && { title: nameOf(draft), text: draft.peek.slice(-60) || '아직 내용이 없어요. 첫 문장을 적어 보세요.', path: draft.id },
    quick: [{ name: '새 글', note: '긴 글, 짧은 글, 정리', icon: 'memo', path: 'new' }, ...(lib ? [{ name: '새 세계', note: '행성, 지구, 뇌', icon: 'globe', path: 'new-world' }] : [])],
    numbers: [{ name: '작품', value: num(all.length) }, { name: '지금까지 쓴 글자', value: num(all.reduce((n, p) => n + p.chars, 0)) },
      { name: '세계 속 생각', value: num(files.reduce((n, f) => n + f.count, 0)) }, { name: '글을 쓴 날', value: num(Object.values(await data.days()).filter(Boolean).length) }],
  };
}
