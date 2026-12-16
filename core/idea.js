// 브레인스토밍: 생각을 위에서 아래로 가지 치며 펼치는 공용 도구 (작업공간이 아님)
// #/idea = 목록, #/idea/<id> = 트리 하나. 홈의 버튼, 서재·가게의 버튼(ctx.idea.start)에서 시작
// 트리 화면: 가운데 판(빈 곳을 끌면 이동, 휠로 확대) / 오른쪽 가지 자세히 / 오른쪽 아래 미니맵·확대
// 서재의 '세계'(글 속 세계관, 3D)와는 역할이 다름: 여기는 빠르게 펼쳐 보는 2D 계획 도구
import { config, menuName } from './config.js';
import { h, ask, sure, toast } from './dom.js';
import { createStore } from './store.js';
import { ideas, newNode } from './idea-data.js';
import { listTopics } from './topics.js';

const C = config.idea;
const NAME = config.names.idea;
const local = createStore('_idea', { local: true });      // 이 컴퓨터에만: 트리마다 보던 자리·확대 (view:<id>), 목록 거르기 (filter)
const [W, H] = C.card, [GX, GY] = C.gap;

const svg = d => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const UNDO = svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>');
const REDO = svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>');
const FIT = svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>');
const TREE = svg('<rect x="9" y="3" width="6" height="5" rx="1.500"/><rect x="3" y="16" width="6" height="5" rx="1.500"/><rect x="15" y="16" width="6" height="5" rx="1.500"/><path d="M12 8v4M6 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2"/>');
const withSvg = (el, html) => { el.insertAdjacentHTML('afterbegin', html); return el; };

let cssReady = null;
function loadCss() {
  cssReady ??= new Promise(done => {
    const l = h('link', { rel: 'stylesheet', href: new URL('./idea.css', import.meta.url).href });
    l.onload = l.onerror = done;
    document.head.append(l);
  });
  return cssReady;
}

// 시작한 곳 이름 ('home' → 홈, 공간 id → 그 공간 이름). 이름은 메뉴·registry에 있는 것을 그대로 씀
async function placeName(from) {
  if (from === 'home') return menuName('home');
  return (await listTopics()).find(t => t.id === from)?.title ?? '';
}

// 제목을 묻고 새로 만들어 엶. from = 시작한 곳
export async function startIdea(from = 'home') {
  const title = await ask(`새 ${NAME}`, { hint: '무엇을 펼쳐 볼까요? 예: 가을 신메뉴', ok: '만들기' });
  if (!title) return;
  const t = await ideas.create(title, from);
  location.hash = '#/idea/' + t.id;
}

// 목록 열기. from = 그곳에서 시작한 것만 보기 (서재·가게의 버튼), '' = 전부 (홈)
export async function openIdeas(from = '') {
  await local.set('filter', from);
  location.hash = '#/idea';
}

export async function renderIdea(view, path) {
  await loadCss();
  if (path) {
    const t = await ideas.get(path);
    if (!t) { location.replace('#/idea'); return; }
    const ed = await editor(t);
    view.append(ed.el);
    return ed.close;
  }
  view.append(await listPage());
}

