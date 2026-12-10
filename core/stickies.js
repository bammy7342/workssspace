// 화면에 붙이는 포스트잇. 화면(place)마다 따로 붙고, 바퀴와 같이 돌지 않음
// 닫기 = 그 자리에 작은 표시로 줄이기 / 떼기 = 끌어서 휴지통에 놓으면 삭제 (잠깐 되돌리기가 나옴)
import { config } from './config.js';
import { h, toast } from './dom.js';
import { createStore } from './store.js';
import { stickies, label, isEmpty, autosave } from './memo-data.js';

const clamp = (v, max) => Math.min(Math.max(v, 0), Math.max(max, 0));

const SIZE = { minW: 140, minH: 110, maxW: 460, maxH: 460 };     // 포스트잇 크기 범위(px). 처음 크기는 core.css의 .sticky
let now = 'home';                  // 지금 화면 (메뉴 id 또는 주제 id)
const store = createStore('_core');
export const here = () => now;
export const setHere = place => { now = place; };

// 포스트잇 숨기기: 모든 화면에서 안 보이게만 함. 새로 붙이거나 바로가기를 누르면 다시 보임
export const isHidden = () => store.get('stickiesHidden', false);
export async function setHidden(v) {
  await store.set('stickiesHidden', v);
  document.querySelector('.stickies')?.classList.toggle('off', v);
}

// 지금 화면에 새 포스트잇. 여러 개 띄워도 겹치지 않게 조금씩 비켜 놓음
export async function newSticky() {
  const place = now;
  await setHidden(false);
  const n = (await stickies.list()).filter(s => s.stick?.place === place).length % 6;
  const m = await stickies.add({
    stick: { place, x: .08 + n * .05, y: .2 + n * .05, open: true },
  });
  document.querySelector(`.sticky[data-id="${m.id}"] input`)?.focus({ preventScroll: true });
  return m;
}

// 바로가기: 붙어 있는 화면으로 가서 그 포스트잇을 한 번 튀어 오르게 함
let target = null;
const ping = el => {
  el.classList.remove('ping');
  void el.offsetWidth;                // 연달아 눌러도 다시 움직이게
  el.classList.add('ping');
  el.dispatchEvent(new Event('raise'));
};
export async function goSticky(id, place, isTopic) {
  await setHidden(false);
  if (place === now) { const el = document.querySelector(`.stickies [data-id="${id}"]`); if (el) ping(el); return; }
  target = id;
  location.hash = isTopic ? `#/s/${place}` : `#/${place}`;
}

