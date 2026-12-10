// 이 공간만의 그림, 작은 창, 알림 (홈페이지 모양을 쓰지 않으려고 따로 둠)
import { config } from './config.js';
const PATHS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  next: '<path d="M9.5 6l6 6-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
  tie: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 7.5c6 .5 8 2.5 8.5 7" stroke-dasharray="2.5 2.5"/>',
  panel: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M14.5 5v14"/>',
  home: '<circle cx="12" cy="12" r="7.5"/><path d="M4.5 12h15M12 4.5c-4 4-4 11 0 15M12 4.5c4 4 4 11 0 15"/>',
  cut: '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8 15.500 16.500 4.500M16 15.500 7.500 4.500"/>',
  back: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>',
  mix: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c2 0 3.200-1.600 4.200-3.500M13 10c1-1.700 2.200-3 4-3h3M17.500 4.500 20 7l-2.500 2.500M17.500 14.500 20 17l-2.500 2.500"/>',
  save: '<path d="M5 4.5h11l3 3v12H5z"/><path d="M8.5 4.5v5h6v-5M8 19.5v-6h8v6"/>',
  clock: '<circle cx="12" cy="12" r="7.5"/><path d="M12 7.5V12l3 2"/>',
  pen: '<path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5z"/>',
};

export function createUI(ctx, root) {
  const { h } = ctx, layer = root.parentElement;
  const font = id => ctx.fonts.find(f => f.id === id)?.css ?? 'sans-serif';
  layer.style.setProperty('--wo-font', font(config.font));
  layer.style.setProperty('--wo-title', font(config.titleFont));
  const ic = name => { const i = h('i.wo-ic'); i.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`; return i; };
  const tool = (icon, name, onclick, props = {}) => h('button.wo-tool', { title: name, 'aria-label': name, onclick, ...props }, ic(icon));
  // fill(끝내기) → 안에 넣을 것들. 그냥 닫으면 null
  function modal(cls, label, fill, shown) {      // shown = 창이 뜬 뒤에 할 일
    return new Promise(done => {
      let result = null;
      const dlg = h('dialog.wo-dialog' + cls, { 'aria-label': label });
      dlg.append(...fill(v => { result = v; dlg.close(); }));
      dlg.addEventListener('pointerdown', e => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', () => { dlg.remove(); done(result); });
      layer.append(dlg);
      dlg.showModal();
      shown?.();
    });
  }
  const sure = async (title, text, ok = '지우기') => !!await modal('', title, end => [h('b', { text: title }), h('p', { text }),
    h('div.wo-buttons', {}, h('button.wo-btn', { text: '취소', onclick: () => end(null) }), h('button.wo-btn.main', { text: ok, onclick: () => end(true) }))]);
  const ask = (title, value = '', hint = '') => modal('', title, end => {
    const input = h('input.wo-input', { placeholder: hint, 'aria-label': title, maxlength: 60 });
    input.value = value;
    const form = h('form', {}, h('b', { text: title }), input,
      h('div.wo-buttons', {}, h('button.wo-btn', { text: '취소', onclick: () => end(null) }), h('button.wo-btn.main', { text: '확인', type: 'submit' })));
    form.addEventListener('submit', e => { e.preventDefault(); end(input.value.trim()); });
    setTimeout(() => input.select());
    return [form];
  });
  let last = null;
  function toast(text, action, run) {
    last?.remove();
    const el = last = h('div.wo-toast', { role: 'status' }, h('span', { text }));
    if (action) el.append(h('button', { text: action, onclick: () => { el.remove(); run(); } }));
    layer.append(el);
    setTimeout(() => el.remove(), 5000);
  }
  return { ic, tool, modal, sure, ask, toast, layer };
}

// 위쪽 줄. 왼쪽은 뒤로가기와 컨트롤 버튼이 나오는 자리라 비워 둠
export const topBar = (app, middle, ...right) => app.h('header.wo-top', {}, middle, app.h('div.wo-toptools', {}, ...right));

export const day = at => {
  const d = new Date(at), hm = [d.getHours(), d.getMinutes()].map(x => String(x).padStart(2, '0')).join(':');
  return d.toDateString() === new Date().toDateString() ? `오늘 ${hm}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${hm}`;
};
