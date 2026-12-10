// 프로필 화면: 왼쪽 어두운 칸(이름·소개·메뉴) + 오른쪽 풍경 위에 선으로 이어진 카드
// 이름·소개만 실제로 저장되고(ws:_core:profile), 나머지 내용은 profile-example.js의 예제
import { config, menuName } from './config.js';
import { h } from './dom.js';
import { createStore } from './store.js';
import { listTopics, setTopicIcon } from './topics.js';
import { pickIcon } from './icon-picker.js';
import { icon as iconSvg } from './icons.js';
import { openPanel } from './memo-panel.js';
import { example } from './profile-example.js';

const store = createStore('_core');
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

export async function renderProfile(view) {
  const topics = await listTopics();
  const me = await store.get('profile', { name: '', bio: '' });
  const field = (cls, key, hint, max) => {
    // 길면 다음 줄로 넘어가게 textarea를 쓰되, 줄바꿈은 넣지 않음
    const i = h(`textarea.${cls}`, { placeholder: hint, 'aria-label': hint, maxlength: max, rows: 1, spellcheck: 'false' });
    i.value = me[key];
    i.addEventListener('input', () => { me[key] = i.value.replace(/\s*\n\s*/g, ' '); store.set('profile', me); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); i.blur(); } });
    return i;
  };

  // ── 왼쪽 ── 누르면 선택 표시와 제목만 바뀜 (화면 이동 없음)
  const title = h('b');
  const items = [];
  const pick = (b, label) => {
    items.forEach(x => x === b ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current'));
    title.textContent = label;
  };
  const item = (icon, label, onclick) => {
    const b = h('button.side-item', { icon, title: label, onclick: () => { onclick?.(b); pick(b, label); } });
    b.append(h('span', { text: label }));
    items.push(b);
    return b;
  };
  // ideapage 한 줄. 마우스를 올리면 나오는 연필로 그림을 바꿈
  const pageItem = t => {
    const b = item(t.icon, t.title);
    const edit = h('button.mini.side-edit', { icon: 'memo', title: '그림 바꾸기', 'aria-label': `${t.title} 그림 바꾸기`, onclick: async () => {
      const v = await pickIcon(edit, t.icon);
      if (!v) return;
      t.icon = v;
      await setTopicIcon(t.id, v);
      b.querySelector('.icon').outerHTML = iconSvg(v);
    } });
    return h('div.side-page', {}, b, edit);
  };
  // 작업공간: ideapage들이 폴더처럼 안에 있음. 이미 골라진 상태에서 다시 누르면 접고 폄
  const folder = s => {
    const inside = h('div.side-pages');
    const b = item(s.icon, s.label, me => {
      if (!me.hasAttribute('aria-current')) return;
      inside.hidden = !inside.hidden;
      me.setAttribute('aria-expanded', String(!inside.hidden));
    });
    b.setAttribute('aria-expanded', 'true');
    b.append(h('i.side-arrow', { icon: 'next' }));
    inside.append(...topics.map(pageItem));
    return [b, inside];
  };
  const menu = example.side.flatMap(s => {
    const els = s.pages ? folder(s) : [item(s.icon, s.label)];
    if (s.on) pick(els[0], s.label);
    return els;
  });

  const fold = h('button.mini', { icon: 'side', 'aria-label': '왼쪽 칸 접기', 'aria-expanded': 'true', onclick: () => {
    const shut = panel.classList.toggle('folded');
    fold.setAttribute('aria-expanded', String(!shut));
    fold.setAttribute('aria-label', shut ? '왼쪽 칸 펼치기' : '왼쪽 칸 접기');
  } });
  const side = h('aside.side', {},
    h('div.side-top', {}, field('profile-name', 'name', '내 이름', 20), fold),
    field('profile-bio', 'bio', '나를 한 줄로 소개해 보세요', 60),
    h('div.side-items', {}, ...menu));

  // ── 오른쪽 위 ──
  // 잠금: 아직 하는 일이 없어 숨김. '프로필에 올리기'를 만들 때 배치 잠금으로 쓸 예정
  const lock = h('button.lock', { role: 'switch', 'aria-checked': 'true', onclick: () =>
    lock.setAttribute('aria-checked', String(lock.getAttribute('aria-checked') !== 'true')) }, h('span', { text: '잠금' }), h('i'));
  const bar = h('header.map-bar', {},
    h('a.map-back', { href: '#/home', icon: 'prev', 'aria-label': '홈으로' }), title,
    h('a.pill', { href: '#/ideas', text: `${menuName('ideas')} →` }),
    h('a.pill', { href: '#/board', text: `${config.names.board} →` }),
    h('button.pill', { text: `${config.names.memo} 보기`, onclick: () => openPanel() }),
    h('span.map-count', { text: `${config.names.topic} ${topics.length}개` }), example.lock ? lock : null);

  // 날짜 눈금: 오늘을 가운데 두고 일주일. 오늘 칸은 밝은 띠
  const now = new Date();
  const days = h('div.map-days', { 'aria-hidden': 'true' }, ...Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - 3);
    return h(`span${i === 3 ? '.today' : ''}`, { text: d.getDate() });
  }));

  // ── 카드와 선 ──
  const lines = svg('svg', { class: 'map-lines', 'aria-hidden': 'true' });
  const cards = new Map(example.cards.filter(c => topics[c.page - 1]).map(c => {
    const t = topics[c.page - 1];
    const el = h(`article.node${c.image ? '.node-photo' : ''}`, {},
      h('header', {}, h('span', { text: t.title }), h('i', { text: c.image ? '···' : '›' })),
      c.image ? h('img', { src: config.scenes[c.image], alt: '', draggable: 'false' }) : null,
      c.tags ? h('div.node-tags', {}, ...c.tags.map(t => h('span', { text: t })), h('i.bars')) : null,
      h('b', { text: c.title }),
      c.done != null ? h('small', { text: `${c.done}% 완료` }) : null);
    el.style.cssText = `left:${c.x}%;top:${c.y}%;width:${c.w}%`;
    return [c.id, el];
  }));
  const map = h('div.map', {}, days, lines, ...cards.values());

  const point = (el, s) => ({
    x: el.offsetLeft + (s === 'left' ? 0 : s === 'right' ? el.offsetWidth : el.offsetWidth / 2),
    y: el.offsetTop + (s === 'top' ? 0 : s === 'bottom' ? el.offsetHeight : el.offsetHeight / 2),
  });
  function draw() {
    lines.replaceChildren(...example.links.filter(l => cards.has(l.a) && cards.has(l.b)).flatMap(l => {
      const p = point(cards.get(l.a), l.from), q = point(cards.get(l.b), l.to);
      const up = l.from === 'top' || l.from === 'bottom';       // 세로로 먼저 나가는지
      const c = up ? { x: p.x, y: q.y } : { x: q.x, y: p.y };   // 꺾이는 곳
      const near = (a, r) => {                                  // c에서 a 쪽으로 r만큼
        const d = Math.hypot(a.x - c.x, a.y - c.y) || 1, k = Math.min(r, d) / d;
        return `${c.x + (a.x - c.x) * k} ${c.y + (a.y - c.y) * k}`;
      };
      return [
        svg('path', { d: `M${p.x} ${p.y} L${near(p, 14)} Q${c.x} ${c.y} ${near(q, 14)} L${q.x} ${q.y}` }),
        svg('circle', { cx: p.x, cy: p.y, r: 4 }), svg('circle', { cx: q.x, cy: q.y, r: 4 }),
      ];
    }));
  }

  const panel = h('section.desk', { 'aria-label': menuName('profile') }, side, h('div.desk-main', {}, bar, map));
  view.append(h('main.profile', {}, panel));
  const ro = new ResizeObserver(draw);
  ro.observe(map);
  cards.forEach(c => ro.observe(c));
  return () => ro.disconnect();
}
