import { createStore } from './store.js';

// 셸이 공간에 빌려주는 것. 공간은 이것만 사용
export function createCtx(id, path) {
  const routeFns = [];
  const links = [];
  const ctx = {
    id,
    path,
    store: createStore(id),
    go: (p = '') => { location.hash = `#/s/${id}${p ? '/' + p : ''}`; },
    back: () => { location.hash = '#/'; },
    onRoute: fn => { routeFns.push(fn); },
    loadCss: url => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = url;
      document.head.append(l);
      links.push(l);
    },
    // 아래 둘은 셸 전용
    _route(p) { ctx.path = p; routeFns.forEach(f => f(p)); },
    _dispose() { links.forEach(l => l.remove()); routeFns.length = 0; },
  };
  return ctx;
}
