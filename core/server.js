// 서버(Supabase)와 이야기하는 곳: 로그인, 허락된 계정인지, 서버 함수 부르기. 자료 주고받기는 sync.js
// config.server가 비어 있거나 인터넷이 안 되면 아무것도 안 하고, 앱은 이 컴퓨터에만 저장하며 그대로 동작
import { config } from './config.js';

const { url, key, lib } = config.server;
export const hasServer = () => !!(url && key);

let sb = null;          // Supabase 도구 (처음 쓸 때 받아 옴)
let user = null;        // 로그인한 사람 { id, email, name } 또는 null
let allowed = false;    // 관리자가 허락한 계정인지
const ears = new Set();
const tell = () => ears.forEach(f => f(state()));

export const state = () => ({ on: hasServer(), user, allowed, ready: !!(user && allowed) });
export const onAuth = fn => { ears.add(fn); return () => ears.delete(fn); };
export const client = () => sb;

async function load() {
  if (sb || !hasServer()) return sb;
  const { createClient } = await import(lib);
  // 로그인 정보는 wsl:_auth에 (이 컴퓨터에만, 백업에 안 들어감). pkce = 돌아온 주소에 ?code=가 붙음 (#/ 주소와 안 섞임)
  // 서버가 늦으면 10초에서 멈춤 (앱이 기다리다 굳지 않게)
  const fetchSoon = (u, o = {}) => fetch(u, { ...o, signal: o.signal ?? AbortSignal.timeout(10000) });
  sb = createClient(url, key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'wsl:_auth' }, global: { fetch: fetchSoon } });
  return sb;
}

const toUser = u => u && { id: u.id, email: u.email ?? '', name: u.user_metadata?.full_name || u.user_metadata?.name || '' };
async function check(session) {
  user = toUser(session?.user ?? null);
  allowed = false;
  if (user) {
    // 인터넷이 안 되면 마지막으로 확인한 답을 씀 (wsl:_allowed = 허락된 계정 id)
    const { data, error } = await sb.rpc('is_allowed');
    if (error) allowed = localStorage.getItem('wsl:_allowed') === user.id;
    else { allowed = data === true; if (allowed) localStorage.setItem('wsl:_allowed', user.id); else localStorage.removeItem('wsl:_allowed'); }
  }
}

// 켤 때 한 번. 로그인해 있으면 { user, allowed }를 알아 둠. 실패해도 앱은 그대로
export async function startServer() {
  // 로그인한 적이 없고 구글에서 돌아온 것도 아니면 도구를 받지 않음 (켜는 속도 그대로)
  if (!hasServer() || (localStorage.getItem('wsl:_auth') === null && !location.search.includes('code='))) return state();
  try {
    await load();
    const { data } = await sb.auth.getSession();
    await check(data.session);
    // 구글에서 돌아온 주소(?code=...)는 지워서 깔끔하게
    if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'TOKEN_REFRESHED' || ev === 'INITIAL_SESSION') return;
      setTimeout(async () => { await check(session); tell(); });      // 이 안에서 바로 서버를 부르면 멈출 수 있어서 한 박자 뒤에
    });
  } catch (e) { console.warn('서버에 연결하지 못했어요. 이 컴퓨터에만 저장해요', e); }
  return state();
}

// 구글로 로그인: 구글 화면으로 갔다가 지금 주소로 돌아옴
export async function signIn() {
  await load();
  const back = location.origin + location.pathname;
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back } });
  if (error) throw error;
}
export async function signOut() {
  if (!sb) return;
  await sb.auth.signOut({ scope: 'local' });
  user = null; allowed = false; tell();
}

// 서버 함수 부르기 (supabase/functions/<name>). 로그인·허락된 계정만. 실패하면 status가 붙은 오류
export async function call(name, body) {
  if (!state().ready) throw Object.assign(new Error('로그인이 필요해요'), { status: 401 });
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) {
    const status = error.context?.status ?? 500;
    throw Object.assign(new Error(error.message), { status });
  }
  return data;
}
