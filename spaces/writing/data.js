// 저장. ctx의 store(내 자료), local(이 컴퓨터에만), photos(사진)만 씀
// list      = [{ id, type, title, folder, tags, font, at, made, chars, peek }]   글 목록
//             type 'world' = 글 없이 세계만 있는 작품. worlds = 이 작품의 세계 파일 id들. 세계 내용은 여기 없고 세계 저장 자리에만 있음 (ctx.borrow)
// doc:<id>  = [{ id, title, html, notes }]             글 내용. 긴 글은 챕터마다 하나, 나머지는 하나뿐. notes = 첨삭 [{ id, text, fix }]
// old:<id>  = [{ at, chars, title, type, parts }]      지난 버전 (최근 것이 앞)
// world:<id> = 예전 긴 글의 세계. moveWorlds가 세계 파일로 옮긴 뒤 사본으로만 남음 (moved = 옮긴 파일)
// photos의 <id> = 직접 고른 표지 사진 (작품과 책). 목록의 cover = { photo: true } 또는 { tone: 색 번호 }, 없으면 저절로 정해짐
// study     = [{ id, title, text, link, at }]          공부 노트
// books     = [{ id, title, by, publisher, isbn, cover, small, photo, state, at, start, stars, note, lines, vol, total, run, made, edited }]   읽은 책. start = 읽기 시작한 날(읽는 중), run = 시리즈 상태(ing 연재 중·end 완결·rest 휴재). vol = 시리즈를 몇 권까지 읽었는지. cover·small = 표지 주소, photo면 사진이 먼저, at = '2026-12-10' 또는 월까지만 '2024-03', edited = 마지막으로 고친 때
// folders   = [이름]    goal = 하루 목표
// days      = { '2026-12-10': { <글 id>: 그날 늘어난 글자 수 } }   글을 쓴 날. 홈 달력의 '그날 쓴 글'도 여기서 ('' = 2026-12-13 전이라 어느 글인지 모름)
// diary:<날짜> = { html, chars, at }   일기. 날짜('2026-12-13') 하나에 하나
// 날짜는 모두 'YYYY-MM-DD' (월까지만 알면 'YYYY-MM'). at·made·edited 같은 '고친 시각'은 숫자(ms)
// local의 ui:<id> = 열어 둔 탭과 칸 너비, ui:cat = 고른 카테고리, bookKey = 카카오 책 검색 키 (이 컴퓨터에만)
import { config } from './config.js';
import { toText, count, esc } from './text.js';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
export const newPart = (title = '', html = '') => ({ id: uid(), title, html });

const sum = v => typeof v === 'number' ? v : Object.values(v ?? {}).reduce((a, b) => a + b, 0);
const blankPiece = more => ({ id: uid(), title: '', folder: null, tags: [], font: config.font, at: Date.now(), made: Date.now(), chars: 0, peek: '', ...more });

