// 세계 하나를 여는 화면: 3D 마인드맵 + 오른쪽 메모 칸. 글쓰기툴 안에서도 같은 화면을 씀(embed)
import { config } from './config.js';
import { uid } from './data.js';
import { picture, mix, random } from './paint.js';
import { createScene, portrait } from './scene.js';
import { pickLand } from './land.js';
import { topBar, day } from './ui.js';

// 받침이 있으면 앞의 것, 없으면 뒤의 것
const josa = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 44032) % 28 > 0 ? a : b);
const ME = 'map';      // 이 화면이 고쳤다는 표시
const KINDS = Object.entries(config.kinds);

// hold = 열어 둔 세계(doc.js). 저장과 닫기는 부른 쪽이 함
export async function renderMap(root, app, hold, { embed = false } = {}) {
  const { h, ic, tool } = app;
  const { file, doc, shape, node, kids, path, level, nameOf } = hold;
  const depthOf = n => path(n.id).length - 1;
  // 색을 따로 안 고른 생각은 위의 색을 이어받음
  const colorOf = n => { for (let x = n; x && x.id !== 'root'; x = node(x.parent)) if (config.colors[x.color]) return config.colors[x.color]; return config.colors.sage; };
  const lookOf = id => Math.floor(random(id)() * 3);
  const touch = () => hold.touch(ME);
  let here = node(hold.here) ? hold.here : 'root', open = !embed || root.clientWidth > 560, gone = false;      // 글쓰기툴의 좁은 칸에서는 메모 칸을 접고 시작
  let only = null;      // 모아 보는 분류 (소설 매니지먼트)

  const state = h('span.wo-state', { role: 'status' });
  const offs = [hold.onState(t => { state.textContent = t; })];

  // ── 3D ──
  const host = h('div.wo-space'), labels = h('div.wo-labels', { 'aria-hidden': 'true' }), hint = h('p.wo-hint'), filter = h('div.wo-kinds.wo-filter', { role: 'group', 'aria-label': '분류 모아 보기' });
  const crumbs = h('nav.wo-crumbs', { 'aria-label': '지금 위치' }), panel = h('aside.wo-panel');
  const tags = new Map();          // 생각 id → 공간에 뜨는 이름
  let hovered = null, scene;
  try {
    scene = createScene(host, {
      shape: file.shape, land: file.land,
      onNode: id => go(id),
      onSurface: dir => add('root', dir),
      onMoved: (id, p) => { node(id).p = p; touch(); feed(); },
      onHover: id => { hovered = id; showGrip(id); },
      onFrame: spot => {
        placeGrip(spot);
        for (const [id, el] of tags) {
          const s = spot(id), on = !s.hidden && (s.near || id === hovered);
          el.style.opacity = on ? 1 : 0;
          if (!on) continue;
          el.style.transform = `translate(-50%, 0) translate(${s.x.toFixed(1)}px, ${(s.y + s.r * shape.tag).toFixed(1)}px)`;
          el.style.zIndex = Math.round(1000 - s.d * 20);
          el.classList.toggle('here', id === here);
        }
      },
    });
  } catch {
    root.replaceChildren(topBar(app, h('span.wo-app', { text: app.title })), h('p.wo-empty', { text: '이 브라우저에서 3D를 켤 수 없어요. 크롬이나 엣지의 설정에서 하드웨어 가속을 켜 주세요.' }));
    return () => offs.forEach(f => f());
  }
  host.append(labels, filter, hint);

  // ── 잇기와 끊기. 생각에 커서를 올리면 옆에 작은 버튼 두 개. 잇기 버튼을 다른 생각이나 가운데 물체로 끌면 그 아래로 이어짐 ──
  const thread = h('i.wo-thread', { hidden: '' }), tieGrip = tool('tie', '끌어서 원하는 곳에 잇기 (누르면 목록에서 고르기)', () => {}), cutGrip = tool('cut', '끊기', () => cut(node(gripId)));
  const grip = h('div.wo-grip', { hidden: '' }, tieGrip, cutGrip);
  host.append(thread, grip);
  let gripId = null, gripTimer = 0, pulling = null;
  function showGrip(id) {
    if (pulling) return;
    clearTimeout(gripTimer);
    if (id) { gripId = id; grip.hidden = false; cutGrip.hidden = !!node(id)?.loose; } else gripTimer = setTimeout(hideGrip, 450);      // 버튼까지 커서를 옮길 시간
  }
  function hideGrip() { gripId = null; grip.hidden = true; }
  function placeGrip(spot) {
    if (!gripId) return;
    if (!node(gripId)) return hideGrip();
    const s = spot(gripId);
    grip.style.transform = `translate(${(s.x + s.r * .62).toFixed(1)}px, ${(s.y - s.r * .95).toFixed(1)}px)`;
  }
  grip.addEventListener('pointerenter', () => clearTimeout(gripTimer));
  grip.addEventListener('pointerleave', () => showGrip(null));
  tieGrip.addEventListener('pointerdown', e => {
    if (e.button) return;
    const n = node(gripId);
    pulling = { n, under: new Set(hold.below(n).map(x => x.id)), x: e.clientX, y: e.clientY, moved: false, to: null };
    tieGrip.setPointerCapture(e.pointerId);
  });
  tieGrip.addEventListener('pointermove', e => {
    if (!pulling || (!pulling.moved && Math.hypot(e.clientX - pulling.x, e.clientY - pulling.y) < 5)) return;
    pulling.moved = true;
    const b = host.getBoundingClientRect(), s = scene.spot(pulling.n.id), dx = e.clientX - b.left - s.x, dy = e.clientY - b.top - s.y;
    thread.hidden = false;
    thread.style.width = Math.hypot(dx, dy) + 'px';
    thread.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    const id = scene.pick(e);
    pulling.to = id && !pulling.under.has(id) ? id : null;
    thread.classList.toggle('on', !!pulling.to);
    hint.textContent = pulling.to ? `${nameOf(node(pulling.to))}에 잇기` : '이을 생각 위에 놓아 주세요';
  });
  const drop3d = ok => {
    const d = pulling; pulling = null;
    if (!d) return;
    thread.hidden = true; hint.textContent = '';
    hideGrip();
    if (!ok) return;
    if (!d.moved) joinTo(d.n); else if (d.to) join(d.n, d.to);
  };
  tieGrip.addEventListener('pointerup', () => drop3d(true));
  tieGrip.addEventListener('pointercancel', () => drop3d(false));
  const again = (undo, text) => {
    feed(); scene.look(here, true); draw();
    app.toast(text, '되돌리기', () => { if (undo() && !gone) { feed(); scene.look(here, true); draw(); } });
  };
  function join(n, to, close = false) {
    if (!node(n.id) || (n.parent === to && !n.loose)) return;
    const undo = hold.move(n, to, { close, face: scene.face() }, ME);
    if (undo) again(undo, `${josa(`'${nameOf(n)}`, "'을", "'를")} '${nameOf(node(to))}'에 이었어요`);
  }
  function cut(n) {
    if (!n || n.loose) return;
    const undo = hold.move(n, null, {}, ME);
    if (undo) { hideGrip(); again(undo, '끊었어요. 이제 따로 떠 있어요'); }
  }
  async function joinTo(n) {
    const under = new Set(hold.below(n));
    const to = await pick(`${josa(`'${nameOf(n)}`, "'을", "'를")} 어디에 이을까요?`, doc.nodes.filter(x => !under.has(x) && (n.loose || x.id !== n.parent)));
    if (to && !gone) join(n, to, true);
  }
  // 공간에 지금 내용을 넘김
  function feed() {
    scene.set(doc.nodes.map(n => ({ id: n.id, parent: n.parent, p: [...n.p], depth: depthOf(n), mark: n.mark, color: colorOf(n), loose: n.loose, line: mix(colorOf(n), '#4a4358', .42), kind: lookOf(n.id) })), doc.links);
    for (const [id, el] of tags) if (!node(id)) { el.remove(); tags.delete(id); }
    for (const n of hold.items()) {
      if (!tags.has(n.id)) { const el = h('span.wo-tag'); tags.set(n.id, el); labels.append(el); }
      retag(n);
    }
    hint.textContent = doc.nodes.length === 1 ? `${josa(shape.name, '을', '를')} 끌어서 돌려 보고, 마음에 드는 자리를 누르면 첫 ${josa(level(1), '이', '가')} 생겨요` : '';
    drawFilter();
  }
  const retag = n => { const t = tags.get(n.id); if (t) { t.textContent = nameOf(n); t.classList.toggle('quiet', !n.name.trim()); } };

  // ── 소설 매니지먼트: 켜면 분류를 붙이고 모아 볼 수 있음. 꺼도 붙인 분류는 남음 ──
  const ofKind = k => hold.items().filter(n => n.kind === k);
  const kindChip = (text, on, onclick) => h('button.wo-kind', { text, 'aria-pressed': String(on), onclick });
  function drawFilter() {
    if (!file.novel) only = null;
    filter.hidden = !file.novel;
    if (file.novel) filter.replaceChildren(...[[null, { name: '전체' }], ...KINDS].map(([k, v]) =>
      kindChip(k ? `${v.name} ${ofKind(k).length || ''}`.trim() : v.name, only === k, () => { only = k; go('root'); })));
    scene.only(only && ofKind(only).map(n => n.id));
  }
  const novel = h('button.wo-switch', { title: '세계 배경, 스토리, 인물, 장소, 개념으로 나눠서 보기', onclick: () => { hold.set({ novel: !file.novel }, ME); drawNovel(); drawFilter(); draw(); } }, h('i'), h('span', { text: '소설 매니지먼트' }));
  const drawNovel = () => novel.setAttribute('aria-pressed', String(!!file.novel));

  // ── 움직이기, 만들기, 지우기 ──
  // 만들어 놓고 아무것도 안 적은 생각은 떠날 때 치움
  const blank = n => n && n.id !== 'root' && n.fresh && !kids(n.id).length && !doc.links.some(l => l.a === n.id || l.b === n.id);
  const tidy = left => { if (blank(left)) { doc.nodes = doc.nodes.filter(n => n !== left); touch(); } };
  function go(id, focusName = false) {
    if (id !== here) tidy(node(here));
    here = hold.here = node(id) ? id : 'root'; open = true;
    feed(); scene.look(here); draw();
    if (focusName) panel.querySelector('.wo-name')?.focus();
  }
  const add = (parent, dir) => go(hold.add({ parent, dir, face: scene.face(), kind: parent === 'root' ? only : null, fresh: true }, ME).id, true);
  async function drop(n) {
    const all = hold.below(n);
    if ((all.length > 1 || n.text.trim()) && !await app.sure(`${josa(`'${nameOf(n)}`, "'을", "'를")} 지울까요?`, all.length > 1 ? `아래에 이어진 ${all.length - 1}개도 같이 지워져요.` : '적어 둔 메모도 같이 지워져요.')) return;
    const undo = hold.drop(n, ME);
    if (!gone) go(n.parent);
    app.toast('지웠어요', '되돌리기', () => { if (undo() && !gone) go(n.id); });
  }

  // 생각의 작은 그림
  const urls = new Map();
  const small = (mark, color, kind) => {
    const c = picture(shape.base, mark, color, kind);
    if (!urls.has(c)) {
      const s = document.createElement('canvas'), g = s.getContext('2d');
      s.width = s.height = 96;
      g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 96, 96);
      urls.set(c, s.toDataURL());
    }
    return `url(${urls.get(c)})`;
  };
  const face = n => { const i = h('i.wo-face'); if (n.id === 'root') { i.style.backgroundImage = `url(${portrait(file.shape, file.land)})`; return i; } i.style.backgroundImage = small(n.mark, colorOf(n), lookOf(n.id)); return i; };
  // 이름으로 찾아 고르는 창
  const pick = (title, list) => app.modal('.wo-find', title, end => {
    const input = h('input.wo-input', { placeholder: '이름이나 메모로 찾기', 'aria-label': title }), out = h('div.wo-found');
    const fill = () => {
      const w = input.value.trim().toLowerCase(), found = list.filter(n => `${nameOf(n)} ${n.text}`.toLowerCase().includes(w)).slice(0, 60);
      out.replaceChildren(...found.map(n => h('button', { onclick: () => end(n.id) }, face(n), h('span', { text: nameOf(n) }), h('small', { text: path(n.id).slice(0, -1).map(nameOf).join(' › ') }))),
        ...(found.length ? [] : [h('p.wo-empty', { text: list.length ? '찾는 말이 없어요' : '고를 수 있는 생각이 아직 없어요' })]));
    };
    input.addEventListener('input', fill);
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); out.querySelector('button')?.click(); } });
    fill();
    return [h('b', { text: title }), input, out];
  });

  // ── 저장 버튼과 지난 버전 ──
  async function save() {
    try { await hold.keep(); state.textContent = '저장됨'; app.toast('저장했어요. 지난 버전에도 남겼어요'); } catch { app.toast('저장하지 못했어요. 저장 공간이 부족할 수 있어요'); }
  }
  async function history() {
    const all = await hold.olds();
    const v = await app.modal('.wo-find', '지난 버전', end => [h('b', { text: '지난 버전' }), h('p', { text: `저장 버튼을 누를 때마다 남아요. 최근 ${config.versions}개까지 있어요.` }),
      h('div.wo-found', {}, ...all.map(x => h('button.wo-old', { onclick: () => end(x) }, h('span', { text: day(x.at) }), h('small', { text: `${x.name.trim() || '이름 없음'} · 생각 ${x.nodes.length - 1}개` }))),
        ...(all.length ? [] : [h('p.wo-empty', { text: '아직 남은 버전이 없어요' })]))]);
    if (!v || !await app.sure('이때로 되돌릴까요?', '지금 모습은 지난 버전에 남겨 둘게요.', '되돌리기') || gone) return;
    try { await hold.restore(v, ME); go('root'); app.toast('지난 버전으로 되돌렸어요'); } catch { app.toast('되돌리지 못했어요. 저장 공간이 부족할 수 있어요'); }
  }

  // ── 오른쪽 메모 칸과 위쪽 위치 ──
  function draw() {
    const n = node(here), depth = depthOf(n), isRoot = here === 'root';
    crumbs.replaceChildren(...path(here).flatMap((x, i) => [
      ...(i ? [ic('next')] : []), h('button', { text: nameOf(x), 'aria-current': x.id === here ? 'true' : null, onclick: () => go(x.id) })]));
    panel.hidden = !open;
    if (!open) return;
    const change = () => { delete n.fresh; touch(); };
    const redo = () => { change(); feed(); draw(); };
    const kind = config.kinds[n.kind], gather = isRoot && only;      // gather = 분류 하나를 모아 보는 중

    const name = h('input.wo-name', { placeholder: `${isRoot ? shape.name : file.novel && kind ? kind.name : level(depth)} 이름`, 'aria-label': '이름', maxlength: 60, spellcheck: 'false' });
    name.value = isRoot ? file.name : n.name;
    name.addEventListener('input', () => {
      if (isRoot) hold.set({ name: name.value }, ME); else { n.name = name.value; change(); retag(n); }
      crumbs.lastChild.textContent = nameOf(n);
    });
    const text = h('textarea.wo-text', { placeholder: isRoot ? '이 세계는 어떤 곳인가요?' : file.novel && kind ? kind.hint : '떠오르는 대로 적어 두세요', 'aria-label': '메모', spellcheck: 'false' });
    text.value = n.text;
    text.addEventListener('input', () => { n.text = text.value; change(); });
    name.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && !e.ctrlKey) { e.preventDefault(); text.focus(); } });

    const part = (title, ...inside) => h('section.wo-part', {}, h('h3', { text: title }), ...inside);
    const line = (x, ...more) => h('div.wo-line', {}, h('button', { onclick: () => go(x.id) }, face(x), h('span', { text: nameOf(x) })), ...more);
    const ties = doc.links.filter(l => l.a === here || l.b === here);
    const y = panel.scrollTop, same = panel.dataset.id === here;
    panel.dataset.id = here;
    const next = gather ? config.kinds[only].name : level(depth + 1);
    const under = gather ? ofKind(only) : kids(here).filter(x => !x.loose), loose = isRoot && !gather ? kids('root').filter(x => x.loose) : [];
    const parts = [part(gather ? `${next} 모아 보기` : `여기서 이어진 ${next}`, ...under.map(x => line(x, gather ? null : tool('cut', `${nameOf(x)} 끊기`, () => cut(x)))),
      h('button.wo-btn.wide', { title: 'Ctrl+Enter', onclick: () => add(here) }, ic('plus'), h('span', { text: gather ? `새 ${next}` : `${next} 잇기` })))];
    // 지형을 고르기 전에 만든 행성은 딱 한 번 고를 수 있음
    if (isRoot && shape.land && !file.land) parts.push(part('지형', h('p.wo-note', { text: '이 행성은 지형을 한 번만 고를 수 있어요. 이어 둔 것은 그대로 있어요.' }),
      h('button.wo-btn.wide', { onclick: async () => {
        const land = await pickLand(app, file.shape);
        if (!land || gone || file.land) return;
        hold.set({ land }, ME); scene.setLand(land); draw();
      } }, ic('mix'), h('span', { text: '지형 고르기' }))));
    if (loose.length) parts.push(part('따로 떠 있는 생각', ...loose.map(x => line(x, tool('tie', `${nameOf(x)} 잇기`, () => joinTo(x))))));
    if (!isRoot) {
      parts.unshift(part('이어진 곳', n.loose ? h('p.wo-note', { text: '끊어져서 따로 떠 있어요' }) : line(node(n.parent), tool('cut', '끊기', () => cut(n))),
        h('button.wo-btn.wide', { onclick: () => joinTo(n) }, ic('tie'), h('span', { text: n.loose ? '원하는 곳에 잇기' : '다른 곳으로 옮겨 잇기' }))));
      if (file.novel) parts.unshift(part('분류', h('div.wo-kinds', {}, ...[...KINDS, [null, { name: '없음' }]].map(([k, v]) =>
        kindChip(v.name, (kind ? n.kind : null) === k, () => { hold.setKind(n, k, ME); feed(); draw(); })))));
      const label = l => h('button.wo-label', { text: l.label || '관계 적기', title: '눌러서 관계 적기', onclick: async () => {
        const v = await app.ask('어떤 관계인가요?', l.label ?? '', '예: 친구, 아버지, 라이벌');
        if (v !== null && !gone) { l.label = v; redo(); }
      } });
      parts.push(
        part('멀리 있는 생각과 이은 선', ...ties.map(l => line(node(l.a === here ? l.b : l.a), file.novel || l.label ? label(l) : null, tool('close', '선 끊기', () => { doc.links = doc.links.filter(x => x !== l); redo(); }))),
          h('button.wo-btn.wide', { onclick: async () => {
            const to = await pick('무엇과 이을까요?', doc.nodes.filter(x => x.id !== here && x.id !== 'root' && x.parent !== here && n.parent !== x.id && !ties.some(l => l.a === x.id || l.b === x.id)));
            if (to && node(here) === n) { doc.links.push({ id: uid(), a: here, b: to }); redo(); }
          } }, ic('tie'), h('span', { text: '다른 생각과 선 잇기' }))),
        part('그림', h('div.wo-marks', {}, ...Object.entries(config.marks).map(([k, label]) => {
          const b = h('button', { title: label, 'aria-label': label, 'aria-pressed': String(n.mark === k), onclick: () => { n.mark = k; n.own = true; redo(); } });
          b.style.backgroundImage = small(k, colorOf(n), 0);
          return b;
        }))),
        part('색 (아래로 이어진 것까지)', h('div.wo-colors', {}, ...Object.entries(config.colors).map(([k, c], i) => {
          const b = h('button', { 'aria-label': `색 ${i + 1}`, 'aria-pressed': String(colorOf(n) === c), onclick: () => { n.color = k; redo(); } });
          b.style.background = c;
          return b;
        }))));
    }
    panel.replaceChildren(h('header', {}, h('small', { text: !isRoot && file.novel && kind ? `${kind.name} · ${level(depth)}` : level(depth) }), isRoot ? null : tool('trash', '지우기', () => drop(n)), tool('close', '메모 칸 접기', () => { open = false; draw(); })),
      name, text, ...parts);
    panel.scrollTop = same ? y : 0;
  }

  const onKey = e => {
    if (document.querySelector('dialog[open]') || e.isComposing) return;
    if (embed && e.target !== document.body && !root.contains(e.target)) return;      // 글쓰기툴의 다른 칸에서 친 것
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); add(here); }
    if (!embed && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    if (e.key === 'Escape') { if (e.target.closest?.('.wo-panel')) e.target.blur(); else if (here !== 'root') go(node(here).parent); }
  };
  document.addEventListener('keydown', onKey);
  offs.push(hold.on(from => {      // 다른 화면에서 고쳤을 때
    if (from === ME) return;
    drawNovel();
    if (!node(here)) go('root'); else { feed(); draw(); }
  }));

  root.replaceChildren(
    topBar(app, crumbs, state, novel,
      tool('search', '찾기', async () => { const id = await pick('어디로 갈까요?', hold.items()); if (id) go(id); }),
      tool('home', `${shape.name} 전체 보기`, () => { only = null; go('root'); }), tool('minus', '멀리', () => scene.zoom(1.25)), tool('plus', '가까이', () => scene.zoom(.8)),
      tool('clock', '지난 버전', history), tool('panel', '메모 칸 접기/펴기', () => { open = !open; draw(); }),
      embed ? null : h('button.wo-btn.wo-save', { title: 'Ctrl+S', onclick: save }, ic('save'), h('span', { text: '저장' }))),
    h('div.wo-work', {}, host, panel));
  drawNovel(); feed(); scene.look(here); draw();
  if (!file.name) panel.querySelector('.wo-name').focus();

  return () => {
    gone = true;
    document.removeEventListener('keydown', onKey);
    offs.forEach(f => f());
    tidy(node(here));
    scene.destroy();
  };
}
