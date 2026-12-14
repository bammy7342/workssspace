// 책장: 마지막에 쓴 작품은 크게, 나머지는 표지로. 종류·폴더·태그로 고르고, 내용까지 찾기. 새 작품 만들기. 오른쪽은 공부 칸
import { config } from './config.js';
import { toText } from './text.js';
import { when, nameOf, num } from './data.js';
import { chip, goalButton, removePiece } from './panels.js';
import { createStudy } from './study.js';
import { createBooks } from './books.js';
import { createDiary } from './diary.js';

const pick = { type: null, folder: null, tag: null, tab: config.first, day: null };      // 작품을 보고 돌아와도 고른 그대로. tab = 위쪽에서 고른 칸, day = 일기에서 열 날
// 무엇을 먼저 보여 줄지: 서재에 들어올 때는 config.first, 작품을 열었다가 돌아오면 쓰는 글. show(tab, day) = 주소로 바로 갈 때 (#/s/library/diary/2026-12-13)
export const showFirst = () => { pick.tab = config.first; };
export const showPieces = () => { pick.tab = 'pieces'; };
export const showTab = (tab, day = null) => { pick.tab = tab; pick.day = day; };
let closeTab = null;      // 일기처럼 나가기 전에 저장할 게 있는 칸

// make = 들어오자마자 여는 새로 만들기 창: 'text' / 'world'
export async function renderList(root, app, data, make) {
  const { h, ic } = app, lib = app.worlds;
  // 읽은 책 | 쓰는 글 | 일기 (순서는 config.tabs)
  { const f = closeTab; closeTab = null; await f?.(); }
  if (make) pick.tab = 'pieces';
  const names = { books: config.books.title, pieces: config.pieces, diary: config.diary.title };
  const tabs = h('div.w-heads', { role: 'group', 'aria-label': '볼 것' }, ...config.tabs.map(t =>
    h('button', { 'aria-pressed': String(pick.tab === t), text: names[t], onclick: () => { if (pick.tab !== t) { pick.tab = t; renderList(root, app, data); } } })));
  if (pick.tab === 'books') { root.replaceChildren(h('div.w-library', {}, await createBooks(app, data, tabs), await createStudy(app, data))); return () => {}; }
  if (pick.tab === 'diary') { const d = await createDiary(app, data, tabs, pick.day); pick.day = null; root.replaceChildren(h('div.w-library.w-diarypage', {}, d.el)); closeTab = d.close; return () => { const f = closeTab; closeTab = null; return f?.(); }; }
  let all = [], files = [], folders = [], texts = null, word = '';
  const load = async () => { files = lib ? await data.gather(lib) : []; all = await data.list(); folders = await data.folders(); texts = null; all.sort((a, b) => timeOf(b) - timeOf(a)); };
  const worldsOf = p => files.filter(f => p.worlds?.includes(f.id));
  const timeOf = p => Math.max(p.at, ...worldsOf(p).map(f => f.at));
  const titleOf = p => p.type === 'world' ? worldsOf(p)[0]?.title ?? nameOf(p) : nameOf(p);
  await load();
  if (pick.folder && !folders.includes(pick.folder)) pick.folder = null;

  const kinds = h('div.w-chips', { role: 'group', 'aria-label': '글 종류' }), chips = h('div.w-chips', { role: 'group', 'aria-label': '폴더와 태그' });
  const shelf = h('div.w-shelf'), hero = h('div'), total = h('span');
  const search = h('input', { placeholder: '글 찾기', title: '글 내용까지 찾아요', 'aria-label': '글 찾기', type: 'search' });
  // 글 속까지 찾으려고 처음 찾을 때 내용을 한 번 읽어 둠
  const readAll = async () => { const t = {}; for (const p of all) t[p.id] = (await data.doc(p.id)).map(x => x.title + ' ' + toText(x.html)).join(' ').toLowerCase(); texts = t; };
  // 치는 동안은 기다렸다가 멈추면 찾음 (config.searchWait). 글 내용 읽기는 한 번만 (빨리 쳐도 겹쳐 읽지 않게)
  let wait = 0, reading = null;
  search.addEventListener('input', () => {
    clearTimeout(wait);
    wait = setTimeout(async () => {
      word = search.value.trim().toLowerCase();
      if (word && !texts) await (reading ??= readAll().finally(() => { reading = null; }));
      if (shelf.isConnected) draw();
    }, config.searchWait);
  });

  // ── 새 작품 ──
  async function create(first) {
    if (first === 'world') return createWorld('');
    const got = await app.choose('.w-new', '새 글', end => {
      const title = h('input.w-input', { placeholder: '제목 (나중에 적어도 돼요)', 'aria-label': '제목', maxlength: 100 });
      let type = 'long', plan = 0;
      const plans = h('div.w-chips', { role: 'group', 'aria-label': '틀' });
      const types = h('div.w-types', { role: 'group', 'aria-label': '종류' });
      const redraw = () => {
        types.replaceChildren(...Object.entries(config.types).filter(([k]) => k !== 'world' || lib).map(([k, t]) => h('button.w-type', { 'aria-pressed': String(k === type), onclick: () => { type = k; redraw(); } }, ic(t.icon), h('b', { text: t.name }), h('small', { text: t.note }))));
        plans.hidden = type !== 'plan';
        plans.replaceChildren(...config.plans.map((x, i) => chip(app, x.name, i === plan, () => { plan = i; redraw(); })));
      };
      redraw();
      const go = () => end({ type, title: title.value.trim(), plan: type === 'plan' ? config.plans[plan] : undefined });
      title.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
      setTimeout(() => title.focus());
      return [h('b', { text: '새 글' }), title, types, plans, h('p.w-hint', { text: '글에는 세계를, 세계에는 글을 언제든 더할 수 있어요.' }),
        h('div.w-buttons', {}, h('button.w-btn', { text: '취소', onclick: () => end(null) }), h('button.w-btn.main', { text: '시작하기', onclick: go }))];
    });
    if (!got || !root.isConnected) return;
    if (got.type === 'world') return createWorld(got.title);
    app.go((await data.create({ ...got, folder: pick.folder })).id);
  }
  async function createWorld(name) {
    const shape = await app.choose('.w-join', '새 세계', end => [h('b', { text: '어떤 모양의 세계인가요?' }), shapeCards(app, s => end(s))]);
    if (!shape) return;
    const land = lib.shapes.find(s => s.id === shape).land ? await lib.pickLand(app.layer, shape) : undefined;
    if (land === null || !root.isConnected) return;
    const file = await lib.create({ shape, name, land });
    app.go((await data.create({ type: 'world', title: name, worlds: [file.id], folder: pick.folder })).id);
  }

  // ── 표지 ──
  const tone = id => config.covers[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % config.covers.length];
  function cover(p, big) {
    const el = h('span.w-cover'), f = worldsOf(p)[0], own = p.cover;
    if (own?.photo) {
      el.classList.add('w-photo');
      data.photo(p.id).then(src => { if (src) el.style.backgroundImage = `url(${src})`; });
    } else if (f && !own) {
      el.classList.add('w-sky');
      const i = h('i');
      el.append(i);
      lib.portrait(f.shape, f.land).then(src => { i.style.backgroundImage = `url(${src})`; }, () => {});
    } else {
      el.style.setProperty('--tone', config.covers[own?.tone] ?? tone(p.id));
      if (!big) el.append(h('em', { text: p.peek }));      // 제목은 표지 아래에 한 번만
    }
    el.append(h('u', {}, ic(config.types[p.type].icon)));
    return el;
  }
  const noteOf = p => [config.types[p.type].name, p.type === 'world' ? null : `${num(p.chars)}자`, worldsOf(p).length ? `생각 ${num(worldsOf(p).reduce((n, f) => n + f.count, 0))}개` : null].filter(Boolean).join(' · ');

  // 표지 바꾸기: 색, 사진, 저절로
  async function changeCover(p) {
    const set = async (c, photo) => { try { await data.setCover(p.id, c, photo); } catch { app.toast('저장 공간이 부족해서 사진을 넣지 못했어요'); } reload(); };
    const got = await app.choose('.w-coverpick', '표지 바꾸기', end => [h('b', { text: `'${titleOf(p)}'의 표지` }),
      h('div.w-tones', { role: 'group', 'aria-label': '표지 색' }, ...config.covers.map((c, i) => { const b = h('button', { 'aria-label': `색 ${i + 1}`, 'aria-pressed': String(p.cover?.tone === i), onclick: () => end({ tone: i }) }); b.style.setProperty('--tone', c); return b; })),
      h('div.w-buttons', {}, p.cover ? h('button.w-btn', { text: worldsOf(p).length ? '세계 그림으로' : '처음 색으로', onclick: () => end('auto') }) : null,
        h('button.w-btn.main', { onclick: () => app.pickPhoto(src => end({ photo: src }), { max: 800, ratio: 4 / 5 }) }, ic('photo'), h('span', { text: '내 사진 고르기' })))]);
    if (got === 'auto') set(null); else if (got?.photo) set({ photo: true }, got.photo); else if (got) set(got);
  }
  const tools = p => h('div.w-booktools', {}, app.tool('photo', `${titleOf(p)} 표지 바꾸기`, () => changeCover(p)), app.tool('trash', `${titleOf(p)} 지우기`, () => removePiece(app, data, { ...p, title: titleOf(p) }, reload)));

  // 마지막에 쓴 작품. 글의 끝부분을 보여 줘서 바로 이어 쓰게
  function drawHero(p) {
    if (!p) { hero.replaceChildren(); return; }
    const lone = p.type === 'world', tail = h('p');
    if (lone) tail.textContent = '세계를 이어서 만들어 보세요.';
    else data.doc(p.id).then(parts => {
      const t = toText(parts.findLast(x => toText(x.html).trim())?.html ?? '').replace(/\s+/g, ' ').trim();
      tail.textContent = !t ? '아직 내용이 없어요. 첫 문장을 적어 보세요.' : t.length > 130 ? '… ' + t.slice(-130).replace(/^\S*\s/, '') : t;
    });
    hero.replaceChildren(h('article.w-hero', {}, h('button.w-heropic', { 'aria-label': `${titleOf(p)} 열기`, onclick: () => app.go(p.id) }, cover(p, true)),
      h('div', {}, h('small', { text: `마지막에 쓴 글 · ${when(timeOf(p))}` }), h('h2', { text: titleOf(p) }), tail, h('small', { text: noteOf(p) }),
        h('button.w-btn.main.w-big', { onclick: () => app.go(p.id) }, ic(lone ? 'planet' : 'pen'), h('span', { text: lone ? '이어 만들기' : '이어 쓰기' }))), tools(p)));
  }

  function drawChips(here) {
    // 작품이 있는 종류만. 한 종류뿐이면 고를 것이 없어서 숨김
    const some = Object.entries(config.types).filter(([k]) => all.some(p => p.type === k));
    kinds.hidden = some.length < 2;
    kinds.replaceChildren(...[[null, { name: '전체' }], ...some].map(([k, t]) =>
      chip(app, `${t.name} ${(k ? all.filter(p => p.type === k) : all).length}`, pick.type === k, () => { pick.type = k; pick.tag = null; draw(); })));
    const tags = [...new Set(here.flatMap(p => p.tags))].sort();
    if (pick.tag && !tags.includes(pick.tag)) pick.tag = null;
    chips.replaceChildren(
      ...folders.map(f => chip(app, f, pick.folder === f, () => { pick.folder = pick.folder === f ? null : f; draw(); })),
      ...tags.map(t => chip(app, '#' + t, pick.tag === t, () => { pick.tag = pick.tag === t ? null : t; draw(); })),
      h('button.w-chip.w-quiet', { text: '+ 폴더', onclick: async () => {
        const name = await app.ask('새 폴더', { hint: '폴더 이름', max: 30 });
        if (name) { await data.addFolder(name); pick.folder = name; reload(); }
      } }),
      ...(pick.folder ? [h('button.w-link', { text: '이름 바꾸기', onclick: async () => {
        const name = await app.ask('폴더 이름', { value: pick.folder, ok: '저장', max: 30 });
        if (name) { await data.renameFolder(pick.folder, name); pick.folder = name; reload(); }
      } }), h('button.w-link', { text: '폴더 지우기', onclick: async () => {
        if (await app.sure(`'${pick.folder}' 폴더를 지울까요?`, '안에 있는 글은 그대로 남아요.')) { await data.dropFolder(pick.folder); pick.folder = null; reload(); }
      } })] : []));
  }
  function draw() {
    if (pick.type && !all.some(p => p.type === pick.type)) pick.type = null;
    const here = all.filter(p => !pick.type || p.type === pick.type);
    drawChips(here);
    // 찾을 때는 종류와 상관없이 모든 작품에서
    const found = word ? all.filter(p => [titleOf(p), p.folder, ...p.tags, texts?.[p.id]].some(t => t?.toLowerCase().includes(word)))
      : here.filter(p => (!pick.folder || p.folder === pick.folder) && (!pick.tag || p.tags.includes(pick.tag)));
    const free = !word && !pick.type && !pick.folder && !pick.tag;      // 아무것도 고르지 않았을 때만 큰 카드
    drawHero(free ? found[0] : null);
    shelf.replaceChildren(...(free ? found.slice(1) : found).map(p => h('article.w-book', {},
      h('button.w-open', { onclick: () => app.go(p.id) }, cover(p), h('b', { text: titleOf(p) }), h('small', { text: noteOf(p) }), h('small', { text: when(timeOf(p)) })), tools(p))),
      ...(word || !all.length ? [] : [h('button.w-add', { onclick: () => create() }, h('span', {}, ic('plus'), h('b', { text: '새 글' })))]));
    if (!found.length) shelf.prepend(h('p.w-empty', { text: word ? '찾는 글이 없어요' : all.length ? '여기에는 아직 글이 없어요' : '아직 글이 없어요. 새 글을 눌러 첫 글이나 세계를 시작해 보세요.' }));
    total.textContent = `글 ${num(all.length)}개`;
  }
  const reload = async () => { await load(); if (word) await readAll(); if (shelf.isConnected) draw(); };
  draw();

  root.replaceChildren(h('div.w-library', {}, h('div.w-shelfpage', {},
    h('header', {}, h('div', {}, tabs, h('small', {}, total)), await goalButton(app, data),
      h('label.w-search', {}, ic('search'), search), h('button.w-btn.main.w-big', { onclick: () => create() }, ic('plus'), h('span', { text: '새 글' }))),
    hero, h('div.w-filters', {}, kinds, chips, h('span.w-push'), app.h('button.w-btn.w-quiet.w-idea', { icon: 'leaf', title: '생각을 가지로 펼치기 (공용 도구, 서재 이름표가 붙어요)', onclick: () => app.idea.start() }, h('span', { text: app.names.idea }))), shelf), await createStudy(app, data)));
  if (make) create(make);
  return () => {};
}

// 세계 모양 고르기 (행성, 지구, 뇌). 새 작품 창과 '세계 더하기' 창이 같이 씀
export function shapeCards(app, onPick) {
  const { h } = app, lib = app.worlds;
  return h('div.w-shapes', {}, ...lib.shapes.map(s => h('button.w-shape', { onclick: () => onPick(s.id) }, worldShot(app, s.id), h('b', { text: s.name }), h('small', { text: s.note }))));
}
export function worldShot(app, shape, land) {
  const i = app.h('i.w-shot');
  app.worlds.portrait(shape, land).then(src => { i.style.backgroundImage = `url(${src})`; }, () => {});
  return i;
}
