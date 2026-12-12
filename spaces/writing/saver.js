// 자동 저장, 오늘 쓴 글자, 지난 버전 남기기. 모든 글 종류가 같이 씀
import { config } from './config.js';
import { count } from './text.js';

// now() = 지금 글 { title, type, parts }, onState(글씨) = '저장됨' 같은 알림, onToday(글자 수)
export async function createSaver(data, piece, now, { onState, onToday }) {
  const { id } = piece;
  const fresh = piece.at === piece.made && piece.type !== 'world' && !piece.title;     // 방금 만들고 아직 한 번도 저장하지 않은 글
  if (!fresh) await data.keep(id, now());    // 이번에 고치기 전 모습
  let kept = Date.now(), before = count(now().parts), timer = 0, touched = false, gone = false, saving = Promise.resolve();

  function flush() {
    if (!timer || gone) return saving;
    clearTimeout(timer); timer = 0;
    const snap = structuredClone(now());
    const n = count(snap.parts), diff = n - before;
    before = n;
    const keepNow = Date.now() - kept > config.versionEvery * 60000;
    if (keepNow) kept = Date.now();
    return saving = saving.then(async () => {
      await data.save(id, snap);
      if (diff) onToday(await data.addToday(id, diff));
      if (keepNow) await data.keep(id, snap);
      onState(timer ? '' : '저장됨');
    }).catch(() => onState('저장하지 못했어요'));
  }
  addEventListener('pagehide', flush);
  return {
    flush,
    touch() { touched = true; onState(''); clearTimeout(timer); timer = setTimeout(flush, 500); },
    mark() { touched = true; },              // 글 말고 다른 것(세계)을 고쳤을 때
    rebase() { before = count(now().parts); },      // 지우거나 되돌린 것은 오늘 쓴 글자에 넣지 않음
    keep: async () => { await flush(); await data.keep(id, now()); },
    // 글 내용을 통째로 바꾸고 이 저장은 끝냄. 부른 쪽이 화면을 새로 엶
    async swap({ title, type, parts }) {
      await flush();
      await data.keep(id, now());
      gone = true;
      await data.save(id, { title, parts });
      await data.patch(id, { type });
    },
    stop() { gone = true; },                 // 글을 지웠을 때
    // 나갈 때. 아무것도 안 쓴 새 글은 남기지 않음
    async close(empty) {
      removeEventListener('pagehide', flush);
      const { title, parts } = now();
      const blank = empty && piece.type !== 'world' && !title.trim() && !count(parts) && parts.length === 1 && !(await data.olds(id)).length;
      if (!gone && (blank || (fresh && !touched))) { gone = true; await saving; await data.remove(id); return; }
      await flush();
    },
  };
}
