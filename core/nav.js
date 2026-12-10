// 왼쪽 위 로고와 위쪽 메뉴. 항목은 config.logo, config.menu
import { config } from './config.js';
import { h } from './dom.js';

export function createNav() {
  const links = config.menu.map((m, i) => {
    const a = h('a', { href: `#/${m.id}`, icon: m.icon, 'aria-label': m.label, title: m.label, 'data-id': m.id });
    a.append(h('span', { text: m.label }));
    a.style.setProperty('--i', i);
    return a;
  });
  const nav = h('nav.nav', { 'aria-label': '메뉴' }, ...links);
  const logo = config.logo && h(`a.logo${config.logoWhite ? '.logo-white' : ''}`, { href: '#/home', 'aria-label': '홈으로' }, h('img', { src: config.logo, alt: '', draggable: 'false' }));
  return {
    logo,
    el: nav,
    // 지금 화면 표시. null이면(주제 공간 안) 메뉴를 숨김
    set(page) {
      nav.hidden = !page;
      if (logo) logo.hidden = !page;
      if (page === 'board') page = 'home';
      links.forEach(a => a.dataset.id === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    },
  };
}
