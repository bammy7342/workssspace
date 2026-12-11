import { config } from './config.js';

// #/ → 홈, #/<메뉴id> → 그 화면, #/s/<id>/<path...> → 작업공간. 모르는 주소는 홈
export function parse(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 's' && parts[1]) return { space: parts[1], path: parts.slice(2).join('/') };
  const page = config.menu.some(m => m.id === parts[0]) ? parts[0] : config.menu[0].id;
  return { page, space: null, path: '' };
}
