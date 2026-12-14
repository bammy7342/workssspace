// 내 이름, 소개, 사진. 왼쪽 메뉴, 홈의 인사, 프로필이 같이 씀. ws:_core:profile = { name, bio, photo }
import { createStore } from './store.js';

const store = createStore('_core'), ears = new Set();
export const me = async () => ({ name: '', bio: '', photo: null, ...await store.get('profile', {}) });
export const onMe = fn => { ears.add(fn); return () => ears.delete(fn); };
export async function saveMe(props) {
  const now = { ...await me(), ...props };
  await store.set('profile', now);
  ears.forEach(f => f(now));
}
// 서버에서 프로필을 받아 온 뒤 메뉴·홈의 이름과 사진을 다시 그림
export const refreshMe = async () => { const now = await me(); ears.forEach(f => f(now)); };
