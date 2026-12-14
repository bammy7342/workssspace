// 사진을 서버 보관함(Supabase Storage의 photos 통)과 맞추기. 글·기록(sync.js)과 따로: 사진은 크고, 바뀌는 일이 적어서
//   자리    photos/<계정 id>/<ns>__<사진 id>  (이 컴퓨터의 ws:_photo:<ns>:<사진 id>)
//   올리기  사진을 넣거나 바꾸거나 빼면 표시해 두고(wsl:_photo:dirty) 조금 뒤에 하나씩. 올리기 전에 config.photos 크기로 다시 줄임
//   받기    켤 때 한 번, 이 컴퓨터에 없는 사진만 받음 (화면은 다음에 열 때 보임)
//   주인    wsl:_photo:user = 이 컴퓨터 사진의 주인(계정 id). 없으면 로그인 전에 이 컴퓨터에서 만든 사진
//           sync.js의 처음 로그인(firstTime)이 정함: 올리기로 하면 adoptPhotos, 아니면 지우고 주인만 정함
//           로그아웃하면 사진도 지움 (서버에 올렸거나 백업을 확인한 뒤에만). 그래서 다른 계정의 사진이 남아 있다가 올라가는 일이 없음
import { config } from './config.js';
import { state, client, hasServer } from './server.js';
import { toBlob, toUrl, reshrink } from './photo.js';

const ls = localStorage, BUCKET = 'photos', PRE = 'ws:_photo:';
const on = () => config.photos.sync && hasServer() && state().ready;
const read = (k, def) => { try { return JSON.parse(ls.getItem(k)) ?? def; } catch { return def; } };
const write = (k, v) => ls.setItem(k, JSON.stringify(v));
const dirty = () => read('wsl:_photo:dirty', {});
const nameOf = k => k.slice(PRE.length).replace(':', '__');       // 'library:abc' → 'library__abc'
const keyOf = n => PRE + n.replace('__', ':');
const path = n => `${state().user.id}/${n}`;
let timer = 0, busy = null, again = false;

// store.js가 사진을 저장하거나 지울 때마다
export function photoTouched(k) {
  if (!config.photos.sync || !hasServer()) return;
  write('wsl:_photo:dirty', { ...dirty(), [k]: Date.now() });
  if (on()) { clearTimeout(timer); timer = setTimeout(pushPhotos, 3000); }
}

export const photosLeft = () => Object.keys(dirty()).length;
// 이 컴퓨터의 사진을 모두 이 계정 것으로 (처음 로그인할 때 "올리기"를 고른 경우, 예전부터 이 계정으로 쓰던 경우)
export function adoptPhotos(uid) {
  const d = dirty(), now = Date.now();
  Object.keys(ls).filter(k => k.startsWith(PRE)).forEach(k => { d[k] = now; });
  write('wsl:_photo:dirty', d);
  ls.setItem('wsl:_photo:user', uid);
}
export const setPhotoOwner = uid => { if (uid) ls.setItem('wsl:_photo:user', uid); else ['wsl:_photo:user', 'wsl:_photo:dirty'].forEach(k => ls.removeItem(k)); };
// 올리는 중인 것까지 다 끝날 때까지 기다림. 다 올렸으면 true
export async function flushPhotos() {
  while (busy) await busy;
  if (photosLeft() && on()) await pushPhotos();
  while (busy) await busy;
  return !photosLeft();
}

export function pushPhotos() {
  if (busy) { again = true; return busy; }      // 올리는 중이면 끝난 뒤 한 번 더
  if (!on()) return null;
  busy = (async () => {
    const d = dirty(), store = client().storage.from(BUCKET);
    for (const k of Object.keys(d)) {
      try {
        const raw = ls.getItem(k), n = nameOf(k);
        if (raw === null) { const { error } = await store.remove([path(n)]); if (error) throw error; }
        else {
          // 줄인 것을 올리고, 올리기에 성공한 뒤에만 이 컴퓨터의 사진도 작은 것으로 바꿈
          // (그동안 사용자가 사진을 바꿨으면 그대로 둠. 이미 WebP인 사진은 다시 줄이지 않음 = 화질이 거듭 떨어지지 않게)
          const url = JSON.parse(raw), small = url.startsWith('data:image/webp') ? url : await reshrink(url);
          const blob = await toBlob(small);
          const { error } = await store.upload(path(n), blob, { upsert: true, contentType: blob.type, cacheControl: '31536000' });
          if (error) throw error;
          if (small !== url && ls.getItem(k) === raw) ls.setItem(k, JSON.stringify(small));      // store를 거치지 않음 (다시 올리지 않게)
        }
        const now = dirty();
        if (now[k] === d[k]) { delete now[k]; write('wsl:_photo:dirty', now); }
      } catch (e) { console.warn('사진을 서버에 못 올림. 다음에 다시', k, e); }
    }
  })().finally(() => { busy = null; if (again) { again = false; pushPhotos(); } });
  return busy;
}

// 서버 보관함에 있는 내 사진 이름들
async function remoteNames() {
  const store = client().storage.from(BUCKET), out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await store.list(state().user.id, { limit: 1000, offset });
    if (error) throw error;
    out.push(...data.map(f => f.name));
    if (data.length < 1000) return out;
  }
}

// 켤 때 한 번 (shell.js가 sync 다음에). 기다리지 않고 뒤에서 돎
export async function startPhotos() {
  if (!on()) return;
  try {
    const uid = state().user.id, owner = ls.getItem('wsl:_photo:user');
    // 주인이 없음 = 사진 동기화 전부터 이 계정으로 쓰던 컴퓨터 (글은 이미 이 계정과 맞춰져 있음) → 이 계정 것으로
    if (owner === null) adoptPhotos(uid);
    else if (owner !== uid) { console.warn('이 컴퓨터의 사진 주인이 지금 계정과 달라서 올리지 않음'); return; }
    await pushPhotos();
    const d = dirty(), store = client().storage.from(BUCKET);
    for (const n of await remoteNames()) {
      const k = keyOf(n);
      if (ls.getItem(k) !== null || d[k]) continue;
      const { data, error } = await store.download(path(n));
      if (error) { console.warn('사진을 못 받음', n, error); continue; }
      try { ls.setItem(k, JSON.stringify(await toUrl(data))); } catch { console.warn('이 컴퓨터에 자리가 없어 사진을 다 받지 못함'); break; }
    }
  } catch (e) { console.warn('사진 보관함과 맞추지 못함', e); }
}
