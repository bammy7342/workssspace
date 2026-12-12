// 메모와 포스트잇 저장. 서로 다른 목록이고 섞이지 않음. 둘 다 제목(title)과 내용(text)이 따로 있음
// 메모     ws:memo:items   = [{ id, title, text, at, topic, folder }]
//   topic  주제 id 또는 null      folder  예전 메모장의 폴더 이름 또는 null
// 포스트잇 ws:sticky:items = [{ id, title, text, at, stick }]
//   stick  화면에 붙어 있으면 { place, x, y, open, w, h }, 떼어 두었으면 null
//          place = 메뉴 id 또는 주제 id, x·y = 화면 크기에 대한 비율(0~1), open = 펼침 여부, w·h = 바꾼 크기(px, 없으면 처음 크기)
import { createStore } from './store.js';

const memoStore = createStore('memo');
const stickyStore = createStore('sticky');

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// 목록에 보여 줄 제목과 미리보기. 제목을 안 적었으면 내용 첫 줄을 대신 씀
export function label(m) {
  const lines = m.text.split('\n').map(l => l.trim()).filter(Boolean);
  const title = m.title.trim();
  return { title: title || lines[0] || '제목 없음', rest: (title ? lines : lines.slice(1)).join(' ') };
}
export const isEmpty = m => !m.title.trim() && !m.text.trim();

// 예전 저장 방식에서 옮기는 일은 core/migrate.js가 앱을 켤 때 먼저 끝내 둠

// ── 목록 하나 ──
function createList(store, blank) {
  const fns = new Set();
  const list = () => store.get('items', []);
  // 항상 최신 목록을 다시 읽고 고침 (탭을 여러 개 열어도 서로 덮어쓰지 않게)
  // src: 바꾼 쪽. 자기가 바꾼 걸 다시 그리지 않으려고 씀
  const change = async (fn, src) => {
    await store.set('items', fn(await list()));
    await Promise.all([...fns].map(f => f(src)));     // 화면에 다 그린 뒤에 돌아감 (새 포스트잇에 바로 커서를 두려고)
  };
  store.watch(() => fns.forEach(f => f()));
  return {
    list,
    change,
    find: async id => (await list()).find(m => m.id === id),
    add: async props => {
      const m = { id: uid(), title: '', text: '', at: Date.now(), ...blank, ...props };
      await change(all => [...all, m]);
      return m;
    },
    patch: (id, props, src) => change(all => all.map(m =>
      m.id === id ? { ...m, ...props, at: 'text' in props ? Date.now() : m.at } : m), src),
    remove: id => change(all => all.filter(m => m.id !== id)),
    onChange: fn => { fns.add(fn); return () => fns.delete(fn); },
  };
}
export const memos = createList(memoStore, { topic: null, folder: null });
export const stickies = createList(stickyStore, { stick: null });

export const oldFolders = () => memoStore.get('folders', []);

// 주제를 지워도 메모와 포스트잇은 남김
export async function dropTopic(id) {
  await memos.change(all => all.map(m => m.topic === id ? { ...m, topic: null } : m));
  await stickies.change(all => all.map(s => s.stick?.place === id ? { ...s, stick: null } : s));
}

// 제목 칸에서 Enter = 내용 칸으로
export function enterTo(title, text) {
  title.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.focus(); }
  });
}

// 제목·내용 칸 자동 저장. 돌려준 함수를 부르면 바로 저장
export function autosave(list, id, title, text, src) {
  const els = [title, text];
  let timer = 0;
  const flush = async () => {
    if (!timer) return;
    clearTimeout(timer); timer = 0;
    await list.patch(id, { title: title.value, text: text.value }, src);
  };
  for (const el of els) {
    el.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(flush, 300); });
    el.addEventListener('blur', flush);
  }
  enterTo(title, text);
  addEventListener('pagehide', flush);
  return Object.assign(flush, {
    busy: () => timer !== 0 || els.includes(document.activeElement),
    stop: () => { removeEventListener('pagehide', flush); return flush(); },
  });
}
