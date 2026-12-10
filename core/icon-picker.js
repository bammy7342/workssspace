// 그림 고르기: 누른 것 옆에 뜨는 작은 유리 창. 고르면 그림 이름, 그냥 닫으면 null
import { h } from './dom.js';
import { PAGE_ICONS } from './icons.js';

export function pickIcon(anchor, current) {
  return new Promise(done => {
    const app = document.getElementById('app');
    const pop = h('div.icon-pop', { role: 'dialog', 'aria-label': '그림 고르기' }, ...Object.entries(PAGE_ICONS).map(([k, name]) =>
      h('button', { icon: k, title: name, 'aria-label': name, 'aria-pressed': String(k === current), onclick: () => end(k) })));
    const end = v => {
      removeEventListener('pointerdown', outside, true);
      removeEventListener('keydown', onKey);
      removeEventListener('hashchange', cancel);
      pop.remove();
      if (anchor.isConnected) anchor.focus({ preventScroll: true });
      done(v);
    };
    const cancel = () => end(null);
    const outside = e => { if (!pop.contains(e.target)) cancel(); };
    const onKey = e => { if (e.key === 'Escape') cancel(); };
    app.append(pop);
    // 누른 것 오른쪽에. 아래로 넘치면 위로 올림
    const a = anchor.getBoundingClientRect(), v = app.getBoundingClientRect();
    pop.style.left = Math.min(a.right - v.left + 10, v.width - pop.offsetWidth - 10) + 'px';
    pop.style.top = Math.max(10, Math.min(a.top - v.top - 10, v.height - pop.offsetHeight - 10)) + 'px';
    (pop.querySelector('[aria-pressed="true"]') ?? pop.firstChild).focus({ preventScroll: true });
    addEventListener('pointerdown', outside, true);
    addEventListener('keydown', onKey);
    addEventListener('hashchange', cancel);
  });
}
