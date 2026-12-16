// 매뉴얼 편집 화면: 위쪽(이름·되돌리기·찾기·인쇄) / 표 도구 줄 / 왼쪽 페이지 목록 / 가운데 가로 페이지
// 페이지 안에는 표(블록)가 한 줄에 여러 개 나란히. 표 제목 줄은 포인트 색
// 칸은 눌러서 바로 쓰기. Tab = 다음 칸, Enter = 아래 칸, Shift+Enter = 칸 안에서 줄 바꿈
// 되돌리기는 매뉴얼 전체를 통째로 기억 (config.manual.undo 번까지)
import { config } from './config.js';
import { fix, fromTemplate, copyBlock, copyPage, newPage, newId } from './data.js';
import { printManual } from './print.js';

const C = config.manual;
const svg = d => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const UNDO = svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>');
const REDO = svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>');
const COPY = svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>');
const PRINT = svg('<path d="M7 9V4h10v5"/><rect x="3.500" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6H7z"/>');
const WIDE = svg('<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>');

// 엑셀에서 복사한 글(탭과 줄 바꿈) → 2차원 배열. 따옴표로 감싼 칸 안의 줄 바꿈도 읽음
function readTable(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  text = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === '\t') { rows.at(-1).push(cell); cell = ''; }
    else if (ch === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else cell += ch;
  }
  rows.at(-1).push(cell);
  return rows;
}
// 표 → 엑셀에 붙여 넣을 수 있는 글
const tsvCell = v => /[\t\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
function toTsv(b) {
  const line = (c, m) => c.map((v, i) => (m != null && i > m ? '' : tsvCell(v))).join('\t');
  return [line(b.head, null), ...b.rows.map(r => line(r.c, r.m))].join('\r\n');
}

export async function openManual(ctx, data, start, leave) {
  const { h } = ctx;
  let doc = start;
  let pi = Math.max(0, Math.min(await ctx.local.get('page:' + doc.id, 0), doc.pages.length - 1));
  let focus = null;              // 고른 칸 { b: 표 id, r: 줄 id 또는 'head', c: 몇 번째 칸 } / 표 제목 { b, t: true }
  let undo = [], redo = [], last = {};
  let found = [], foundAt = -1, query = '';
  let timer = null;

  const page = () => doc.pages[pi];
  const blockOf = id => page().blocks.find(b => b.id === id);
  const visible = (b, r) => (r.m == null ? b.head.length : r.m + 1);     // 합친 줄은 합친 칸까지만 보임

  // ── 저장 ──
  const saveEl = h('small.s-save', { text: '저장됨' });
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
    data.save(doc).then(() => { if (!timer) saveEl.textContent = '저장됨'; }, e => {
      console.warn('매뉴얼을 저장하지 못함', e);
      saveEl.textContent = '저장하지 못했어요';
      saveEl.classList.add('bad');
    });
  }

  // ── 되돌리기 ──
  // kind가 같은 글자 치기는 typingGap 안이면 한 번으로 묶음
  function remember(kind = '') {
    const now = Date.now();
    if (kind && last.kind === kind && now - last.t < C.typingGap) { last.t = now; return; }
    undo.push({ doc: JSON.stringify(doc), pi, focus });
    if (undo.length > C.undo) undo.shift();
    redo = [];
    last = { kind, t: now };
    drawHistory();
  }
  function step(from, to) {
    const s = from.pop();
    if (!s) return;
    to.push({ doc: JSON.stringify(doc), pi, focus });
    doc = fix(JSON.parse(s.doc));
    pi = Math.min(s.pi, doc.pages.length - 1);
    focus = s.focus;
    last = {};
    save();
    drawAll();
  }
  // 알림의 '되돌리기'는 그 뒤에 다른 것을 고치지 않았을 때만 (아니면 엉뚱한 것을 되돌리게 되므로)
  function undoToast(text) {
    const n = undo.length;
    ctx.toast(text, '되돌리기', () => {
      if (undo.length === n && el.isConnected) step(undo, redo);
      else ctx.toast('그 뒤에 고친 것이 있어요. Ctrl+Z로 하나씩 되돌려 주세요');
    });
  }
  // 모양이 바뀌는 고치기: 기억 → 고치기 → 저장 → 다시 그리기
  function change(fn) {
    remember();
    fn();
    save();
    drawAll();
  }

  // ── 위쪽 ──
  const undoBtn = h('button.s-tool', { title: '되돌리기 (Ctrl+Z)', 'aria-label': '되돌리기', onclick: () => step(undo, redo) });
  const redoBtn = h('button.s-tool', { title: '다시 하기 (Ctrl+Y)', 'aria-label': '다시 하기', onclick: () => step(redo, undo) });
  undoBtn.innerHTML = UNDO;
  redoBtn.innerHTML = REDO;
  const drawHistory = () => { undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length; };

  const titleIn = h('input.s-mtitle', { 'aria-label': '매뉴얼 이름', maxlength: 60, placeholder: '매뉴얼 이름' });
  const findIn = h('input', { placeholder: '매뉴얼 안에서 찾기', 'aria-label': '매뉴얼 안에서 찾기', type: 'search' });
  const findCount = h('small.s-count');
  const findList = h('div.s-found', { hidden: '' });
  const findBox = h('div.s-find', { icon: 'search' }, findIn, findCount, findList);

  const printMenu = h('div.s-menu', { hidden: '' },
    h('button', { text: '이 페이지만', onclick: () => { printMenu.hidden = true; flush(); printManual(ctx, doc, [page()]); } }),
    h('button', { text: '매뉴얼 전체', onclick: () => { printMenu.hidden = true; flush(); printManual(ctx, doc, doc.pages); } }),
    h('small', { text: "PDF로 저장하려면 인쇄 창의 '대상'에서 'PDF로 저장'을 고르세요." }));
  const printBtn = h('button.s-btn.ink', { title: '인쇄하거나 PDF로 저장 (Ctrl+P)', onclick: () => { printMenu.hidden = !printMenu.hidden; } }, h('span', { text: '인쇄 · PDF' }));
  printBtn.insertAdjacentHTML('afterbegin', PRINT);

  const top = h('header.s-top', {},
    h('button.s-tool', { icon: 'back', title: '매뉴얼 목록', 'aria-label': '매뉴얼 목록', onclick: () => { flush(); leave(); } }),
    titleIn, saveEl, h('div.s-push'), undoBtn, redoBtn, findBox, h('div.s-printwrap', {}, printBtn, printMenu));

  // ── 표 도구 줄 ── (누를 때 칸의 커서를 빼앗지 않게 mousedown을 막음)
  const tb = {};
  const tool = (name, label, iconName, run, title) => {
    const svgIcon = iconName.startsWith('<');
    const b = h('button.s-tbtn', { icon: svgIcon ? null : iconName, title: title || label, 'aria-label': title || label, onmousedown: e => e.preventDefault(), onclick: () => { if (!b.disabled) run(); } });
    if (svgIcon) b.innerHTML = iconName;
    b.append(h('span', { text: label }));
    tb[name] = b;
    return b;
  };
  const markBtns = config.marks.map(k => {
    const b = h('button.s-chip', { text: k.name, 'data-mark': k.id, onmousedown: e => e.preventDefault(), onclick: () => { if (!b.disabled) setMark(k.id); } });
    if (k.id) b.classList.add('mark-' + k.id);
    return b;
  });
  // 도구 묶음 하나: 이름표 + 버튼들. 묶음마다 상자로 나눔
  const group = (name, ...kids) => h('div.s-group.box', { role: 'group', 'aria-label': name }, h('b.s-glabel', { text: name }), ...kids);
  const help = [
    ['칸 쓰기', [['누르기', '칸을 누르고 바로 쓰기'], ['Tab', '다음 칸 (Shift+Tab 앞 칸)'], ['Enter', '아래 칸, 끝이면 새 줄'], ['Shift+Enter', '칸 안에서 줄 바꾸기'], ['↑ ↓', '위아래 칸으로'], ['Esc', '칸에서 나오기']]],
    ['줄 · 칸', [['칸 누르기', "위의 '줄' '칸' '줄 색' 도구가 켜져요"], ['Ctrl+Enter', '아래에 줄 더하기'], ['Alt+↑ ↓', '줄 옮기기'], ['Alt+← →', '칸 옮기기'], ['합치기', '고른 칸부터 끝까지 한 칸으로 (다시 누르면 나누기)']]],
    ['표', [['표 이름 누르기', "'표' 도구가 켜져요"], ['붙여 넣기', '엑셀에서 복사한 여러 칸을 칸에 바로'], ['표 복사', '엑셀에 붙여 넣을 수 있게 복사']]],
    ['저장 · 찾기 · 인쇄', [['자동 저장', '고치면 저절로 저장 (Ctrl+S 바로)'], ['Ctrl+Z', '되돌리기 (Ctrl+Y 다시 하기)'], ['Ctrl+F', '찾기, Enter로 다음'], ['Ctrl+P', "인쇄 · PDF (인쇄 창에서 'PDF로 저장')"]]],
  ];
  const helpBox = h('div.s-menu.s-help', { hidden: '', role: 'dialog', 'aria-label': '조작법' },
    h('div.s-helphead', {}, h('b', { text: '조작법' }), h('button.s-tool.sm', { icon: 'close', 'aria-label': '닫기', onclick: () => { helpBox.hidden = true; } })),
    ...help.map(([title, rows]) => h('section', {}, h('small', { text: title }),
      ...rows.map(([k, t]) => h('p', {}, h('kbd', { text: k }), h('span', { text: t }))))));
  const helpBtn = h('button.s-tbtn.s-helpbtn', { icon: 'note', onclick: () => { helpBox.hidden = !helpBox.hidden; } }, h('span', { text: '조작법' }));
  const tools = h('div.s-tools', {},
    group('줄',
      tool('rowUpAdd', '위에', 'plus', () => addRow(false), '위에 줄 더하기'),
      tool('rowDownAdd', '아래에', 'plus', () => addRow(true), '아래에 줄 더하기 (Ctrl+Enter)'),
      tool('rowUp', '', 'up', () => moveRow(-1), '줄을 위로 (Alt+↑)'),
      tool('rowDown', '', 'down', () => moveRow(1), '줄을 아래로 (Alt+↓)'),
      tool('rowDel', '', 'minus', delRow, '줄 지우기')),
    group('칸',
      tool('colLeftAdd', '왼쪽에', 'plus', () => addCol(false), '왼쪽에 칸 더하기'),
      tool('colRightAdd', '오른쪽에', 'plus', () => addCol(true), '오른쪽에 칸 더하기'),
      tool('colLeft', '', 'prev', () => moveCol(-1), '칸을 왼쪽으로 (Alt+←)'),
      tool('colRight', '', 'next', () => moveCol(1), '칸을 오른쪽으로 (Alt+→)'),
      tool('colDel', '', 'minus', delCol, '칸 지우기'),
      tool('merge', '합치기', 'size', merge, '이 칸부터 끝까지 한 칸으로 합치기')),
    group('줄 색', ...markBtns),
    group('표',
      tool('bCopy', '엑셀 복사', COPY, () => copyTable(blockOf(focus.b)), '표를 엑셀용으로 복사'),
      tool('bDup', '복사본', 'layers', () => dupBlock(focus.b), '표 복사본 만들기'),
      tool('bPrev', '', 'prev', () => moveBlock(focus.b, -1), '표를 앞으로'),
      tool('bNext', '', 'next', () => moveBlock(focus.b, 1), '표를 뒤로'),
      tool('bWide', '넓게', WIDE, () => { const b = blockOf(focus.b); change(() => { b.wide = !b.wide; }); }, '한 줄 전체 너비로 / 한 칸 너비로'),
      tool('bDel', '지우기', 'trash', () => delBlock(focus.b), '표 지우기')),
    h('div.s-helpwrap', {}, helpBtn, helpBox));

  // ── 왼쪽 페이지 목록 ──
  const pagesEl = h('nav.s-pages', { 'aria-label': '페이지' });

  // ── 가운데 페이지 ──
  const pageTitle = h('input.s-ptitle', { 'aria-label': '페이지 제목', placeholder: '페이지 제목', maxlength: 60 });
  const verIn = h('input.s-ver', { 'aria-label': '버전', placeholder: '버전 (예: ver.1)', maxlength: 30 });
  const noteIn = h('input.s-note', { 'aria-label': '맨 아래 한 줄', placeholder: '맨 아래 한 줄 (모든 페이지에 같이 나와요)', maxlength: 120 });
  const blocksEl = h('div.s-blocks');
  const sheet = h('article.s-page', {}, h('header', {}, pageTitle, verIn), blocksEl, h('footer', {}, noteIn));
  const colChips = C.cols.map(n => h('button.s-chip', { text: String(n), title: `한 줄에 표 ${n}개`, onclick: () => change(() => { page().cols = n; }) }));
  const addBtns = config.templates.map(t => h('button.s-btn', { icon: 'plus', title: t.hint, onclick: () => addBlock(t) }, h('span', { text: t.name })));
  const pagebar = h('div.s-pagebar', {},
    h('div.s-group', {}, h('small', { text: '표 더하기' }), ...addBtns),
    h('div.s-push'),
    h('div.s-group', {}, h('small', { text: '한 줄에 표' }), ...colChips));
  const canvas = h('div.s-canvas', {}, pagebar, sheet);
  const el = h('div.s-editor', {}, top, tools, h('div.s-body', {}, pagesEl, canvas));

  // ── 그리기 ──
  function drawAll() {
    titleIn.value = doc.title;
    drawPages();
    drawPage();
    drawTools();
    drawHistory();
    if (query) search(findIn.value, true);
    refocus();
  }

  function drawPages() {
    pagesEl.replaceChildren(...doc.pages.map((p, i) => {
      const small = (iconName, title, run, off) => {
        const b = h('button.s-tool.sm', { icon: iconName.startsWith('<') ? null : iconName, title, 'aria-label': title, disabled: off ? '' : null, onclick: e => { e.stopPropagation(); run(); } });
        if (iconName.startsWith('<')) b.innerHTML = iconName;
        return b;
      };
      return h('div.s-pg' + (i === pi ? '.on' : ''), {},
        h('button.s-pgbtn', { onclick: () => goPage(i), 'aria-current': i === pi ? 'page' : null },
          h('b', { text: String(i + 1) }), h('span', { text: p.title || '제목 없는 페이지' })),
        h('div.s-pgtools', {},
          small('up', '위로', () => movePage(i, -1), i === 0),
          small('down', '아래로', () => movePage(i, 1), i === doc.pages.length - 1),
          small(COPY, '복사본 만들기', () => copyPageAt(i)),
          small('trash', '지우기', () => delPage(i), doc.pages.length === 1)));
    }), h('button.s-addpage', { icon: 'plus', onclick: addPage }, h('span', { text: '페이지 더하기' })));
  }

  function drawPage() {
    const p = page();
    pageTitle.value = p.title;
    verIn.value = doc.ver;
    noteIn.value = doc.note;
    colChips.forEach((b, i) => b.setAttribute('aria-pressed', String(C.cols[i] === p.cols)));
    blocksEl.style.setProperty('--cols', p.cols);
    if (!p.blocks.length) {
      blocksEl.replaceChildren(h('div.s-blank', {},
        h('b', { text: '아직 표가 없어요' }),
        h('p', { text: '어떤 표로 시작할까요? 나중에 줄과 칸은 얼마든지 더하고 뺄 수 있어요.' }),
        h('div.s-group', {}, ...config.templates.map(t => h('button.s-btn', { onclick: () => addBlock(t) }, h('b', { text: t.name }), h('small', { text: t.hint }))))));
    } else blocksEl.replaceChildren(...p.blocks.map(drawBlock));
    markHits();
  }

  function cellEl(tag, b, r, c, text, span = 1) {
    const e = h(tag, { contenteditable: 'plaintext-only', spellcheck: 'false', 'data-b': b.id, 'data-r': r, 'data-c': String(c) });
    e.textContent = text;
    if (span > 1) e.colSpan = span;
    return e;
  }

  function drawBlock(b) {
    const title = h('div.s-btitle', { contenteditable: 'plaintext-only', spellcheck: 'false', 'data-b': b.id, 'data-bt': '', 'data-hint': '표 이름' });
    title.textContent = b.title;
    const head = h('tr', {}, ...b.head.map((v, c) => cellEl('th', b, 'head', c, v)));
    const body = b.rows.map(r => {
      const tr = h('tr' + (r.mark ? '.mark-' + r.mark : ''));
      const shown = visible(b, r);
      for (let c = 0; c < shown; c++) tr.append(cellEl('td', b, r.id, c, r.c[c], c === r.m ? b.head.length - r.m : 1));
      return tr;
    });
    return h('section.s-block' + (b.wide ? '.wide' : ''), { 'data-block': b.id },
      h('div.s-bhead', {}, title),
      h('table', {}, h('thead', {}, head), h('tbody', {}, ...body)));
  }

  // 표 도구 줄: 고른 칸이 있을 때만 켜짐. '표' 칸은 표 이름을 골라도 켜짐
  function drawTools() {
    const a = at();
    const on = !!a;
    Object.values(tb).forEach(b => { b.disabled = !on; });
    const fb = focus && blockOf(focus.b);
    const bs = page().blocks, bi = fb ? bs.indexOf(fb) : -1;
    for (const k of ['bCopy', 'bDup', 'bPrev', 'bNext', 'bWide', 'bDel']) tb[k].disabled = !fb;
    if (fb) {
      tb.bPrev.disabled = bi === 0;
      tb.bNext.disabled = bi === bs.length - 1;
      tb.bWide.setAttribute('aria-pressed', String(fb.wide));
      tb.bWide.title = fb.wide ? '한 칸 너비로 돌리기' : '한 줄 전체 너비로';
    } else tb.bWide.setAttribute('aria-pressed', 'false');
    if (!on && fb) { tb.merge.querySelector('span').textContent = '합치기'; return; }
    markBtns.forEach(b => { b.disabled = !on || a.i < 0; b.setAttribute('aria-pressed', String(on && a.i >= 0 && (a.row.mark || '') === b.dataset.mark)); });
    if (!on) { tb.merge.querySelector('span').textContent = '합치기'; return; }
    const n = a.b.head.length;
    const head = a.i < 0;
    tb.rowUpAdd.disabled = head;
    tb.rowUp.disabled = head || a.i === 0;
    tb.rowDown.disabled = head || a.i === a.b.rows.length - 1;
    tb.rowDel.disabled = head;
    tb.colLeft.disabled = focus.c === 0;
    tb.colRight.disabled = focus.c >= n - 1;
    tb.colDel.disabled = n === 1;
    const merged = !head && a.row.m != null;
    tb.merge.querySelector('span').textContent = merged ? '나누기' : '합치기';
    tb.merge.title = merged ? '합친 칸을 다시 나누기' : '이 칸부터 끝까지 한 칸으로 합치기';
    tb.merge.disabled = head || (!merged && focus.c >= n - 1);
  }

  // ── 고른 칸 ──
  function at() {
    if (!focus || focus.t || focus.r == null) return null;
    const b = blockOf(focus.b);
    if (!b) return null;
    if (focus.r === 'head') return { b, i: -1, row: null };
    const i = b.rows.findIndex(r => r.id === focus.r);
    return i < 0 ? null : { b, i, row: b.rows[i] };
  }
  function findEl(f) {
    if (!f) return null;
    if (f.t) return blocksEl.querySelector(`[data-b="${f.b}"][data-bt]`);
    const b = blockOf(f.b);
    let c = f.c;
    const r = b?.rows.find(x => x.id === f.r);
    if (r && r.m != null && c > r.m) c = r.m;
    return blocksEl.querySelector(`[data-b="${f.b}"][data-r="${f.r}"][data-c="${c}"]`);
  }
  function caretEnd(e) {
    e.focus();
    const s = getSelection();
    s.selectAllChildren(e);
    s.collapseToEnd();
  }
  function refocus() {
    const e = findEl(focus);
    const now = document.activeElement;
    if (e && (now === document.body || !el.contains(now))) caretEnd(e);      // 다시 그려서 커서가 사라졌을 때만
  }
  function focusCell(f) {
    focus = f;
    const e = findEl(f);
    if (e) caretEnd(e);
    drawTools();
  }

  // ── 줄 ──
  const blankRow = n => ({ id: newId(), c: Array(n).fill(''), mark: '', m: null });
  function addRow(below) {
    const a = at();
    if (!a) return;
    const r = blankRow(a.b.head.length);
    change(() => { a.b.rows.splice(below ? a.i + 1 : a.i, 0, r); focus = { b: a.b.id, r: r.id, c: focus.c }; });
  }
  function moveRow(d) {
    const a = at();
    if (!a || a.i < 0) return;
    const j = a.i + d;
    if (j < 0 || j >= a.b.rows.length) return;
    change(() => { a.b.rows.splice(j, 0, a.b.rows.splice(a.i, 1)[0]); });
  }
  function delRow() {
    const a = at();
    if (!a || a.i < 0) return;
    change(() => {
      a.b.rows.splice(a.i, 1);
      const next = a.b.rows[Math.min(a.i, a.b.rows.length - 1)];
      focus = next ? { ...focus, r: next.id } : { ...focus, r: 'head' };
    });
  }
  function setMark(id) {
    const a = at();
    if (!a || a.i < 0) return;
    change(() => { a.row.mark = id; });
  }
  function merge() {
    const a = at();
    if (!a || a.i < 0) return;
    const r = a.row, c = focus.c;
    change(() => {
      if (r.m != null) { r.m = null; return; }
      r.c[c] = r.c.slice(c).map(v => v.trim()).filter(Boolean).join(' ');
      for (let k = c + 1; k < r.c.length; k++) r.c[k] = '';
      r.m = c;
    });
  }

  // ── 칸(열) ──
  function addCol(right) {
    const a = at();
    if (!a) return;
    const k = right ? focus.c + 1 : focus.c;
    change(() => {
      a.b.head.splice(k, 0, '');
      for (const r of a.b.rows) {
        r.c.splice(k, 0, '');
        if (r.m != null && k <= r.m) r.m++;
      }
      focus = { ...focus, c: k };
    });
  }
  function moveCol(d) {
    const a = at();
    if (!a) return;
    const c = focus.c, j = c + d;
    if (j < 0 || j >= a.b.head.length) return;
    const swap = arr => { [arr[c], arr[j]] = [arr[j], arr[c]]; };
    change(() => {
      swap(a.b.head);
      for (const r of a.b.rows) if (r.m == null || Math.max(c, j) < r.m) swap(r.c);
      focus = { ...focus, c: j };
    });
  }
  function delCol() {
    const a = at();
    if (!a || a.b.head.length < 2) return;
    const k = focus.c;
    change(() => {
      a.b.head.splice(k, 1);
      for (const r of a.b.rows) {
        const v = r.c.splice(k, 1)[0];
        if (r.m == null) continue;
        if (r.m > k) r.m--;
        else if (r.m === k) {
          if (k >= r.c.length) r.m = null;
          else r.c[k] = v;          // 합친 칸의 글자를 남김
        }
      }
      focus = { ...focus, c: Math.min(k, a.b.head.length - 1) };
    });
  }

  // ── 표 ──
  function addBlock(t) {
    const b = fromTemplate(t);
    change(() => { page().blocks.push(b); focus = { b: b.id, t: true }; });
    findEl(focus)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const e = findEl(focus);
    if (e) { e.focus(); getSelection().selectAllChildren(e); }      // 표 이름을 바로 고쳐 쓸 수 있게 골라 둠
  }
  function dupBlock(id) {
    const bs = page().blocks;
    const i = bs.findIndex(b => b.id === id);
    const c = copyBlock(bs[i]);
    c.title = bs[i].title ? bs[i].title + ' 복사본' : '';
    change(() => { bs.splice(i + 1, 0, c); focus = { b: c.id, t: true }; });
  }
  function moveBlock(id, d) {
    const bs = page().blocks;
    const i = bs.findIndex(b => b.id === id), j = i + d;
    if (j < 0 || j >= bs.length) return;
    change(() => { bs.splice(j, 0, bs.splice(i, 1)[0]); });
  }
  function delBlock(id) {
    const bs = page().blocks;
    const b = bs.find(x => x.id === id);
    change(() => { bs.splice(bs.indexOf(b), 1); if (focus?.b === id) focus = null; });
    undoToast(`'${b.title || '이름 없는 표'}' 표를 지웠어요`);
  }
  async function copyTable(b) {
    try {
      await navigator.clipboard.writeText(toTsv(b));
      ctx.toast('표를 복사했어요. 엑셀이나 다른 표 칸에 붙여 넣을 수 있어요');
    } catch { ctx.toast('복사하지 못했어요'); }
  }

  // ── 페이지 ──
  function goPage(i) {
    if (i === pi) return;
    pi = i;
    focus = null;
    ctx.local.set('page:' + doc.id, i);
    drawAll();
    canvas.scrollTop = 0;
  }
  function addPage() {
    change(() => { doc.pages.splice(pi + 1, 0, newPage()); pi++; focus = null; });
    ctx.local.set('page:' + doc.id, pi);
    pageTitle.focus();
  }
  function copyPageAt(i) {
    const c = copyPage(doc.pages[i]);
    c.title = doc.pages[i].title ? doc.pages[i].title + ' 복사본' : '';
    change(() => { doc.pages.splice(i + 1, 0, c); pi = i + 1; focus = null; });
  }
  function movePage(i, d) {
    const j = i + d;
    if (j < 0 || j >= doc.pages.length) return;
    change(() => { doc.pages.splice(j, 0, doc.pages.splice(i, 1)[0]); if (pi === i) pi = j; else if (pi === j) pi = i; });
  }
  function delPage(i) {
    if (doc.pages.length < 2) return;
    const name = doc.pages[i].title || `${i + 1}쪽`;
    change(() => { doc.pages.splice(i, 1); pi = Math.min(pi >= i && pi > 0 ? pi - 1 : pi, doc.pages.length - 1); focus = null; });
    undoToast(`'${name}' 페이지를 지웠어요`);
  }

  // ── 찾기 ──
  function search(q, quiet = false) {
    query = q.trim().toLowerCase();
    found = [];
    if (!quiet) foundAt = -1;
    if (query) doc.pages.forEach((p, i) => {
      const add = (text, f) => { if (text.toLowerCase().includes(query)) found.push({ i, text, ...f }); };
      add(p.title, { where: '페이지 제목' });
      for (const b of p.blocks) {
        const name = b.title || '이름 없는 표';
        add(b.title, { b: b.id, t: true, where: name });
        b.head.forEach((v, c) => add(v, { b: b.id, r: 'head', c, where: name }));
        for (const r of b.rows) for (let c = 0; c < visible(b, r); c++) add(r.c[c], { b: b.id, r: r.id, c, where: name });
      }
    });
    foundAt = Math.min(foundAt, found.length - 1);
    findCount.textContent = !query ? '' : found.length ? (foundAt >= 0 ? `${foundAt + 1} / ${found.length}` : `${found.length}개`) : '없어요';
    if (!quiet) drawFound();
    markHits();
  }
  function drawFound() {
    findList.hidden = !query;
    if (!query) return;
    if (!found.length) { findList.replaceChildren(h('p', { text: '찾는 글자가 없어요' })); return; }
    findList.replaceChildren(...found.slice(0, C.maxFound).map((f, k) => {
      const t = f.text.replace(/\s+/g, ' ');
      const s = t.toLowerCase().indexOf(query);
      return h('button', { onmousedown: e => e.preventDefault(), onclick: () => { findList.hidden = true; goFound(k, true); } },
        h('small', { text: `${f.i + 1}쪽 · ${f.where}` }),
        h('span', {}, t.slice(Math.max(0, s - 12), s), h('mark', { text: t.slice(s, s + query.length) }), t.slice(s + query.length, s + query.length + 30)));
    }), ...(found.length > C.maxFound ? [h('p', { text: `그 밖에 ${found.length - C.maxFound}개 더 있어요` })] : []));
  }
  function markHits() {
    blocksEl.querySelectorAll('.s-hit').forEach(e => e.classList.remove('s-hit'));
    pageTitle.classList.toggle('s-hit', !!query && page().title.toLowerCase().includes(query));
    if (!query) return;
    blocksEl.querySelectorAll('[data-b]').forEach(e => { if (e.textContent.toLowerCase().includes(query)) e.classList.add('s-hit'); });
  }
  function goFound(k, focusIt = false) {
    const f = found[k];
    if (!f) return;
    foundAt = k;
    findCount.textContent = `${k + 1} / ${found.length}`;
    if (f.i !== pi) { pi = f.i; focus = null; ctx.local.set('page:' + doc.id, pi); drawAll(); }
    const e = f.b ? findEl(f.t ? { b: f.b, t: true } : f) : pageTitle;
    if (!e) return;
    e.scrollIntoView({ block: 'center', behavior: 'smooth' });
    e.classList.remove('s-here');
    void e.offsetWidth;
    e.classList.add('s-here');
    if (focusIt) {
      if (e === pageTitle) pageTitle.focus();
      else focusCell(f.t ? { b: f.b, t: true } : { b: f.b, r: f.r, c: f.c });
    }
  }
  let findTimer = null;
  findIn.addEventListener('input', () => { clearTimeout(findTimer); findTimer = setTimeout(() => search(findIn.value), 150); });
  findIn.addEventListener('focus', () => { if (query) drawFound(); });
  findIn.addEventListener('blur', () => setTimeout(() => { findList.hidden = true; }, 150));
  findIn.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      clearTimeout(findTimer);
      if (findIn.value.trim().toLowerCase() !== query) search(findIn.value);
      if (!found.length) return;
      findList.hidden = true;
      goFound((foundAt + (e.shiftKey ? -1 : 1) + found.length) % found.length);
    } else if (e.key === 'Escape') {
      findIn.value = '';
      search('');
      findIn.blur();
    }
  });

  // ── 글자 고치기 (다시 그리지 않고 자료만 바꿈) ──
  const bindText = (input, key, set) => {
    input.addEventListener('beforeinput', () => remember('type:' + key));
    input.addEventListener('input', () => { set(input.value); save(); });
  };
  bindText(titleIn, 'mtitle', v => { doc.title = v; });
  bindText(verIn, 'ver', v => { doc.ver = v; });
  bindText(noteIn, 'note', v => { doc.note = v; });
  bindText(pageTitle, 'ptitle', v => {
    page().title = v;
    const label = pagesEl.querySelector('.s-pg.on .s-pgbtn span');
    if (label) label.textContent = v || '제목 없는 페이지';
  });

  const read = e => e.innerText.replace(/\n$/, '');
  blocksEl.addEventListener('beforeinput', e => {
    const t = e.target.closest('[data-b]');
    if (t) remember('type:' + t.dataset.b + (t.dataset.r ?? 't') + (t.dataset.c ?? ''));
  });
  blocksEl.addEventListener('input', e => {
    const t = e.target.closest('[data-b]');
    const b = t && blockOf(t.dataset.b);
    if (!b) return;
    if (t.hasAttribute('data-bt')) b.title = read(t);
    else if (t.dataset.r === 'head') b.head[+t.dataset.c] = read(t);
    else {
      const r = b.rows.find(x => x.id === t.dataset.r);
      if (r) r.c[+t.dataset.c] = read(t);
    }
    if (!t.textContent) t.replaceChildren();      // 빈 칸이면 안내 글씨가 다시 보이게
    save();
  });
  blocksEl.addEventListener('focusin', e => {
    const t = e.target.closest('[data-b]');
    if (!t) return;
    focus = t.hasAttribute('data-bt') ? { b: t.dataset.b, t: true } : { b: t.dataset.b, r: t.dataset.r, c: +t.dataset.c };
    blocksEl.querySelectorAll('.s-on').forEach(x => x.classList.remove('s-on'));
    t.closest('.s-block')?.classList.add('s-on');
    drawTools();
  });

  // 칸 사이 움직이기
  function cells(b) {
    const out = b.head.map((_, c) => ({ b: b.id, r: 'head', c }));
    for (const r of b.rows) for (let c = 0; c < visible(b, r); c++) out.push({ b: b.id, r: r.id, c });
    return out;
  }
  function moveFocus(d) {
    const a = at();
    if (!a) return;
    const list = cells(a.b);
    const k = list.findIndex(x => x.r === focus.r && x.c === Math.min(focus.c, a.row?.m ?? focus.c));
    const next = list[k + d];
    if (next) focusCell(next);
    else if (d > 0) { addRow(true); focusCell({ b: a.b.id, r: a.b.rows.at(-1).id, c: 0 }); }
  }
  function moveRowFocus(d, grow) {
    const a = at();
    if (!a) return;
    const j = a.i + d;
    if (j < -1) return;
    if (j >= a.b.rows.length) {
      if (!grow) return;
      const r = blankRow(a.b.head.length);
      change(() => { a.b.rows.push(r); focus = { b: a.b.id, r: r.id, c: focus.c }; });
      return;
    }
    focusCell({ b: a.b.id, r: j < 0 ? 'head' : a.b.rows[j].id, c: focus.c });
  }
  blocksEl.addEventListener('keydown', e => {
    const t = e.target.closest('[data-b]');
    if (!t || e.isComposing || e.keyCode === 229) return;
    if (t.hasAttribute('data-bt')) {
      if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey) || e.key === 'ArrowDown') { e.preventDefault(); focusCell({ b: t.dataset.b, r: 'head', c: 0 }); }
      return;
    }
    const oneLine = !t.textContent.includes('\n');
    if (e.key === 'Tab') { e.preventDefault(); moveFocus(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addRow(true); }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); moveRowFocus(1, true); }
    else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); moveRow(-1); }
    else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); moveRow(1); }
    else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); moveCol(-1); }
    else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); moveCol(1); }
    else if (e.key === 'ArrowUp' && oneLine) { e.preventDefault(); moveRowFocus(-1); }
    else if (e.key === 'ArrowDown' && oneLine) { e.preventDefault(); moveRowFocus(1); }
    else if (e.key === 'Escape') t.blur();
  });

  // 엑셀에서 복사한 여러 칸을 붙여 넣으면 고른 칸부터 채움 (모자라면 줄과 칸을 늘림)
  blocksEl.addEventListener('paste', e => {
    const t = e.target.closest('[data-b]');
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!t || t.hasAttribute('data-bt') || !/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return;
    e.preventDefault();
    const a = at();
    if (!a) return;
    const grid = readTable(text).slice(0, 300).map(r => r.slice(0, 30));
    change(() => {
      const b = a.b;
      const width = Math.max(...grid.map(r => r.length)) + focus.c;
      while (b.head.length < width) { b.head.push(''); b.rows.forEach(r => r.c.push('')); }
      grid.forEach((vals, y) => {
        const i = a.i + y;
        while (i >= b.rows.length) b.rows.push(blankRow(b.head.length));
        const cellsOf = i < 0 ? b.head : b.rows[i].c;
        if (i >= 0) b.rows[i].m = null;
        vals.forEach((v, x) => { cellsOf[focus.c + x] = v; });
      });
    });
    undoToast(`${grid.length}줄을 붙여 넣었어요`);
  });

  // ── 단축키 (편집 화면 어디서든) ──
  function onKey(e) {
    if (!el.isConnected) return;
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) {
      if (e.key === 'Escape') { printMenu.hidden = true; helpBox.hidden = true; }
      return;
    }
    const k = e.key.toLowerCase();
    const inFind = document.activeElement === findIn;
    if (k === 'z' && !inFind) { e.preventDefault(); step(...(e.shiftKey ? [redo, undo] : [undo, redo])); }
    else if (k === 'y' && !inFind) { e.preventDefault(); step(redo, undo); }
    else if (k === 'f') { e.preventDefault(); findIn.focus(); findIn.select(); }
    else if (k === 's') { e.preventDefault(); flush(); }
    else if (k === 'p') { e.preventDefault(); flush(); printManual(ctx, doc, doc.pages); }
  }
  document.addEventListener('keydown', onKey);
  const outside = e => {
    if (!printMenu.hidden && !e.target.closest?.('.s-printwrap')) printMenu.hidden = true;
    if (!helpBox.hidden && !e.target.closest?.('.s-helpwrap')) helpBox.hidden = true;
  };
  document.addEventListener('mousedown', outside);

  drawAll();
  return {
    el,
    close() {
      flush();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', outside);
    },
  };
}
