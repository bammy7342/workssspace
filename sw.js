// 인터넷이 없어도 앱이 열리게 파일을 기억해 둠. 인터넷이 되면 항상 새 파일을 먼저 씀
// 앱 파일만 다룸. 내가 쓴 글(localStorage)과 날씨·환율·뉴스는 건드리지 않음
const BOX = 'worksspace-files', ROOT = new URL('./', self.location), WAIT = 5000;
const START = ['./', 'manifest.webmanifest', 'assets/logo.png', 'assets/app-192.png', 'assets/fonts/SUIT-Variable.woff2'];
// 파일 안에 적힌 다른 파일 이름. 목록을 따로 적지 않아도 새 파일이 저절로 들어감
const NAMES = /["'`]((?:\.{1,2}\/|core\/|spaces\/)[\w./-]+\.(?:js|css))["'`]/g;

const fresh = req => fetch(req, { cache: 'no-cache' });

// 첫 화면부터 이어진 파일을 모두 받아서, 다 받았을 때만 한꺼번에 바꿈
async function keepAll() {
  const seen = new Map(), todo = START.map(p => new URL(p, ROOT).href);
  while (todo.length) {
    const batch = [...new Set(todo.splice(0))].filter(u => !seen.has(u));
    await Promise.all(batch.map(async url => {
      seen.set(url, null);
      const r = await fresh(url);
      if (!r.ok) { seen.delete(url); if (url === ROOT.href) throw new Error('첫 화면을 못 받음'); return; }
      seen.set(url, r.clone());
      if (url !== ROOT.href && !url.endsWith('.js')) return;
      for (const [, name] of (await r.text()).matchAll(NAMES)) todo.push(new URL(name, name.startsWith('.') ? url : ROOT).href);
    }));
  }
  const box = await caches.open(BOX);
  await Promise.all([...seen].map(([url, r]) => r && box.put(url, r)));
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(keepAll()); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'keep') e.waitUntil(keepAll().catch(() => {})); });

async function answer(req) {
  const box = await caches.open(BOX), key = req.mode === 'navigate' ? ROOT.href : req.url.split('#')[0];
  const old = await box.match(key, { ignoreSearch: true });
  const got = fresh(req).then(r => { if (r.status === 200) box.put(key, r.clone()).catch(() => {}); return r; });
  if (!old) return got;
  // 글꼴은 바뀌지 않으므로 기억해 둔 것을 바로 씀
  if (key.endsWith('.woff2')) { got.catch(() => {}); return old; }
  const slow = new Promise(done => setTimeout(done, WAIT, old));
  return Promise.race([got.then(r => r.ok ? r : old, () => old), slow]);
}
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(ROOT.href)) return;
  e.respondWith(answer(request));
});
