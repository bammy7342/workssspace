// 첫 화면: 카테고리(짧은 글, 긴 글, 정리하는 글), 글 찾기, 폴더, 태그
import { config } from './config.js';
import { toText } from './text.js';
import { when, nameOf, num } from './data.js';
import { titleBar } from './ui.js';
import { chip, goalButton, removePiece } from './panels.js';

const pick = { type: null, folder: null, tag: null };      // 글을 쓰고 돌아와도 고른 그대로

export async function renderList(root, app, data) {
  const { h, ic } = app;
  pick.type ??= await data.ui('cat', 'short');
  let all = await data.list(), folders = await data.folders(), texts = null, word = '';
  if (pick.folder && !folders.includes(pick.folder)) pick.folder = null;

  const cats = h('div.w-cats', { role: 'group', 'aria-label': '글 종류' });
  const chips = h('div.w-chips', { role: 'group', 'aria-label': '폴더와 태그' });
  const rows = h('div.w-rows');
  const total = h('span');
  const search = h('input', { placeholder: '글 찾기 (내용까지)', 'aria-label': '글 찾기', type: 'search' });
  // 글 속까지 찾으려고 처음 찾을 때 내용을 한 번 읽어 둠
  const readAll = async () => {
    const t = {};
    for (const p of all) t[p.id] = (await data.doc(p.id)).map(x => x.title + ' ' + toText(x.html)).join(' ').toLowerCase();
    texts = t;
  };
  search.addEventListener('input', async () => {
    word = search.value.trim().toLowerCase();
    if (word && !texts) await readAll();
    draw();
  });

  // ── 새 글. 정리하는 글만 틀을 고름 ──
  const open = async o => { const p = await data.create({ ...o, folder: pick.folder }); app.go(p.id); };
  const menu = h('div.w-drop', { hidden: '' }, ...config.plans.map(plan =>
    h('button', { onclick: () => open({ type: 'plan', plan }) }, h('b', { text: plan.name }), h('small', { text: plan.heads.join(', ') }))));
  const addText = h('span');
  const add = h('button.w-btn.main', { 'aria-expanded': 'false', onclick: () => pick.type === 'plan' ? show(menu.hidden) : open({ type: pick.type }) }, ic('plus'), addText);
  const show = on => { menu.hidden = !on; add.setAttribute('aria-expanded', String(on)); };
  const away = e => { if (!menu.contains(e.target) && !add.contains(e.target)) show(false); };
  const esc = e => { if (e.key === 'Escape') show(false); };
  document.addEventListener('pointerdown', away);
  document.addEventListener('keydown', esc);

  function drawCats() {
    cats.replaceChildren(...Object.entries(config.types).map(([k, t]) =>
      h('button.w-cat', { 'aria-pressed': String(pick.type === k), onclick: () => { pick.type = k; pick.tag = null; data.setUi('cat', k); show(false); draw(); } },
        ic(t.icon), h('b', { text: t.name }), h('small', { text: t.note }), h('span.w-num', { text: num(all.filter(p => p.type === k).length) }))));
    addText.textContent = `새 ${config.types[pick.type].name}`;
  }
  function drawChips(here) {
    const tags = [...new Set(here.flatMap(p => p.tags))].sort();
    if (pick.tag && !tags.includes(pick.tag)) pick.tag = null;
    chips.replaceChildren(
      chip(app, '전체', !pick.folder && !pick.tag, () => { pick.folder = pick.tag = null; draw(); }),
      ...folders.map(f => chip(app, f, pick.folder === f, () => { pick.folder = pick.folder === f ? null : f; draw(); })),
      ...tags.map(t => chip(app, '#' + t, pick.tag === t, () => { pick.tag = pick.tag === t ? null : t; draw(); })),
      h('button.w-chip.w-quiet', { text: '+ 폴더', onclick: async () => {
        const name = await app.ask('새 폴더', { hint: '폴더 이름', max: 30 });
        if (name) { await data.addFolder(name); pick.folder = name; reload(); }
      } }),
      ...(pick.folder ? [h('span.w-folder-tools', {},
        h('button.w-link', { text: '이름 바꾸기', onclick: async () => {
          const name = await app.ask('폴더 이름', { value: pick.folder, ok: '저장', max: 30 });
          if (name) { await data.renameFolder(pick.folder, name); pick.folder = name; reload(); }
        } }),
        h('button.w-link', { text: '폴더 지우기', onclick: async () => {
          if (await app.sure(`'${pick.folder}' 폴더를 지울까요?`, '안에 있는 글은 그대로 남아요.')) { await data.dropFolder(pick.folder); pick.folder = null; reload(); }
        } }))] : []));
  }
  function draw() {
    const here = all.filter(p => p.type === pick.type);
    drawCats(); drawChips(here);
    // 찾을 때는 카테고리와 상관없이 모든 글에서
    const found = word ? all.filter(p => [p.title, p.folder, ...p.tags, texts?.[p.id]].some(t => t?.toLowerCase().includes(word)))
      : here.filter(p => (!pick.folder || p.folder === pick.folder) && (!pick.tag || p.tags.includes(pick.tag)));
    rows.replaceChildren(...found.map(p => h('article.w-line', {},
      h('button.w-open', { onclick: () => app.go(p.id) }, ic(config.types[p.type].icon),
        h('b', { text: nameOf(p) }), h('span', { text: p.peek || '아직 내용이 없어요' }),
        h('em', { text: [p.folder, ...p.tags.map(t => '#' + t)].filter(Boolean).join('  ') }),
        h('small', { text: num(p.chars) + '자' }), h('small', { text: when(p.at) })),
      app.tool('trash', `${nameOf(p)} 지우기`, () => removePiece(app, data, p, reload)))));
    if (!found.length) rows.append(h('p.w-empty', { text: word ? '찾는 글이 없어요' : here.length ? '여기에는 아직 글이 없어요' : `아직 ${config.types[pick.type].name}이 없어요. 위의 '새 ${config.types[pick.type].name}'을 눌러 시작하세요` }));
    total.textContent = `글 ${num(all.length)}개`;
  }
  const reload = async () => { all = await data.list(); folders = await data.folders(); texts = null; if (word) await readAll(); if (rows.isConnected) draw(); };
  draw();

  root.replaceChildren(h('div.w-frame', {}, titleBar(app, '시작'),
    h('main.w-home', {}, h('div.w-homein', {}, cats,
      h('div.w-bar-row', {}, h('label.w-search', {}, ic('search'), search), h('div.w-add', {}, add, menu)), chips, rows)),
    h('footer.w-status', {}, total, await goalButton(app, data))));
  return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
}
