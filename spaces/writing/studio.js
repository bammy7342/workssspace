// 글 쓰는 화면. 긴 글 = 왼쪽(세계·챕터·찾기) + 가운데 원고 탭 + 오른쪽(첨삭·메모·지난 버전·AI). 짧은 글과 정리하는 글은 왼쪽 없이 두 칸
import { config } from './config.js';
import { count, toText } from './text.js';
import { newPart, uid, nameOf, num, when } from './data.js';
import { titleBar } from './ui.js';
import { createBody } from './body.js';
import { createSaver } from './saver.js';
import { createGraph, freeSpot } from './graph.js';
import { memoView, oldView, outView, infoView, goalButton, removePiece, fontOf, joinParts, partName, numOf, chip } from './panels.js';

const WIDE = { three: 1000, two: 700 };      // 앱 화면이 이보다 좁으면 처음에 오른쪽 칸을 접어 둠(px)

export async function renderStudio(root, app, data, piece, reopen) {
  const { h, ic, tool } = app;
  const { id, type } = piece;
  const K = config.kinds;
  const long = type === 'long';
  const parts = await data.doc(id), world = await data.world(id);
  let title = piece.title;
  // 글이 지워져 밑줄이 없어진 첨삭은 열 때 정리
  const alive = p => (p.notes ?? []).filter(n => p.html.includes(`"#n-${n.id}"`));
  parts.forEach(p => { p.notes = alive(p); });
  const now = () => ({ title, type, parts });

  // 화면 상태. tabs의 'p:'는 챕터, 'i:'는 세계 항목, 'graph'는 큰 관계도
  const ui = { tabs: ['p:' + parts[0].id], active: 'p:' + parts[0].id, side: 'world', left: true, right: root.clientWidth >= (long ? WIDE.three : WIDE.two), tool: 'note', lw: 260, rw: 290, shut: [], ...await data.ui(id, {}) };
  const saveUi = () => data.setUi(id, ui);
  const partOf = key => parts.find(p => 'p:' + p.id === key);
  const itemOf = key => world.items.find(i => 'i:' + i.id === key);
  const real = key => key === 'graph' || partOf(key) || itemOf(key);
  const tidy = () => {
    ui.tabs = ui.tabs.filter(real);
    if (!real(ui.active) || !ui.tabs.includes(ui.active)) ui.active = ui.tabs.at(-1) ?? null;
  };
  if (!long) { ui.active = 'p:' + parts[0].id; ui.tabs = [ui.active]; }
  if (long && ['out', 'info'].includes(ui.tool)) ui.tool = 'note';      // 긴 글에서는 왼쪽에 있는 것
  tidy();

  const state = h('span', { role: 'status' }), chars = h('span'), place = h('span'), notesNum = h('button.w-stat', { onclick: () => openTool('note') });
  const goal = await goalButton(app, data);
  const saver = await createSaver(data, piece, now, { onState: t => { state.textContent = t; }, onToday: goal.set });
  let worldTimer = 0;
  const flushWorld = async () => { if (!worldTimer) return; clearTimeout(worldTimer); worldTimer = 0; await data.saveWorld(id, world); };
  const touchWorld = () => { saver.mark(); clearTimeout(worldTimer); worldTimer = setTimeout(flushWorld, 400); };
  addEventListener('pagehide', flushWorld);

  const tabs = h('div.w-tabs', { role: 'tablist' }), main = h('div.w-main'), side = h('aside.w-side'), right = h('aside.w-right-side');
  let body = null, page = null, notesBox = null, big = null, small = null;
  const cards = new Map();       // 첨삭 id → 화면에 있는 칸

  // ── 탭 ──
  const nameOfKey = key => {
    if (key === 'graph') return '관계도';
    const p = partOf(key);
    if (p) return `${numOf(parts.indexOf(p))} ${partName(p, parts.indexOf(p))}`;
    return itemOf(key).name || '이름 없음';
  };
  const dot = kind => { const d = K[kind].color ? h('i.w-dot') : ic(K[kind].icon); if (K[kind].color) d.style.background = K[kind].color; return d; };
  const iconOf = key => key === 'graph' ? ic('world') : partOf(key) ? ic('pen') : dot(itemOf(key).kind);
  function drawTabs() {
    tabs.replaceChildren(...ui.tabs.map(key => {
      const t = h('div.w-tab', { 'aria-selected': String(key === ui.active) },
        h('button.w-tabname', { role: 'tab', onclick: () => open(key) }, iconOf(key), h('span', { text: nameOfKey(key) })),
        tool('close', `${nameOfKey(key)} 탭 닫기`, () => shut(key)));
      t.addEventListener('auxclick', e => { if (e.button === 1) shut(key); });      // 가운데 버튼 = 닫기
      return t;
    }));
    tabs.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function open(key, then) {
    if (!ui.tabs.includes(key)) ui.tabs.splice(ui.tabs.indexOf(ui.active) + 1, 0, key);
    ui.active = key;
    saveUi(); drawTabs(); drawMain(); drawSide(); drawStatus();
    then?.();
  }
  function shut(key) {
    const i = ui.tabs.indexOf(key);
    ui.tabs = ui.tabs.filter(k => k !== key);
    if (ui.active === key) ui.active = ui.tabs[i] ?? ui.tabs[i - 1] ?? null;
    saveUi(); drawTabs(); drawMain(); drawSide(); drawStatus();
  }
  const refresh = () => { tidy(); saveUi(); drawTabs(); drawMain(); drawSide(); drawStatus(); if (ui.tool === 'note') drawRight(); };

  // ── 가운데 ──
  function drawMain() {
    body?.destroy(); big?.destroy();
    body = big = page = notesBox = null; cards.clear();
    const key = ui.active;
    if (!key) {
      main.replaceChildren(h('div.w-blank', {}, ic('pen'), h('p', { text: '왼쪽에서 챕터나 세계 항목을 누르면 여기에 열려요' }),
        h('button.w-btn', { text: '첫 챕터 열기', onclick: () => open('p:' + parts[0].id) })));
    } else if (key === 'graph') {
      big = makeGraph();
      main.replaceChildren(big.el);
    } else if (partOf(key)) drawPart(partOf(key));
    else drawItem(itemOf(key));
  }

  const font = () => main.style.setProperty('--w-font', fontOf(app, piece).css);
  font();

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
      html: p.html, onNote: addNote,
      onInput: html => { p.html = html; saver.touch(); drawStatus(); later(); },
    });
    const go = d => open('p:' + parts[i + d].id);
    const bar = h('div.w-toolbar', { role: 'toolbar', 'aria-label': '원고 도구' },
      tool('undo', '되돌리기 (Ctrl+Z)', body.undo), tool('redo', '다시 하기 (Ctrl+Y)', body.redo), h('i.w-sep'),
      tool('clock', '지난 버전', () => openTool('old')), tool('memo', '메모 보기', () => openTool('memo')), h('i.w-sep'),
      h('button.w-textbtn', { title: '고른 문장에 밑줄을 긋고 의견을 달아요', onclick: addNote }, ic('note'), h('span', { text: '첨삭 달기' })));
    bar.addEventListener('pointerdown', e => e.preventDefault());      // 고른 글씨가 풀리지 않게
    bar.addEventListener('mousedown', e => e.preventDefault());
    notesBox = h('div.w-notes');
    page = h('article.w-page', {},
      !long ? null : h('div.w-nav', {}, tool('prev', '앞 챕터', () => go(-1), i ? {} : { disabled: '' }), h('span', { text: numOf(i) }),
        i < parts.length - 1 ? tool('next', '다음 챕터', () => go(1)) : tool('plus', '새 챕터', addPart)),
      head, body.el, notesBox);
    const scroll = h('div.w-pagescroll', {}, page);
    scroll.addEventListener('scroll', () => { if (body && !body.menu.hidden) body.showMenu(); });
    main.replaceChildren(bar, scroll, body.menu);
    placeNotes();
    document.fonts.ready.then(() => placeNotes());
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

  // ── 세계 ──
  const byKind = k => world.items.filter(i => i.kind === k);
  function addItem(kind) {
    const i = { id: uid(), kind, name: '', text: '', ...freeSpot(world.items) };
    world.items.push(i);
    touchWorld();
    open('i:' + i.id, () => main.querySelector('.w-parttitle').focus());
  }
  async function dropItem(i) {
    if ((i.name || i.text) && !await app.sure(`'${i.name || '이름 없음'}' 항목을 지울까요?`, '이어진 관계도 같이 지워져요.')) return;
    const links = world.links.filter(l => l.a === i.id || l.b === i.id);
    world.items = world.items.filter(x => x !== i);
    world.links = world.links.filter(l => !links.includes(l));
    touchWorld(); refresh();
    app.toast('지웠어요', '되돌리기', () => { world.items.push(i); world.links.push(...links); touchWorld(); if (main.isConnected) open('i:' + i.id); else flushWorld(); });
  }
  const linkText = async (a, b) => {
    const name = x => world.items.find(i => i.id === x)?.name || '이름 없음';
    const label = await app.ask(`${name(a)}와(과) ${name(b)}의 관계`, { hint: '예: 친구, 아버지, 협연', ok: '잇기', max: 20 });
    if (label === null) return;
    const old = world.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    if (old) old.label = label; else world.links.push({ id: uid(), a, b, label });
    touchWorld(); drawGraphs(); if (itemOf(ui.active)) drawMain();
  };
  const makeGraph = () => createGraph(app, world, { onOpen: x => open('i:' + x), onMove: () => { touchWorld(); drawGraphs(); }, onLink: linkText });
  const drawGraphs = () => { small?.draw(); big?.draw(); };

  function drawItem(i) {
    const head = h('input.w-parttitle', { placeholder: `${K[i.kind].name} 이름`, 'aria-label': '이름', maxlength: 60, spellcheck: 'false' });
    head.value = i.name;
    const text = h('textarea.w-itemtext', { placeholder: K[i.kind].hint, 'aria-label': '설명', spellcheck: 'false' });
    text.value = i.text;
    head.addEventListener('input', () => { i.name = head.value; touchWorld(); drawTabs(); drawSide(); });
    head.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.focus(); } });
    text.addEventListener('input', () => { i.text = text.value; touchWorld(); });
    const group = (name, ...kids) => h('section.w-group', {}, h('h3', { text: name }), ...kids);
    const extra = [];
    if (K[i.kind].color) {
      const links = world.links.filter(l => l.a === i.id || l.b === i.id);
      const others = world.items.filter(x => x !== i && K[x.kind].color && !links.some(l => l.a === x.id || l.b === x.id));
      const pick = h('select.w-input', { 'aria-label': '이을 항목' }, h('option', { value: '', text: others.length ? '+ 관계 잇기' : '이을 항목이 없어요' }), ...others.map(x => h('option', { value: x.id, text: x.name || '이름 없음' })));
      pick.addEventListener('change', () => { const to = pick.value; pick.value = ''; if (to) linkText(i.id, to); });
      extra.push(group('관계', ...links.map(l => {
        const o = world.items.find(x => x.id === (l.a === i.id ? l.b : l.a));
        return h('div.w-relation', {}, h('button.w-textbtn', { onclick: () => open('i:' + o.id) }, dot(o.kind), h('span', { text: o.name || '이름 없음' })),
          h('button.w-link', { text: l.label, title: '눌러서 바꾸기', onclick: () => linkText(i.id, o.id) }),
          tool('close', '관계 끊기', () => { world.links = world.links.filter(x => x !== l); touchWorld(); drawGraphs(); drawMain(); }));
      }), pick));
    }
    const seen = i.name.trim() ? parts.filter(p => toText(p.html).includes(i.name.trim())) : [];
    if (seen.length) extra.push(group('나오는 챕터', h('div.w-chips', {}, ...seen.map(p => h('button.w-chip', { text: nameOfKey('p:' + p.id), onclick: () => open('p:' + p.id, () => body.find(i.name.trim())) })))));
    main.replaceChildren(h('div.w-pagescroll', {}, h('article.w-page.w-itempage', {},
      h('div.w-chips', {}, ...Object.entries(K).map(([k, v]) => chip(app, v.name, i.kind === k, () => { i.kind = k; touchWorld(); refresh(); })),
        h('button.w-link.w-danger', { text: '지우기', onclick: () => dropItem(i) })),
      head, text, ...extra)));
  }

  // ── 왼쪽 ──
  const sides = { world: ['세계', 'world', sideWorld], files: ['챕터', 'files', sideFiles], search: ['찾기', 'search', sideSearch], out: ['내보내기', 'out', () => outView(app, now, () => fontOf(app, piece))], info: ['글 정보', 'gear', sideInfo] };
  const act = k => tool(sides[k][1], sides[k][0], () => { if (ui.side === k) ui.left = !ui.left; else { ui.side = k; ui.left = true; } saveUi(); layout(); drawSide(true); }, { 'data-k': k });
  const activity = h('nav.w-activity', { 'aria-label': '왼쪽 칸 고르기' }, act('world'), act('files'), act('search'), h('i.w-push'), act('out'), act('info'));

  const fold = (key, name, count, add, rows) => {
    const shutNow = ui.shut.includes(key);
    return h('section.w-fold-box', {}, h('div.w-foldhead', {},
      h('button', { 'aria-expanded': String(!shutNow), onclick: () => { ui.shut = shutNow ? ui.shut.filter(x => x !== key) : [...ui.shut, key]; saveUi(); drawSide(); } },
        ic(shutNow ? 'next' : 'down'), h('span', { text: name }), h('small', { text: count || '' })),
      add ? tool('plus', `새 ${name}`, add) : null), ...(shutNow ? [] : rows));
  };
  const row = (key, icon, name, note, ...tools) => h('div.w-row', { 'aria-current': key === ui.active ? 'true' : null },
    h('button.w-item', { onclick: () => open(key) }, icon, h('span', { text: name }), note ? h('small', { text: note }) : null), ...tools);

  function sideWorld() {
    if (!small) small = makeGraph();
    small.draw();
    return [h('div.w-smallgraph', {}, small.el, tool('big', '관계도 크게 보기', () => open('graph'))),
      h('div.w-folds', {}, ...Object.entries(K).map(([k, v]) => fold(k, v.name, byKind(k).length, () => addItem(k),
        byKind(k).map(i => row('i:' + i.id, dot(k), i.name || '이름 없음')))))];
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
          res.push(h('button.w-item.w-hit', { onclick: () => open(key, () => { if (partOf(key)) body.find(word.trim()); }) },
            h('span', {}, text.slice(Math.max(0, i - 12), i), h('mark', { text: text.slice(i, i + w.length) }), text.slice(i + w.length, i + w.length + 40))));
        }
        return res;
      };
      const found = [...parts.map(p => ['p:' + p.id, bits(toText(p.html).replace(/\n/g, ' '), 'p:' + p.id)]),
        ...world.items.map(i => ['i:' + i.id, bits(`${i.name} ${i.text}`.replace(/\n/g, ' '), 'i:' + i.id)])].filter(([, r]) => r.length);
      out.replaceChildren(...found.map(([key, r]) => h('section.w-fold-box', {}, h('div.w-foldhead', {}, h('button', { onclick: () => open(key) }, iconOf(key), h('span', { text: nameOfKey(key) }), h('small', { text: r.length }))), ...r)),
        ...(found.length ? [] : [h('p.w-empty', { text: '찾는 말이 없어요' })]));
    };
    input.addEventListener('input', run);
    run();
    return [h('div.w-pad', {}, input), out];
  }
  async function sideInfo() {
    const name = h('input.w-input', { placeholder: '작품 제목', 'aria-label': '작품 제목', maxlength: 100 });
    name.value = title;
    name.addEventListener('input', () => setTitle(name.value));
    return [h('section.w-group', {}, h('h3', { text: '작품 제목' }), name), ...await infoView(app, data, piece, infoDoes(() => drawSide(true)))];
  }
  // 글 정보 칸에서 하는 일
  function infoDoes(redraw) {
    return {
      setType: async k => {
        if (long && (parts.length > 1 || world.items.length)) {
          const ok = await app.sure('챕터를 하나로 이을까요?', '챕터 제목은 글 속 제목으로 남아요. 세계는 보관되어 긴 글로 다시 바꾸면 나와요.', '잇기');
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
  // force가 아니면, 찾기와 글 정보처럼 입력하던 칸은 다시 그리지 않음
  async function drawSide(force = false) {
    if (!long || !ui.left) return;
    if (!force && ['search', 'info', 'out'].includes(ui.side)) return;
    const my = ++sideTurn, inside = await sides[ui.side][2]();
    if (my !== sideTurn) return;
    const y = side.querySelector('.w-sidebody')?.scrollTop ?? 0, same = side.dataset.k === ui.side;
    side.dataset.k = ui.side;
    side.replaceChildren(h('h2', { text: sides[ui.side][0] }), h('div.w-sidebody', {}, ...inside));
    if (same) side.querySelector('.w-sidebody').scrollTop = y;
    if (force && ui.side === 'search') side.querySelector('input').focus();
  }

  // ── 오른쪽 ──
  const tools = { note: ['첨삭', rightNotes], memo: ['메모', () => memoView(app, { insert: t => body ? body.insertAfter(t) : app.toast('챕터를 먼저 열어 주세요'), redraw: drawRight })],
    old: ['지난 버전', () => oldView(app, data, id, { restore: async v => { await flushWorld(); await saver.swap(v); await reopen(); app.toast('지난 버전으로 되돌렸어요'); } })],
    ai: ['AI', rightAI],
    // 왼쪽 칸이 없는 글은 위쪽 줄의 버튼으로 오른쪽에 엶
    out: ['내보내기', () => outView(app, now, () => fontOf(app, piece))],
    info: ['글 정보', () => infoView(app, data, piece, infoDoes(() => drawRight()))] };
  const extra = ['out', 'info'];
  function rightNotes() {
    const list = parts.flatMap(p => alive(p).map(n => [p, n]));
    return [...list.map(([p, n]) => h('button.w-box.w-press', { onclick: () => open('p:' + p.id, () => body.anchors(n.id)[0]?.scrollIntoView({ block: 'center' })) },
      long ? h('small', { text: nameOfKey('p:' + p.id) }) : null, h('span.w-red', { text: n.text || '의견 없음' }), n.fix ? h('span', { text: n.fix }) : null)),
      ...(list.length ? [] : [h('p.w-empty', { text: '원고에서 문장을 선택하고 첨삭을 누르면, 문장 아래에 빨간 글씨로 의견이 달려요' })])];
  }
  function rightAI() { return [h('div.w-ai', {}, ic('spark'), h('p', { text: 'AI는 아직 연결되지 않았어요. 나중에 여기에서 첨삭, 피드백, 세계 정리를 부탁할 수 있게 할 거예요.' }))]; }
  let rightTurn = 0;
  async function drawRight() {
    if (!ui.right) return;
    const my = ++rightTurn, inside = await tools[ui.tool][1]();
    if (my !== rightTurn) return;
    right.replaceChildren(h('div.w-righttabs', { role: 'tablist' }, ...Object.entries(tools).filter(([k]) => !extra.includes(k) || k === ui.tool).map(([k, [name]]) =>
      h('button', { role: 'tab', text: name, 'aria-selected': String(ui.tool === k), onclick: () => openTool(k) }))), h('div.w-rightbody', {}, ...inside));
  }
  const openTool = k => { ui.tool = k; ui.right = true; saveUi(); layout(); drawRight(); };

  // ── 틀 ──
  const docName = h('input.w-docname', { placeholder: '작품 제목', 'aria-label': '작품 제목', maxlength: 100, spellcheck: 'false' });
  docName.value = title;
  const setTitle = t => { title = t; if (docName.value !== t) docName.value = t; saver.touch(); };
  docName.addEventListener('input', () => setTitle(docName.value));
  docName.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) body?.focus(); });
  const extraTools = [tool('out', '내보내기', () => openTool('out')), tool('gear', '글 정보', () => openTool('info'))];
  const bar = titleBar(app, config.types[type].name,
    ...(long ? [tool('left', '왼쪽 칸 접기/펴기', () => { ui.left = !ui.left; saveUi(); layout(); drawSide(true); })] : extraTools),
    tool('right', '오른쪽 칸 접기/펴기', () => { ui.right = !ui.right; saveUi(); layout(); drawRight(); }));
  if (long) bar.querySelector('.w-docname').replaceWith(docName);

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
  const studio = h('div.w-studio', {}, ...(long ? [activity, side, splitL] : []), h('section.w-center', {}, long ? tabs : null, main), splitR, right);
  studio.classList.toggle('w-two', !long);
  function layout() {
    side.hidden = splitL.hidden = !long || !ui.left;
    right.hidden = splitR.hidden = !ui.right;
    side.style.width = ui.lw + 'px'; right.style.width = ui.rw + 'px';
    activity.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(ui.left && b.dataset.k === ui.side)));
  }
  const resized = new ResizeObserver(later);      // 칸 너비가 바뀌면 줄도 바뀌므로 첨삭 자리를 다시
  resized.observe(main);

  function drawStatus() {
    const p = partNow();
    place.textContent = p && long ? `챕터 ${numOf(parts.indexOf(p))} / ${numOf(parts.length - 1)}` : '';
    notesNum.textContent = `첨삭 ${parts.reduce((n, x) => n + alive(x).length, 0)}`;
    chars.textContent = !long ? num(count(parts)) + '자' : (p ? `이 챕터 ${num(count([p]))}자 · ` : '') + `전체 ${num(count(parts))}자`;
  }
  const onKey = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); flushWorld(); Promise.resolve(saver.flush()).then(() => { state.textContent = '저장됨'; }); }
    if (e.key === 'Escape' && body && !document.querySelector('dialog[open]')) body.menu.hidden = true;
  };
  document.addEventListener('keydown', onKey);
  app.memos.onChange(() => { if (ui.tool === 'memo' && right.isConnected) drawRight(); });

  root.replaceChildren(h('div.w-frame', {}, bar, studio, h('footer.w-status', {}, place, notesNum, h('i.w-push'), state, chars, goal)));
  layout(); drawTabs(); drawMain(); drawStatus();
  await drawSide(true); await drawRight();
  if (!title) (long ? docName : main.querySelector('.w-parttitle')).focus();

  return async () => {
    document.removeEventListener('keydown', onKey);
    removeEventListener('pagehide', flushWorld);
    resized.disconnect(); cancelAnimationFrame(frame);
    body?.destroy(); big?.destroy(); small?.destroy();
    if (!deleted) await flushWorld();
    await saver.close(!world.items.length);
  };
}
