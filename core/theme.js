// 밝게 / 어둡게. 색은 core/core.css 맨 위의 :root 와 [data-theme="dark"]
import { config } from './config.js';
import { createStore } from './store.js';

const store = createStore('_core');

export const themes = [
  { id: 'light', name: '밝게',   note: '환한 낮 풍경' },
  { id: 'dark',  name: '어둡게', note: '눈이 편한 밤 풍경' },
];

const find = id => themes.find(t => t.id === id) ?? themes.find(t => t.id === config.theme) ?? themes[0];

export const currentTheme = async () => find(await store.get('theme', config.theme));
export function applyTheme(t) {
  const root = document.documentElement;
  root.dataset.theme = t.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--sky').trim());
}
export async function setTheme(id) {
  applyTheme(find(id));
  await store.set('theme', id);
}
