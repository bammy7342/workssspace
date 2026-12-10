import { config, menuName } from './config.js';
import { h, toast } from './dom.js';
import { listTopics, coverOf, setCover } from './topics.js';
import { photoInput } from './photo.js';
import { pickOne } from './icon-picker.js';
import { createStore } from './store.js';

const store = createStore('_core');

// 아이디어 화면의 주제 바퀴. 정리 함수를 돌려줌
export async function renderWheel(view) {
  const topics = await listTopics();
  const covers = await Promise.all(topics.map(t => coverOf(t.id)));
  const last = Math.max(topics.length - 1, 0);
  const clamp = (v, pad = 0) => Math.min(Math.max(v, -pad), last + pad);
  let pos = clamp((await store.get('wheel', { pos: Math.floor(last / 2) })).pos);

  const ring = h('div.wheel-ring');
  const main = h('main.wheel', { 'aria-label': menuName('ideas') }, ring);

  const arms = [];
  let moved = false;       // 방금 끌어서 넘겼는지
  const addArm = (item, i) => {
    const arm = h('div.wheel-arm', { 'data-i': i }, item);
    arms[i] = arm;
    ring.append(arm);
  };
  topics.forEach((t, i) => {
    const photo = h('i.cover-photo');
    const draw = src => {
      const url = src ?? (t.photo && config.covers[t.photo.cover]), tint = !src && t.photo?.tint;
      photo.style.backgroundImage = [tint && `linear-gradient(${tint}, ${tint})`, url && `url("${url}")`].filter(Boolean).join(', ');
    };
    let mine = covers[i];
    draw(mine);
    // 카드 사진 바꾸기. 내 사진이 있을 때만 '처음 사진으로'가 나옴
    const change = async src => {
      const before = mine;
      try { await setCover(t.id, src); } catch { toast('저장 공간이 모자라요. 대시보드의 사진을 줄여 주세요'); return; }
      mine = src; draw(src);
      return before;
    };
    const apply = async src => {
      const before = await change(src);
      if (before !== undefined) toast(src ? '사진을 바꿨어요' : '처음 사진으로 돌렸어요', '되돌리기', () => change(before));
    };
    const file = photoInput(apply, { max: 1100, ratio: .73 });
    const edit = h('button.cover-edit', { icon: 'camera', title: '사진 바꾸기', 'aria-label': `${t.title} 사진 바꾸기`, onclick: async () => {
      if (moved) return;
      const v = mine ? await pickOne(edit, '사진 바꾸기', [['new', '다른 사진 고르기'], ['first', '처음 사진으로']]) : 'new';
      if (v === 'new') file.click(); else if (v === 'first') apply(null);
    } });
    addArm(h('a.wheel-item', { href: `#/s/${t.id}` }, h('b', { text: t.title }), h('div.wheel-cover', {}, photo)), i);
    arms[i].append(edit, file);
  });

  // 아래 점: 지금 위치 표시. 누르면 그 카드로
  const dots = topics.map((t, i) => h('button', { 'aria-label': t.title, title: t.title, onclick: () => { pos = i; snap(); } }));
  main.append(h('div.wheel-dots', {}, ...dots));

  const layout = () => arms.forEach((arm, i) => {
    const d = i - pos;
    arm.style.setProperty('--d', d);
    arm.style.setProperty('--a', Math.min(Math.abs(d), 3));
    arm.style.zIndex = 99 - Math.round(Math.abs(d) * 2);   // 가운데에 가까울수록 앞으로
    const here = Math.round(pos) === i;
    arm.classList.toggle('center', here);
    if (here) dots[i].setAttribute('aria-current', 'true'); else dots[i].removeAttribute('aria-current');
  });
  const snap = () => { pos = clamp(Math.round(pos)); layout(); store.set('wheel', { pos }); };
  layout();
  view.append(main);

  const ac = new AbortController();
  const on = (t, ev, fn, o = {}) => t.addEventListener(ev, fn, { ...o, signal: ac.signal });

  // 끌어서 넘기기 (카드가 손을 그대로 따라옴)
  let slide = 1, startX = 0, startPos = 0, dragging = false;
  on(main, 'pointerdown', e => {
    dragging = true; moved = false; startX = e.clientX; startPos = pos;
    slide = (arms[0]?.offsetWidth || 1) * parseFloat(getComputedStyle(main).getPropertyValue('--cover-step'));
  });
  on(window, 'pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 5 && !moved) { moved = true; main.classList.add('dragging'); }
    if (moved) { pos = clamp(startPos - dx / slide, 0.4); layout(); }
  });
  const drop = () => {
    if (!dragging) return;
    dragging = false;
    main.classList.remove('dragging');
    if (moved) snap();
  };
  on(window, 'pointerup', drop);
  on(window, 'pointercancel', drop);
  on(main, 'dragstart', e => e.preventDefault());

  // 가운데 카드: 마우스를 따라 살짝 기울고 빛이 따라옴
  let lit = null;
  const unlit = () => {
    if (!lit) return;
    lit.classList.remove('lit');
    ['--rx', '--ry'].forEach(p => lit.style.removeProperty(p));
    lit = null;
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  on(main, 'pointermove', e => {
    const item = e.target.closest('.center .wheel-item');
    if (!item || moved && dragging || e.pointerType !== 'mouse' || still.matches) return unlit();
    const r = item.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1), y = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
    const cover = item.querySelector('.wheel-cover');
    if (lit !== cover) unlit();
    lit = cover;
    cover.classList.add('lit');
    const set = (k, v) => cover.style.setProperty(k, v);
    set('--ry', `${(x - .5) * 14}deg`); set('--rx', `${(.5 - y) * 10}deg`);
    set('--mx', `${x * 100}%`); set('--my', `${y * 100}%`);
  });
  on(main, 'pointerleave', unlit);

  // 휠, 화살표로 한 칸씩
  let lock = 0;
  const step = dir => { pos = clamp(Math.round(pos) + dir); snap(); };
  on(main, 'wheel', e => {
    e.preventDefault();
    const now = Date.now();
    if (now - lock < 180) return;
    lock = now;
    step(Math.sign(e.deltaY || e.deltaX));
  }, { passive: false });
  on(window, 'keydown', e => {
    if (e.target.closest?.('input, textarea, select, dialog')) return;   // 글 쓰는 중엔 바퀴가 반응하지 않게
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Enter' && e.target === document.body) arms[Math.round(pos)]?.firstChild.click();
  });
  // 탭 키로 표지를 고르면 그 표지가 가운데로
  on(main, 'focusin', e => {
    const arm = e.target.closest('.wheel-arm');
    if (arm && e.target.matches(':focus-visible')) { pos = +arm.dataset.i; snap(); }
  });

  // 옆 카드를 누르면 가운데로 오기만 하고, 가운데 카드를 누르면 확대 전환 후 안으로 들어감
  let busy = false;
  on(main, 'click', async e => {
    const item = e.target.closest('.wheel-item');
    if (!item) return;
    e.preventDefault();
    if (moved || busy) { moved = false; return; }
    const i = +item.parentElement.dataset.i;
    if (i !== Math.round(pos)) { pos = i; snap(); return; }
    busy = true;
    const arm = item.parentElement;
    const href = item.getAttribute('href');
    layout();
    await store.set('wheel', { pos });
    arm.classList.add('opening');
    main.classList.add('opening');
    setTimeout(() => { if (!ac.signal.aborted) location.hash = href; }, 320);
  });

  return () => ac.abort();
}
