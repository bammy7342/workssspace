// 저장 형식 맞추기. 앱을 켤 때 가장 먼저 한 번 돎 (백업을 불러온 뒤에도 새로 켜지므로 같이 맞춰짐)
// ws:_core:version = 지금 자료의 형식 번호. 형식을 바꿀 때는 VERSION을 올리고 아래에 단계를 하나 더함
// 이 컴퓨터의 localStorage를 직접 고침. 서버가 생겨도 서버에 올리기 전에 여기서 먼저 맞춤
import { config } from './config.js';
import { oldIds } from './registry.js';
import { SYNC, LOCAL } from './store.js';

export const VERSION = 3;

const ls = localStorage;
const read = (k, def = null) => { const raw = ls.getItem(k); if (raw === null) return def; try { return JSON.parse(raw); } catch { return def; } };
const write = (k, v) => ls.setItem(k, JSON.stringify(v));
const keys = pre => Object.keys(ls).filter(k => k.startsWith(pre));
// 옮기기: 옛 자리를 먼저 비우고 새 자리에 씀 (사진처럼 큰 것도 저장 공간이 모자라지 않게). 새 자리에 이미 있으면 그대로 둠
function move(from, to) {
  const raw = ls.getItem(from);
  if (raw === null) return;
  ls.removeItem(from);
  if (ls.getItem(to) === null) ls.setItem(to, raw);
}

// 1 → 2: 공간 이름표 바꾸기, 이 컴퓨터에만 둘 것과 사진 나누기, 옛 자료 정리
function toV2() {
  // 개편 전 메모장(space1)과 메모 안의 포스트잇을 지금 메모·포스트잇 목록으로 (예전에 memo-data.js가 하던 일)
  if (!read('ws:memo:split', false)) {
    const folders = read('ws:space1:folders', []);
    const name = id => folders.find(f => f.id === id)?.name || null;
    let all = read('ws:memo:items', null);
    if (!all) {
      write('ws:memo:folders', folders.map(f => f.name));
      all = read('ws:space1:notes', []).map(n => ({ id: n.id, text: n.text, topic: null, folder: name(n.folder), at: n.at }));
    }
    const split = ({ stick, ...m }) => {
      if (m.title != null) return m;
      const [title, ...rest] = String(m.text ?? '').trim().split('\n');
      return { ...m, title: title.trim(), text: rest.join('\n').trim() };
    };
    if (!read('ws:memo:stickiesCleared', false)) all = all.filter(m => !m.stick);     // 2026-12-10까지 붙여 둔 포스트잇은 지우기로 했음
    const stuck = all.filter(m => m.stick).map(m => { const { id, title, text, at } = split(m); return { id, title, text, at, stick: m.stick }; });
    const have = read('ws:sticky:items', []);
    write('ws:sticky:items', [...have, ...stuck.filter(s => !have.some(x => x.id === s.id))]);
    write('ws:memo:items', all.filter(m => !m.stick).map(split));
  }

  // 홈 정보 칸: 개편 전 대시보드에 올려 둔 다짐과 사진을 이어받음 (예전에 info.js가 하던 일)
  if (!read('ws:_core:info')) {
    const old = read('ws:_core:board3', []);
    const idOf = type => (Array.isArray(old) ? old : []).find(c => c?.type === type)?.id ?? type;
    const kept = ['motto', 'photo'].filter(t => idOf(t) !== t && read('ws:_core:card:' + idOf(t)));
    write('ws:_core:info', [...config.info, ...kept].map(type => ({ id: idOf(type), type })));
  }

  // 공간 이름표: ideacard-1 → library 처럼. 메모의 주제와 포스트잇이 붙은 곳도 같이
  // 세계관(ideacard-2)에 붙였던 메모는 세계관이 서재에 합쳐졌으므로 서재로 (예전에 topics.js가 하던 일)
  for (const [from, to] of Object.entries(oldIds)) for (const k of keys(`${SYNC}${from}:`)) move(k, `${SYNC}${to}:` + k.slice(SYNC.length + from.length + 1));
  const topic = id => id === 'ideacard-2' ? 'library' : oldIds[id] ?? id;
  write('ws:memo:items', read('ws:memo:items', []).map(m => ({ ...m, topic: m.topic && topic(m.topic) })));
  write('ws:sticky:items', read('ws:sticky:items', []).map(s => s.stick ? { ...s, stick: { ...s.stick, place: topic(s.stick.place) } } : s));

  // 이 컴퓨터에만 둘 것: 날씨·뉴스·환율 임시 저장, 화면 상태, 카카오 키, 마지막 백업 때
  for (const k of keys('ws:_net:')) move(k, LOCAL + k.slice(SYNC.length));
  for (const k of keys('ws:library:ui:')) move(k, LOCAL + k.slice(SYNC.length));
  move('ws:library:bookKey', 'wsl:library:bookKey');
  move('ws:_core:backupAt', 'wsl:_core:backupAt');

  // 사진은 따로: ws:library:photo:<id> → ws:_photo:library:<id>
  for (const k of keys('ws:library:photo:')) move(k, 'ws:_photo:library:' + k.slice('ws:library:photo:'.length));

  // 읽은 책에 고친 때(edited). 두 컴퓨터에서 고쳐도 나중에 어느 쪽이 새것인지 알 수 있게
  const books = read('ws:library:books');
  if (Array.isArray(books)) write('ws:library:books', books.map(b => ({ ...b, edited: b.edited ?? b.made ?? Date.now() })));

  // 이제 안 쓰는 옛 자료: 지우기 전에 이 컴퓨터에만 한 벌 남겨 둠 (wsl:_core:oldData. 백업·서버에는 안 들어감)
  const info = read('ws:_core:info', []);
  const gone = [
    ...['board', 'board2', 'board3', 'boardPages', 'wheel', 'toolsPos', 'topicsOld', 'scene', 'joined'].map(k => 'ws:_core:' + k),
    ...['split', 'stickiesCleared', 'stickiesOld'].map(k => 'ws:memo:' + k),
    ...keys('ws:space1:'),
    ...keys('ws:_core:card:').filter(k => !info.some(c => 'ws:_core:card:' + c.id === k)),     // 정보 칸에 없는 카드
  ].filter(k => ls.getItem(k) !== null);
  if (gone.length) {
    const kept = read('wsl:_core:oldData', {});
    for (const k of gone) kept[k] = read(k);
    try { write('wsl:_core:oldData', kept); } catch { console.warn('옛 자료 사본은 저장 공간이 모자라서 못 남겼어요'); }
    gone.forEach(k => ls.removeItem(k));
  }
}

// 2 → 3: 서재의 글 쓴 날을 { 날짜: 글자 수 } → { 날짜: { 글 id: 글자 수 } }로 (홈 달력에서 그날 쓴 글을 보려고). 예전 것은 어느 글인지 몰라서 ''
function toV3() {
  const days = read(SYNC + 'library:days', null);
  if (days) write(SYNC + 'library:days', Object.fromEntries(Object.entries(days).map(([d, n]) => [d, typeof n === 'number' ? { '': n } : n])));
}

const steps = { 2: toV2, 3: toV3 };

// 바꾼 것이 있으면 true (shell.js가 서버에도 다시 올리도록 표시)
export function migrate() {
  let v = read('ws:_core:version', 1);
  if (v >= VERSION) return false;
  try {
    while (v < VERSION) { steps[++v](); write('ws:_core:version', v); }
  } catch (e) {
    console.error('저장 형식을 맞추다가 멈췄어요. 다음에 켤 때 이어서 해요', e);
  }
  return true;
}
