// 앱으로 설치하기. 웹사이트와 앱은 같은 파일, 같은 저장소를 씀. 앱 이름과 그림은 manifest.webmanifest, 인터넷 없이 여는 일은 sw.js
const alone = matchMedia('(display-mode: standalone)'), ears = new Set();
let offer = null, done = false;
const tell = () => ears.forEach(f => f());

// 'app' 앱 창으로 쓰는 중 / 'ready' 바로 설치할 수 있음 / 'done' 방금 설치함 / 'file' 컴퓨터 파일로 열어서 안 됨 / 'menu' 브라우저 메뉴에서 설치
export const installState = () => alone.matches ? 'app' : done ? 'done' : offer ? 'ready' : location.protocol.startsWith('http') ? 'menu' : 'file';
export const onInstall = fn => { ears.add(fn); return () => ears.delete(fn); };
export async function install() {
  const o = offer;
  if (!o) return;
  offer = null;                 // 물어보는 창은 한 번만 쓸 수 있음
  await o.prompt();
  tell();
}

export function startInstall() {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; tell(); });
  addEventListener('appinstalled', () => { offer = null; done = true; tell(); });
  alone.addEventListener('change', tell);
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).then(async () => {
    const r = await navigator.serviceWorker.ready;
    setTimeout(() => r.active?.postMessage('keep'), 8000);      // 켜는 데 방해되지 않게 조금 뒤에 새 파일을 챙김
  }).catch(e => console.warn('인터넷 없이 여는 기능을 켜지 못함', e));
}
