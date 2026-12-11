// 밝게 / 어둡게와 포인트 색. 색 값은 core/core.css 맨 위
import { config } from './config.js';
import { createStore } from './store.js';

const store = createStore('_core'), root = document.documentElement, ears = new Set();

export const themes = [{ id: 'light', name: '밝게' }, { id: 'dark', name: '어둡게' }];
const pick = (list, id, first) => list.some(x => x.id === id) ? id : first;

export const theme = () => root.dataset.theme;
export const accent = () => root.dataset.accent;
// 테마나 색이 바뀌면 알림 (3D처럼 CSS 말고도 바꿀 것이 있는 화면용)
export const onTheme = fn => { ears.add(fn); return () => ears.delete(fn); };
function apply(t, a) {
  root.dataset.theme = t; root.dataset.accent = a;
  // 앱 창 맨 위 줄의 색. 앱에서는 화면이 창을 꽉 채우므로 앱 바탕색
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue(matchMedia('(display-mode: standalone)').matches ? '--base' : '--out').trim());
  ears.forEach(f => f());
}
export const startTheme = async () => apply(pick(themes, await store.get('theme', config.theme), config.theme), pick(config.accents, await store.get('accent', config.accent), config.accent));
export async function setTheme(id) { apply(id, accent()); await store.set('theme', id); }
export async function setAccent(id) { apply(theme(), id); await store.set('accent', id); }
