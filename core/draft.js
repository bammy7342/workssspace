// 아직 틀만 있는 화면 (커스텀·설정). 내용은 config.drafts
import { config } from './config.js';
import { h } from './dom.js';

export function renderDraft(view, id) {
  const d = config.drafts[id];
  view.append(h('main.draft', {},
    h('section.draft-card', {},
      h('h1', { text: config.menu.find(m => m.id === id).label }),
      h('p', { text: d.text }),
      h('ul', {}, ...d.rows.map(r => h('li', {}, h('span', { text: r }), h('small', { text: '준비 중' })))))));
}
