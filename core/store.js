// 앱 전체가 쓰는 저장소. 이 컴퓨터(store.local.js)에 저장하고, 로그인해 있으면 sync.js가 서버에도 올림
// 공간 코드는 이 파일만 알면 되고, 서버가 있든 없든 똑같이 동작
import * as local from './store.local.js';
import { touched, touchAll } from './sync.js';

export const { SYNC, LOCAL, dump } = local;

export function createStore(ns, opt = {}) {
  const s = local.createStore(ns, opt);
  if (opt.local) return s;
  const pre = `${SYNC}${ns}:`;
  return {
    ...s,
    async set(key, val) { await s.set(key, val); touched(pre + key); },
    async del(key) { await s.del(key); touched(pre + key); },
  };
}

// 백업 불러오기: 바뀐 것을 모두 서버에도 올리도록 표시 (없어진 것은 서버에서도 지움)
export async function replaceAll(data) {
  const before = Object.keys(localStorage).filter(k => k.startsWith(SYNC));
  await local.replaceAll(data);
  touchAll([...new Set([...before, ...Object.keys(data)])]);
}
