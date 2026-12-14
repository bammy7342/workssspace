// 내 사진 고르기. 저장 공간(이 컴퓨터 약 5MB, 서버 보관함 1GB)이 작아서 꼭 줄여서 글자(data URL)로 바꿈
// 크기와 화질은 config.photos. WebP가 안 되는 브라우저에서는 JPEG
import { config } from './config.js';
import { h, toast } from './dom.js';

const { max: MAX, quality: Q } = config.photos;

// 그림(이미지·파일) → 줄인 data URL. ratio(너비/높이)를 주면 가운데를 그 비율로 자름
async function shrink(src, max, ratio) {
  const img = await createImageBitmap(src);
  const w = ratio ? Math.min(img.width, img.height * ratio) : img.width, t = ratio ? Math.min(img.height, img.width / ratio) : img.height;
  const k = Math.min(1, Math.min(max, MAX) / Math.max(w, t));
  const c = h('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(t * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, (img.width - w) / 2, (img.height - t) / 2, w, t, 0, 0, c.width, c.height);
  const webp = c.toDataURL('image/webp', Q);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', Q);
}

// data URL ↔ Blob (서버 보관함에 올리고 받을 때)
export const toBlob = url => fetch(url).then(r => r.blob());
export const toUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
// 이미 저장된 사진을 지금 기준(config.photos)으로 다시 줄임. 더 작아질 때만 바꿈
export async function reshrink(url) {
  try { const small = await shrink(await toBlob(url), MAX); return small.length < url.length ? small : url; } catch { return url; }
}

// 파일 고르는 칸. click()으로 열고, 고르면 onPick(data URL)
export function photoInput(onPick, { max = MAX, ratio } = {}) {
  const el = h('input', { type: 'file', accept: 'image/*', hidden: '' });
  el.addEventListener('change', async () => {
    const f = el.files[0];
    el.value = '';
    if (!f) return;
    let src;
    try { src = await shrink(f, max, ratio); } catch { toast('이 사진은 열 수 없어요. JPG나 PNG로 골라 주세요'); return; }
    onPick(src);
  });
  return el;
}
