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
