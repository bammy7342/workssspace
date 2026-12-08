import { parse } from './router.js';
import { spaces } from './registry.js';
import { renderWheel } from './wheel.js';
import { createCtx } from './ctx.js';

const app = document.getElementById('app');
let cur = null;          // 지금 열린 공간 { id, mod, ctx }
let closeWheel = null;   // 바퀴 정리 함수
let seq = 0;             // 빠르게 주소가 바뀔 때 늦게 끝난 로딩 무시용

async function leaveSpace() {
  if (!cur) return;
  try { await cur.mod.unmount?.(); } finally { cur.ctx._dispose(); cur = null; }
}

async function route() {
  const my = ++seq;
  const { space, path } = parse();

  if (!space) {
    await leaveSpace();
    if (!closeWheel) closeWheel = await renderWheel(app);
    return;
  }

  const def = spaces.find(s => s.id === space);
  if (!def) { location.replace('#/'); return; }
  if (cur?.id === space) { cur.ctx._route(path); return; }

  await leaveSpace();
  closeWheel?.();
  closeWheel = null;

  const mod = await def.load();
  if (my !== seq) return;

  const ctx = createCtx(space, path);
  const sec = document.createElement('section');
  sec.className = `space space-${space}`;
  sec.innerHTML = '<button class="space-back" type="button">← 뒤로가기</button><div class="space-root"></div>';
  sec.firstChild.onclick = ctx.back;
  app.innerHTML = '';
  app.append(sec);
  cur = { id: space, mod, ctx };
  await mod.mount(sec.lastChild, ctx);
}

addEventListener('hashchange', route);
route();
