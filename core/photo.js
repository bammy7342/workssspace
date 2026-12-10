// 내 사진 고르기. 저장 공간이 약 5MB라서 꼭 줄여서 글자(data URL)로 바꿈
import { h, toast } from './dom.js';

// ratio(너비/높이)를 주면 가운데를 그 비율로 자름
async function shrink(file, max, ratio) {
  const img = await createImageBitmap(file);
  const w = ratio ? Math.min(img.width, img.height * ratio) : img.width, t = ratio ? Math.min(img.height, img.width / ratio) : img.height;
  const k = Math.min(1, max / Math.max(w, t));
  const c = h('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(t * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, (img.width - w) / 2, (img.height - t) / 2, w, t, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .8);
}

// 파일 고르는 칸. click()으로 열고, 고르면 onPick(data URL)
export function photoInput(onPick, { max = 1000, ratio } = {}) {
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
