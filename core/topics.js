// 바퀴에 올라가는 주제 = registry의 공간. 앱 안에서 새로 만드는 기능은 없앰 (공간은 하나씩 상의해서 만듦)
import { spaces } from './registry.js';
import { createStore } from './store.js';
import { dropTopic } from './memo-data.js';

const store = createStore('_core');

// 예전에 "+ 새 주제"로 만든 주제 치우기. 처음 한 번만.
// 메모는 주제 표시만 떼고 남겨 두고, 주제 목록은 topicsOld로 옮겨 둠
const cleaned = (async () => {
  const old = await store.get('topics', null);
  if (!old) return;
  for (const t of old) await dropTopic(t.id);
  await store.set('topicsOld', old);
  await store.del('topics');
})();

// 사용자가 고른 페이지 그림 { 주제 id: 그림 이름 }. listTopics의 icon에 반영되어 어디서나 같은 그림
export const listTopics = async () => {
  await cleaned;
  const mine = await store.get('pageIcons', {});
  return spaces.map(t => ({ ...t, icon: mine[t.id] ?? t.icon }));
};
export const setTopicIcon = async (id, icon) => store.set('pageIcons', { ...(await store.get('pageIcons', {})), [id]: icon });
export const findTopic = async id => (await listTopics()).find(t => t.id === id);

// 사용자가 카드에 고른 사진 (data URL). 없으면 null. src가 null이면 처음 사진으로
export const coverOf = id => store.get('cover:' + id, null);
export const setCover = (id, src) => src ? store.set('cover:' + id, src) : store.del('cover:' + id);
