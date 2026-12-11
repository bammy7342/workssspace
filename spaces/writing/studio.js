// 작품 하나를 여는 화면. 위쪽의 글 | 세계로 가운데를 바꿈 (ui.mode)
// 글 = 왼쪽(챕터·세계·찾기, 긴 글만) + 가운데 원고 + 오른쪽(첨삭·세계·메모·지난 버전·AI). 세계 = 왼쪽 세계 목록 + 가운데 3D
// 세계 내용은 세계 파일에만 있고, 여기서는 app.worlds(ctx.borrow)로 같은 파일을 열어 보고 고침
import { config } from './config.js';
import { count, toText } from './text.js';
import { newPart, uid, nameOf, num, when } from './data.js';
import { shapeCards, worldShot } from './list.js';
import { createBody } from './body.js';
import { createSaver } from './saver.js';
import { createLook } from './look.js';
import { createGraph, freeSpot } from './graph.js';
import { memoView, oldView, outView, infoView, goalButton, removePiece, fontOf, joinParts, partName, numOf, chip } from './panels.js';

const WIDE = { three: 1000, two: 700 };      // 앱 화면이 이보다 좁으면 처음에 오른쪽 칸을 접어 둠(px)

// 탭 한 줄. 많아서 넘치면 끌거나 휠로 옆으로 넘김. 끌고 난 뒤에는 탭이 눌리지 않게
function tabRow(h, name) {
  const row = h('div.w-tabs', { role: 'tablist', 'aria-label': name });
  let pull = null;
  row.addEventListener('pointerdown', e => { pull = e.button ? null : { x: e.clientX, from: row.scrollLeft, moved: false }; });
  row.addEventListener('pointermove', e => {
    if (!pull || !(e.buttons & 1)) return;
    const dx = e.clientX - pull.x;
    if (!pull.moved && Math.abs(dx) < 5) return;
    if (!pull.moved) { pull.moved = true; row.setPointerCapture(e.pointerId); row.classList.add('w-pull'); }
    row.scrollLeft = pull.from - dx;
  });
  for (const end of ['pointerup', 'pointercancel']) row.addEventListener(end, () => row.classList.remove('w-pull'));
  row.addEventListener('click', e => { if (pull?.moved) { e.stopPropagation(); e.preventDefault(); } pull = null; }, true);
  row.addEventListener('wheel', e => { if (!e.deltaX) { e.preventDefault(); row.scrollLeft += e.deltaY; } }, { passive: false });
  return row;
}