// ── 목록 ──
async function listPage() {
  const page = h('div.idea-home');
  const all = await ideas.list();
  const names = {};
  for (const e of all) names[e.from] ??= await placeName(e.from);
  let filter = await local.get('filter', '');
  if (filter) names[filter] ??= await placeName(filter);

  const shelf = h('div.idea-shelf');
  const chips = h('div.idea-chips');
  function draw() {
    const froms = [...new Set([...all.map(e => e.from), ...(filter ? [filter] : [])])];
    chips.replaceChildren(...(all.length && froms.length > 1 ? ['', ...froms] : []).map(f => h('button.idea-chip', {
      text: f ? names[f] || '기타' : '전체', 'aria-pressed': String(f === filter),
      onclick: () => { filter = f; local.set('filter', f); draw(); } })));
    const shown = all.filter(e => !filter || e.from === filter);
    // 비어 있으면 가운데에 시작 버튼을 크게
    shelf.replaceChildren(...(shown.length ? shown.map(card) : [h('div.idea-empty', {},
      h('p', { text: filter && all.length ? `${names[filter] || '여기'}에서 시작한 ${NAME}이 아직 없어요.` : `아직 ${NAME}이 없어요. 떠오른 주제 하나로 시작해 보세요.` }),
      h('button.pill-main', { icon: 'plus', onclick: () => startIdea(filter || 'home') }, h('span', { text: `새 ${NAME}` })))]));
  }
  function card(e) {
    const d = new Date(e.at);
    const del = h('button.idea-tool', { icon: 'trash', title: '지우기', 'aria-label': '지우기', onclick: async ev => {
      ev.stopPropagation();
      if (!await sure(`'${e.title || '제목 없음'}' 지우기`, '모든 가지와 메모가 지워져요.')) return;
      const t = await ideas.get(e.id);
      await ideas.remove(e.id);
      all.splice(all.indexOf(e), 1);
      draw();
      toast(`${NAME}을 지웠어요`, '되돌리기', async () => { await ideas.save(t); all.push({ ...e }); all.sort((a, b) => b.at - a.at); draw(); });
    } });
    return h('div.idea-card-l', { role: 'button', tabindex: '0', onclick: () => { location.hash = '#/idea/' + e.id; },
      onkeydown: ev => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) location.hash = '#/idea/' + e.id; } },
      withSvg(h('i.idea-mark'), TREE),
      h('b', { text: e.title || '제목 없음' }),
      h('small', { text: `가지 ${e.count}개 · ${d.getMonth() + 1}월 ${d.getDate()}일` }),
      names[e.from] ? h('span.idea-from', { text: names[e.from] }) : null,
      h('div.idea-cardtools', {}, del));
  }
  page.append(h('header', {},
    h('div', {}, h('h1', { text: NAME }), h('p', { text: '생각 하나를 위에서 아래로 가지 치며 펼쳐 보세요. 글 아이디어도, 가게 아이디어도.' })),
    h('button.pill-ink', { icon: 'plus', onclick: () => startIdea(filter || 'home') }, h('span', { text: `새 ${NAME}` }))), chips, shelf);      // 고른 칸(서재·가게)에서 새로 만들면 그 이름표가 붙음
  draw();
  return page;
}

