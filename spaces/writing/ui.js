// 작품 공간의 그림, 작은 창, 알림
const PATHS = {
  pen:    '<path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5z"/>',
  book:   '<path d="M12 6.5C10 5 7 4.500 4 5v13.500c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500z"/><path d="M12 6.500V20"/>',
  list:   '<path d="M9 6.500h11M9 12h11M9 17.500h11M4 6.500h1M4 12h1M4 17.500h1"/>',
  files:  '<path d="M8 3.500h7l4 4V17H8z"/><path d="M8 7H5v13.500h11V17"/>',
  world:  '<circle cx="6" cy="7" r="2.500"/><circle cx="18" cy="9" r="2.500"/><circle cx="10" cy="18" r="2.500"/><path d="M8.500 7.500l7 1M7 9.500l2.200 6.200M16.500 11l-5 5.200"/>',
  search: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500"/>',
  out:    '<path d="M12 15V4M8 7.500 12 4l4 3.500M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  gear:   '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  undo:   '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>',
  redo:   '<path d="M16 5l4 4-4 4"/><path d="M20 9H10a5.500 5.500 0 0 0 0 11h3"/>',
  clock:  '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  cal:    '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  memo:   '<path d="M4 5h16v11.500H10L6 20v-3.500H4z"/><path d="M8 9.500h8M8 12.500h5"/>',
  check:  '<circle cx="12" cy="12" r="8"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
  note:   '<path d="M4 20h16M6 15.500l9-9 2.500 2.500-9 9H6z"/>',
  spark:  '<path d="M12 4l1.800 6.200L20 12l-6.200 1.800L12 20l-1.800-6.200L4 12l6.200-1.800z"/>',
  left:   '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M9.500 5v14"/>',
  right:  '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M14.500 5v14"/>',
  close:  '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  plus:   '<path d="M12 5v14M5 12h14"/>',
  minus:  '<path d="M5 12h14"/>',
  type:   '<path d="M3.500 18.500 8.500 6l5 12.500M5.300 14.500h6.400"/><path d="M15 18.500l2.800-7 2.700 7M16 16.300h3.600"/>',
  prev:   '<path d="M14.500 6l-6 6 6 6"/>',
  next:   '<path d="M9.500 6l6 6-6 6"/>',
  up:     '<path d="M6 14.500l6-6 6 6"/>',
  down:   '<path d="M6 9.500l6 6 6-6"/>',
  trash:  '<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/>',
  big:    '<path d="M14 4.500h5.500V10M19.500 4.500 13 11M10 19.500H4.500V14M4.500 19.500 11 13"/>',
  photo:  '<rect x="4" y="5" width="16" height="14" rx="1.500"/><path d="M4.500 17l5-5 4 4 2.500-2.500 3.500 3.500"/><circle cx="15" cy="9" r="1.300"/>',
  save:   '<path d="M5 4.500h11l3 3v12H5z"/><path d="M8.500 4.500v5h6v-5M8 19.500v-6h8v6"/>',
  planet: '<circle cx="12" cy="12" r="5.500"/><path d="M7.200 14.800C4 17 2.600 18.800 3.300 19.600c1 1.100 6-1.700 10.700-6.200s7.600-8.600 6.700-9.500c-.8-.8-3 .6-5.400 2.900"/>',
  back:   '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  enter:  '<path d="M6 5v8h12M14 9l4 4-4 4"/>',
};

export function createUI(ctx, root) {
  const { h } = ctx;
  const layer = root.parentElement;      // 화면을 다시 그려도 창과 알림은 남게 한 칸 위에 붙임
  // 그림 하나
  const ic = name => { const i = h('i.w-ic'); i.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`; return i; };
  // 그림만 있는 버튼
  const tool = (icon, name, onclick, props = {}) => h('button.w-tool', { title: name, 'aria-label': name, onclick, ...props }, ic(icon));

  function modal(cls, fill, read) {
    return new Promise(done => {
      let result = null;
      const dlg = h('dialog.w-dialog' + cls);
      const form = h('form', {}, ...fill(() => dlg.close()));
      form.addEventListener('submit', e => { e.preventDefault(); result = read(); if (result !== null) dlg.close(); });
      dlg.append(form);
      dlg.addEventListener('pointerdown', e => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', () => { dlg.remove(); done(result); });
      layer.append(dlg);
      dlg.showModal();
    });
  }
  // 여러 개 중에 고르는 창. fill(끝내기) → 안에 넣을 것들. 그냥 닫으면 null
  function choose(cls, label, fill) {
    return new Promise(done => {
      let result = null;
      const dlg = h('dialog.w-dialog' + cls, { 'aria-label': label });
      dlg.append(...fill(v => { result = v; dlg.close(); }));
      dlg.addEventListener('pointerdown', e => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', () => { dlg.remove(); done(result); });
      layer.append(dlg);
      dlg.showModal();
    });
  }
  // 위쪽에서 내려오는 한 줄 입력
  function ask(title, { value = '', hint = '', ok = '확인', max = 60 } = {}) {
    const input = h('input.w-input', { placeholder: hint || title, 'aria-label': title, maxlength: max });
    input.value = value;
    setTimeout(() => input.select());
    return modal('.w-quick', () => [input, h('small', { text: `${title}: Enter로 ${ok}, Esc로 취소` })], () => input.value.trim() || null);
  }
  async function sure(title, text, ok = '지우기') {
    return !!await modal('', close => [h('b', { text: title }), h('p', { text }),
      h('div.w-buttons', {}, h('button.w-btn', { text: '취소', onclick: close }), h('button.w-btn.main', { text: ok, type: 'submit' }))], () => true);
  }
  let last = null;
  function toast(text, action, run) {
    last?.remove();
    const el = last = h('div.w-toast', { role: 'status' }, ic('check'), h('span', { text }));
    if (action) el.append(h('button.w-btn.main', { text: action, onclick: () => { el.remove(); run(); } }));
    layer.append(el);
    setTimeout(() => el.remove(), 5000);
  }
  // 자동 저장 표시 (글 쓰는 화면의 '저장됨'과 같은 모양). wait(저장하는 일) → 끝나면 '저장됨', 실패하면 '저장하지 못했어요'
  // 빨리 여러 번 저장하면 마지막 것의 결과만 보여 줌
  const savedMark = () => {
    const el = h('small.w-savestate', { 'aria-live': 'polite' });
    let n = 0;
    const wait = job => {
      const me = ++n;
      el.textContent = ''; el.classList.remove('bad');
      return Promise.resolve().then(job).then(() => { if (me === n) el.textContent = '저장됨'; },
        e => { console.warn(e); if (me === n) { el.textContent = '저장하지 못했어요'; el.classList.add('bad'); } });
    };
    return { el, wait };
  };
  return { ic, tool, ask, choose, sure, toast, layer, savedMark };
}

