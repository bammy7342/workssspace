// 왼쪽 메뉴: 홈 / 내 작업공간 / 나. 작업공간에서 하나를 열면 그림만 남게 좁아짐(slim)
import { config } from './config.js';
import { h } from './dom.js';
import { listTopics } from './topics.js';
import { theme, setTheme, onTheme } from './theme.js';
import { me, onMe } from './profile-data.js';
import { openPanel, closePanel, isPanelOpen } from './memo-panel.js';

export const faceOf = (p, cls = '') => { const i = h('i.face' + cls); if (p.photo) i.style.backgroundImage = `url("${p.photo}")`; else if (p.name.trim()) i.textContent = [...p.name.trim()][0]; return i; };

// here() = 지금 열린 작업공간 id 또는 null (새 메모에 붙일 곳)
export async function createNav(here) {
  const links = [];
  const link = (id, href, icon, label, note) => {
    const a = h('a.nav-link', { href, icon, title: label, 'data-id': id });
    a.append(h('span', { text: label }), ...(note ? [h('small', { text: note })] : []));
    links.push(a);
    return a;
  };
  const menu = side => config.menu.filter(m => !!m.side === side).map(m => link(m.id, `#/${m.id}`, m.icon, m.label));
  const spaces = (await listTopics()).map(t => link(t.id, `#/s/${t.id}`, t.icon, t.title, t.soon && '준비 중'));

  // 아래쪽: 어둡게, 컨트롤 센터, 내 이름
  const tool = (icon, name, onclick) => { const b = h('button.nav-tool', { icon, title: name, 'aria-label': name, onclick }); return b; };
  const night = h('button.nav-tool', { onclick: () => setTheme(theme() === 'dark' ? 'light' : 'dark') });
  const drawNight = () => {
    const dark = theme() === 'dark', fresh = h('i', { icon: dark ? 'sun' : 'moon' });
    night.replaceChildren(fresh.firstChild);
    night.title = dark ? '밝게' : '어둡게';
    night.setAttribute('aria-label', night.title);
  };
  drawNight(); onTheme(drawNight);
  const control = tool('control', config.names.control, () => { if (isPanelOpen()) closePanel(); else openPanel({ tab: 'control', topic: here() }); });
  control.classList.add('tools');

  const card = h('a.me', { href: '#/profile', title: '프로필' });
  const drawMe = p => card.replaceChildren(faceOf(p), h('span', {}, h('b', { text: p.name.trim() || '내 이름' }), h('small', { text: p.bio.trim() || '소개 한 줄' })));
  drawMe(await me()); onMe(drawMe);

  const el = h('nav.nav', { 'aria-label': '메뉴' },
    h('a.logo', { href: '#/home', title: config.name }, h('img', { src: config.logo, alt: '', draggable: 'false' }), h('span', { text: config.name })),
    ...menu(false), h('h2', { text: `내 ${config.names.topic}` }), ...spaces, h('h2', { text: '나' }), ...menu(true),
    h('div.nav-end', {}, h('div.nav-tools', {}, night, control), card));
  return {
    el,
    set(id, slim) {
      el.classList.toggle('slim', slim);
      links.forEach(a => a.dataset.id === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    },
  };
}
