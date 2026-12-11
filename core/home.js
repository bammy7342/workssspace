// 홈: 인사 + 지구(나라별 환율과 뉴스) + 쓰던 글 + 새로 만들기 + 최근 작업 + 오른쪽 정보 칸
// 작업공간 안은 모르고, registry의 home이 내주는 것만 그림
import { config } from './config.js';
import { h } from './dom.js';
import { spaces } from './registry.js';
import { createCtx } from './ctx.js';
import { openPanel, when } from './memo-panel.js';
import { me, onMe } from './profile-data.js';
import { createInfo } from './info.js';
import { createWorld } from './globe.js';

// 작업공간마다 { recent, draft, quick, numbers }. 하나가 실패해도 나머지는 보이게
export async function askSpaces() {
  const offs = [], all = [];
  for (const s of spaces.filter(s => s.home)) {
    try {
      const ctx = createCtx(s, ''), got = await (await s.home()).home(ctx);
      offs.push(ctx._dispose);
      all.push({ ...got, space: s, href: p => `#/s/${s.id}${p ? '/' + p : ''}` });
    } catch (e) { console.warn(`${s.title}의 최근 내용을 못 읽음`, e); }
  }
  return { all, off: () => offs.forEach(f => f()) };
}

export async function renderHome(view) {
  const { all, off } = await askSpaces();
  const go = href => { location.hash = href; };
  const round = icon => h('i.dot', { icon });

  const hello = h('b');
  const drawHello = p => { hello.textContent = `${config.hello[0]}${p.name.trim() ? `, ${p.name.trim()} 님` : ''}!`; };
  drawHello(await me());
  const offMe = onMe(drawHello);

  const draft = all.find(a => a.draft), world = createWorld();
  const zoom = h('div.glass.zoom', {}, h('button', { icon: 'plus', title: '가까이', 'aria-label': '가까이', onclick: () => world.zoom(.85) }),
    h('button', { icon: 'minus', title: '멀리', 'aria-label': '멀리', onclick: () => world.zoom(1.18) }));
  if (draft) world.sides.right.append(h('section.glass.draft-card', {}, h('small', { text: '쓰던 글' }), h('b', { text: draft.draft.title }), h('p', { text: draft.draft.text }),
    h('button.pill-ink', { text: '이어 쓰기', onclick: () => go(draft.href(draft.draft.path)) })));
  world.sides.left.append(zoom);

  const works = all.flatMap(a => a.recent.map(r => ({ ...r, href: a.href(r.path) }))).sort((a, b) => b.at - a.at).slice(0, config.works);
  const tile = (icon, name, note, onclick, first) => h(`button.tile-card${first ? '.first' : ''}`, { onclick }, round(icon), h('span', {}, h('b', { text: name }), h('small', { text: note })));
  const quick = all.flatMap(a => a.quick.map(q => ({ ...q, href: a.href(q.path) })));

  const center = h('main.home', {},
    h('h1', {}, hello, h('span', { text: config.hello[1] })),
    world.stage, world.lines, world.sides.left, world.sides.right,
    h('div.home-tiles', {},
      ...quick.map((q, i) => tile(q.icon, q.name, q.note, () => go(q.href), !i)),
      tile('note', config.names.memo, '떠오른 생각 적기', () => openPanel()),
      h('section.tile-card.works', {}, h('b', { text: '최근 작업' }),
        works.length ? h('div', {}, ...works.map(w => h('a.work-row', { href: w.href }, h('b', { text: w.title }), h('span', { text: w.note }), h('small', { text: when(w.at) }))))
          : h('p', { text: '아직 만든 것이 없어요. 새 글이나 새 세계로 시작해 보세요.' }))));
  const info = await createInfo();
  view.append(h('div.home-grid', {}, center, info.el));

  return () => { world.off(); info.off(); offMe(); off(); };
}
