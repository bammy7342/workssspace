// 본문을 쓰는 칸. 글씨를 고르면 뜨는 메뉴, 붙여넣기, 첨삭 밑줄까지. 모든 글 종류가 같이 씀
// 첨삭이 붙은 글은 <a href="#n-첨삭id">. 되돌리기(Ctrl+Z)가 되도록 모두 execCommand로 바꿈
import { MARK, clean, forEdit, fromText } from './text.js';

const cmd = (name, value) => document.execCommand(name, false, value);

// host = 메뉴가 떠 있을 칸(position: relative), onNote가 있으면 메뉴에 '첨삭'이 생김
export function createBody(app, host, { html, onInput, onNote }) {
  const { h } = app;
  const el = h('div.w-body', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': '본문', spellcheck: 'false' });
  let range = null, down = false, quiet = false;      // quiet = 찾기로 골랐을 때는 메뉴를 띄우지 않음
  const look = () => el.classList.toggle('w-none', !el.textContent && !el.querySelector('li,h2,h3,blockquote'));
  el.innerHTML = forEdit(html);
  look();

  const sel = () => getSelection();
  const caretEnd = () => { sel().selectAllChildren(el); sel().collapseToEnd(); };
  el.addEventListener('input', e => {
    // 다 지웠을 때도 늘 문단 하나는 있게 (한글을 조합하는 중에는 건드리지 않음)
    if (!e.isComposing && !el.firstElementChild) { el.innerHTML = fromText(el.textContent); caretEnd(); }
    look();
    onInput(clean(el));
  });

  const within = s => { const n = sel().anchorNode; return (n?.nodeType === 1 ? n : n?.parentElement)?.closest(s); };
  const block = tag => {
    const on = within(tag);
    if (!on) return cmd('formatBlock', tag);
    if (tag !== 'blockquote') return cmd('formatBlock', 'p');
    cmd('outdent');                          // 인용은 formatBlock으로 안 풀림
    if (!within('p,li')) cmd('formatBlock', 'p');
  };

  // 여러 줄은 한 줄씩 넣음 (한 번에 넣으면 앞뒤 문단과 붙어 버림). 아주 긴 글만 한 번에
  const insert = text => {
    const lines = text.split('\n');
    if (lines.length > 300) return cmd('insertHTML', fromText(text));
    lines.forEach((l, i) => { if (i) cmd('insertParagraph'); if (l) cmd('insertText', l); });
  };
  // 붙여넣기는 글자만 (다른 곳의 색과 크기가 따라오지 않게)
  el.addEventListener('paste', e => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (t) insert(t);
  });
  el.addEventListener('drop', e => e.preventDefault());
  el.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); });
  el.addEventListener('focus', () => cmd('defaultParagraphSeparator', 'p'), { once: true });
  // 빈 제목·인용 줄에서 Enter = 보통 글로 돌아오기
  el.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !sel().isCollapsed) return;
    const b = within('h2,h3,blockquote');
    if (b && el.contains(b) && !b.textContent) { e.preventDefault(); block(b.localName); }
  });

  // ── 글씨를 고르면 뜨는 메뉴 ──
  const marked = () => !!within(`span[style*="${MARK}"]`);
  const tools = [
    ['제목', 'w-t-h', () => block('h2'), () => !!within('h2')],
    ['굵게', 'w-t-b', () => cmd('bold'), () => document.queryCommandState('bold')],
    ['밑줄', 'w-t-u', () => cmd('underline'), () => document.queryCommandState('underline')],
    ['형광펜', 'w-t-m', () => cmd('hiliteColor', marked() ? 'transparent' : MARK), marked],
    ['인용', 'w-t-q', () => block('blockquote'), () => !!within('blockquote')],
    ['목록', 'w-t-l', () => cmd('insertUnorderedList'), () => !!within('ul')],
    ...(onNote ? [['첨삭', 'w-t-n', () => onNote(), () => !!within('a')]] : []),
  ].map(([name, cls, run, on]) => Object.assign(h('button.' + cls, { text: name, onclick: () => { run(); showMenu(); } }), { on }));
  const menu = h('div.w-menu', { hidden: '', role: 'toolbar', 'aria-label': '글 꾸미기' }, ...tools);
  for (const t of ['pointerdown', 'mousedown']) menu.addEventListener(t, e => e.preventDefault());      // 고른 글씨가 풀리지 않게
  const picked = () => { const s = sel(); return !!(s.rangeCount && !s.isCollapsed && s.toString().trim() && el.contains(s.anchorNode) && el.contains(s.focusNode)); };
  function showMenu() {
    menu.hidden = down || !picked();
    if (menu.hidden) return;
    tools.forEach(t => t.setAttribute('aria-pressed', String(t.on())));
    const r = sel().getRangeAt(0).getBoundingClientRect(), box = host.getBoundingClientRect();
    const w = menu.offsetWidth, top = r.top - box.top - menu.offsetHeight - 8;
    menu.style.left = Math.max(8, Math.min(r.left - box.left + r.width / 2 - w / 2, box.width - w - 8)) + 'px';
    menu.style.top = (top > 8 ? top : r.bottom - box.top + 8) + 'px';
  }
  const onSelect = () => {
    const s = sel();
    if (s.rangeCount && el.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange();
    if (!quiet) showMenu();
  };
  const onDown = e => { down = el.contains(e.target); if (!menu.contains(e.target)) menu.hidden = true; };
  const onUp = () => { if (down) { down = false; setTimeout(showMenu); } };
  document.addEventListener('selectionchange', onSelect);
  document.addEventListener('pointerdown', onDown);
  document.addEventListener('pointerup', onUp);
  host.append(menu);

  const back = () => {            // 마지막으로 커서가 있던 곳으로
    const at = range;
    el.focus();
    if (at && el.contains(at.startContainer)) { sel().removeAllRanges(); sel().addRange(at); } else caretEnd();
  };
  const anchors = id => [...el.querySelectorAll(`a[href="#n-${id}"]`)];
  const pickNote = id => {
    const all = anchors(id), r = document.createRange();
    if (!all.length) return false;
    r.setStart(all[0], 0); r.setEnd(all.at(-1), all.at(-1).childNodes.length);
    el.focus(); sel().removeAllRanges(); sel().addRange(r);
    return true;
  };
  return {
    el, menu, showMenu, picked, anchors,
    focus: () => el.focus(),
    undo: () => { el.focus(); cmd('undo'); },
    redo: () => { el.focus(); cmd('redo'); },
    // 커서가 있는 문단 다음에 새 문단으로 넣기
    insertAfter(text) {
      back(); sel().collapseToEnd();
      const b = within('p,h2,h3,blockquote,li');
      if (b && el.contains(b) && b.textContent) {
        sel().selectAllChildren(b); sel().collapseToEnd();
        cmd('insertParagraph');
        const q = within('h2,h3,blockquote');
        if (q) block(q.localName);
      }
      insert(text);
    },
    // 첨삭: 고른 글에 밑줄 긋기 / 밑줄 풀기 / 고친 글로 바꾸기
    addNote: id => cmd('createLink', '#n-' + id),
    dropNote: id => { if (pickNote(id)) { cmd('unlink'); sel().collapseToEnd(); } },
    applyNote: (id, text) => { if (pickNote(id)) { cmd('unlink'); cmd('insertText', text); } },
    // 낱말 찾아서 고르기
    find(word) {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const i = w.currentNode.data.toLowerCase().indexOf(word.toLowerCase());
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(w.currentNode, i); r.setEnd(w.currentNode, i + word.length);
        quiet = true; setTimeout(() => { quiet = false; }, 150);
        el.focus(); sel().removeAllRanges(); sel().addRange(r);
        w.currentNode.parentElement.scrollIntoView({ block: 'center' });
        return;
      }
    },
    destroy() {
      document.removeEventListener('selectionchange', onSelect);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      menu.remove(); el.remove();
    },
  };
}
