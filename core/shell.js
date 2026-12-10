import { config } from './config.js';
import { parse } from './router.js';
import { h } from './dom.js';
import { createNav } from './nav.js';
import { playIntro } from './intro.js';
import { createCtx } from './ctx.js';
import { findTopic } from './topics.js';
import { renderHome } from './home.js';
import { renderProfile } from './profile.js';
import { renderWheel } from './wheel.js';
import { renderDraft } from './draft.js';
import { renderCustom } from './custom.js';
import { renderSettings } from './settings.js';
import { currentFont, applyFont } from './fonts.js';
import { currentTheme, applyTheme } from './theme.js';
import { currentScene, applyScene } from './scene.js';
import { mountTools } from './tools.js';
import { mountStickies, setHere } from './stickies.js';
import { closePanel } from './memo-panel.js';

// 메뉴 id → 화면 그리기. 없는 id는 빈 틀(draft)로 나옴. 돌려준 함수는 나갈 때 실행
// 그 함수에 route(id)가 있으면 같은 화면 안에서 먼저 처리할 기회를 줌 (홈 ↔ 대시보드)
const pages = {
  home: renderHome,
  board: renderHome,          // 홈에서 대시보드가 올라온 상태
  profile: renderProfile,
  ideas: renderWheel,
  custom: renderCustom,
  settings: renderSettings,
};

const NEAR = 90;       // ideapage의 뒤로가기·컨트롤 버튼이 나타나는 거리(px)
applyTheme(await currentTheme());
applyScene(await currentScene());
applyFont(await currentFont());
const app = document.getElementById('app');
const nav = createNav();
const stage = h('div.stage');
playIntro(app);
app.append(stage, ...[nav.logo, nav.el].filter(Boolean));

document.title = config.name;

let page = null;    // 지금 메뉴 화면 id
let cur = null;     // 지금 열린 공간 { id, mod, ctx }
let inner = null;   // 지금 화면의 route(id)
let offs = [];      // 지금 화면을 나갈 때 정리할 것
let seq = 0;        // 빠르게 주소가 바뀔 때 늦게 끝난 로딩 무시용

async function leave() {
  const old = cur, fns = offs;
  cur = null; page = null; inner = null; offs = [];
  closePanel();
  fns.forEach(f => f());
  if (old) { try { await old.mod.unmount?.(); } finally { old.ctx._dispose(); } }
}

async function openPage(id, my) {
  await leave();
  const view = h('div.view');
  const off = await (pages[id] || renderDraft)(view, id);
  const place = id === 'board' ? 'home' : id;
  const extra = [await mountStickies(view, place), await mountTools(view)];     // 메모와 포스트잇은 어느 화면에서나
  if (my !== seq) { off?.(); extra.forEach(f => f()); return; }
  page = id;
  setHere(place);
  offs.push(...extra);
  if (off) offs.push(off);
  inner = off?.route;
  stage.replaceChildren(view);
  nav.set(id);
}

async function openSpace(id, path, my) {
  const def = await findTopic(id);
  if (my !== seq) return;
  if (!def) { location.replace('#/ideas'); return; }
  const mod = await def.load();
  if (my !== seq) return;
  await leave();
  if (my !== seq) return;

  const ctx = createCtx(def, path);
  const bar = h('header.space-bar', {}, h('button.round.space-back', { icon: 'back', 'aria-label': '뒤로가기', title: '뒤로가기', onclick: () => ctx.path ? ctx.go() : ctx.back() }));
  const root = h('div.space-root');
  const view = h('div.view.view-space', {}, h(`section.space.space-${def.kind || id}`, {}, root), bar);
  if (def.app) { view.classList.add('view-app'); view.style.setProperty('--app-bg', def.app.bg); view.style.setProperty('--app-ink', def.app.ink); }
  // 뒤로가기와 컨트롤 버튼은 숨어 있다가 커서가 가까이(NEAR px) 오면 같이 나옴
  // 꾹 눌러 따로 옮긴 컨트롤 버튼은 늘 보임 (core.css의 .tools.moved)
  view.addEventListener('pointermove', e => {
    const b = bar.firstChild.getBoundingClientRect();
    const right = b.right + b.width + 14;      // 컨트롤 버튼의 원래 자리까지
    const dx = Math.max(b.left - e.clientX, 0, e.clientX - right), dy = Math.max(b.top - e.clientY, 0, e.clientY - b.bottom);
    view.classList.toggle('near', Math.hypot(dx, dy) < NEAR);
  });
  view.addEventListener('pointerleave', () => view.classList.remove('near'));
  stage.replaceChildren(view);
  nav.set(null);
  cur = { id, mod, ctx };
  setHere(id);
  const offTools = await mountTools(view, id);
  if (cur?.ctx !== ctx) { offTools(); return; }
  offs.push(offTools);
  await mod.mount(root, ctx);
  const off = await mountStickies(view, id);
  if (my !== seq) off(); else offs.push(off);
}

function route() {
  const r = parse();
  const my = ++seq;     // 같은 화면이어도 올려서, 늦게 끝나는 이전 이동을 취소
  if (r.space && cur?.id === r.space) { cur.ctx._route(r.path); return; }
  if (!r.space && page === r.page) return;
  if (!r.space && inner?.(r.page)) { closePanel(); page = r.page; nav.set(page); return; }
  return r.space ? openSpace(r.space, r.path, my) : openPage(r.page, my);
}

addEventListener('hashchange', route);
route();