// ── 트리 하나 ──
async function editor(start) {
  let t = start;
  let sel = null;                       // 고른 가지 id
  let undo = [], redo = [], last = {};
  let timer = null;
  const view = await local.get('view:' + t.id, null);
  let px = view?.x ?? null, py = view?.y ?? 40, scale = view?.s ?? 1;
  let pos = new Map(), kids = new Map();

  const node = id => t.nodes[id];
  const kidsOf = id => kids.get(id) || [];
  const isRoot = id => id === t.root;
  const subtree = id => { const out = [id]; for (let i = 0; i < out.length; i++) out.push(...kidsOf(out[i]).map(n => n.id)); return out; };

  // ── 저장 ──
  const saveEl = h('small.idea-save', { text: '저장됨' });
  function save() {
    saveEl.textContent = '저장 중…';
    saveEl.classList.remove('bad');
    clearTimeout(timer);
    timer = setTimeout(flush, C.saveWait);
  }
  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    ideas.save(t).then(() => { if (!timer) saveEl.textContent = '저장됨'; }, e => {
      console.warn(`${NAME}을 저장하지 못함`, e);
      saveEl.textContent = '저장하지 못했어요';
      saveEl.classList.add('bad');
    });
  }
  let viewTimer = null;
  const keepView = () => { clearTimeout(viewTimer); viewTimer = setTimeout(() => local.set('view:' + t.id, { x: px, y: py, s: scale }), 400); };

  // ── 되돌리기 ──
  function remember(kind = '') {
    const now = Date.now();
    if (kind && last.kind === kind && now - last.t < C.typingGap) { last.t = now; return; }
    undo.push({ t: JSON.stringify(t), sel });
    if (undo.length > C.undo) undo.shift();
    redo = [];
    last = { kind, t: now };
    drawHistory();
  }
  function step(from, to) {
    const s = from.pop();
    if (!s) return;
    to.push({ t: JSON.stringify(t), sel });
    t = JSON.parse(s.t);
    sel = s.sel && t.nodes[s.sel] ? s.sel : null;
    last = {};
    save();
    draw();
    drawPanel();
  }
  function change(fn) {
    remember();
    fn();
    save();
    draw();
    drawPanel();
  }
  function undoToast(text) {
    const n = undo.length;
    toast(text, '되돌리기', () => {
      if (undo.length === n && el.isConnected) step(undo, redo);
      else toast('그 뒤에 고친 것이 있어요. Ctrl+Z로 하나씩 되돌려 주세요');
    });
  }

  // ── 위쪽 ──
  const undoBtn = withSvg(h('button.idea-tool', { title: '되돌리기 (Ctrl+Z)', 'aria-label': '되돌리기', onclick: () => step(undo, redo) }), UNDO);
  const redoBtn = withSvg(h('button.idea-tool', { title: '다시 하기 (Ctrl+Y)', 'aria-label': '다시 하기', onclick: () => step(redo, undo) }), REDO);
  const drawHistory = () => { undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length; };
  const titleIn = h('input.idea-title', { 'aria-label': '주제', placeholder: '주제', maxlength: 60 });
  const from = await placeName(t.from);

  const help = [
    ['가지 만들기', [['Tab', '고른 가지 밑에 하위 가지'], ['Enter', '고른 가지 옆에 가지'], ['+ 버튼', '고른 카드 아래의 + 를 눌러도 하위 가지']]],
    ['고르기 · 고치기', [['누르기', '가지 고르기 (오른쪽에 자세히)'], ['두 번 누르기', '제목 바로 고치기 (F2도)'], ['← → ↑ ↓', '옆 가지 · 위 가지 · 아래 가지로'], ['Space', '접기 · 펼치기'], ['Delete', '가지 지우기 (밑의 가지도 같이)'], ['Esc', '고르기 풀기']]],
    ['옮기기', [['카드 끌기', '다른 카드 위에 놓으면 그 밑으로'], ['Alt+← →', '형제 사이 순서 바꾸기']]],
    ['판 보기', [['빈 곳 끌기', '판 옮기기'], ['휠', '확대 · 축소'], ['미니맵', '누르거나 끌어서 그곳으로'], ['Ctrl+Z', '되돌리기 (Ctrl+Y 다시 하기)']]],
  ];
  const helpBox = h('div.idea-help', { hidden: '', role: 'dialog', 'aria-label': '조작법' },
    h('div.idea-helphead', {}, h('b', { text: '조작법' }), h('button.idea-tool', { icon: 'close', 'aria-label': '닫기', onclick: () => { helpBox.hidden = true; } })),
    ...help.map(([title, rows]) => h('section', {}, h('small', { text: title }),
      ...rows.map(([k, x]) => h('p', {}, h('kbd', { text: k }), h('span', { text: x }))))));
  const helpBtn = h('button.idea-pill', { icon: 'note', onclick: () => { helpBox.hidden = !helpBox.hidden; } }, h('span', { text: '조작법' }));

  const top = h('header.idea-top', {},
    h('button.idea-tool', { icon: 'back', title: `${NAME} 목록`, 'aria-label': `${NAME} 목록`, onclick: () => { flush(); location.hash = '#/idea'; } }),
    titleIn, from ? h('span.idea-from', { text: `${from}에서 시작` }) : null, saveEl,
    h('div.idea-push'), undoBtn, redoBtn, h('div.idea-helpwrap', {}, helpBtn, helpBox));

  // ── 판 ──
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.classList.add('idea-lines');
  const cards = h('div.idea-cards');
  const addBtn = h('button.idea-add', { icon: 'plus', title: '하위 가지 더하기 (Tab)', 'aria-label': '하위 가지 더하기', onclick: () => sel && addChild(sel) });
  const world = h('div.idea-world', {}, lines, cards, addBtn);
  const board = h('div.idea-board', { tabindex: '0', 'aria-label': `${NAME} 판` }, world);

  // 미니맵과 확대
  const miniSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const mini = h('div.idea-mini', { title: '누르거나 끌어서 그곳으로' }, miniSvg);
  const pct = h('button.idea-pct', { title: '100%로', onclick: () => zoomAt(1 / scale, board.clientWidth / 2, board.clientHeight / 2) });
  const zoomBox = h('div.idea-zoom', {},
    h('button.idea-tool', { icon: 'plus', title: '크게', 'aria-label': '크게', onclick: () => zoomAt(1.2, board.clientWidth / 2, board.clientHeight / 2) }),
    h('button.idea-tool', { icon: 'minus', title: '작게', 'aria-label': '작게', onclick: () => zoomAt(1 / 1.2, board.clientWidth / 2, board.clientHeight / 2) }),
    pct,
    withSvg(h('button.idea-tool', { title: '전체 보기', 'aria-label': '전체 보기', onclick: fit }), FIT));
  board.append(h('div.idea-corner', {}, mini, zoomBox));

  // ── 오른쪽: 가지 자세히 ──
  const pTitle = h('input', { maxlength: 60, placeholder: '가지 이름' });
  const pSummary = h('input', { maxlength: 80, placeholder: '예: 2030 손님 중심' });
  const pMemo = h('textarea', { rows: 6, placeholder: '떠오른 것을 길게 적어 두세요' });
  const tagList = h('div.idea-tags');
  const tagIn = h('input', { placeholder: '태그 적고 Enter', maxlength: 20 });
  const pHead = h('b');
  const pActs = h('div.idea-acts');
  const panel = h('aside.idea-panel', { hidden: '' },
    h('header', {}, h('div', {}, h('small', { text: '가지 자세히' }), pHead), h('button.idea-tool', { icon: 'close', 'aria-label': '닫기', onclick: () => pick(null) })),
    h('label', {}, h('small', { text: '이름' }), pTitle),
    h('label', {}, h('small', { text: '카드에 보이는 한 줄' }), pSummary),
    h('div.idea-field', {}, h('small', { text: '태그' }), h('div.idea-tagbox', { onclick: () => tagIn.focus() }, tagList, tagIn)),
    h('label', {}, h('small', { text: '메모' }), pMemo),
    pActs);
  const el = h('div.idea-edit', {}, top, h('div.idea-main', {}, board, panel));

  // ── 자리 계산: 위에서 아래로. 부모는 자식들 가운데, 접힌 가지의 밑은 안 보임 ──
  function layout() {
    kids = new Map();
    for (const n of Object.values(t.nodes)) if (n.parentId) (kids.get(n.parentId) ?? kids.set(n.parentId, []).get(n.parentId)).push(n);
    for (const l of kids.values()) l.sort((a, b) => a.order - b.order);
    const width = new Map();
    const shown = id => (node(id).collapsed ? [] : kidsOf(id));
    const measure = id => {
      const ks = shown(id);
      const w = Math.max(W, ks.reduce((s, k, i) => s + measure(k.id) + (i ? GX : 0), 0));
      width.set(id, w);
      return w;
    };
    pos = new Map();
    const place = (id, left, depth) => {
      const w = width.get(id), ks = shown(id);
      pos.set(id, { x: left + (w - W) / 2, y: depth * (H + GY) });
      let x = left + (w - ks.reduce((s, k, i) => s + width.get(k.id) + (i ? GX : 0), 0)) / 2;
      for (const k of ks) { place(k.id, x, depth + 1); x += width.get(k.id) + GX; }
    };
    measure(t.root);
    place(t.root, 0, 0);
  }
  const bounds = () => {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const p of pos.values()) { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x + W); y2 = Math.max(y2, p.y + H); }
    return { x1, y1, x2, y2 };
  };

  // ── 그리기 ──
  function draw() {
    layout();
    titleIn.value = node(t.root).title;
    drawHistory();
    let paths = '';
    const els = [];
    for (const [id, p] of pos) {
      const n = node(id);
      const all = kidsOf(id);
      if (n.parentId && pos.has(n.parentId)) {
        const q = pos.get(n.parentId);
        const x1 = q.x + W / 2, y1 = q.y + H, x2 = p.x + W / 2, y2 = p.y;
        paths += `<path d="M${x1} ${y1} C${x1} ${y1 + GY * .55} ${x2} ${y2 - GY * .55} ${x2} ${y2}"/>`;
      }
      if (n.collapsed && all.length) paths += `<path d="M${p.x + W / 2} ${p.y + H}v14"/><circle cx="${p.x + W / 2}" cy="${p.y + H + 19}" r="5"/>`;
      const tag = n.tags[0];
      els.push(h(`div.idea-card${isRoot(id) ? '.root' : ''}${id === sel ? '.on' : ''}${n.title ? '' : '.blank'}`,
        { 'data-id': id, style: `left:${p.x}px;top:${p.y}px;width:${W}px;height:${H}px` },
        h('b', { text: n.title || '새 가지' }),
        h('small', { text: n.summary || (isRoot(id) ? '주제' : '') }),
        tag || (n.collapsed && all.length) ? h('div.idea-badges', {},
          tag ? h('span.idea-tag', { text: tag + (n.tags.length > 1 ? ` +${n.tags.length - 1}` : '') }) : null,
          n.collapsed && all.length ? h('span.idea-more', { text: `+${subtree(id).length - 1}`, title: '접힌 가지 (Space로 펼치기)' }) : null) : null));
    }
    lines.innerHTML = paths;
    cards.replaceChildren(...els);
    const b = bounds();
    lines.setAttribute('style', `left:${b.x1 - 20}px;top:${b.y1 - 20}px;width:${b.x2 - b.x1 + 40}px;height:${b.y2 - b.y1 + 60}px`);
    lines.setAttribute('viewBox', `${b.x1 - 20} ${b.y1 - 20} ${b.x2 - b.x1 + 40} ${b.y2 - b.y1 + 60}`);
    const sp = sel && pos.get(sel);
    addBtn.hidden = !sp;
    if (sp) addBtn.style.cssText = `left:${sp.x + W / 2 - 15}px;top:${sp.y + H + (node(sel).collapsed && kidsOf(sel).length ? 32 : GY / 2 - 15)}px`;
    place();
  }

  // 판 옮기기·확대
  function place() {
    if (px == null) { const p = pos.get(t.root); px = board.clientWidth / 2 - (p.x + W / 2) * scale; }
    world.style.transform = `translate(${px}px, ${py}px) scale(${scale})`;
    pct.textContent = Math.round(scale * 100) + '%';
    drawMini();
    keepView();
  }
  function zoomAt(f, cx, cy) {
    const s = Math.min(C.zoom[1], Math.max(C.zoom[0], scale * f));
    px = cx - (cx - px) * (s / scale);
    py = cy - (cy - py) * (s / scale);
    scale = s;
    place();
  }
  function fit() {
    const b = bounds(), bh = board.clientHeight, bw = board.clientWidth - (panel.hidden ? 0 : panel.offsetWidth + 14);      // 자세히 칸이 열려 있으면 그 옆 자리에 맞춤
    if (!bw) return;
    scale = Math.min(C.zoom[1], Math.max(C.zoom[0], Math.min((bw - 80) / (b.x2 - b.x1), (bh - 120) / (b.y2 - b.y1), 1)));
    px = (bw - (b.x2 - b.x1) * scale) / 2 - b.x1 * scale;
    py = 50 - b.y1 * scale;
    place();
  }
  // 고른 가지가 판 밖이면 보이게
  function reveal(id) {
    const p = pos.get(id);
    if (!p) return;
    const bw = board.clientWidth, bh = board.clientHeight, m = 40;
    const x = px + p.x * scale, y = py + p.y * scale, w = W * scale, hh = H * scale;
    if (x < m) px += m - x; else if (x + w > bw - m - (panel.hidden ? 0 : panel.offsetWidth)) px -= x + w - (bw - m - (panel.hidden ? 0 : panel.offsetWidth));
    if (y < m) py += m - y; else if (y + hh > bh - m - 60) py -= y + hh - (bh - m - 60);
    place();
  }

  // 미니맵: 트리 전체 + 지금 보이는 곳(테두리)
  let miniBox = null;
  function drawMini() {
    const b = bounds();
    const pad = 30;
    const vb = { x: b.x1 - pad, y: b.y1 - pad, w: b.x2 - b.x1 + pad * 2, h: b.y2 - b.y1 + pad * 2 };
    const bw = board.clientWidth / scale, bh = board.clientHeight / scale, vx = -px / scale, vy = -py / scale;
    const all = { x: Math.min(vb.x, vx), y: Math.min(vb.y, vy), w: 0, h: 0 };
    all.w = Math.max(vb.x + vb.w, vx + bw) - all.x;
    all.h = Math.max(vb.y + vb.h, vy + bh) - all.y;
    miniBox = all;
    miniSvg.setAttribute('viewBox', `${all.x} ${all.y} ${all.w} ${all.h}`);
    miniSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    let s = '';
    for (const [id, p] of pos) s += `<rect class="${isRoot(id) ? 'root' : id === sel ? 'on' : ''}" x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="14"/>`;
    s += `<rect class="view" x="${vx}" y="${vy}" width="${bw}" height="${bh}" rx="10" vector-effect="non-scaling-stroke"/>`;
    miniSvg.innerHTML = s;
  }
  function miniGo(e) {
    const r = miniSvg.getBoundingClientRect();
    if (!miniBox || !r.width) return;
    const k = Math.min(r.width / miniBox.w, r.height / miniBox.h);
    const ox = (r.width - miniBox.w * k) / 2, oy = (r.height - miniBox.h * k) / 2;
    const wx = miniBox.x + (e.clientX - r.left - ox) / k, wy = miniBox.y + (e.clientY - r.top - oy) / k;
    px = board.clientWidth / 2 - wx * scale;
    py = board.clientHeight / 2 - wy * scale;
    place();
  }
  mini.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { mini.setPointerCapture(e.pointerId); } catch {}
    miniGo(e);
    const move = ev => miniGo(ev);
    mini.addEventListener('pointermove', move);
    mini.addEventListener('pointerup', () => mini.removeEventListener('pointermove', move), { once: true });
  });

  // ── 오른쪽 칸 ──
  // 자세히 칸이 처음 열릴 때 그 밑에 숨는 가지가 없게 트리를 왼쪽으로 (왼쪽 끝은 넘기지 않음)
  function avoidPanel() {
    const b = bounds(), free = board.clientWidth - panel.offsetWidth - 28;
    const left = px + b.x1 * scale, right = px + b.x2 * scale;
    const shift = Math.min(right - free, left - 40);
    if (shift > 0) { px -= shift; place(); }
  }
  function pick(id, opts = {}) {
    const opened = panel.hidden;
    sel = id;
    draw();
    drawPanel();
    if (id && opened && !panel.hidden) avoidPanel();
    if (id && opts.reveal !== false) reveal(id);
    if (!opts.keepFocus) board.focus({ preventScroll: true });
  }
  function drawPanel() {
    const n = sel && node(sel);
    panel.hidden = !n;
    if (!n) return;
    pHead.textContent = n.title || '새 가지';
    if (document.activeElement !== pTitle) pTitle.value = n.title;
    if (document.activeElement !== pSummary) pSummary.value = n.summary;
    if (document.activeElement !== pMemo) pMemo.value = n.memo;
    tagList.replaceChildren(...n.tags.map((g, i) => h('span.idea-tag', {}, g,
      h('button', { text: '×', 'aria-label': `태그 ${g} 빼기`, onclick: e => { e.stopPropagation(); change(() => { n.tags.splice(i, 1); }); } }))));
    const sibs = n.parentId ? kidsOf(n.parentId) : [];
    const i = sibs.indexOf(n);
    const btn = (iconName, text, run, off, cls = '') => h('button.idea-act' + cls, { icon: iconName, disabled: off ? '' : null, onclick: run }, h('span', { text }));
    pActs.replaceChildren(
      btn('plus', '하위 가지', () => addChild(n.id), false, '.main'),
      btn('plus', '옆 가지', () => addSibling(n.id), isRoot(n.id)),
      btn(n.collapsed ? 'down' : 'up', n.collapsed ? '펼치기' : '접기', () => toggle(n.id), !kidsOf(n.id).length),
      btn('prev', '앞으로', () => moveOrder(n.id, -1), i <= 0),
      btn('next', '뒤로', () => moveOrder(n.id, 1), i < 0 || i >= sibs.length - 1),
      btn('trash', '지우기', () => del(n.id), isRoot(n.id), '.danger'));
  }
  const bind = (input, field) => {
    input.addEventListener('beforeinput', () => remember(`type:${field}:${sel}`));
    input.addEventListener('input', () => {
      const n = node(sel);
      if (!n) return;
      n[field] = input.value;
      if (field === 'title') pHead.textContent = n.title || '새 가지';
      save();
      if (field !== 'memo') draw();
    });
  };
  bind(pTitle, 'title');
  bind(pSummary, 'summary');
  bind(pMemo, 'memo');
  pTitle.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); board.focus({ preventScroll: true }); } });
  pSummary.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); board.focus({ preventScroll: true }); } });
  titleIn.addEventListener('beforeinput', () => remember('type:title:' + t.root));
  titleIn.addEventListener('input', () => { node(t.root).title = titleIn.value; save(); draw(); drawPanel(); });
  titleIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); board.focus({ preventScroll: true }); } });
  function addTag() {
    const v = tagIn.value.replace(/,/g, ' ').trim();
    const n = node(sel);
    if (!v || !n) return;
    tagIn.value = '';
    if (!n.tags.includes(v)) change(() => { n.tags.push(v); });
    tagIn.focus();
  }
  tagIn.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); }
    else if (e.key === 'Backspace' && !tagIn.value && node(sel)?.tags.length) { const n = node(sel); change(() => { n.tags.pop(); }); tagIn.focus(); }
  });
  tagIn.addEventListener('blur', addTag);

  // ── 가지 다루기 ──
  const renumber = pid => kidsOf(pid).forEach((n, i) => { n.order = i; });
  function editTitle() {
    pTitle.focus();
    pTitle.select();
  }
  function addChild(pid) {
    const n = newNode(pid, '', kidsOf(pid).length);
    change(() => { t.nodes[n.id] = n; node(pid).collapsed = false; sel = n.id; });
    reveal(n.id);
    editTitle();
  }
  function addSibling(id) {
    if (isRoot(id)) return addChild(id);
    const me = node(id);
    const n = newNode(me.parentId, '', me.order + .5);
    change(() => { t.nodes[n.id] = n; layout(); renumber(me.parentId); sel = n.id; });
    reveal(n.id);
    editTitle();
  }
  function del(id) {
    if (isRoot(id)) return;
    const n = node(id);
    const gone = subtree(id);
    change(() => { gone.forEach(g => delete t.nodes[g]); sel = n.parentId; layout(); renumber(n.parentId); });
    undoToast(`'${n.title || '새 가지'}' 가지${gone.length > 1 ? `와 밑의 가지 ${gone.length - 1}개` : ''}를 지웠어요`);
  }
  function toggle(id) {
    if (!kidsOf(id).length) return;
    change(() => { node(id).collapsed = !node(id).collapsed; });
  }
  function moveOrder(id, d) {
    const n = node(id);
    if (!n.parentId) return;
    const sibs = kidsOf(n.parentId), i = sibs.indexOf(n), j = i + d;
    if (j < 0 || j >= sibs.length) return;
    change(() => { [sibs[i].order, sibs[j].order] = [sibs[j].order, sibs[i].order]; });
  }
  function moveUnder(id, target) {
    if (id === target || subtree(id).includes(target) || node(id).parentId === target) return false;
    change(() => { const n = node(id); n.parentId = target; n.order = kidsOf(target).length; node(target).collapsed = false; sel = id; });
    return true;
  }

  // 화살표로 옆·위·아래 가지
  function go(key) {
    if (!sel) return pick(t.root);
    const n = node(sel);
    if (key === 'ArrowUp' && n.parentId) return pick(n.parentId);
    if (key === 'ArrowDown') { const k = !n.collapsed && kidsOf(sel)[0]; if (k) pick(k.id); return; }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      // 같은 높이에서 가장 가까운 옆 카드 (사촌도 포함)
      const p = pos.get(sel), d = key === 'ArrowLeft' ? -1 : 1;
      let best = null, bd = Infinity;
      for (const [id, q] of pos) if (q.y === p.y && (q.x - p.x) * d > 0 && Math.abs(q.x - p.x) < bd) { best = id; bd = Math.abs(q.x - p.x); }
      if (best) pick(best);
    }
  }

  // ── 누르기·끌기 ──
  let dragging = null;
  board.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.idea-corner, .idea-add')) return;
    const c = e.target.closest('.idea-card');
    const sx = e.clientX, sy = e.clientY;
    try { board.setPointerCapture(e.pointerId); } catch {}      // 판 밖으로 나가도 계속 끌리게
    if (!c) {
      // 빈 곳: 판 옮기기 (그냥 누르기만 하면 고르기 풀기)
      const ox = px, oy = py;
      let moved = false;
      board.classList.add('panning');
      const move = ev => { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) moved = true; px = ox + ev.clientX - sx; py = oy + ev.clientY - sy; place(); };
      const up = () => { board.classList.remove('panning'); board.removeEventListener('pointermove', move); if (!moved && sel) pick(null); };
      board.addEventListener('pointermove', move);
      board.addEventListener('pointerup', up, { once: true });
      return;
    }
    const id = c.dataset.id;
    let ghost = null, target = null;
    const move = ev => {
      if (!ghost && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return;
      if (isRoot(id)) return;
      if (!ghost) { ghost = c; ghost.classList.add('drag'); dragging = id; }
      ghost.style.translate = `${(ev.clientX - sx) / scale}px ${(ev.clientY - sy) / scale}px`;
      ghost.style.pointerEvents = 'none';
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.idea-card');
      const tid = under?.dataset.id;
      const ok = tid && tid !== id && !subtree(id).includes(tid);
      if (target && target !== under) target.classList.remove('drop');
      target = ok ? under : null;
      target?.classList.add('drop');
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      dragging = null;
      if (!ghost) { pick(id); return; }
      const tid = target?.dataset.id;
      if (!tid || !moveUnder(id, tid)) draw();
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up, { once: true });
  });
  board.addEventListener('dblclick', e => {
    const c = e.target.closest('.idea-card');
    if (!c) return;
    pick(c.dataset.id, { keepFocus: true });
    editTitle();
  });
  board.addEventListener('wheel', e => {
    e.preventDefault();
    const r = board.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // ── 단축키 ──
  function onKey(e) {
    if (!el.isConnected) return;
    const a = document.activeElement;
    const typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (!helpBox.hidden) { helpBox.hidden = true; return; }
      if (typing) { board.focus({ preventScroll: true }); return; }
      if (sel) pick(null);
      return;
    }
    if (mod && !typing) {
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); step(...(e.shiftKey ? [redo, undo] : [undo, redo])); }
      else if (k === 'y') { e.preventDefault(); step(redo, undo); }
      else if (k === 's') { e.preventDefault(); flush(); }
      return;
    }
    if (typing || mod || e.isComposing || !el.contains(a) && a !== document.body) return;
    if (e.key === 'Tab') { e.preventDefault(); addChild(sel || t.root); }
    else if (e.key === 'Enter') { e.preventDefault(); sel ? addSibling(sel) : pick(t.root); }
    else if (e.key === 'F2' && sel) { e.preventDefault(); editTitle(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); del(sel); }
    else if (e.key === ' ' && sel) { e.preventDefault(); toggle(sel); }
    else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && sel) { e.preventDefault(); moveOrder(sel, e.key === 'ArrowLeft' ? -1 : 1); }
    else if (e.key.startsWith('Arrow')) { e.preventDefault(); go(e.key); }
  }
  document.addEventListener('keydown', onKey);
  const outside = e => { if (!helpBox.hidden && !e.target.closest?.('.idea-helpwrap')) helpBox.hidden = true; };
  document.addEventListener('mousedown', outside);
  const resize = new ResizeObserver(() => { if (board.clientWidth) place(); });
  resize.observe(board);

  requestAnimationFrame(() => {
    draw();
    if (!view) fit();      // 처음 열면 전체가 보이게 (그다음부터는 보던 자리 그대로)
    if (Object.keys(t.nodes).length === 1 && !node(t.root).title) editTitle();
    else board.focus({ preventScroll: true });
  });
  return {
    el,
    close() {
      flush();
      clearTimeout(viewTimer);
      local.set('view:' + t.id, { x: px, y: py, s: scale });
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', outside);
      resize.disconnect();
    },
  };
}
