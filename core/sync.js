// 이 컴퓨터(localStorage)와 서버(kv 표)를 맞추기. 로그인하고 허락된 계정일 때만 돎
// 원칙: 먼저 이 컴퓨터에 저장하고, 서버에는 조금 뒤에 모아서 올림 (인터넷이 끊겨도 그대로 쓸 수 있게)
//   올리는 것  ws:로 시작하는 내 자료 (사진 ws:_photo:와 잠깐 쓰는 표시는 빼고)
//   받는 것    켤 때는 바로 받아서 씀. 쓰는 중에 다른 컴퓨터에서 바뀐 것이 보이면 '불러오기'를 물어봄 (보던 화면이 갑자기 안 바뀌게)
//   겹칠 때    같은 자료를 두 곳에서 고쳤으면 나중에 고친 쪽이 남음
// 이 컴퓨터에만 두는 기록: wsl:_sync = { user, last, pulled }, wsl:_sync:dirty = { 키: 고친 때 }
import { config } from './config.js';
import { state, client, onAuth, signOut, call, hasServer } from './server.js';
import { sure, toast } from './dom.js';

const ls = localStorage;
const read = (k, def) => { try { return JSON.parse(ls.getItem(k)) ?? def; } catch { return def; } };
const write = (k, v) => ls.setItem(k, JSON.stringify(v));
const SKIP = ['ws:_photo:', 'ws:_core:restored'];
export const syncable = k => k.startsWith('ws:') && !SKIP.some(s => k.startsWith(s));
const mine = () => Object.keys(ls).filter(syncable);
const meta = () => read('wsl:_sync', {});
const setMeta = props => write('wsl:_sync', { ...meta(), ...props });
const dirty = () => read('wsl:_sync:dirty', {});

let timer = 0, busy = null, waiting = false, status = { at: 0, error: '' };
const ears = new Set();
const tell = () => ears.forEach(f => f(syncState()));
export const onSync = fn => { ears.add(fn); return () => ears.delete(fn); };
export const syncState = () => ({ ...status, left: Object.keys(dirty()).length, on: state().ready && meta().user === state().user?.id });

