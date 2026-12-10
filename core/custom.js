// 커스텀 화면. 한 줄을 누르면 안에 있는 것이 펼쳐짐 (한 번에 하나)
// 고르면 바로 앱 전체에 적용. 더 넣을 준비 중인 줄은 config.drafts.custom.rows
import { config, menuName } from './config.js';
import { h } from './dom.js';
import { fonts, currentFont, setFont, stack } from './fonts.js';
import { themes, currentTheme, setTheme } from './theme.js';
import { scenes, currentScene, setScene, sceneUrl } from './scene.js';

export async function renderCustom(view) {
  const d = config.drafts.custom;
  const [theme, scene, font] = [await currentTheme(), await currentScene(), await currentFont()];
  const folds = [];

  // 펼쳐지는 한 줄. look(항목, 칸) = 칸 위쪽에 보여줄 것
  function fold({ name, list, now, set, look, tiles: cls = '', wide = false, tip }) {
    const picked = h('small', { text: now.name });
    const tiles = list.map(x => {
      const b = h('button.font-tile', { 'aria-pressed': String(x.id === now.id), onclick: () => {
        tiles.forEach(t => t.setAttribute('aria-pressed', String(t === b)));
        picked.textContent = x.name;
        set(x.id);
      } });
      b.append(look(x, b), h('span', { text: x.name }), h('small', { text: x.note }));
      return b;
    });
    const inside = h('div.font-box', { hidden: '' },
      h('div.font-tiles' + cls, { role: 'group', 'aria-label': name }, ...tiles),
      ...(tip ? [h('small', { text: tip })] : []));
    const open = on => { inside.hidden = !on; row.setAttribute('aria-expanded', String(on)); };
    const row = h('button.custom-row', { 'aria-expanded': 'false', onclick: () => {
      const on = inside.hidden;
      folds.forEach(f => f(false));
      open(on);
      card.classList.toggle('open', on && wide);
    } }, h('span', { text: name }), picked, h('i', { icon: 'next' }));
    folds.push(open);
    return h('li.custom-item', {}, row, inside);
  }

  const card = h('section.draft-card.custom-card', {},
    h('h1', { text: menuName('custom') }),
    h('p', { text: d.text }),
    h('ul', {},
      fold({ name: '테마', list: themes, now: theme, set: setTheme, tiles: '.theme-tiles',
        look: t => h(`i.theme-look.look-${t.id}`) }),
      fold({ name: '배경', list: scenes, now: scene, set: setScene, tiles: '.scene-tiles', wide: true,
        look: s => { const i = h('i.theme-look.look-scene'); i.style.setProperty('--scene', sceneUrl(s)); return i; } }),
      fold({ name: '글꼴', list: fonts, now: font, set: setFont, wide: true, tip: '큰 제목은 슈퍼매직 그대로예요',
        look: (f, b) => { b.style.fontFamily = stack(f); return h('b', { text: '가나다 Aa' }); } }),
      ...d.rows.map(r => h('li', {}, h('span', { text: r }), h('small', { text: '준비 중' })))));
  view.append(h('main.draft', {}, card));
}