export function createData({ store, local, photos }) {
  let line = Promise.resolve();      // 목록을 고치는 일은 차례로 (서로 덮어쓰지 않게)
  const inLine = fn => (line = line.then(fn, fn));
  const list = async () => (await store.get('list', [])).sort((a, b) => b.at - a.at);
  const change = fn => inLine(async () => store.set('list', fn(await store.get('list', []))));
  const patch = (id, props) => change(all => all.map(p => p.id === id ? { ...p, ...props } : p));
  const doc = async id => { const d = await store.get('doc:' + id, null); return d?.length ? d : [newPart()]; };
  const olds = id => store.get('old:' + id, []);
  const folders = () => store.get('folders', []);
  const studies = async () => (await store.get('study', [])).sort((a, b) => b.at - a.at);

  return {
    list, patch, doc, olds, folders, studies,
    // 빈 노트는 남기지 않음
    saveStudy: (n, at = Date.now()) => inLine(async () => {
      n.at = at;
      const rest = (await store.get('study', [])).filter(x => x.id !== n.id);
      await store.set('study', [n.title, n.text, n.link].some(t => t.trim()) ? [...rest, { ...n }] : rest);
    }),
    dropStudy: id => inLine(async () => store.set('study', (await store.get('study', [])).filter(x => x.id !== id))),
    photo: id => photos.get(id, null),
    books: () => store.get('books', []),
    saveBook: b => inLine(async () => {
      b.edited = Date.now();
      const list = await store.get('books', []), kept = { ...b };
      await store.set('books', list.some(x => x.id === b.id) ? list.map(x => x.id === b.id ? kept : x) : [...list, kept]);
    }),
    async setBookPhoto(b, src) { await photos.set(b.id, src); b.photo = true; await this.saveBook(b); },
    // 되돌리는 함수를 돌려줌
    async dropBook(id) {
      const photo = await photos.get(id, null);
      let kept = null;
      await inLine(async () => { const list = await store.get('books', []); kept = list.find(x => x.id === id); await store.set('books', list.filter(x => x.id !== id)); });
      await photos.del(id);
      return async () => { if (photo) await photos.set(id, photo); if (kept) await this.saveBook(kept); };
    },
    bookKey: () => local.get('bookKey', ''),
    setBookKey: k => k ? local.set('bookKey', k) : local.del('bookKey'),
    // cover = { tone } / { photo: true }와 사진 / null(저절로)
    async setCover(id, cover, photo) {
      if (photo) await photos.set(id, photo); else await photos.del(id);
      await patch(id, { cover });
    },
    // 모든 세계는 어느 작품엔가 들어 있음: 어느 작품에도 없는 세계는 '세계만' 작품으로 책장에 올림
    async gather(lib) {
      const files = await lib.list(), gone = [];
      await change(all => {
        const used = new Set(all.flatMap(p => p.worlds ?? [])), alive = new Set(files.map(f => f.id));
        const lone = files.filter(f => !used.has(f.id)).map(f => blankPiece({ id: all.some(p => p.id === 'w-' + f.id) ? uid() : 'w-' + f.id, type: 'world', title: f.name, worlds: [f.id], at: f.at, made: f.made }));
        // 세계가 지워졌거나, 다른 작품에 들어간 '세계만' 작품은 치움 (글이 없어서 잃는 것이 없음)
        const twice = p => p.worlds.every(w => !alive.has(w) || all.some(q => q !== p && q.type !== 'world' && q.worlds?.includes(w)));
        gone.push(...all.filter(p => p.type === 'world' && twice(p)));
        return [...all.filter(p => !gone.includes(p)), ...lone];
      });
      for (const p of gone) if (p.cover?.photo) await photos.del(p.id);
      return files;
    },
    // 예전에 긴 글 안에 저장한 세계를 세계 파일로 옮기기. 글마다 한 번만
    async moveWorlds(lib) {
      for (const p of await list()) {
        const w = await store.get('world:' + p.id, null);
        if (!w?.items?.length || w.moved) continue;
        const file = await lib.adopt({ id: 'from-' + p.id, name: p.title, at: p.at, items: w.items, links: w.links ?? [] });
        await patch(p.id, { worlds: [...new Set([...(p.worlds ?? []), file])] });
        await store.set('world:' + p.id, { ...w, moved: file });
      }
    },
    // 화면 상태 (고른 카테고리, 열어 둔 탭, 칸 너비)
    ui: (key, def) => local.get('ui:' + key, def),
    setUi: (key, v) => local.set('ui:' + key, v),
    find: async id => (await list()).find(p => p.id === id),
    async create({ type, plan, folder, title = '', worlds }) {
      const p = blankPiece({ type, title, folder: folder ?? null, ...(worlds ? { worlds } : {}) });
      await store.set('doc:' + p.id, [newPart('', plan ? plan.heads.map(t => `<h2>${esc(t)}</h2><p><br></p>`).join('') : '')]);
      await change(all => [...all, p]);
      return p;
    },
    async save(id, { title, parts }) {
      await store.set('doc:' + id, parts);
      const chars = count(parts);
      await patch(id, { title, chars, at: Date.now(), peek: parts.map(p => toText(p.html)).join(' ').replace(/\s+/g, ' ').trim().slice(0, 140) });
      return chars;
    },
    // 지운 글을 그대로 돌려줌 (되돌리기용)
    async remove(id) {
      const kept = { p: await this.find(id), doc: await doc(id), old: await olds(id), world: await store.get('world:' + id, null), ui: await local.get('ui:' + id, null), photo: await photos.get(id, null) };
      await change(all => all.filter(p => p.id !== id));
      for (const k of ['doc:', 'old:', 'world:']) await store.del(k + id);
      await local.del('ui:' + id); await photos.del(id);
      return async () => {
        await store.set('doc:' + id, kept.doc); await store.set('old:' + id, kept.old);
        if (kept.world) await store.set('world:' + id, kept.world);
        if (kept.ui) await local.set('ui:' + id, kept.ui);
        if (kept.photo) await photos.set(id, kept.photo);
        await change(all => [...all, kept.p]);
      };
    },
    // 지난 버전 남기기. 바로 앞 버전과 같거나 빈 글이면 안 남김
    async keep(id, { title, type, parts }) {
      const chars = count(parts);
      const all = await olds(id);
      const same = all[0] && JSON.stringify([all[0].title, all[0].parts]) === JSON.stringify([title, parts]);
      if (!chars || same) return;
      await store.set('old:' + id, [{ at: Date.now(), chars, title, type, parts: structuredClone(parts) }, ...all].slice(0, config.versions));
    },
    async addFolder(name) { const all = await folders(); if (!all.includes(name)) await store.set('folders', [...all, name]); },
    async renameFolder(a, b) {
      await store.set('folders', [...new Set((await folders()).map(f => f === a ? b : f))]);
      await change(all => all.map(p => p.folder === a ? { ...p, folder: b } : p));
    },
    async dropFolder(name) {      // 안의 글은 남김
      await store.set('folders', (await folders()).filter(f => f !== name));
      await change(all => all.map(p => p.folder === name ? { ...p, folder: null } : p));
    },
    // { 날짜: 그날 쓴 글자 수 }
    days: async () => Object.fromEntries(Object.entries(await store.get('days', {})).map(([d, v]) => [d, sum(v)])),
    dayLog: () => store.get('days', {}),      // { 날짜: { 글 id: 글자 수 } }
    goal: () => store.get('goal', config.goal),
    setGoal: n => store.set('goal', n),
    todayCount: async () => sum((await store.get('days', {}))[today()]),
    // 오늘 이 글에 n자를 더 씀. 오늘 쓴 글자 전체를 돌려줌
    addToday: (id, n) => inLine(async () => {
      const days = await store.get('days', {}), d = today(), day = typeof days[d] === 'number' ? { '': days[d] } : (days[d] ?? {});
      day[id] = Math.max(0, (day[id] ?? 0) + n);
      days[d] = day;
      await store.set('days', days);
      return sum(day);
    }),
    // 일기: 날짜 하나에 하나. 다 지우면 그날 일기도 없어짐
    diaryDays: async () => (await store.keys()).filter(k => k.startsWith('diary:')).map(k => k.slice(6)).sort(),
    diary: day => store.get('diary:' + day, null),
    async saveDiary(day, html) {
      const chars = count([{ html }]);
      if (!chars) { await store.del('diary:' + day); return null; }
      const d = { html, chars, at: Date.now() };
      await store.set('diary:' + day, d);
      return d;
    },
  };
}

export function when(at) {
  const d = new Date(at), now = new Date();
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return time;
  return (d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '년 ') + `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
export const nameOf = p => p.title.trim() || p.peek.slice(0, 24) || (p.type === 'world' ? '이름 없는 세계' : '제목 없음');
export const num = n => n.toLocaleString('ko-KR');
