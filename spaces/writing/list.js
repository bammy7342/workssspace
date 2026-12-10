// 글 목록 화면: 새 글, 찾기, 폴더, 태그
import { config } from './config.js';
import { toText } from './text.js';
import { when, nameOf, num } from './data.js';

let pick = { folder: null, tag: null };      // 글을 쓰고 돌아와도 고른 폴더 그대로

// 오늘 쓴 글자. 누르면 목표 바꾸기
export async function goalButton(ctx, data, cls = '') {
  const { h } = ctx;
  const label = h('span'), bar = h('i.w-bar', {}, h('i'));
  const set = async n => {
    const goal = await data.goal(), now = n ?? await data.todayCount();
    label.textContent = `오늘 ${num(now)} / ${num(goal)}자`;
    bar.firstChild.style.width = Math.min(100, now / goal * 100) + '%';
    el.classList.toggle('done', now >= goal);
  };
  const el = h('button.w-goal' + cls, { title: '눌러서 하루 목표 바꾸기', onclick: async () => {
    const v = await ctx.ask('하루 목표 (글자)', { value: String(await data.goal()), ok: '저장' });
    const n = parseInt(v?.replace(/[^0-9]/g, ''), 10);
    if (n > 0) { await data.setGoal(n); set(); }
  } }, label, bar);
  await set();
  return Object.assign(el, { set });
}

export async function renderList(root, ctx, data) {
  const { h } = ctx;
  let all = await data.list(), folders = await data.folders(), texts = null, word = '';
  if (pick.folder && !folders.includes(pick.folder)) pick.folder = null;

  const chips = h('div.w-chips', { role: 'group', 'aria-label': '폴더와 태그' });
  const cards = h('div.w-cards');
  const search = h('input', { placeholder: '글 찾기', 'aria-label': '글 찾기', type: 'search' });
  // 글 속까지 찾으려고 처음 찾을 때 내용을 한 번 읽어 둠
  const readAll = async () => {
    const t = {};
    for (const p of all) t[p.id] = (await data.doc(p.id)).map(x => x.title + ' ' + toText(x.html)).join(' ').toLowerCase();
    texts = t;
  };
  search.addEventListener('input', async () => {
    word = search.value.trim().toLowerCase();
    if (word && !texts) await readAll();
    drawCards();
  });

  // ── 새 글 고르기 ──
  const menu = h('div.w-new.w-glass', { hidden: '' });
  const open = async o => { const p = await data.create({ ...o, folder: pick.folder }); ctx.go(p.id); };
  const kinds = () => menu.replaceChildren(...Object.entries(config.types).map(([type, t]) =>
    h('button', { onclick: () => type === 'plan' ? plans() : open({ type }) }, h('i', { icon: t.icon }), h('b', { text: t.name }), h('small', { text: t.note }))));
  const plans = () => {
    menu.replaceChildren(h('button.w-back', { onclick: kinds }, h('i', { icon: 'prev' }), h('b', { text: '틀 고르기' })),
      ...config.plans.map(plan => h('button', { onclick: () => open({ type: 'plan', plan }) }, h('b', { text: plan.name }), h('small', { text: plan.heads.join(', ') }))));
    menu.firstChild.focus();
  };
  const add = h('button.solid', { text: '새 글', 'aria-expanded': 'false', onclick: () => show(menu.hidden) });
  const show = on => { menu.hidden = !on; add.setAttribute('aria-expanded', String(on)); if (on) kinds(); };
  const away = e => { if (!e.target.isConnected || menu.contains(e.target) || add.contains(e.target)) return; show(false); };
  const esc = e => { if (e.key === 'Escape') show(false); };
  document.addEventListener('pointerdown', away);
  document.addEventListener('keydown', esc);

  const chip = (text, on, onclick) => h('button.chip', { text, 'aria-pressed': String(on), onclick });
  function drawChips() {
    const tags = [...new Set(all.flatMap(p => p.tags))].sort();
    if (pick.tag && !tags.includes(pick.tag)) pick.tag = null;
    chips.replaceChildren(
      chip('전체', !pick.folder && !pick.tag, () => { pick = { folder: null, tag: null }; draw(); }),
      ...folders.map(f => chip(f, pick.folder === f, () => { pick.folder = pick.folder === f ? null : f; draw(); })),
      h('button.chip.w-quiet', { text: '+ 폴더', onclick: async () => {
        const name = await ctx.ask('새 폴더', { hint: '폴더 이름' });
        if (name) { await data.addFolder(name); pick.folder = name; reload(); }
      } }),
      ...(tags.length ? [h('i.w-gap')] : []),
      ...tags.map(t => chip('#' + t, pick.tag === t, () => { pick.tag = pick.tag === t ? null : t; draw(); })),
      ...(pick.folder ? [h('span.w-folder-tools', {},
        h('button', { text: '이름 바꾸기', onclick: async () => {
          const name = await ctx.ask('폴더 이름', { value: pick.folder, ok: '저장' });
          if (name) { await data.renameFolder(pick.folder, name); pick.folder = name; reload(); }
        } }),
        h('button', { text: '폴더 지우기', onclick: async () => {
          if (await ctx.sure(`'${pick.folder}' 폴더를 지울까요?`, '안에 있는 글은 그대로 남아요.')) { await data.dropFolder(pick.folder); pick.folder = null; reload(); }
        } }))] : []));
  }
  function drawCards() {
    const show = all.filter(p => (!pick.folder || p.folder === pick.folder) && (!pick.tag || p.tags.includes(pick.tag))
      && (!word || [p.title, p.folder, ...p.tags, texts?.[p.id]].some(t => t?.toLowerCase().includes(word))));
    cards.replaceChildren(...show.map(p => h('article.w-card', {},
      h('button.w-open', { onclick: () => ctx.go(p.id) },
        h('b', { text: nameOf(p) }), h('span', { text: p.peek || '아직 내용이 없어요' }),
        h('small', { text: [config.types[p.type].name, num(p.chars) + '자', when(p.at)].join('  ·  ') }),
        p.folder || p.tags.length ? h('small', { text: [p.folder, ...p.tags.map(t => '#' + t)].filter(Boolean).join('  ') }) : null),
      h('button.round.w-del', { icon: 'trash', 'aria-label': `${nameOf(p)} 지우기`, title: '지우기', onclick: () => removePiece(ctx, data, p, reload) }))));
    if (!show.length) cards.append(h('p.w-empty', { text: word ? '찾는 글이 없어요' : all.length ? '여기에는 아직 글이 없어요' : '첫 글을 써 볼까요? 새 글을 눌러 시작하세요' }));
  }
  const draw = () => { drawChips(); drawCards(); };
  const reload = async () => { all = await data.list(); folders = await data.folders(); texts = null; if (word) await readAll(); if (cards.isConnected) draw(); };
  draw();

  root.replaceChildren(h('div.w-list', {},
    h('header.w-head', {}, h('h1', { text: ctx.title }), await goalButton(ctx, data),
      h('label.w-search', {}, h('i', { icon: 'search' }), search), h('div.w-add', {}, add, menu)),
    chips, cards));
  return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
}

export async function removePiece(ctx, data, p, after) {
  if (!await ctx.sure(`'${nameOf(p)}' 글을 지울까요?`, '지난 버전도 같이 지워져요.')) return;
  const undo = await data.remove(p.id);
  after();
  ctx.toast('글을 지웠어요', '되돌리기', async () => { await undo(); after(); });
}
