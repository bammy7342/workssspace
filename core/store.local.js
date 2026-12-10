// localStorage 저장소. 키 = ws:<ns>:<key>, 값 = JSON
// 함수는 전부 async: 나중에 store.supabase.js로 바꿔도 공간 코드가 그대로 동작하도록
export function createStore(ns) {
  const pre = `ws:${ns}:`;
  return {
    async get(key, def = null) {
      const raw = localStorage.getItem(pre + key);
      if (raw === null) return def;
      try { return JSON.parse(raw); } catch { return def; }
    },
    async set(key, val) { localStorage.setItem(pre + key, JSON.stringify(val)); },
    async del(key) { localStorage.removeItem(pre + key); },
    async keys() {
      return Object.keys(localStorage).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length));
    },
    // 다른 탭에서 이 저장소를 바꿨을 때 알림
    watch(fn) { addEventListener('storage', e => { if (!e.key || e.key.startsWith(pre)) fn(); }); },
  };
}

// ── 백업: 이 앱이 저장한 것 전부 (ws: 로 시작하는 것만. 같은 주소의 다른 앱 것은 건드리지 않음) ──
const mine = () => Object.keys(localStorage).filter(k => k.startsWith('ws:'));
export async function dump() {
  return Object.fromEntries(mine().flatMap(k => { try { return [[k, JSON.parse(localStorage.getItem(k))]]; } catch { return []; } }));      // 깨진 값은 get도 못 읽으므로 뺌
}
// 지금 있는 것을 모두 data로 바꿈. 도중에 실패하면(용량 부족 등) 원래대로 돌려놓고 오류를 냄
export async function replaceAll(data) {
  const before = mine().map(k => [k, localStorage.getItem(k)]);
  const put = rows => { mine().forEach(k => localStorage.removeItem(k)); rows.forEach(([k, v]) => localStorage.setItem(k, v)); };
  try { put(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)])); } catch (e) { put(before); throw e; }
}
