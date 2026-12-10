import { icon } from './icons.js';

// 작은 DOM 도우미: h('div.a.b', { onclick, text, icon }, 자식...)
export function h(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'icon') el.innerHTML = icon(v);
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter(k => k != null));
  return el;
}

const app = () => document.getElementById('app');

// 가운데 뜨는 작은 창. 확인을 누르면 값, 취소하면 null
function modal(title, body, ok, read) {
  return new Promise(done => {
    let result = null;
    const form = h('form', {},
      h('h2', { text: title }), body,
      h('div.modal-row', {},
        h('button', { text: '취소', onclick: () => dlg.close() }),
        h('button.modal-ok', { text: ok, type: 'submit' })));
    const dlg = h('dialog.modal', {}, form);
    form.addEventListener('submit', e => {
      e.preventDefault();
      result = read();
      if (result !== null) dlg.close();
    });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { dlg.remove(); done(result); });
    app().append(dlg);
    dlg.showModal();
  });
}

export function ask(title, { value = '', hint = '', ok = '확인' } = {}) {
  const input = h('input', { maxlength: 30, placeholder: hint, 'aria-label': title });
  input.value = value;
  return modal(title, input, ok, () => input.value.trim() || null);
}

export async function sure(title, text, ok = '지우기') {
  return !!(await modal(title, h('p', { text }), ok, () => true));
}

// 아래쪽에 잠깐 나오는 알림
let toastEl = null;
export function toast(text, action, run) {
  toastEl?.remove();
  const el = toastEl = h('div.toast', { role: 'status' }, h('span', { text }));
  if (action) el.append(h('button', { text: action, onclick: () => { el.remove(); run(); } }));
  app().append(el);
  setTimeout(() => el.remove(), 4000);
}
