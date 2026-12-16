// 홈: 인사 + 지구(나라별 환율과 뉴스) + 쓰던 글 + 새로 만들기 + 최근 작업 + 오른쪽 정보 칸. 틀은 바로, 자료는 준비되는 대로
// 작업공간 안은 모르고, registry의 home이 내주는 것만 그림
import { config } from './config.js';
import { h } from './dom.js';
import { spaces } from './registry.js';
import { createCtx } from './ctx.js';
import { openPanel, when } from './memo-panel.js';
import { me, onMe } from './profile-data.js';
import { createInfo } from './info.js';
import { createWorld } from './globe.js';
import { ready } from './boot.js';
import { openIdeas } from './idea.js';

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

// 새로 만들기 버튼만. 자료를 읽지 않아서 서버 준비를 기다리지 않음
async function askQuick() {
  const offs = [], all = [];
  for (const s of spaces.filter(s => s.home)) {
    try {
      const mod = await s.home();
      if (!mod.quick) continue;
      const ctx = createCtx(s, '');
      offs.push(ctx._dispose);
      all.push(...(await mod.quick(ctx)).map(q => ({ ...q, href: `#/s/${s.id}${q.path ? '/' + q.path : ''}` })));
    } catch (e) { console.warn(`${s.title}의 새로 만들기 버튼을 못 읽음`, e); }
  }
  return { all, off: () => offs.forEach(f => f()) };
}

// 틀(인사, 지구, 새로 만들기, 메모, 칸 자리)은 바로 그리고,
// 쓰던 글·최근 작업·정보 칸은 서버 준비(ready)가 끝난 뒤 각자 채움. 뉴스·환율·날씨는 각 칸이 따로 가져옴
// alive = 이 홈이 아직 화면에 있는지. 다른 화면으로 간 뒤 늦게 온 자료는 버림
export async function renderHome(view) {
  let alive = true;
  const offs = [], go = href => { location.hash = href; };
  const round = icon => h('i.dot', { icon });

  const hello = h('b');
  const drawHello = p => { hello.textContent = `${config.hello[0]}${p.name.trim() ? `, ${p.name.trim()} 님` : ''}!`; };
  drawHello(await me());
  offs.push(onMe(drawHello));      // 서버에서 프로필을 받아 오면 다시 그림

  const world = createWorld();
  offs.push(() => world.off());
  const zoom = h('div.glass.zoom', {}, h('button', { icon: 'plus', title: '가까이', 'aria-label': '가까이', onclick: () => world.zoom(.85) }),
    h('button', { icon: 'minus', title: '멀리', 'aria-label': '멀리', onclick: () => world.zoom(1.18) }));
  world.sides.left.append(zoom);

  const tile = (icon, name, note, onclick, first) => h(`button.tile-card${first ? '.first' : ''}`, { onclick }, round(icon), h('span', {}, h('b', { text: name }), h('small', { text: note })));
  const quick = await askQuick();
  offs.push(quick.off);
  const worksBody = h('p.home-wait', { text: '불러오는 중…' });
  const infoWait = h('aside.info', { 'aria-label': config.names.info, 'aria-busy': 'true' }, h('header', {}, h('h2', { text: config.names.info })), h('p.info-hint', { text: '불러오는 중…' }));

  const center = h('main.home', {},
    h('div.home-head', {}, h('h1', {}, hello, h('span', { text: config.hello[1] })),
      h('button.idea-open', { icon: 'leaf', title: '생각을 가지로 펼치기', onclick: () => openIdeas('') }, h('span', { text: config.names.idea }))),      // 브레인스토밍은 인사 옆 (아래쪽은 나라 칸이 덮음)
    world.stage, world.lines, world.sides.left, world.sides.right,
    h('div.home-tiles', {},
      ...quick.all.map((q, i) => tile(q.icon, q.name, q.note, () => go(q.href), !i)),
      tile('note', config.names.memo, '떠오른 생각 적기', async () => { await ready; if (alive) openPanel(); }),
      h('section.tile-card.works', {}, h('b', { text: '최근 작업' }), worksBody)));
  view.append(h('div.home-grid', {}, center, infoWait));

  // 쓰던 글 + 최근 작업
  (async () => {
    try {
      await ready;
      if (!alive) return;
      const { all, off } = await askSpaces();
      if (!alive) { off(); return; }
      offs.push(off);
      const draft = all.find(a => a.draft);
      if (draft) world.sides.right.append(h('section.glass.draft-card', {}, h('small', { text: '쓰던 글' }), h('b', { text: draft.draft.title }), h('p', { text: draft.draft.text }),
        h('button.pill-ink', { text: '이어 쓰기', onclick: () => go(draft.href(draft.draft.path)) })));
      const works = all.flatMap(a => a.recent.map(r => ({ ...r, href: a.href(r.path) }))).sort((a, b) => b.at - a.at).slice(0, config.works);
      worksBody.replaceWith(works.length ? h('div', {}, ...works.map(w => h('a.work-row', { href: w.href }, h('b', { text: w.title }), h('span', { text: w.note }), h('small', { text: when(w.at) }))))
        : h('p', { text: '아직 만든 것이 없어요. 새 글이나 새 세계로 시작해 보세요.' }));
    } catch (e) {
      console.warn('최근 작업을 못 읽음', e);
      if (alive) worksBody.textContent = '최근 작업을 불러오지 못했어요';
    }
  })();

  // 오른쪽 정보 칸 (오늘·날씨·환율·메모 등. 칸마다 자기 자료를 따로 가져옴)
  (async () => {
    try {
      await ready;
      if (!alive) return;
      const info = await createInfo();
      if (!alive) { info.off(); return; }
      offs.push(info.off);
      infoWait.replaceWith(info.el);
    } catch (e) {
      console.warn('정보 칸을 못 읽음', e);
      if (alive) { infoWait.removeAttribute('aria-busy'); infoWait.querySelector('.info-hint').textContent = '정보 칸을 불러오지 못했어요'; }
    }
  })();

  return () => { alive = false; offs.forEach(f => f()); };
}
