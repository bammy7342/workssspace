import { config } from './config.js';
import { oldIds } from './registry.js';

// #/ → 홈, #/<메뉴id> → 그 화면, #/s/<id>/<path...> → 작업공간. 모르는 주소는 홈
// 메뉴에 없는 화면: #/idea(/<id>) = 브레인스토밍 (공용 도구)
const extra = ['idea'];
export function parse(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 's' && parts[1]) {
    if (oldIds[parts[1]]) { parts[1] = oldIds[parts[1]]; if (hash === location.hash) history.replaceState(null, '', '#/' + parts.join('/')); }   // 예전 주소는 새 주소로
    return { space: parts[1], path: parts.slice(2).join('/') };
  }
  const known = config.menu.some(m => m.id === parts[0]) || extra.includes(parts[0]);
  return known ? { page: parts[0], space: null, path: parts.slice(1).join('/') } : { page: config.menu[0].id, space: null, path: '' };
}
