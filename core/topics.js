// 왼쪽 메뉴에 나오는 작업공간
import { spaces } from './registry.js';
import { createStore } from './store.js';
import { memos, stickies } from './memo-data.js';

const store = createStore('_core');

// 세계관이 작품에 합쳐지면서, 세계관에 붙였던 메모와 포스트잇도 작품으로. 처음 한 번만
const joined = (async () => {
  if (await store.get('joined', false)) return;
  for (const s of spaces.filter(s => s.into)) {
    const here = id => id === s.id ? s.into : id;
    await memos.change(all => all.map(m => ({ ...m, topic: here(m.topic) })));
    await stickies.change(all => all.map(m => m.stick ? { ...m, stick: { ...m.stick, place: here(m.stick.place) } } : m));
  }
  await store.set('joined', true);
})().catch(e => console.warn('메모 옮기기를 다음에 다시 함', e));

export const listTopics = async () => { await joined; return spaces.filter(s => !s.hidden); };
export const findTopic = async id => (await listTopics()).find(t => t.id === id);