// 순서까지 같게 바꾼 글자 (서버는 칸 순서를 바꿔 저장해서, 같은 내용인지 볼 때 씀)
const canon = v => Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',')}}` : JSON.stringify(v);
const same = (k, v) => { const raw = ls.getItem(k); if (raw === null) return v == null; try { return canon(JSON.parse(raw)) === canon(v); } catch { return false; } };

// ── 고친 것 기록 (store.js가 저장할 때마다 부름) ──
export function touched(k) {
  if (!hasServer() || !syncable(k)) return;
  write('wsl:_sync:dirty', { ...dirty(), [k]: Date.now() });
  if (syncState().on) { clearTimeout(timer); timer = setTimeout(push, 2000); }
}
export const touchAll = keys => { if (!hasServer()) return; const d = dirty(), now = Date.now(); keys.filter(syncable).forEach(k => { d[k] = now; }); write('wsl:_sync:dirty', d); };

// ── 올리기 ──
export function push() {
  if (busy) { waiting = true; return busy; }
  busy = (async () => {
    clearTimeout(timer);
    const d = dirty(), keys = Object.keys(d), sb = client(), uid = state().user?.id;
    if (!keys.length || !syncState().on) return;
    try {
      for (let i = 0; i < keys.length; i += 25) {
        const rows = keys.slice(i, i + 25).map(k => { const v = read(k, null); return { user_id: uid, key: k, value: v, deleted: ls.getItem(k) === null }; });
        const { error } = await sb.from('kv').upsert(rows, { onConflict: 'user_id,key' });
        if (error) throw error;
      }
      const now = dirty();
      keys.forEach(k => { if (now[k] === d[k]) delete now[k]; });      // 올리는 동안 또 고친 것은 남김
      write('wsl:_sync:dirty', now);
      status = { at: Date.now(), error: '' };
    } catch (e) {
      status = { ...status, error: '서버에 못 올렸어요. 이 컴퓨터에는 저장돼 있고, 다음에 다시 올려요' };
      console.warn(e);
    }
  })().finally(() => { busy = null; tell(); if (waiting) { waiting = false; push(); } });
  return busy;
}

// ── 받기 ──
// since 뒤에 바뀐 것. 키마다 마지막 것만
async function pull(since) {
  const sb = client(), rows = new Map();
  for (let from = 0; ; from += 500) {
    let q = sb.from('kv').select('key,value,deleted,updated_at').order('updated_at').range(from, from + 499);
    if (since) q = q.gt('updated_at', new Date(Date.parse(since) - 5000).toISOString());     // 조금 겹쳐 받음 (같은 때에 올라간 것을 놓치지 않게)
    const { data, error } = await q;
    if (error) throw error;
    data.forEach(r => rows.set(r.key, r));
    if (data.length < 500) break;
  }
  return [...rows.values()];
}
// 받은 것을 이 컴퓨터에. 이 컴퓨터에서 더 나중에 고친 것은 그대로 두고 다음에 올림
function apply(rows) {
  const d = dirty();
  let latest = meta().pulled ?? null;
  for (const r of rows) {
    if (!latest || r.updated_at > latest) latest = r.updated_at;
    if (!syncable(r.key) || (d[r.key] && d[r.key] > Date.parse(r.updated_at))) continue;
    if (r.deleted) ls.removeItem(r.key); else ls.setItem(r.key, JSON.stringify(r.value));
    delete d[r.key];
  }
  write('wsl:_sync:dirty', d);
  setMeta({ pulled: latest });
}
const changed = rows => rows.filter(r => syncable(r.key) && !same(r.key, r.deleted ? null : r.value));

// ── 처음 로그인한 컴퓨터 ──
const PREFS = ['ws:_core:version', 'ws:_core:info', 'ws:_core:theme', 'ws:_core:accent', 'ws:_core:font', 'ws:memo:folders'];
const hasWork = () => mine().some(k => !PREFS.includes(k) && !['[]', '{}', 'null', '""'].includes(ls.getItem(k)));
const backup = async tag => (await import('./backup.js')).saveBackup(tag);
// 이 컴퓨터의 내 자료를 지움. 사진은 서버에 없으므로 같은 사람일 때는 남김
function clearLocal(keepPhotos) {
  Object.keys(ls).filter(k => k.startsWith('ws:') && !(keepPhotos && k.startsWith('ws:_photo:'))).forEach(k => ls.removeItem(k));
  ls.removeItem('wsl:_sync:dirty');
}
async function firstTime(u) {
  const remote = await pull(null), again = meta().last === u.id;
  if (!remote.length) {
    // 서버가 비어 있음: 이 컴퓨터의 자료를 내 계정에 올릴지
    if (hasWork() && !await sure('이 컴퓨터의 자료를 내 계정에 올릴까요?', '지금 이 컴퓨터에 있는 글과 책 기록을 내 계정에 올려요. 다른 사람의 자료라면 취소를 눌러 주세요. 그러면 올리지 않고, 파일로 저장해 둔 뒤 이 컴퓨터에서 지워요.', '올리기')) {
      await backup('로그인전');
      clearLocal(false);
      setMeta({ user: u.id, last: u.id, pulled: null });
      return true;
    }
    touchAll(mine());
    setMeta({ user: u.id, last: u.id, pulled: null });
    await push();
    return false;
  }
  // 서버에 자료가 있음: 서버 것으로 바꿈. 이 컴퓨터에 쓴 것이 있으면 파일로 먼저 저장
  if (hasWork()) await backup('로그인전');
  clearLocal(again);
  setMeta({ user: u.id, last: u.id, pulled: null });
  apply(remote.filter(r => !r.deleted));
  return true;
}

// ── 켤 때 한 번 (shell.js). 화면을 그리기 전이라 받은 것을 바로 써도 됨 ──
export async function startSync() {
  const s = state();
  if (!s.ready) {
    if (s.user && !s.allowed) toast('이 계정은 아직 허락되지 않았어요. 관리자에게 이메일을 알려 주세요');
    return;
  }
  try {
    if (meta().user !== s.user.id) { await firstTime(s.user); watch(); tell(); return; }
    await push();
    // 켤 때 받은 것은 화면을 그리기 전이라 바로 씀. 느리면 기다리지 않고 나중에 물어봄
    const got = await Promise.race([pull(meta().pulled), new Promise(r => setTimeout(r, 4000, null))]);
    if (got) apply(got);
    status = { at: Date.now(), error: '' };
  } catch (e) { status = { ...status, error: '서버와 맞추지 못했어요. 이 컴퓨터에 저장하며 계속 써요' }; console.warn(e); }
  watch();
  tell();
}

// 쓰는 중: 몇 분마다, 그리고 창으로 돌아올 때 다른 컴퓨터에서 바꾼 것이 있는지 봄
let asked = false;
async function look() {
  if (!syncState().on || asked || document.hidden) return;
  try {
    await push();
    const got = await pull(meta().pulled);
    if (!got.length) return;
    if (!changed(got).length) { apply(got); return; }       // 내가 올린 것뿐
    asked = true;
    toast('다른 컴퓨터에서 바꾼 내용이 있어요', '불러오기', async () => { await push(); apply(await pull(meta().pulled)); location.reload(); });
    setTimeout(() => { asked = false; }, 60000);
  } catch (e) { console.warn(e); }
}
let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  setInterval(look, config.server.every * 60000);
  addEventListener('focus', () => setTimeout(look, 500));
  addEventListener('pagehide', () => { if (Object.keys(dirty()).length) push(); });
}

// 로그인 상태가 바뀌면 (설정에서 로그인하고 돌아온 경우는 새로 켜지므로 여기 안 옴)
onAuth(s => { if (!s.user) status = { at: 0, error: '' }; tell(); });

// ── 로그아웃, 탈퇴 ──
export async function logOut() {
  await push();
  if (Object.keys(dirty()).length) await backup('로그아웃전');      // 못 올린 것이 있으면 파일로라도 남김
  clearLocal(true);
  setMeta({ user: null, pulled: null });
  await signOut();
  location.reload();
}
export async function deleteMe() {
  await call('delete-me', {});
  clearLocal(false);
  write('wsl:_sync', {});
  await signOut();
  location.reload();
}
