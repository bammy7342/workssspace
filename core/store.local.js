// localStorage 저장소. 값 = JSON. 함수는 전부 async: 나중에 서버 저장소로 바꿔도 공간 코드가 그대로 동작하도록
// 저장 자리는 세 가지 (자세한 것은 STRUCTURE.md 5장)
//   ws:<ns>:<key>          내 자료. 백업에 들어가고, 서버가 생기면 서버에도 올라감
//   ws:_photo:<ns>:<key>   내 사진. 위와 같지만 사진만 따로 (서버의 사진 보관함으로 옮기기 쉽게)
//   wsl:<ns>:<key>         이 컴퓨터에만. 화면 상태, 날씨·뉴스 임시 저장, 열쇠. 백업·서버에 안 들어감
export const SYNC = 'ws:', LOCAL = 'wsl:';
export function createStore(ns, { local = false } = {}) {
  const pre = `${local ? LOCAL : SYNC}${ns}:`;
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
const mine = () => Object.keys(localStorage).filter(k => k.startsWith(SYNC));
export async function dump() {
  return Object.fromEntries(mine().flatMap(k => { try { return [[k, JSON.parse(localStorage.getItem(k))]]; } catch { return []; } }));      // 깨진 값은 get도 못 읽으므로 뺌
}
// 지금 있는 것을 모두 data로 바꿈. 도중에 실패하면(용량 부족 등) 원래대로 돌려놓고 오류를 냄
export async function replaceAll(data) {
  const before = mine().map(k => [k, localStorage.getItem(k)]);
  const put = rows => { mine().forEach(k => localStorage.removeItem(k)); rows.forEach(([k, v]) => localStorage.setItem(k, v)); };
  try { put(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)])); } catch (e) { put(before); throw e; }
}
