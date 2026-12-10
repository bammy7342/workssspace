// 커스텀 대시보드: 위젯을 추가하고, 끌어서 옮기고, 크기를 바꾸고, 뺌
// ws:_core:board3 = [{ id, type, size }] (순서 = 화면 순서), 위젯 내용은 ws:_core:card:<id>
import { config } from './config.js';
import { h, sure, toast } from './dom.js';
import { createStore } from './store.js';
import { uid } from './memo-data.js';
import { widgets } from './widgets.js';

const store = createStore('_core');
const SIZES = ['s', 'w', 't', 'l'];
const make = type => ({ id: uid(), type, size: widgets[type].size });

async function read() {
  const saved = await store.get('board3', null);
  if (saved) return addPages(saved.filter(c => widgets[c.type]));
  let cards = await store.get('board2', null);
  if (!cards) cards = await fromOldest();
  else if (cards.map(c => c.type).sort().join() === 'calendar,clock,photo,recent,todo') {
    // 프로필 칸이 빠져 넓어진 자리를 메모 적기와 한 줄 다짐으로 채움
    const at = cards.findIndex(c => c.type === 'calendar') + 1;
    cards = [...cards.slice(0, at), make('memo'), ...cards.slice(at), make('motto')];
  }
  if (cards.some(c => c.type === 'topics')) await store.set('boardPages', true);
  await store.set('board3', cards);
  return cards;
}

// 쓰던 대시보드에 '내 페이지'를 처음 한 번만 올림. 다시 빼면 안 돌아옴. 자리가 나도록 한 줄 다짐을 작게
async function addPages(cards) {
  if (await store.get('boardPages', false)) return cards;
  await store.set('boardPages', true);
  if (cards.some(c => c.type === 'topics')) return cards;
  const at = cards.findIndex(c => c.type === 'recent') + 1 || cards.length;
  const next = [...cards.slice(0, at), make('topics'), ...cards.slice(at)].map(c => c.type === 'motto' && c.size === 'w' ? { ...c, size: 's' } : c);
  await store.set('board3', next);
  return next;
}

// 맨 처음이거나, 첫 번째 대시보드를 쓰던 경우. 적어 둔 할 일·다짐은 옮겨 옴
async function fromOldest() {
  const cards = config.board.map(make);
  const used = new Set();
  for (const old of await store.get('board', [])) {
    if (!old.data?.length || !widgets[old.type]) continue;
    let c = cards.find(x => x.type === old.type && !used.has(x));
    if (!c) cards.push(c = make(old.type));
    used.add(c);
    await store.set(`card:${c.id}`, old.data);
  }
  return cards;
}

export async function createBoard() {
  const grid = h('div.board-grid');
  const cards = new Map();       // id → { el, off }

  async function addCard(c) {
    const w = widgets[c.type];
    const box = h('div.card-body');
    const el = h(`section.card.look-${w.look}`, { 'data-id': c.id, 'data-size': c.size, tabindex: '0', 'aria-label': `${w.name} 위젯. 화살표 키로 옮기기` },
      w.title ? h('h2', { text: w.title }) : null, box,
      h('div.card-tools', {},
        h('button.mini', { icon: 'size', title: '크기 바꾸기', 'aria-label': `${w.name} 크기 바꾸기`, onclick: () => resize(c.id) }),
        h('button.mini', { icon: 'close', title: '빼기', 'aria-label': `${w.name} 빼기`, onclick: () => remove(c.id) })));
    movable(el);
    cards.set(c.id, { el, off: null });
    grid.append(el);
    const off = await w.draw(box, await store.get(`card:${c.id}`, null), async data => {
      try { await store.set(`card:${c.id}`, data); return true; }
      catch { toast('저장 공간이 부족해요. 사진을 조금 빼 주세요'); return false; }
    });
    if (cards.has(c.id)) cards.get(c.id).off = off; else off?.();
  }

  async function resize(id) {
    const { el } = cards.get(id);
    const size = el.dataset.size = SIZES[(SIZES.indexOf(el.dataset.size) + 1) % SIZES.length];
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    await store.set('board3', (await read()).map(c => c.id === id ? { ...c, size } : c));
  }

  async function remove(id) {
    const data = await store.get(`card:${id}`, null);
    if (data?.length && !await sure('위젯을 뺄까요?', '이 위젯에 넣은 내용도 같이 지워져요.', '빼기')) return;
    await store.set('board3', (await read()).filter(x => x.id !== id));
    await store.del(`card:${id}`);
    cards.get(id)?.off?.();
    cards.get(id)?.el.remove();
    cards.delete(id);
    showEmpty();
  }

  const saveOrder = async () => {
    const ids = [...grid.querySelectorAll('.card')].map(e => e.dataset.id);
    await store.set('board3', (await read()).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)));
  };

  // 위젯의 빈 곳을 잡고 끌면 지나가는 위젯과 자리를 바꿈
  function movable(el) {
    el.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button, a, input, textarea, label')) return;
      const sx = e.clientX, sy = e.clientY;
      let last = null, moved = false;
      const move = ev => {
        if (!moved) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          moved = true;
          el.setPointerCapture(e.pointerId);
          el.classList.add('moving');
        }
        const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.card');
        if (!over || over === el || !grid.contains(over)) { last = null; return; }
        if (over === last) return;       // 자리를 바꾼 뒤 바로 되돌아가지 않게
        last = over;
        const after = el.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
        over[after ? 'after' : 'before'](el);
      };
      const end = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', end);
        removeEventListener('pointercancel', end);
        el.classList.remove('moving');
        if (moved) saveOrder();
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
    });
    el.addEventListener('keydown', e => {
      if (e.target !== el) return;
      const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp', next = e.key === 'ArrowRight' || e.key === 'ArrowDown';
      const other = back ? el.previousElementSibling : next ? el.nextElementSibling : null;
      if (!other) return;
      e.preventDefault();
      other[next ? 'after' : 'before'](el);
      el.focus();
      saveOrder();
    });
  }

  const empty = h('p.board-empty', { text: '왼쪽 아래 위젯 추가로 보고 싶은 것을 올려 보세요' });
  const showEmpty = () => { if (cards.size) empty.remove(); else grid.append(empty); };

  // 위젯 추가
  const menu = h('div.add-menu', { hidden: '' });
  const btn = h('button.add-btn', { icon: 'plus', 'aria-expanded': 'false' });
  btn.append(h('span', { text: '위젯 추가' }));
  const openMenu = async open => {
    if (open) {
      const used = new Set((await read()).map(c => c.type));
      menu.replaceChildren(...Object.entries(widgets).map(([type, w]) => {
        const b = h('button', { text: w.name, onclick: async () => {
          openMenu(false);
          const c = make(type);
          await store.set('board3', [...await read(), c]);
          await addCard(c);
          showEmpty();
          cards.get(c.id)?.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } });
        if (w.once && used.has(type)) { b.disabled = true; b.append(h('small', { text: '올라가 있음' })); }
        return b;
      }));
    }
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  };
  btn.addEventListener('click', () => openMenu(menu.hidden));
  const add = h('div.add', {}, menu, btn);
  const outside = e => { if (!add.contains(e.target)) openMenu(false); };
  addEventListener('pointerdown', outside);

  for (const c of await read()) await addCard(c);
  showEmpty();
  return {
    grid, add,
    closeMenu: () => { if (menu.hidden) return false; openMenu(false); return true; },
    dispose: () => { removeEventListener('pointerdown', outside); cards.forEach(c => c.off?.()); },
  };
}
