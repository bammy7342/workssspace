// 프로필: 사진, 이름, 소개 + 지금까지 만든 것. 나중에 '나의 생각의 지도'로 키울 자리
import { h } from './dom.js';
import { askSpaces } from './home.js';
import { me, saveMe, onMe } from './profile-data.js';
import { faceOf } from './nav.js';
import { photoInput } from './photo.js';
import { when } from './memo-panel.js';

export async function renderProfile(view) {
  const { all, off } = await askSpaces(), p = await me();
  const field = (cls, key, hint, max) => {
    const i = h(`input.${cls}`, { placeholder: hint, 'aria-label': hint, maxlength: max, spellcheck: 'false' });
    i.value = p[key];
    i.addEventListener('input', () => saveMe({ [key]: i.value }));
    i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) i.blur(); });
    return i;
  };
  const file = photoInput(src => saveMe({ photo: src }), { max: 320, ratio: 1 });
  const pic = h('button.face-pick', { title: '사진 바꾸기', 'aria-label': '사진 바꾸기', onclick: () => file.click() });
  const drop = h('button.line', { text: '사진 빼기', onclick: () => saveMe({ photo: null }) });
  const draw = now => { pic.replaceChildren(faceOf(now), h('i.dot', { icon: 'camera' })); drop.hidden = !now.photo; };
  draw(p);
  const offMe = onMe(draw);

  const works = all.flatMap(a => a.recent.map(r => ({ ...r, href: a.href(r.path) }))).sort((a, b) => b.at - a.at);
  view.append(h('main.page', {},
    h('section.profile-head', {}, h('div.face-box', {}, pic, drop, file), h('div', {}, field('profile-name', 'name', '내 이름', 20), field('profile-bio', 'bio', '나를 한 줄로 소개해 보세요', 60))),
    h('div.numbers', {}, ...all.flatMap(a => a.numbers).map(n => h('section', {}, h('b', { text: n.value }), h('span', { text: n.name })))),
    h('section.profile-works', {}, h('h2', { text: '내가 만든 것' }),
      ...works.slice(0, 12).map(w => h('a.work-row', { href: w.href }, h('b', { text: w.title }), h('span', { text: w.note }), h('small', { text: when(w.at) }))),
      works.length ? null : h('p.info-hint', { text: '아직 만든 것이 없어요' }))));
  return () => { offMe(); off(); };
}
