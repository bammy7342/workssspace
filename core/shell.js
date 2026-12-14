import { config } from './config.js';
import { parse } from './router.js';
import { h } from './dom.js';
import { createNav } from './nav.js';
import { createCtx } from './ctx.js';
import { findTopic } from './topics.js';
import { renderHome } from './home.js';
import { renderProfile } from './profile.js';
import { renderSettings } from './settings.js';
import { currentFont, applyFont } from './fonts.js';
import { startTheme } from './theme.js';
import { mountStickies, setHere } from './stickies.js';
import { closePanel } from './memo-panel.js';
import { startInstall } from './install.js';
import { migrate } from './migrate.js';
import { touchAll, syncable, startSync } from './sync.js';
import { startServer } from './server.js';
import { startPhotos } from './photosync.js';

// 메뉴 id → 화면 그리기. 돌려준 함수는 나갈 때 실행
const pages = { home: renderHome, profile: renderProfile, settings: renderSettings };

if (migrate()) touchAll(Object.keys(localStorage).filter(syncable));      // 저장 형식부터 맞추고, 바뀐 것은 서버에도 다시 올림
await startServer();      // 로그인해 있으면 서버와 연결 (안 되면 이 컴퓨터에만 저장하며 그대로)
await startSync();        // 다른 컴퓨터에서 바꾼 것을 받고, 못 올린 것을 올림
startPhotos();            // 사진은 뒤에서 천천히 (기다리지 않음)
startInstall();
await startTheme();
applyFont(await currentFont());
document.title = config.name;

let page = null;    // 지금 메뉴 화면 id
let cur = null;     // 지금 열린 작업공간 { id, mod, ctx }
let offs = [];      // 지금 화면을 나갈 때 정리할 것
let seq = 0;        // 빠르게 주소가 바뀔 때 늦게 끝난 로딩 무시용

const nav = await createNav(() => cur?.id ?? null);
const stage = h('div.stage');
document.getElementById('app').append(h('div.shell', {}, nav.el, stage));

async function leave() {
  const old = cur, fns = offs;
  cur = null; page = null; offs = [];
  closePanel();
  fns.forEach(f => f());
  if (old) { try { await old.mod.unmount?.(); } finally { old.ctx._dispose(); } }
}

async function openPage(id, my) {
  await leave();
  if (my !== seq) return;
  const view = h('div.view');
  nav.set(id, false);
  stage.replaceChildren(view);
  page = id;
  setHere(id);
  const off = await pages[id](view);
  if (my !== seq) { off?.(); return; }
  if (off) offs.push(off);
  const stick = await mountStickies(view, id);
  if (my !== seq) stick(); else offs.push(stick);
}

async function openSpace(id, path, my) {
  const def = await findTopic(id);
  if (my !== seq) return;
  if (!def) { location.replace('#/home'); return; }
  const mod = await def.load();
  if (my !== seq) return;
  await leave();
  if (my !== seq) return;

  const ctx = createCtx(def, path);
  const root = h('div.space-root');
  const view = h('div.view', {}, h(`section.space.space-${def.kind || id}`, {}, root));
  nav.set(id, !!path);
  stage.replaceChildren(view);
  cur = { id, mod, ctx };
  setHere(id);
  await mod.mount(root, ctx);
  if (cur?.ctx !== ctx) return;
  const off = await mountStickies(view, id);
  if (cur?.ctx !== ctx) off(); else offs.push(off);
}

function route() {
  const r = parse(), my = ++seq;     // 늦게 끝나는 이전 이동을 취소
  if (r.space && cur?.id === r.space) { nav.set(r.space, !!r.path); cur.ctx._route(r.path); return; }
  if (!r.space && page === r.page) return;
  return r.space ? openSpace(r.space, r.path, my) : openPage(r.page, my);
}

addEventListener('hashchange', route);
addEventListener('ws-path', () => { if (cur) nav.set(cur.id, !!parse().path); });      // 화면은 그대로 두고 주소만 바꿨을 때 (ctx.go의 quiet)
route();
