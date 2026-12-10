// 백업 파일 만들기와 읽기. 파일 = { app, version, at, data: { 'ws:…': 값 } }
import { createStore, dump, replaceAll } from './store.js';

const APP = 'worksspace';
const store = createStore('_core');

export const lastBackup = () => store.get('backupAt', null);

export async function saveBackup(tag = '백업') {
  const at = Date.now(), d = new Date(at);
  await store.set('backupAt', at);
  const text = JSON.stringify({ app: APP, version: 1, at, data: await dump() });
  const p = n => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `${APP}-${tag}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// 이 앱의 백업이면 { at, data }, 아니면 null
export async function readBackup(file) {
  try {
    const b = JSON.parse(await file.text());
    const ok = b.app === APP && b.version === 1 && b.data && typeof b.data === 'object'
      && Object.keys(b.data).length && Object.keys(b.data).every(k => k.startsWith('ws:'));
    return ok ? { at: b.at, data: b.data } : null;
  } catch { return null; }
}

// 다 바꾼 뒤 앱을 새로 엶. 알림은 새로 열린 설정 화면이 보여줌 (wasRestored)
export async function restore({ data }) {
  await replaceAll({ ...data, 'ws:_core:restored': true });
  location.reload();
}
export async function wasRestored() {
  const yes = await store.get('restored', false);
  if (yes) await store.del('restored');
  return yes;
}