// 붙은 메모를 그리고, 정리 함수를 돌려줌
export async function mountStickies(host, place) {
  const layer = h('div.stickies');
  layer.classList.toggle('off', await isHidden());
  const bin = h('div.bin', { icon: 'trash' });      // 포스트잇을 끄는 동안만 나오는 휴지통
  bin.append(h('span', { text: '떼기' }));
  layer.append(bin);
  host.append(layer);
  const notes = new Map();      // id → { el, stick, flush, ta }
  let top = 1;

  const put = n => {            // 비율 → 실제 위치. 화면이 작아져도 밖으로 나가지 않게
    if (n.ta) { n.el.style.width = n.stick.w ? n.stick.w + 'px' : ''; n.el.style.height = n.stick.h ? n.stick.h + 'px' : ''; }
    n.el.style.left = clamp(n.stick.x * layer.clientWidth, layer.clientWidth - n.el.offsetWidth - 6) + 'px';
    n.el.style.top = clamp(n.stick.y * layer.clientHeight, layer.clientHeight - n.el.offsetHeight - 6) + 'px';
    n.el.classList.toggle('flip', n.el.offsetLeft > layer.clientWidth / 2);   // 오른쪽에 있으면 미리보기를 왼쪽으로
  };

  // 떼기: 지우고 잠깐 되돌리기를 보여 줌. 빈 것은 말없이 지움
  async function peel(n) {
    await n.flush?.();
    const s = await stickies.find(n.id);
    if (!s) return;
    await stickies.remove(n.id);
    if (!isEmpty(s)) toast(`${config.names.sticky}을 뗐어요`, '되돌리기', () => stickies.add(s));
  }

  // 손잡이를 끌면 옮기고, 휴지통에 놓으면 떼기. 움직이지 않고 손을 떼면 tap
  function movable(n, handle, tap) {
    handle.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button') !== (handle.matches('button') ? handle : null)) return;
      const sx = e.clientX, sy = e.clientY, left = n.el.offsetLeft, up = n.el.offsetTop;
      const box = n.el.getBoundingClientRect();
      let moved = false, over = false;
      handle.setPointerCapture(e.pointerId);
      const move = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        if (!moved) {
          moved = true;
          n.el.style.transformOrigin = `${sx - box.left}px ${sy - box.top}px`;   // 휴지통 위에서 손끝 쪽으로 작아지게
          n.el.classList.add('moving');
          bin.classList.add('show');
        }
        // 끄는 동안은 손을 그대로 따라가고, 놓을 때 화면 안으로 들어옴
        n.el.style.left = left + dx + 'px';
        n.el.style.top = up + dy + 'px';
        const r = bin.getBoundingClientRect();
        over = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom;
        bin.classList.toggle('over', over);
        n.el.classList.toggle('peeling', over);
      };
      const end = ev => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
        bin.classList.remove('show', 'over');
        n.el.classList.remove('moving');
        n.dragged = moved;
        if (!moved) return;
        if (over && ev.type === 'pointerup') { peel(n); return; }
        n.el.classList.remove('peeling');
        if (ev.type === 'pointerup') {
          n.stick = { ...n.stick,
            x: clamp(n.el.offsetLeft, layer.clientWidth - n.el.offsetWidth - 6) / layer.clientWidth,
            y: clamp(n.el.offsetTop, layer.clientHeight - n.el.offsetHeight - 6) / layer.clientHeight };
          stickies.patch(n.id, { stick: n.stick }, layer);
        }
        put(n);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
    if (tap) handle.addEventListener('click', () => { if (!n.dragged) tap(); n.dragged = false; });
  }

  // 오른쪽 아래 모서리를 끌어 크기 바꾸기. 두 번 누르면 처음 크기로
  function sizable(n, corner) {
    const keep = (w, h) => {
      n.stick = { ...n.stick, w, h };
      put(n);
    };
    corner.addEventListener('pointerdown', e => {
      if (e.button) return;
      const sx = e.clientX, sy = e.clientY, w = n.el.offsetWidth, h = n.el.offsetHeight;
      let sized = false;
      corner.setPointerCapture(e.pointerId);
      const fit = (v, min, max) => Math.round(Math.max(min, Math.min(v, max)));
      const move = ev => {
        if (!sized && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
        sized = true;
        keep(fit(w + ev.clientX - sx, SIZE.minW, Math.min(SIZE.maxW, layer.clientWidth - n.el.offsetLeft - 6)),
          fit(h + ev.clientY - sy, SIZE.minH, Math.min(SIZE.maxH, layer.clientHeight - n.el.offsetTop - 6)));
      };
      const end = () => {
        corner.removeEventListener('pointermove', move);
        corner.removeEventListener('pointerup', end);
        corner.removeEventListener('pointercancel', end);
        if (sized) stickies.patch(n.id, { stick: n.stick }, layer);
      };
      corner.addEventListener('pointermove', move);
      corner.addEventListener('pointerup', end);
      corner.addEventListener('pointercancel', end);
    });
    corner.addEventListener('dblclick', () => { keep(null, null); stickies.patch(n.id, { stick: n.stick }, layer); });
  }

  async function drop(n) {
    n.el.remove();
    notes.delete(n.id);
    await n.flush?.stop();
  }

  function draw(m) {
    const n = { id: m.id, stick: m.stick };
    const setOpen = async open => {
      await n.flush?.();
      await stickies.patch(m.id, { stick: { ...n.stick, open } });
    };
    if (m.stick.open) {
      const title = n.title = h('input', { placeholder: '제목', 'aria-label': '제목' });
      const ta = n.ta = h('textarea', { placeholder: '내용', 'aria-label': '내용' });
      title.value = m.title;
      ta.value = m.text;
      n.flush = autosave(stickies, m.id, title, ta, layer);
      const bar = h('div.sticky-bar', {},
        h('button', { text: '닫기', title: '작은 표시로 줄여요', onclick: () => setOpen(false) }));
      const corner = h('i.sticky-size', { title: '끌어서 크기 바꾸기 (두 번 누르면 처음 크기)' });
      n.el = h('div.sticky', { 'data-id': m.id }, bar, title, ta, corner);
      sizable(n, corner);
      movable(n, bar);
    } else {
      const name = label(m).title;
      n.el = h('button.sticky-dot', { 'data-id': m.id, icon: 'sticky', 'aria-label': `포스트잇 펼치기: ${name}` });
      n.el.append(h('span', { text: name }));
      movable(n, n.el, () => setOpen(true));
    }
    for (const ev of ['pointerdown', 'raise']) n.el.addEventListener(ev, () => { n.el.style.zIndex = ++top; });
    n.el.style.zIndex = ++top;
    notes.set(m.id, n);
    layer.append(n.el);
    put(n);
  }

  async function sync() {
    const want = (await stickies.list()).filter(m => m.stick?.place === place);
    for (const n of [...notes.values()]) if (!want.some(m => m.id === n.id)) drop(n);
    for (const m of want) {
      const n = notes.get(m.id);
      if (n && !!n.ta === m.stick.open) {
        n.stick = m.stick;
        if (n.ta && !n.flush.busy()) { n.title.value = m.title; n.ta.value = m.text; }
        const tip = n.el.querySelector(':scope > span');
        if (tip) tip.textContent = label(m).title;
        put(n);
      } else {
        if (n) drop(n);
        draw(m);
      }
    }
  }

  await sync();
  if (notes.has(target)) { ping(notes.get(target).el); target = null; }
  const off = stickies.onChange(src => { if (src !== layer) return sync(); });
  const ro = new ResizeObserver(() => notes.forEach(put));
  ro.observe(layer);
  return () => { off(); ro.disconnect(); notes.forEach(n => n.flush?.stop()); layer.remove(); };
}
