// 책장: 작품을 표지로 늘어놓음. 종류·폴더·태그로 고르고, 내용까지 찾기. 새 작품 만들기
import { config } from './config.js';
import { toText } from './text.js';
import { when, nameOf, num } from './data.js';
import { chip, goalButton, removePiece } from './panels.js';

const pick = { type: null, folder: null, tag: null };      // 작품을 보고 돌아와도 고른 그대로

// make = 들어오자마자 여는 새로 만들기 창: 'text' / 'world'
export async function renderList(root, app, data, make) {
  const { h, ic } = app, lib = app.worlds;
  let all = [], files = [], folders = [], texts = null, word = '';
  const load = async () => { files = lib ? await data.gather(lib) : []; all = await data.list(); folders = await data.folders(); texts = null; all.sort((a, b) => timeOf(b) - timeOf(a)); };
  const worldsOf = p => files.filter(f => p.worlds?.includes(f.id));
  const timeOf = p => Math.max(p.at, ...worldsOf(p).map(f => f.at));
  const titleOf = p => p.type === 'world' ? worldsOf(p)[0]?.title ?? nameOf(p) : nameOf(p);
  await load();
  if (pick.folder && !folders.includes(pick.folder)) pick.folder = null;

  const kinds = h('div.w-chips', { role: 'group', 'aria-label': '작품 종류' }), chips = h('div.w-chips', { role: 'group', 'aria-label': '폴더와 태그' });
  const shelf = h('div.w-shelf'), total = h('span');
  const search = h('input', { placeholder: '작품 찾기 (내용까지)', 'aria-label': '작품 찾기', type: 'search' });
  // 글 속까지 찾으려고 처음 찾을 때 내용을 한 번 읽어 둠
  const readAll = async () => { const t = {}; for (const p of all) t[p.id] = (await data.doc(p.id)).map(x => x.title + ' ' + toText(x.html)).join(' ').toLowerCase(); texts = t; };
  search.addEventListener('input', async () => { word = search.value.trim().toLowerCase(); if (word && !texts) await readAll(); draw(); });

  // ── 새 작품 ──
  async function create(first) {
    if (first === 'world') return createWorld('');
    const got = await app.choose('.w-new', '새 작품', end => {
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
      return [h('b', { text: '새 작품' }), title, types, plans, h('p.w-hint', { text: '글에는 세계를, 세계에는 글을 언제든 더할 수 있어요.' }),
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
  function cover(p) {
    const el = h('span.w-cover'), f = worldsOf(p)[0];
    if (f) {
      el.classList.add('w-sky');
      const i = h('i');
      el.append(i);
      lib.portrait(f.shape, f.land).then(src => { i.style.backgroundImage = `url(${src})`; }, () => {});
    } else {
      el.style.setProperty('--tone', tone(p.id));
      el.append(h('b', { text: titleOf(p) }), h('em', { text: p.peek.slice(0, 70) }));
    }
    el.append(h('u', {}, ic(config.types[p.type].icon)));
    return el;
  }
  const noteOf = p => [config.types[p.type].name, p.type === 'world' ? null : `${num(p.chars)}자`, worldsOf(p).length ? `생각 ${num(worldsOf(p).reduce((n, f) => n + f.count, 0))}개` : null].filter(Boolean).join(' · ');

  function drawChips(here) {
    kinds.replaceChildren(...[[null, { name: '전체' }], ...Object.entries(config.types)].map(([k, t]) =>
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
        if (await app.sure(`'${pick.folder}' 폴더를 지울까요?`, '안에 있는 작품은 그대로 남아요.')) { await data.dropFolder(pick.folder); pick.folder = null; reload(); }
      } })] : []));
  }
  function draw() {
    const here = all.filter(p => !pick.type || p.type === pick.type);
    drawChips(here);
    // 찾을 때는 종류와 상관없이 모든 작품에서
    const found = word ? all.filter(p => [titleOf(p), p.folder, ...p.tags, texts?.[p.id]].some(t => t?.toLowerCase().includes(word)))
      : here.filter(p => (!pick.folder || p.folder === pick.folder) && (!pick.tag || p.tags.includes(pick.tag)));
    shelf.replaceChildren(...found.map(p => h('article.w-book', {},
      h('button.w-open', { onclick: () => app.go(p.id) }, cover(p), h('b', { text: titleOf(p) }), h('small', { text: noteOf(p) }), h('small', { text: when(timeOf(p)) })),
      app.tool('trash', `${titleOf(p)} 지우기`, () => removePiece(app, data, { ...p, title: titleOf(p) }, reload)))));
    if (!found.length) shelf.append(h('p.w-empty', { text: word ? '찾는 작품이 없어요' : all.length ? '여기에는 아직 작품이 없어요' : '아직 작품이 없어요. 새 작품을 눌러 첫 글이나 세계를 시작해 보세요.' }));
    total.textContent = `작품 ${num(all.length)}개`;
  }
  const reload = async () => { await load(); if (word) await readAll(); if (shelf.isConnected) draw(); };
  draw();

  root.replaceChildren(h('div.w-shelfpage', {},
    h('header', {}, h('div', {}, h('h1', { text: app.title }), h('small', {}, total)), await goalButton(app, data),
      h('label.w-search', {}, ic('search'), search), h('button.w-btn.main.w-big', { onclick: () => create() }, ic('plus'), h('span', { text: '새 작품' }))),
    h('div.w-filters', {}, kinds, chips), shelf));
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