// start = 처음에 열 세계 파일 id (홈에서 세계 열기를 눌렀을 때)
export async function renderStudio(root, app, data, piece, reopen, start) {
  const { h, ic, tool } = app;
  const { id, type } = piece;
  const lib = app.worlds, K = lib?.kinds ?? {};
  const long = type === 'long', only = type === 'world';      // only = 글 없이 세계만 있는 작품
  const parts = await data.doc(id);
  const worlds = lib ? (await Promise.all((piece.worlds ?? []).map(lib.open))).filter(Boolean) : [];      // 이 작품의 세계. 지워진 파일은 빠짐
  let title = only ? worlds[0]?.file.name ?? piece.title : piece.title;
  // 글이 지워져 밑줄이 없어진 첨삭은 열 때 정리
  const alive = p => (p.notes ?? []).filter(n => p.html.includes(`"#n-${n.id}"`));
  parts.forEach(p => { p.notes = alive(p); });
  const now = () => ({ title, type, parts });

  // 화면 상태. mode = 'text' / 'world'. tabs의 'p:'는 챕터, 'i:'는 세계 항목, 'graph'는 큰 관계도. world = 지금 보는 세계, item = 오른쪽에서 보는 세계 항목
  const ui = { mode: 'text', tabs: ['p:' + parts[0].id], active: 'p:' + parts[0].id, side: 'files', left: true, right: root.clientWidth >= (long ? WIDE.three : WIDE.two), info: false, tool: 'note', lw: 230, rw: 280, shut: [], ...await data.ui(id, {}) };
  if (start && worlds.some(w => w.file.id === start)) { ui.mode = 'world'; ui.world = start; }
  const saveUi = () => data.setUi(id, ui);
  const partOf = key => parts.find(p => 'p:' + p.id === key);
  const worldNow = () => worlds.find(w => w.file.id === ui.world) ?? worlds[0] ?? null;
  const inWorld = () => only || (ui.mode === 'world' && !!worldNow());
  const ownerOf = i => worlds.find(w => w.node(i.id) === i);
  const itemOf = key => key?.startsWith('i:') ? worlds.map(w => w.node(key.slice(2))).find(Boolean) : undefined;
  const real = key => key === 'graph' ? worldNow()?.file.novel : partOf(key) || itemOf(key);
  const tidy = () => {
    ui.tabs = ui.tabs.filter(real);
    if (!real(ui.active) || !ui.tabs.includes(ui.active)) ui.active = ui.tabs.at(-1) ?? null;
  };
  if (!long) { ui.active = 'p:' + parts[0].id; ui.tabs = [ui.active]; }
  if (!['files', 'world', 'search'].includes(ui.side)) ui.side = 'files';
  tidy();

  const state = h('span', { role: 'status' }), chars = h('span'), place = h('span'), notesNum = h('button.w-stat', { onclick: () => openTool('note') });
  const goal = await goalButton(app, data);
  const saver = await createSaver(data, piece, now, { onState: t => { state.textContent = t; }, onToday: goal.set });
  const flushWorld = () => Promise.all(worlds.map(w => w.flush()));
  const touchWorld = w => { saver.mark(); w.touch('studio'); };
  // 3D에서 고치면 탭과 왼쪽 목록도 같이
  const listen = w => w.on(from => {
    if (from === 'studio') return;
    saver.mark(); tidy();
    if (only && w === worlds[0] && w.file.name !== title) { title = docName.value = w.file.name; saver.touch(); }
    drawTabs(); drawSide(); drawStatus();
  });
  worlds.forEach(listen);

  // 탭 두 줄: 위는 원고(챕터), 아래는 나머지(세계 항목, 3D, 관계도). 아래 줄은 숨길 수 있음(ui.shutTabs)
  const tabs = tabRow(h, '원고'), tabs2 = tabRow(h, '세계'), tabToggle = h('button.w-textbtn.w-tabtoggle', { onclick: () => { ui.shutTabs = !ui.shutTabs; saveUi(); drawTabs(); } });
  const main = h('div.w-main'), side = h('aside.w-side'), right = h('aside.w-right-side');

  let body = null, page = null, notesBox = null, big = null, small = null;
  const cards = new Map();       // 첨삭 id → 화면에 있는 칸

  // ── 탭 ──
  const nameOfKey = key => {
    if (key === 'graph') return '관계도';
    const p = partOf(key);
    if (p) return `${numOf(parts.indexOf(p))} ${partName(p, parts.indexOf(p))}`;
    return itemOf(key).name.trim() || '이름 없음';
  };
  const dot = kind => { const k = K[kind], d = !k || k.color ? h('i.w-dot') : ic(k.icon); if (k?.color) d.style.background = k.color; return d; };
  const iconOf = key => key === 'graph' ? ic('world') : partOf(key) ? ic('pen') : dot(itemOf(key).kind);
  const isPart = key => key.startsWith('p:');
  function drawTabs() {
    const rest = ui.tabs.filter(key => !isPart(key)), off = !!ui.shutTabs;
    tabLine.hidden = !long || inWorld();
    fillRow(tabs, ui.tabs.filter(isPart));
    tabs2.hidden = off || !rest.length || tabLine.hidden;
    fillRow(tabs2, rest);
    tabToggle.hidden = !rest.length;
    tabToggle.title = off ? '아래 탭 줄 보이기' : '아래 탭 줄 숨기기';
    tabToggle.setAttribute('aria-expanded', String(!off));
    tabToggle.classList.toggle('w-here', off && !!ui.active && !isPart(ui.active));      // 숨긴 줄의 탭을 보고 있음
    tabToggle.replaceChildren(ic(off ? 'down' : 'up'), h('span', { text: `세계 ${rest.length}` }));
  }
  function fillRow(box, keys) {
    box.replaceChildren(...keys.map(key => {
      const t = h('div.w-tab', { 'aria-selected': String(key === ui.active) },
        h('button.w-tabname', { role: 'tab', onclick: () => open(key) }, iconOf(key), h('span', { text: nameOfKey(key) })),
        tool('close', `${nameOfKey(key)} 탭 닫기`, () => shut(key)));
      t.addEventListener('auxclick', e => { if (e.button === 1) shut(key); });      // 가운데 버튼 = 닫기
      return t;
    }));
    box.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const drawAll = () => { saveUi(); layout(); drawTabs(); drawMain(); drawSide(true); drawRight(); drawStatus(); };
  function open(key, then) {
    if (!ui.tabs.includes(key)) ui.tabs.splice(ui.tabs.indexOf(ui.active) + 1, 0, key);
    ui.active = key;
    if (inWorld() && !only) { ui.mode = 'text'; drawAll(); } else { saveUi(); drawTabs(); drawMain(); drawSide(); drawStatus(); }
    then?.();
  }
  // 글 | 세계
  async function setMode(mode) {
    if (mode === (inWorld() ? 'world' : 'text')) return;
    if (mode === 'world' && !worlds.length) return joinWorld();
    if (mode === 'text' && only) return startText();
    ui.mode = mode;
    drawAll();
  }
  // 세계만 있던 작품에 글을 시작하기
  async function startText() {
    const k = await app.choose('.w-new', '글 시작하기', end => [h('b', { text: '어떤 글을 시작할까요?' }),
      h('div.w-types', {}, ...Object.entries(config.types).filter(([k]) => k !== 'world').map(([k, t]) => h('button.w-type', { onclick: () => end(k) }, ic(t.icon), h('b', { text: t.name }), h('small', { text: t.note }))))]);
    if (!k || !main.isConnected) return;
    ui.mode = 'text'; saveUi();
    await saver.flush();
    await data.patch(id, { type: k, title: title.trim(), at: Date.now() });
    reopen();
  }
  // 세계의 생각 하나 보기. 세계에서는 3D로 다가가고, 글에서는 긴 글이면 탭, 아니면 오른쪽 칸
  const openItem = x => inWorld() ? goItem(x) : long ? open('i:' + x) : showItem(x);
  const showItem = x => { ui.item = x; if (!focused) openTool('item'); };
  function goItem(x) {
    const w = worlds.find(w => w.node(x));
    if (!w) return;
    ui.world = w.file.id; w.here = x;
    if (inWorld() && view3d?.w === w) { view3d.api?.go(x); return; }
    ui.mode = 'world'; drawAll();
  }
  function pickWorld(w) { ui.world = w.file.id; small?.refit(); ui.mode = 'world'; drawAll(); }
  function shut(key) {
    const same = ui.tabs.filter(k => isPart(k) === isPart(key)), i = same.indexOf(key);
    ui.tabs = ui.tabs.filter(k => k !== key);
    if (ui.active === key) ui.active = same[i + 1] ?? same[i - 1] ?? ui.tabs.at(-1) ?? null;      // 같은 줄의 옆 탭으로
    saveUi(); drawTabs(); drawMain(); drawSide(); drawStatus();
  }
  const refresh = () => { tidy(); saveUi(); drawTabs(); drawMain(); drawSide(); drawStatus(); if (ui.tool === 'note') drawRight(); };

  // ── 가운데 ──
  const spots = new Map();      // 글마다 보던 높이. 세계에 다녀와도 그 자리
  let shown = null;
  function drawMain() {
    const key = ui.active, w = inWorld() ? worldNow() : null;
    modes.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mode === 'world') === inWorld())));
    if (w && view3d?.w === w) return;      // 열려 있는 3D는 다시 켜지 않음
    if (shown) spots.set(shown, main.querySelector('.w-pagescroll')?.scrollTop ?? 0);
    shown = w ? null : key;
    body?.destroy(); big?.destroy(); close3d();
    body = big = page = notesBox = null; cards.clear();
    if (w) open3d(w);
    else if (only) main.replaceChildren(h('div.w-blank', {}, ic('planet'), h('p', { text: '이 작품의 세계가 지워졌어요' }), h('button.w-btn.main', { text: '세계 더하기', onclick: joinWorld })));
    else if (!key) {
      main.replaceChildren(h('div.w-blank', {}, ic('pen'), h('p', { text: '왼쪽에서 챕터나 세계 항목을 누르면 여기에 열려요' }),
        h('button.w-btn', { text: '첫 챕터 열기', onclick: () => open('p:' + parts[0].id) })));
    } else if (key === 'graph') {
      big = makeGraph();
      main.replaceChildren(big.el);
    } else if (partOf(key)) drawPart(partOf(key));
    else drawItem(itemOf(key));
    const scroll = !w && main.querySelector('.w-pagescroll');
    if (scroll) scroll.scrollTop = spots.get(key) ?? 0;
  }

  // ── 세계 3D. 모든 작품이 같이 씀 ──
  let view3d = null;      // { w, api: { go, off } }
  // 이 생각의 이름이 나오는 글
  const placesOf = i => i.name.trim() && !only ? parts.filter(p => toText(p.html).includes(i.name.trim()))
    .map(p => ({ text: long ? nameOfKey('p:' + p.id) : title.trim() || '글', run: () => open('p:' + p.id, () => body.find(i.name.trim())) })) : [];
  function open3d(w) {
    const box = h('div.w-space3d'), my = view3d = { w, api: null };
    main.replaceChildren(box);
    lib.mount(box, w, { places: placesOf, onHere: () => drawSide() }).then(api => { if (view3d === my) my.api = api; else api.off(); },
      e => { console.error(e); box.replaceChildren(h('p.w-empty', { text: '3D를 열지 못했어요. 작품을 닫고 다시 열어 주세요.' })); });
  }
  function close3d() { const v = view3d; view3d = null; v?.api?.off(); }
  // 새로 만들거나 이미 있는 세계를 골라서 이 작품에 더하기
  async function joinWorld() {
    const files = (await lib.list()).filter(f => !worlds.some(w => w.file.id === f.id));
    const got = await app.choose('.w-join', '세계 더하기', end => [h('b', { text: '세계 더하기' }), h('p', { text: '새로 만들거나, 이미 있는 세계를 골라 주세요. 같은 세계를 여러 작품에서 같이 쓸 수도 있어요.' }),
      shapeCards(app, shape => end({ shape })),
      ...(files.length ? [h('h3', { text: '이미 있는 세계' }), h('div.w-joinlist', {}, ...files.map(f => h('button.w-item', { onclick: () => end({ id: f.id }) }, worldShot(app, f.shape, f.land), h('span', { text: f.title }), h('small', { text: `생각 ${f.count}개 · ${when(f.at)}` }))))] : [])]);
    if (!got || !main.isConnected) return;
    const land = lib.shapes.find(s => s.id === got.shape)?.land ? await lib.pickLand(app.layer, got.shape) : undefined;
    if (land === null || !main.isConnected) return;
    if (got.id) await lib.tie(got.id);
    const file = got.id ?? (await lib.create({ shape: got.shape, name: worlds.length ? '' : title.trim(), novel: long, land })).id;
    const w = await lib.open(file);
    if (!w || !main.isConnected) return;
    worlds.push(w); listen(w);
    saver.mark();
    await setWorlds([...(piece.worlds ?? []), file]);
    pickWorld(w);
  }
  const setWorlds = async ids => { piece.worlds = ids; await data.patch(id, { worlds: ids }); };
  async function cutWorld(w) {
    if (!await app.sure(`'${w.title()}' 세계를 이 작품에서 뺄까요?`, '지워지지 않고 책장에 따로 남아요.', '빼기')) return;
    close3d();
    worlds.splice(worlds.indexOf(w), 1);
    await w.close();
    await setWorlds((piece.worlds ?? []).filter(x => x !== w.file.id));
    if (!worlds.length) ui.mode = 'text';
    small?.refit(); tidy(); drawAll();
  }

  const font = () => main.style.setProperty('--w-font', fontOf(app, piece).css);
  font();
  const look = await createLook(app, data, main, () => later());

  // ── 집중 모드: 글만 남기고 모두 숨김. 저장은 그대로 되고, 작품을 나가면 풀림 ──
  let focused = false;
  function setFocus(on) {
    if (on === focused) return;
    focused = on;
    look.toggle(false); if (body) body.menu.hidden = true;
    app.full(on); frameEl.classList.toggle('w-focus', on);
    later();
    const s = getSelection(), at = s.rangeCount && body?.el.contains(s.anchorNode) ? s.anchorNode : null;
    if (at) (at.nodeType === 1 ? at : at.parentElement).scrollIntoView({ block: 'center' });
    if (on) app.toast('글만 보여요. Esc를 누르면 돌아가요');
  }
  const focusTools = h('div.w-focustools', {}, tool('type', '글씨 조절', () => look.toggle()), tool('close', '집중 모드 끝내기 (Esc)', () => setFocus(false)));
  for (const t of ['pointerdown', 'mousedown']) focusTools.addEventListener(t, e => e.preventDefault());

  // ── 챕터 ──
  const partNow = () => partOf(ui.active);
  function drawPart(p) {
    const i = parts.indexOf(p);
    const name = long ? [`${i + 1}장 제목`, '챕터 제목'] : ['제목', '제목'];
    const head = h('input.w-parttitle', { placeholder: name[0], 'aria-label': name[1], maxlength: 100, spellcheck: 'false' });
    head.value = long ? p.title : title;
    head.addEventListener('input', () => { if (!long) return setTitle(head.value); p.title = head.value; saver.touch(); drawTabs(); drawSide(); });
    head.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); body.focus(); } });
    body = createBody(app, main, {
      html: p.html, onNote: addNote, onAdd: lib ? addFromText : null, onName: showItem,
      onInput: html => { p.html = html; saver.touch(); drawStatus(); later(); clearTimeout(nameTimer); nameTimer = setTimeout(() => { drawNames(); if (ui.side === 'files') drawSide(); }, 350); },
    });
    drawNames();
    const go = d => open('p:' + parts[i + d].id);
    const bar = h('div.w-toolbar', { role: 'toolbar', 'aria-label': '원고 도구' },
      tool('undo', '되돌리기 (Ctrl+Z)', body.undo), tool('redo', '다시 하기 (Ctrl+Y)', body.redo), h('i.w-sep'),
      tool('clock', '지난 버전', () => openTool('old')), tool('memo', '메모 보기', () => openTool('memo')), h('i.w-sep'),
      h('button.w-textbtn', { title: '고른 문장에 밑줄을 긋고 의견을 달아요', onclick: addNote }, ic('note'), h('span', { text: '첨삭 달기' })), h('i.w-push'),
      h('button.w-textbtn', { title: '글씨 크기, 줄 간격, 글 너비', onclick: () => look.toggle() }, ic('type'), h('span', { text: '글씨' })),
      h('button.w-textbtn', { title: '글만 남기고 모두 숨겨요. Esc로 돌아와요', onclick: () => setFocus(true) }, ic('big'), h('span', { text: '집중' })));
    bar.addEventListener('pointerdown', e => e.preventDefault());      // 고른 글씨가 풀리지 않게
    bar.addEventListener('mousedown', e => e.preventDefault());
    notesBox = h('div.w-notes');
    page = h('article.w-page', {},
      !long ? null : h('div.w-nav', {}, tool('prev', '앞 챕터', () => go(-1), i ? {} : { disabled: '' }), h('span', { text: numOf(i) }),
        i < parts.length - 1 ? tool('next', '다음 챕터', () => go(1)) : tool('plus', '새 챕터', addPart)),
      head, body.el, notesBox);
    const scroll = h('div.w-pagescroll', {}, page);
    scroll.addEventListener('scroll', () => { if (body && !body.menu.hidden) body.showMenu(); });
    scroll.addEventListener('pointerdown', () => look.toggle(false));
    main.replaceChildren(bar, scroll, look.box, body.menu);
    placeNotes();
    document.fonts.ready.then(() => placeNotes());
  }
  // 글 속에서 세계에 있는 이름에 점선을 그음. 누르면 오른쪽에 그 생각이 나옴
  let nameTimer = 0;
  const drawNames = () => body?.names(worlds.flatMap(w => w.items()));
  // 글에서 고른 낱말을 세계의 생각으로
  async function addFromText(text) {
    const name = text.replace(/\s+/g, ' ').trim().slice(0, 60), w = worldNow();
    if (!name) return;
    if (!w) return app.toast('이 작품에 아직 세계가 없어요', '세계 더하기', joinWorld);
    const same = w.items().find(i => i.name.trim() === name);
    if (same) return showItem(same.id);
    const kind = !w.file.novel ? null : await app.choose('.w-kindpick', '분류', end => [h('b', { text: `'${name}' 추가하기` }), h('p', { text: `${w.title()}의 어디에 넣을까요?` }),
      h('div.w-chips', {}, ...Object.entries(K).map(([k, v]) => h('button.w-chip', { onclick: () => end(k) }, v.name)))]);
    if (w.file.novel && !kind || !main.isConnected || w.closed) return;
    const i = w.add({ kind, name }, 'studio');
    saver.mark(); drawNames(); drawSide(); drawGraphs(); showItem(i.id);
    app.toast(`'${name}' 추가했어요`);
  }
  const addPart = () => { const p = newPart('', ''); p.notes = []; parts.push(p); saver.touch(); open('p:' + p.id, () => main.querySelector('.w-parttitle').focus()); };
  const swapPart = (a, b) => { [parts[a], parts[b]] = [parts[b], parts[a]]; saver.touch(); refresh(); };
  async function dropPart(p) {
    const i = parts.indexOf(p);
    if (count([p]) && !await app.sure(`'${partName(p, i)}' 챕터를 지울까요?`, '오른쪽의 지난 버전에서 되돌릴 수 있어요.')) return;
    await saver.keep();
    parts.splice(parts.indexOf(p), 1);
    saver.rebase(); saver.touch(); refresh();
  }

  // ── 첨삭. 본문 안에 넣지 않고, 문단 아래를 벌려 그 자리에 얹음 ──
  let frame = 0;
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(placeNotes); };
  function placeNotes() {
    const p = partNow();
    if (!p || !body || !page.isConnected) return;
    body.el.querySelectorAll('[style*="margin-bottom"]').forEach(b => { b.style.marginBottom = ''; if (!b.getAttribute('style')) b.removeAttribute('style'); });
    const shown = p.notes.filter(n => body.anchors(n.id).length);
    for (const [k, c] of cards) if (!shown.some(n => n.id === k)) { c.remove(); cards.delete(k); }
    const groups = new Map();
    for (const n of shown) {
      if (!cards.has(n.id)) { const c = noteCard(p, n); cards.set(n.id, c); notesBox.append(c); }
      const b = body.anchors(n.id).at(-1).closest('p,h2,h3,blockquote,li') ?? body.el;
      groups.set(b, [...(groups.get(b) ?? []), cards.get(n.id)]);
    }
    for (const [b, list] of groups) b.style.marginBottom = list.reduce((s, c) => s + c.offsetHeight + 6, 14) + 'px';
    const top = page.getBoundingClientRect().top;
    for (const [b, list] of groups) {
      let y = b.getBoundingClientRect().bottom - top + 4;
      for (const c of list) { c.style.top = y + 'px'; y += c.offsetHeight + 6; }
    }
    if (ui.tool === 'note') drawRight();
  }
  const redoCard = (p, n, edit) => { cards.get(n.id)?.remove(); const c = noteCard(p, n, edit); cards.set(n.id, c); notesBox.append(c); placeNotes(); return c; };
  function noteCard(p, n, edit = false) {
    const c = h('div.w-note', { 'data-n': n.id });
    const drop = () => { body.dropNote(n.id); placeNotes(); };
    if (!edit) {
      c.append(ic('enter'), h('div.w-notetext', {}, h('p', { text: n.text || '의견 없음' }), n.fix ? h('p.w-fix', { text: n.fix }) : null),
        h('div.w-notetools', {},
          n.fix ? h('button.w-textbtn', { title: '밑줄 친 글을 고친 문장으로 바꾸기', onclick: () => { body.applyNote(n.id, n.fix); placeNotes(); } }, ic('check'), h('span', { text: '적용' })) : null,
          tool('pen', '첨삭 고치기', () => redoCard(p, n, true).querySelector('textarea').focus()), tool('trash', '첨삭 지우기', drop)));
      return c;
    }
    const field = (hint, value) => { const t = h('textarea.w-input', { rows: 1, placeholder: hint, 'aria-label': hint, spellcheck: 'false' }); t.value = value; t.addEventListener('input', later); return t; };
    const text = field('의견', n.text), fix = field('고친 문장 (없어도 돼요)', n.fix);
    const save = () => {
      if (!text.value.trim() && !fix.value.trim()) return drop();
      n.text = text.value.trim(); n.fix = fix.value.trim();
      saver.touch(); redoCard(p, n);
    };
    const cancel = () => { if (!n.text && !n.fix) drop(); else redoCard(p, n); };
    c.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
      if (e.key === 'Escape') { e.stopPropagation(); cancel(); }
    });
    c.append(ic('enter'), h('div.w-notetext', {}, text, fix,
      h('div.w-buttons', {}, h('button.w-btn', { text: '취소', onclick: cancel }), h('button.w-btn.main', { text: '달기', onclick: save }))));
    return c;
  }
  function addNote() {
    if (!body?.picked()) return app.toast('첨삭할 문장을 먼저 선택해 주세요');
    const p = partNow(), n = { id: uid(), text: '', fix: '' };
    p.notes.push(n);
    body.addNote(n.id);
    body.menu.hidden = true;
    redoCard(p, n, true).querySelector('textarea').focus({ preventScroll: true });
  }

  // ── 세계. 왼쪽에서 고른 세계(worldNow) 하나를 목록과 관계도로 ──
  function addItem(kind) {
    const w = worldNow(), i = w.add({ kind }, 'studio');
    saver.mark();
    if (inWorld()) { if (view3d?.api) view3d.api.go(i.id, true); } else open('i:' + i.id, () => main.querySelector('.w-parttitle').focus());
  }
  async function dropItem(i) {
    const w = ownerOf(i), under = w.below(i).length - 1;
    if ((i.name || i.text || under) && !await app.sure(`'${i.name || '이름 없음'}' 항목을 지울까요?`, under ? `아래에 이어진 ${under}개와 관계도 같이 지워져요.` : '이어진 관계도 같이 지워져요.')) return;
    const undo = w.drop(i, 'studio');
    saver.mark(); refresh();
    app.toast('지웠어요', '되돌리기', () => { if (undo() && main.isConnected) openItem(i.id); });
  }
  const linkText = async (a, b) => {
    const w = worlds.find(x => x.node(a)), name = x => w.node(x)?.name || '이름 없음';
    const label = await app.ask(`${name(a)}와(과) ${name(b)}의 관계`, { hint: '예: 친구, 아버지, 협연', ok: '잇기', max: 20 });
    if (label === null || w.closed || !w.node(a) || !w.node(b)) return;
    const old = w.doc.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    if (old) old.label = label; else w.doc.links.push({ id: uid(), a, b, label });
    touchWorld(w); drawGraphs(); if (itemOf(ui.active)) drawMain();
  };
  // 관계도가 보는 것. 3D에서 만들어 아직 자리가 없는 점은 빈 곳에 놓음
  const flat = {
    get items() {
      const all = worldNow()?.items() ?? [];
      for (const n of all) if (K[n.kind]?.color && n.x == null) Object.assign(n, freeSpot(all));
      return all;
    },
    get links() { return worldNow()?.doc.links ?? []; },
  };
  const makeGraph = () => createGraph(app, flat, K, { onOpen: openItem, onMove: () => { touchWorld(worldNow()); drawGraphs(); }, onLink: linkText });
  const drawGraphs = () => { small?.draw(); big?.draw(); };
  const setNovel = async on => { await worldNow().set({ novel: on }, 'studio-novel'); if (!inWorld()) drawMain(); };

  function drawItem(i) {
    const w = ownerOf(i), novel = w.file.novel, kind = novel ? K[i.kind] : null;
    const head = h('input.w-parttitle', { placeholder: `${kind?.name ?? '생각'} 이름`, 'aria-label': '이름', maxlength: 60, spellcheck: 'false' });
    head.value = i.name;
    const text = h('textarea.w-itemtext', { placeholder: kind?.hint ?? '떠오르는 대로 적어 두세요', 'aria-label': '설명', spellcheck: 'false' });
    text.value = i.text;
    head.addEventListener('input', () => { i.name = head.value; delete i.fresh; touchWorld(w); drawTabs(); drawSide(); });
    head.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.focus(); } });
    text.addEventListener('input', () => { i.text = text.value; delete i.fresh; touchWorld(w); });
    const group = (name, ...kids) => h('section.w-group', {}, h('h3', { text: name }), ...kids);
    const extra = [];
    // 3D에서 이어진 위와 아래
    const near = [i.parent !== 'root' ? w.node(i.parent) : null, ...w.kids(i.id)].filter(Boolean);
    if (near.length) extra.push(group('3D에서 이어진 것', h('div.w-chips', {}, ...near.map(x => h('button.w-chip', { text: x.name.trim() || '이름 없음', onclick: () => open('i:' + x.id) })))));
    const links = w.doc.links.filter(l => l.a === i.id || l.b === i.id);
    if (kind?.color || links.length) {
      const others = w.items().filter(x => x !== i && K[x.kind]?.color && !links.some(l => l.a === x.id || l.b === x.id));
      const pick = h('select.w-input', { 'aria-label': '이을 항목' }, h('option', { value: '', text: others.length ? '+ 관계 잇기' : '이을 항목이 없어요' }), ...others.map(x => h('option', { value: x.id, text: x.name || '이름 없음' })));
      pick.addEventListener('change', () => { const to = pick.value; pick.value = ''; if (to) linkText(i.id, to); });
      extra.push(group('관계', ...links.map(l => {
        const o = w.node(l.a === i.id ? l.b : l.a);
        return h('div.w-relation', {}, h('button.w-textbtn', { onclick: () => open('i:' + o.id) }, dot(o.kind), h('span', { text: o.name || '이름 없음' })),
          h('button.w-link', { text: l.label || '관계 적기', title: '눌러서 바꾸기', onclick: () => linkText(i.id, o.id) }),
          tool('close', '관계 끊기', () => { w.doc.links = w.doc.links.filter(x => x !== l); touchWorld(w); drawGraphs(); drawMain(); }));
      }), pick));
    }
    const seen = placesOf(i);
    if (seen.length) extra.push(group('나오는 챕터', h('div.w-chips', {}, ...seen.map(s => h('button.w-chip', { text: s.text, onclick: s.run })))));
    main.replaceChildren(h('div.w-pagescroll', {}, h('article.w-page.w-itempage', {},
      h('div.w-chips', {}, ...(novel ? Object.entries(K) : []).map(([k, v]) => chip(app, v.name, i.kind === k, () => { w.setKind(i, k, 'studio'); saver.mark(); refresh(); })),
        h('button.w-textbtn.w-see', { title: '세계에서 이 생각으로 가기', onclick: () => goItem(i.id) }, ic('planet'), h('span', { text: '세계에서 보기' })),
        h('button.w-link.w-danger', { text: '지우기', onclick: () => dropItem(i) })),
      head, text, ...extra)));
  }

  // ── 왼쪽 ──
  const sides = { files: ['챕터', sideFiles], world: ['세계', sideWorld], search: ['찾기', sideSearch] };

  const fold = (key, name, count, add, rows) => {
    const shutNow = ui.shut.includes(key);
    return h('section.w-fold-box', {}, h('div.w-foldhead', {},
      h('button', { 'aria-expanded': String(!shutNow), onclick: () => { ui.shut = shutNow ? ui.shut.filter(x => x !== key) : [...ui.shut, key]; saveUi(); drawSide(); } },
        ic(shutNow ? 'next' : 'down'), h('span', { text: name }), h('small', { text: count || '' })),
      add ? tool('plus', `새 ${name}`, add) : null), ...(shutNow ? [] : rows));
  };
  const row = (key, icon, name, note, ...tools) => rowOf(key === ui.active, () => open(key), icon, name, note, ...tools);
  const rowOf = (on, run, icon, name, note, ...tools) => h('div.w-row', { 'aria-current': on ? 'true' : null },
    h('button.w-item', { onclick: run }, icon, h('span', { text: name }), note ? h('small', { text: note }) : null), ...tools);

  function sideWorld() {
    const w = worldNow();
    if (!lib) return [h('p.w-empty', { text: '세계를 열 수 없어요' })];
    if (!w) return [h('div.w-ai', {}, ic('planet'), h('p', { text: '아직 세계가 없어요. 새로 만들거나, 책장에 있는 세계를 이 작품에 더해 보세요.' }), h('button.w-btn.main', { text: '세계 더하기', onclick: joinWorld }))];
    // 이 작품의 세계들. 누르면 그 세계가 열리고, 아래 목록과 관계도도 그 세계 것으로
    const head = [h('div.w-folds.w-worlds', {}, fold('worlds', '이 작품의 세계', worlds.length, joinWorld, worlds.map(x => {
      const el = rowOf(x === w && inWorld() && w.here === 'root', () => { x.here = 'root'; if (view3d?.w === x) view3d.api?.go('root'); else pickWorld(x); }, ic('planet'), x.title(), `생각 ${x.items().length}개`,
        only && worlds.length === 1 ? null : tool('close', '이 작품에서 빼기', () => cutWorld(x)));
      el.classList.toggle('w-now', x === w);
      return el;
    }))),
      h('button.w-switch', { 'aria-pressed': String(!!w.file.novel), title: '세계 배경, 스토리, 인물, 장소, 개념으로 나눠서 보기', onclick: () => setNovel(!w.file.novel) }, h('i'), h('span', { text: '소설 매니지먼트' }))];
    // 다른 생각 아래에 이어진 것은 위의 이름을 옆에 적음
    const rows = all => all.map(i => rowOf(inWorld() ? w.here === i.id : ui.active === 'i:' + i.id, () => openItem(i.id), dot(w.file.novel ? i.kind : null), i.name.trim() || '이름 없음', i.parent === 'root' ? null : w.node(i.parent)?.name));
    const all = w.items();
    if (!w.file.novel) return [...head, h('div.w-folds', {}, fold('all', '생각', all.length, () => addItem(null), rows(all)))];
    if (!small) small = makeGraph();
    small.draw();
    const rest = all.filter(i => !K[i.kind]);
    return [...head, h('div.w-smallgraph', {}, small.el, long ? tool('big', '관계도 크게 보기', () => open('graph')) : null),
      h('div.w-folds', {}, ...Object.entries(K).map(([k, v]) => { const mine = all.filter(i => i.kind === k); return fold(k, v.name, mine.length, () => addItem(k), rows(mine)); }),
        rest.length ? fold('rest', '분류 안 함', rest.length, null, rows(rest)) : null)];
  }
  async function sideFiles() {
    const others = (await data.list()).filter(p => p.id !== id && p.type === type);
    return [h('div.w-folds', {},
      fold('parts', '챕터', parts.length, addPart, parts.map((p, i) => row('p:' + p.id, h('em', { text: numOf(i) }), partName(p, i), num(count([p])),
        i > 0 ? tool('up', '위로', () => swapPart(i, i - 1)) : null, i < parts.length - 1 ? tool('down', '아래로', () => swapPart(i, i + 1)) : null,
        parts.length > 1 ? tool('trash', '지우기', () => dropPart(p)) : null))),
      fold('others', '다른 긴 글', others.length, null, others.map(p => h('button.w-item', { onclick: () => app.go(p.id) }, ic('book'), h('span', { text: nameOf(p) }), h('small', { text: when(p.at) })))))];
  }
  let word = '';
  function sideSearch() {
    const out = h('div.w-folds');
    const input = h('input.w-input', { placeholder: '원고와 세계에서 찾기', 'aria-label': '찾기', type: 'search' });
    input.value = word;
    const run = () => {
      word = input.value;
      const w = word.trim().toLowerCase();
      if (!w) { out.replaceChildren(); return; }
      const bits = (text, key) => {
        const low = text.toLowerCase(), res = [];
        for (let i = low.indexOf(w); i >= 0 && res.length < 30; i = low.indexOf(w, i + w.length)) {
          res.push(h('button.w-item.w-hit', { onclick: () => open(key, () => { if (partOf(key)) body?.find(word.trim()); }) },
            h('span', {}, text.slice(Math.max(0, i - 12), i), h('mark', { text: text.slice(i, i + w.length) }), text.slice(i + w.length, i + w.length + 40))));
        }
        return res;
      };
      const found = [...parts.map(p => ['p:' + p.id, bits(toText(p.html).replace(/\n/g, ' '), 'p:' + p.id)]),
        ...worlds.flatMap(w => w.items()).map(i => ['i:' + i.id, bits(`${i.name} ${i.text}`.replace(/\n/g, ' '), 'i:' + i.id)])].filter(([, r]) => r.length);
      out.replaceChildren(...found.map(([key, r]) => h('section.w-fold-box', {}, h('div.w-foldhead', {}, h('button', { onclick: () => open(key) }, iconOf(key), h('span', { text: nameOfKey(key) }), h('small', { text: r.length }))), ...r)),
        ...(found.length ? [] : [h('p.w-empty', { text: '찾는 말이 없어요' })]));
    };
    input.addEventListener('input', run);
    run();
    return [h('div.w-pad', {}, input), out];
  }
  // 작품 정보 칸에서 하는 일
  function infoDoes(redraw) {
    return {
      setType: async k => {
        if (long && parts.length > 1) {
          const ok = await app.sure('챕터를 하나로 이을까요?', '챕터 제목은 글 속 제목으로 남아요. 세계도 그대로예요.', '잇기');
          if (!ok) return;
        }
        await flushWorld();
        await saver.swap({ title, type: k, parts: long ? joinParts(parts) : parts });
        reopen();
      },
      onFont: () => { font(); later(); }, redraw,
      remove: async () => { await saver.flush(); await flushWorld(); removePiece(app, data, { ...piece, title }, gone); },
    };
  }
  let deleted = false;
  const gone = () => { if (deleted) return reopen(); deleted = true; saver.stop(); app.go(); };

  let sideTurn = 0;
  const leftOn = () => ui.left && (long || inWorld());
  // force가 아니면, 찾기처럼 입력하던 칸은 다시 그리지 않음
  async function drawSide(force = false) {
    if (!leftOn()) return;
    const k = inWorld() ? 'world' : ui.side;
    if (!force && k === 'search') return;
    const my = ++sideTurn, inside = await sides[k][1]();
    if (my !== sideTurn) return;
    const y = side.querySelector('.w-sidebody')?.scrollTop ?? 0, same = side.dataset.k === k;
    side.dataset.k = k;
    side.replaceChildren(...(inWorld() ? [] : [h('div.w-sidetabs', { role: 'tablist' }, ...Object.entries(sides).map(([x, [name]]) =>
      h('button', { role: 'tab', text: name, 'aria-selected': String(x === k), onclick: async () => { ui.side = x; saveUi(); await drawSide(true); if (x === 'search') side.querySelector('input')?.focus(); } })))]), h('div.w-sidebody', {}, ...inside));
    if (same) side.querySelector('.w-sidebody').scrollTop = y;
  }

  // ── 오른쪽 ──
  const tools = { note: ['첨삭', rightNotes], item: ['세계', rightItem], memo: ['메모', () => memoView(app, { insert: t => body ? body.insertAfter(t) : app.toast('챕터를 먼저 열어 주세요'), redraw: drawRight })],
    old: ['지난 버전', () => oldView(app, data, id, { restore: async v => { await flushWorld(); await saver.swap(v); await reopen(); app.toast('지난 버전으로 되돌렸어요'); } })],
    ai: ['AI', rightAI],
    // 위쪽 줄의 버튼으로 여는 것
    out: ['내보내기', () => outView(app, now, () => fontOf(app, piece))],
    info: ['작품 정보', () => infoView(app, data, piece, infoDoes(() => drawRight()))] };
  const extra = ['out', 'info'];
  function rightNotes() {
    const list = parts.flatMap(p => alive(p).map(n => [p, n]));
    return [...list.map(([p, n]) => h('button.w-box.w-press', { onclick: () => open('p:' + p.id, () => body.anchors(n.id)[0]?.scrollIntoView({ block: 'center' })) },
      long ? h('small', { text: nameOfKey('p:' + p.id) }) : null, h('span.w-red', { text: n.text || '의견 없음' }), n.fix ? h('span', { text: n.fix }) : null)),
      ...(list.length ? [] : [h('p.w-empty', { text: '원고에서 문장을 선택하고 첨삭을 누르면, 문장 아래에 빨간 글씨로 의견이 달려요' })])];
  }
  // 글을 쓰면서 보는 세계의 생각 하나. 여기서 바로 고칠 수 있음
  function rightItem() {
    const w = worlds.find(w => ui.item !== 'root' && w.node(ui.item)) ?? worldNow(), i = w?.items().find(n => n.id === ui.item);
    if (!w) return [h('div.w-ai', {}, ic('planet'), h('p', { text: '세계를 더하면 인물과 장소를 여기서 보면서 쓸 수 있어요.' }), lib ? h('button.w-btn.main', { text: '세계 더하기', onclick: joinWorld }) : null)];
    const list = h('section.w-group', {}, h('h3', { text: w.title() }), h('div.w-chips', {}, ...w.items().map(n => chip(app, n.name.trim() || '이름 없음', n === i, () => showItem(n.id)))),
      w.items().length ? null : h('p.w-hint', { text: '아직 생각이 없어요. 글에서 이름을 선택하고 세계에 추가를 눌러 보세요.' }));
    if (!i) return [h('p.w-hint', { text: '글에서 점선이 있는 이름을 누르거나, 아래에서 골라 주세요.' }), list];
    const name = h('input.w-itemname', { 'aria-label': '이름', placeholder: '이름', maxlength: 60, spellcheck: 'false' }), text = h('textarea.w-itemnote', { 'aria-label': '설명', placeholder: (w.file.novel && K[i.kind]?.hint) || '떠오르는 대로 적어 두세요', spellcheck: 'false' });
    name.value = i.name; text.value = i.text;
    name.addEventListener('input', () => { i.name = name.value; delete i.fresh; touchWorld(w); drawTabs(); drawSide(); clearTimeout(nameTimer); nameTimer = setTimeout(drawNames, 350); });
    text.addEventListener('input', () => { i.text = text.value; delete i.fresh; touchWorld(w); });
    const links = w.doc.links.filter(l => l.a === i.id || l.b === i.id).map(l => [l, w.node(l.a === i.id ? l.b : l.a)]).filter(([, o]) => o);
    return [h('section.w-person', {}, h('small', { text: (w.file.novel && K[i.kind]?.name) || '생각' }), name, text,
      links.length ? h('div.w-chips', {}, ...links.map(([l, o]) => h('button.w-chip', { text: `${o.name.trim() || '이름 없음'}${l.label ? ` · ${l.label}` : ''}`, onclick: () => showItem(o.id) }))) : null,
      h('button.w-btn', { onclick: () => goItem(i.id) }, ic('planet'), h('span', { text: '세계에서 보기' }))), list];
  }
  function rightAI() { return [h('div.w-ai', {}, ic('spark'), h('p', { text: 'AI는 아직 연결되지 않았어요. 나중에 여기에서 첨삭, 피드백, 세계 정리를 부탁할 수 있게 할 거예요.' }))]; }
  let rightTurn = 0;
  const rightOn = () => inWorld() ? ui.info : ui.right;      // 세계에서는 3D 안에 메모 칸이 있어서 작품 정보만
  async function drawRight() {
    if (!rightOn()) return;
    const now = inWorld() ? 'info' : tools[ui.tool] ? ui.tool : 'note';
    const my = ++rightTurn, inside = await tools[now][1]();
    if (my !== rightTurn) return;
    right.replaceChildren(h('div.w-righttabs', { role: 'tablist' }, ...Object.entries(tools).filter(([k]) => inWorld() ? k === 'info' : !extra.includes(k) || k === now).map(([k, [name]]) =>
      h('button', { role: 'tab', text: name, 'aria-selected': String(now === k), onclick: () => openTool(k) }))), h('div.w-rightbody', {}, ...inside.filter(Boolean)));
    right.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const openTool = k => { if (inWorld()) ui.info = true; else { ui.tool = k; ui.right = true; } saveUi(); layout(); drawRight(); };

  // ── 틀 ──
  const docName = h('input.w-docname', { placeholder: '작품 제목', 'aria-label': '작품 제목', maxlength: 100, spellcheck: 'false' });
  docName.value = title;
  const setTitle = t => {
    title = t;
    if (docName.value !== t) docName.value = t;
    if (only) { worlds[0]?.set({ name: t }, 'studio-name'); drawSide(); }
    saver.touch();
  };
  docName.addEventListener('input', () => { setTitle(docName.value); const head = !long && partNow() && main.querySelector('.w-parttitle'); if (head) head.value = title; });
  docName.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) body?.focus(); });
  const outTool = tool('out', '내보내기', () => openTool('out'));
  const infoTool = tool('gear', '작품 정보', () => { if (inWorld() ? ui.info : ui.right && ui.tool === 'info') { if (inWorld()) ui.info = false; else ui.right = false; saveUi(); layout(); } else openTool('info'); });
  // 저장 버튼: 바로 저장하고 지금 모습을 지난 버전으로 남김 (이 작품의 세계도)
  async function saveAll() {
    try {
      await saver.keep(); await Promise.all(worlds.map(w => w.keep()));
      state.textContent = '저장됨';
      app.toast('저장했어요. 지난 버전에도 남겼어요');
    } catch { app.toast('저장하지 못했어요. 저장 공간이 부족할 수 있어요'); }
    if (ui.tool === 'old') drawRight();
  }
  const saveButton = h('button.w-btn.ink.w-save', { title: '저장하고 지난 버전으로 남기기 (Ctrl+S)', onclick: saveAll }, ic('save'), h('span', { text: '저장' }));
  // 글 | 세계. 세계가 없으면 만들거나 고르고, 글이 없으면 글 종류를 골라 시작함
  const modes = [['text', 'pen', '글'], ['world', 'planet', '세계']].map(([k, icon, name]) => h('button', { 'data-mode': k, onclick: () => setMode(k) }, ic(icon), h('span', { text: name })));
  const leftTool = tool('left', '왼쪽 칸 접기/펴기', () => { ui.left = !ui.left; saveUi(); layout(); drawSide(true); });
  const rightTool = tool('right', '오른쪽 칸 접기/펴기', () => { ui.right = !ui.right; saveUi(); layout(); drawRight(); });
  const bar = h('header.w-titlebar', {}, h('div', {}, tool('back', '책장으로', () => app.go()), docName),
    lib ? h('div.w-modes', { role: 'group', 'aria-label': '글과 세계' }, ...modes) : h('i'), h('div', {}, leftTool, rightTool, outTool, infoTool, saveButton));

  // 칸 사이를 끌어서 너비 바꾸기
  const split = (k, sign, min, max) => {
    const el = h('i.w-split');
    let from = null;
    el.addEventListener('pointerdown', e => { from = { x: e.clientX, w: ui[k] }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { if (from) { ui[k] = Math.max(min, Math.min(max, from.w + (e.clientX - from.x) * sign)); layout(); } });
    el.addEventListener('pointerup', () => { from = null; saveUi(); });
    return el;
  };
  const splitL = split('lw', 1, 200, 460), splitR = split('rw', -1, 230, 460);
  const tabLine = h('div.w-tabline', {}, tabs, tabToggle);
  const studio = h('div.w-studio', {}, side, splitL, h('section.w-center', {}, tabLine, tabs2, main), splitR, right);
  studio.classList.toggle('w-two', !long);
  function layout() {
    side.hidden = splitL.hidden = !leftOn();
    right.hidden = splitR.hidden = !rightOn();
    side.style.width = ui.lw + 'px'; right.style.width = ui.rw + 'px';
    leftTool.hidden = !long && !inWorld();
    rightTool.hidden = outTool.hidden = inWorld();
    studio.classList.toggle('w-in-world', inWorld());
  }
  const resized = new ResizeObserver(later);      // 칸 너비가 바뀌면 줄도 바뀌므로 첨삭 자리를 다시
  resized.observe(main);

  function drawStatus() {
    const p = partNow();
    notesNum.hidden = inWorld();
    if (inWorld()) { place.textContent = `생각 ${worldNow()?.items().length ?? 0}개`; chars.textContent = ''; return; }
    place.textContent = p && long ? `챕터 ${numOf(parts.indexOf(p))} / ${numOf(parts.length - 1)}` : '';
    notesNum.textContent = `첨삭 ${parts.reduce((n, x) => n + alive(x).length, 0)}`;
    chars.textContent = !long ? num(count(parts)) + '자' : (p ? `이 챕터 ${num(count([p]))}자 · ` : '') + `전체 ${num(count(parts))}자`;
  }
  const onKey = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveAll(); }
    if (e.key === 'Escape' && !e.isComposing && !document.querySelector('dialog[open]')) {
      // 떠 있는 것부터 하나씩 닫음
      if (body && !body.menu.hidden) body.menu.hidden = true; else if (!look.box.hidden) look.toggle(false); else setFocus(false);
    }
  };
  document.addEventListener('keydown', onKey);
  app.memos.onChange(() => { if (ui.tool === 'memo' && right.isConnected) drawRight(); });

  const frameEl = h('div.w-frame', {}, bar, studio, h('footer.w-status', {}, place, notesNum, h('i.w-push'), state, chars, goal), focusTools);
  root.replaceChildren(frameEl);
  layout(); drawTabs(); drawMain(); drawStatus();
  await drawSide(true); await drawRight();
  if (!title) (long || only ? docName : main.querySelector('.w-parttitle'))?.focus();

  return async () => {
    document.removeEventListener('keydown', onKey);
    app.full(false);
    close3d();
    resized.disconnect(); cancelAnimationFrame(frame); clearTimeout(nameTimer);
    body?.destroy(); big?.destroy(); small?.destroy();
    await Promise.all(worlds.map(w => w.close()));
    await saver.close(!piece.worlds?.length);
  };
}
