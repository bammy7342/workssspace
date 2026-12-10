// 글 쓰는 화면. 종이만 보이고, 왼쪽 끝에 커서를 대면 목록, 오른쪽 끝에 대면 도구가 나옴
import { config } from './config.js';
import { MARK, clean, forEdit, fromText, toText, count } from './text.js';
import { newPart, when, nameOf, num } from './data.js';
import { goalButton, removePiece } from './list.js';
import { toWord, toTxt, toPdf } from './export.js';

const EDGE = 44;        // 화면 끝에서 이만큼 가까우면 나타남(px)
const cmd = (name, value) => document.execCommand(name, false, value);

export async function renderEditor(root, ctx, data, id) {
  const { h } = ctx;
  const piece = await data.find(id);
  if (!piece) { ctx.go(); return () => {}; }
  let parts = await data.doc(id), cur = 0, gone = false;
  let title = piece.title, type = piece.type;
  const isLong = () => type === 'long';
  const now = () => ({ title, type, parts });
  const fresh = piece.at === piece.made;     // 방금 만들고 아직 한 번도 저장하지 않은 글
  let touched = false;
  if (!fresh) await data.keep(id, now());    // 이번에 고치기 전 모습
  let kept = Date.now(), before = count(parts), timer = 0, range = null, saving = Promise.resolve();

  // ── 종이 ──
  const area = (cls, hint) => {
    const el = h('textarea.' + cls, { rows: 1, placeholder: hint, 'aria-label': hint, maxlength: 100, spellcheck: 'false' });
    el.addEventListener('input', () => { if (el.value.includes('\n')) el.value = el.value.replace(/\n/g, ' '); });
    return el;
  };
  const titleEl = area('w-title', '제목');
  const partEl = area('w-part', '챕터 제목');
  const body = h('div.w-body', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': '본문', spellcheck: 'false' });
  const turn = h('div.w-turn');
  const paper = h('article.w-paper', {}, titleEl, partEl, body, turn);
  const scroll = h('div.w-scroll', {}, paper);
  const chars = h('span'), state = h('span.w-state', { role: 'status' });
  const goal = await goalButton(ctx, data);
  const foot = h('footer.w-foot.w-glass', {}, chars, goal, state);

  const next = (a, b) => a.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); b().focus(); }
  });
  next(titleEl, () => isLong() ? partEl : body);
  next(partEl, () => body);
  const look = () => {
    body.classList.toggle('empty', !body.textContent && !body.querySelector('li,h2,h3,blockquote'));
    chars.textContent = num(count(parts)) + '자';
    chars.title = `공백 빼고 ${num(parts.reduce((s, p) => s + toText(p.html).replace(/\s/g, '').length, 0))}자`;
  };
  const font = () => { const f = ctx.fonts.find(x => x.id === piece.font) ?? ctx.fonts[0]; paper.style.setProperty('--w-font', f.css); return f; };
  const partName = i => parts[i].title.trim() || `${i + 1}장`;
  function drawPaper() {
    titleEl.value = title;
    const p = parts[cur];
    partEl.hidden = turn.hidden = !isLong();
    partEl.value = p.title;
    partEl.placeholder = `${cur + 1}장 제목`;
    body.innerHTML = forEdit(p.html);
    range = null;
    turn.replaceChildren(
      ...(cur > 0 ? [h('button', { text: '← ' + partName(cur - 1), onclick: () => goPart(cur - 1) })] : []),
      cur < parts.length - 1 ? h('button.w-right', { text: partName(cur + 1) + ' →', onclick: () => goPart(cur + 1) })
        : h('button.w-right', { text: '+ 새 챕터', onclick: addPart }));
    look();
  }

  // ── 저장 ──
  const touch = () => { touched = true; state.textContent = ''; clearTimeout(timer); timer = setTimeout(flush, 500); };
  function flush() {
    if (!timer || gone) return saving;
    clearTimeout(timer); timer = 0;
    const n = count(parts), diff = n - before;
    before = n;
    const snap = structuredClone(now());
    const keepNow = Date.now() - kept > config.versionEvery * 60000;
    if (keepNow) kept = Date.now();
    return saving = saving.then(async () => {
      await data.save(id, snap);
      if (diff) goal.set(await data.addToday(diff));
      if (keepNow) await data.keep(id, snap);
      state.textContent = timer ? '' : '저장됨';
    }).catch(() => { state.textContent = '저장하지 못했어요'; });
  }
  titleEl.addEventListener('input', () => { title = titleEl.value; touch(); });
  partEl.addEventListener('input', () => { parts[cur].title = partEl.value; touch(); drawLeft(); });
  const caretEnd = () => { const s = getSelection(); s.selectAllChildren(body); s.collapseToEnd(); };
  body.addEventListener('input', e => {
    // 다 지웠을 때도 늘 문단 하나는 있게 (한글을 조합하는 중에는 건드리지 않음)
    if (!e.isComposing && !body.firstElementChild) { body.innerHTML = fromText(body.textContent); caretEnd(); }
    parts[cur].html = clean(body);
    look(); touch();
  });

  // 붙여넣기는 글자만 (다른 곳의 색과 크기가 따라오지 않게)
  // 여러 줄은 한 줄씩 넣음 (한 번에 넣으면 앞뒤 문단과 붙어 버림). 아주 긴 글만 한 번에
  const insert = text => {
    const lines = text.split('\n');
    if (lines.length > 300) return cmd('insertHTML', fromText(text));
    lines.forEach((l, i) => { if (i) cmd('insertParagraph'); if (l) cmd('insertText', l); });
  };
  // 커서가 있는 문단 다음에 새 문단으로 넣기
  const insertAfter = text => {
    const n = getSelection().anchorNode, el = (n.nodeType === 1 ? n : n.parentElement).closest('p,h2,h3,blockquote,li');
    if (el && body.contains(el) && el.textContent) {
      const s = getSelection(); s.selectAllChildren(el); s.collapseToEnd();
      cmd('insertParagraph');
      if (within('h2,h3,blockquote')) block(within('h2,h3,blockquote').localName);
    }
    insert(text);
  };
  body.addEventListener('paste', e => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (t.includes('\n')) insert(t); else if (t) cmd('insertText', t);
  });
  body.addEventListener('drop', e => e.preventDefault());
  body.addEventListener('focus', () => cmd('defaultParagraphSeparator', 'p'), { once: true });

  // ── 글씨를 고르면 뜨는 메뉴 ──
  const within = sel => { const n = getSelection().anchorNode; return (n?.nodeType === 1 ? n : n?.parentElement)?.closest(sel); };
  const block = tag => {
    const el = within(tag);
    if (!el) return cmd('formatBlock', tag);
    if (tag !== 'blockquote') return cmd('formatBlock', 'p');
    cmd('outdent');                          // 인용은 formatBlock으로 안 풀림
    if (!within('p,li')) cmd('formatBlock', 'p');
  };
  const marked = () => !!within(`span[style*="${MARK}"]`);
  const tools = [
    ['제목', 'w-t-h', () => block('h2'), () => !!within('h2')],
    ['굵게', 'w-t-b', () => cmd('bold'), () => document.queryCommandState('bold')],
    ['밑줄', 'w-t-u', () => cmd('underline'), () => document.queryCommandState('underline')],
    ['형광펜', 'w-t-m', () => cmd('hiliteColor', marked() ? 'transparent' : MARK), marked],
    ['인용', 'w-t-q', () => block('blockquote'), () => !!within('blockquote')],
    ['목록', 'w-t-l', () => cmd('insertUnorderedList'), () => !!within('ul')],
  ].map(([name, cls, run, on]) => Object.assign(
    h('button.' + cls, { text: name, onclick: () => { run(); showMenu(); } }), { on }));
  const menu = h('div.w-menu.w-glass', { hidden: '', role: 'toolbar', 'aria-label': '글 꾸미기' }, ...tools);
  menu.addEventListener('pointerdown', e => e.preventDefault());      // 고른 글씨가 풀리지 않게
  menu.addEventListener('mousedown', e => e.preventDefault());
  let down = false;
  function showMenu() {
    const s = getSelection();
    const ok = !down && s.rangeCount && !s.isCollapsed && s.toString().trim() && body.contains(s.anchorNode) && body.contains(s.focusNode);
    menu.hidden = !ok;
    if (!ok) return;
    tools.forEach(t => t.setAttribute('aria-pressed', String(t.on())));
    const r = s.getRangeAt(0).getBoundingClientRect(), box = root.getBoundingClientRect();
    const w = menu.offsetWidth, top = r.top - box.top - menu.offsetHeight - 10;
    menu.style.left = Math.max(12, Math.min(r.left - box.left + r.width / 2 - w / 2, box.width - w - 12)) + 'px';
    menu.style.top = (top > 12 ? top : r.bottom - box.top + 10) + 'px';
  }
  const onSelect = () => {
    const s = getSelection();
    if (s.rangeCount && body.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange();
    showMenu();
  };
  const onDown = e => { down = body.contains(e.target); if (down) menu.hidden = true; };
  const onUp = () => { if (down) { down = false; setTimeout(showMenu); } };
  document.addEventListener('selectionchange', onSelect);
  document.addEventListener('pointerdown', onDown);
  document.addEventListener('pointerup', onUp);
  scroll.addEventListener('scroll', () => { if (!menu.hidden) showMenu(); });

  // 빈 제목·인용 줄에서 Enter = 보통 글로 돌아오기
  body.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !getSelection().isCollapsed) return;
    const el = within('h2,h3,blockquote');
    if (el && body.contains(el) && !el.textContent) { e.preventDefault(); block(el.localName); }
  });

  // ── 왼쪽: 챕터와 다른 글 ──
  const left = h('nav.w-left.w-glass', { 'aria-label': '글 목록' });
  async function drawLeft() {
    const others = (await data.list()).filter(p => p.id !== id).slice(0, 12);
    const mini = (what, name, i, onclick) => h('button.w-mini', { ...what, title: name, 'aria-label': `${partName(i)} ${name}`, onclick });
    left.replaceChildren(
      h('button.w-item.w-all', { onclick: () => ctx.go() }, h('i', { icon: 'prev' }), h('span', { text: '모든 글' })),
      ...(isLong() ? [h('h2', { text: '챕터' }),
        ...parts.map((p, i) => h('div.w-row', { 'aria-current': i === cur ? 'true' : null },
          h('button.w-item', { onclick: () => goPart(i) }, h('span', { text: partName(i) }), h('small', { text: num(count([p])) })),
          i > 0 ? mini({ text: '↑' }, '위로', i, () => swap(i, i - 1)) : null,
          i < parts.length - 1 ? mini({ text: '↓' }, '아래로', i, () => swap(i, i + 1)) : null,
          parts.length > 1 ? mini({ icon: 'trash' }, '지우기', i, () => dropPart(i)) : null)),
        h('button.w-item.w-soft', { onclick: addPart }, h('i', { icon: 'plus' }), h('span', { text: '새 챕터' }))] : []),
      ...(others.length ? [h('h2', { text: '다른 글' }), ...others.map(p =>
        h('button.w-item', { onclick: () => ctx.go(p.id) }, h('span', { text: nameOf(p) }), h('small', { text: when(p.at) })))] : []));
  }
  const goPart = i => { flush(); cur = i; drawPaper(); drawLeft(); scroll.scrollTop = 0; };
  const addPart = () => { parts.push(newPart()); touch(); goPart(parts.length - 1); partEl.focus(); };
  const swap = (a, b) => {
    const me = parts[cur];
    [parts[a], parts[b]] = [parts[b], parts[a]];
    cur = parts.indexOf(me); touch(); drawPaper(); drawLeft();
  };
  async function dropPart(i) {
    if (count([parts[i]]) && !await ctx.sure(`'${partName(i)}' 챕터를 지울까요?`, '오른쪽 도구의 지난 버전에서 되돌릴 수 있어요.')) return;
    await flush();
    await data.keep(id, now());
    const me = parts[cur];
    parts.splice(i, 1);
    before = count(parts);                   // 지운 만큼 오늘 쓴 글자에서 빼지 않음
    cur = parts.includes(me) ? parts.indexOf(me) : Math.min(i, parts.length - 1);
    touch(); drawPaper(); drawLeft();
  }

  // ── 오른쪽: 도구와 열린 칸 ──
  const panel = h('aside.w-panel.w-glass', { hidden: '' });
  let openName = null;
  const views = { memo: ['메모 보기', 'memo', memoView], old: ['지난 버전', 'clock', oldView], out: ['내보내기', 'out', outView], info: ['글 정보', 'gear', infoView] };
  const rail = h('div.w-rail.w-glass', { role: 'toolbar', 'aria-label': '도구' }, ...Object.entries(views).map(([k, [name, icon]]) =>
    h('button.round', { icon, title: name, 'aria-label': name, 'data-k': k, onclick: () => openPanel(openName === k ? null : k) })));
  async function openPanel(k) {
    openName = k; menu.hidden = true;
    root.classList.toggle('w-wide', !!k);
    rail.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    if (!k) { panel.hidden = true; return; }
    const inside = await views[k][2]();
    if (openName !== k) return;
    panel.replaceChildren(h('header', {}, h('h2', { text: views[k][0] }), h('button.round', { icon: 'close', 'aria-label': '닫기', onclick: () => openPanel(null) })), ...inside);
    panel.hidden = false;
  }
  const chip = (text, on, onclick) => h('button.chip', { text, 'aria-pressed': String(on), onclick });

  let allMemos = false;
  async function memoView() {
    const list = (await ctx.memos.list({ all: allMemos })).sort((a, b) => b.at - a.at);
    const tab = (text, on) => chip(text, allMemos === on, () => { allMemos = on; openPanel('memo'); });
    return [h('div.w-chips', {}, tab('이 페이지', false), tab('전체', true)),
      ...list.map(m => h('div.w-box', {}, m.title.trim() ? h('b', { text: m.title }) : null, m.text.trim() ? h('p', { text: m.text }) : null,
        h('button.w-link', { text: '글에 넣기', onclick: () => {
          const at = range;
          body.focus();
          if (at && body.contains(at.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(at); s.collapseToEnd(); } else caretEnd();
          insertAfter([m.title.trim(), m.text.trim()].filter(Boolean).join('\n'));
        } }))),
      ...(list.length ? [] : [h('p.w-empty', { text: allMemos ? '아직 메모가 없어요' : '이 페이지에 적은 메모가 없어요' })])];
  }

  async function oldView() {
    const list = await data.olds(id);
    return [h('p.w-note', { text: `글을 열 때, 그리고 쓰는 동안 ${config.versionEvery}분마다 남겨요. 최근 ${config.versions}개까지 있어요.` }),
      ...list.map(v => {
        const t = new Date(v.at), hm = [t.getHours(), t.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
        const text = h('p', { hidden: '', text: v.parts.map((p, i) => (v.type === 'long' ? `[${p.title || `${i + 1}장`}]\n` : '') + toText(p.html)).join('\n\n') });
        const back = h('button.w-link', { hidden: '', text: '이때로 되돌리기', onclick: async () => {
          await flush();
          await data.keep(id, now());         // 되돌리기 전 모습도 남김
          ({ title, type } = v); parts = structuredClone(v.parts); cur = 0;
          piece.type = type;
          before = count(parts);
          await data.patch(id, { type });
          touch(); await flush();
          drawPaper(); drawLeft(); openPanel('old');
          ctx.toast('지난 버전으로 되돌렸어요');
        } });
        return h('div.w-box', {}, h('button.w-fold', { onclick: () => { text.hidden = back.hidden = !text.hidden; } },
          h('b', { text: `${t.getMonth() + 1}월 ${t.getDate()}일 ${hm}` }), h('small', { text: num(v.chars) + '자' })), text, back);
      }),
      ...(list.length ? [] : [h('p.w-empty', { text: '아직 남은 버전이 없어요' })])];
  }

  function outView() { return [
    ['워드 파일', '워드와 한글에서 열려요 (.doc)', () => toWord(now())],
    ['글자만', '메모장에서 열려요 (.txt)', () => toTxt(now())],
    ['PDF', '인쇄 창에서 "PDF로 저장"을 고르세요', () => toPdf(now(), font().css, ctx.fontsCss)],
  ].map(([name, note, run]) => h('button.w-box.w-press', { onclick: run }, h('b', { text: name }), h('small', { text: note }))); }

  async function infoView() {
    const folders = await data.folders();
    const set = async props => { Object.assign(piece, props); await data.patch(id, props); openPanel('info'); };
    const group = (name, ...kids) => h('section.w-group', {}, h('h3', { text: name }), h('div.w-chips', {}, ...kids));
    const tag = h('input.w-tag', { placeholder: '태그 적고 Enter', 'aria-label': '새 태그', maxlength: 20 });
    tag.addEventListener('keydown', e => {
      const t = tag.value.trim().replace(/^#/, '');
      if (e.key === 'Enter' && !e.isComposing && t) set({ tags: [...new Set([...piece.tags, t])] });
    });
    return [
      group('종류', ...Object.entries(config.types).map(([k, t]) => chip(t.name, type === k, () => setType(k)))),
      group('폴더', chip('없음', !piece.folder, () => set({ folder: null })), ...folders.map(f => chip(f, piece.folder === f, () => set({ folder: f }))),
        h('button.chip.w-quiet', { text: '+ 폴더', onclick: async () => {
          const f = await ctx.ask('새 폴더', { hint: '폴더 이름' });
          if (f) { await data.addFolder(f); set({ folder: f }); }
        } })),
      group('태그', ...piece.tags.map(t => h('button.chip', { text: `#${t} ×`, title: '눌러서 빼기', onclick: () => set({ tags: piece.tags.filter(x => x !== t) }) })), tag),
      group('본문 글꼴', ...ctx.fonts.map(f => {
        const b = chip(f.name, piece.font === f.id, () => { set({ font: f.id }); font(); });
        b.style.fontFamily = f.css;
        return b;
      })),
      h('button.w-link.w-danger', { text: '이 글 지우기', onclick: async () => {
        await flush();
        removePiece(ctx, data, { ...piece, title }, () => { if (!gone) { gone = true; ctx.go(); } });
      } }),
    ];
  }
  // 종류 바꾸기. 긴 글 → 다른 종류면 챕터를 이어 붙임 (챕터 제목은 글 속 제목으로)
  async function setType(k) {
    if (k === type) return;
    await flush();
    if (type === 'long') {
      if (parts.length > 1) {
        if (!await ctx.sure('챕터를 하나로 이을까요?', '챕터 제목은 글 속의 제목으로 남아요. 지난 버전에서 되돌릴 수 있어요.', '잇기')) return;
        await data.keep(id, now());
      }
      const solo = parts.length === 1 && !parts[0].title.trim();
      parts = [newPart('', solo ? parts[0].html : parts.map((p, i) => fromText(partName(i)).replace(/(<\/?)p>/g, '$1h2>') + p.html).join(''))];
      cur = 0;
    }
    type = piece.type = k;
    before = count(parts);
    await data.patch(id, { type });
    touch(); drawPaper(); drawLeft(); openPanel('info');
  }

  // ── 양쪽 끝에 커서를 대면 나오기 ──
  const onMove = e => {
    const b = root.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const corner = y < 120 && x < 260;        // 왼쪽 위는 뒤로가기와 컨트롤 자리
    const l = root.classList.contains('w-l'), r = root.classList.contains('w-r');
    if (!l && x < EDGE && !corner) drawLeft();      // 열 때마다 글자 수와 시간을 새로
    root.classList.toggle('w-l', l ? x < left.offsetWidth + 40 : x < EDGE && !corner);
    root.classList.toggle('w-r', x > b.width - (r ? rail.offsetWidth + 50 : EDGE));
  };
  const onLeave = () => root.classList.remove('w-l', 'w-r');
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerleave', onLeave);
  const onKey = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); Promise.resolve(flush()).then(() => { state.textContent = '저장됨'; }); }
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (!menu.hidden) menu.hidden = true; else if (openName) openPanel(null); }
  };
  document.addEventListener('keydown', onKey);
  addEventListener('pagehide', flush);
  ctx.memos.onChange(() => { if (openName === 'memo' && panel.isConnected) openPanel('memo'); });

  font();
  root.replaceChildren(h('div.w-write', {}, scroll, h('i.w-edge.w-edge-l'), h('i.w-edge.w-edge-r'), left, rail, panel, foot, menu));
  drawPaper(); drawLeft();
  if (!title) titleEl.focus();

  return async () => {
    document.removeEventListener('selectionchange', onSelect);
    document.removeEventListener('pointerdown', onDown);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('keydown', onKey);
    removeEventListener('pagehide', flush);
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerleave', onLeave);
    root.classList.remove('w-l', 'w-r', 'w-wide');
    // 아무것도 안 쓴 새 글은 남기지 않음
    const blank = !title.trim() && !count(parts) && parts.length === 1 && !(await data.olds(id)).length;
    if (!gone && (blank || (fresh && !touched))) { gone = true; await saving; await data.remove(id); return; }
    await flush();
  };
}
