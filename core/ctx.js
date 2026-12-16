import { config } from './config.js';
import { createStore } from './store.js';
import { h, ask, sure, toast } from './dom.js';
import { fonts, stack } from './fonts.js';
import { openPanel } from './memo-panel.js';
import { memos } from './memo-data.js';
import { onTheme } from './theme.js';
import { photoInput } from './photo.js';
import { state as serverState, call as callServer } from './server.js';
import { startIdea, openIdeas } from './idea.js';
import { ideas } from './idea-data.js';

// 셸이 공간에 빌려주는 것. 공간은 이것만 사용
export function createCtx(def, path) {
  const { id } = def;
  const routeFns = [];
  const offs = [];
  const ctx = {
    id,
    title: def.title,
    names: config.names,   // 앱 전체에서 같이 쓰는 이름
    path,
    store: createStore(id),                          // 내 자료 (백업·서버에 들어감)
    local: createStore(id, { local: true }),         // 이 컴퓨터에만 (화면 상태, 열쇠 같은 것)
    photos: createStore('_photo:' + id),             // 내 사진 (data URL). 서버가 생기면 사진 보관함으로
    // quiet = 주소만 바꾸고 화면은 그대로
    go: (p = '', { quiet = false } = {}) => {
      const to = `#/s/${id}${p ? '/' + p : ''}`;
      if (!quiet) { location.hash = to; return; }
      history.replaceState(null, '', to); ctx.path = p; dispatchEvent(new Event('ws-path'));
    },
    back: () => { location.hash = '#/home'; },
    full: on => document.querySelector('.shell')?.classList.toggle('full', on),      // 왼쪽 메뉴와 포스트잇을 숨기고 공간만 넓게. 공간을 나가면 저절로 풀림
    onTheme: fn => { offs.push(onTheme(fn)); },      // 밝게·어둡게나 포인트 색이 바뀔 때
    onRoute: fn => { routeFns.push(fn); },
    loadCss: url => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = url;
      document.head.append(l);
      offs.push(() => l.remove());
    },
    h,         // 화면 만들기 도우미. ctx.h('button.이름', { text, icon, onclick }, 자식...)
    pickPhoto: (onPick, opt) => photoInput(onPick, opt).click(),      // 내 사진 고르기. onPick(줄인 사진의 data URL), opt = { max, ratio }
    // 서버 함수 (supabase/functions). ready() = 로그인하고 허락된 계정일 때만 true. call은 실패하면 status가 붙은 오류
    server: { ready: () => serverState().ready, call: (name, body) => callServer(name, body) },
    toast,     // ctx.toast('알림', '되돌리기', 함수)
    // 브레인스토밍 (공용 도구). start() = 제목을 묻고 새로 만들어 엶 (시작한 곳 이름표가 이 공간으로 붙음), list() = 목록 화면
    // add(트리) = 다른 곳에서 만든 트리를 이 공간에서 시작한 것으로 넣음 (매장 앱 백업 가져오기)
    idea: { start: () => startIdea(id), list: () => openIdeas(id), add: t => ideas.put({ ...t, from: id }) },      // list = 이 공간에서 시작한 것만 모아 보기
    fonts: fonts.map(f => ({ id: f.id, name: f.name, css: stack(f) })),     // 고를 수 있는 글꼴
    fontsCss: new URL('./fonts.css', import.meta.url).href,                // 인쇄할 때 같은 글꼴을 쓰려고
    ask,       // await ctx.ask('제목', { value, hint, ok }) → 글자 또는 null
    sure,      // await ctx.sure('제목', '설명', '확인 글씨') → true / false
    // 이 주제가 붙은 메모. list({ all: true })는 앱의 모든 메모
    memos: {
      list: async ({ all = false } = {}) => (await memos.list()).filter(m => all || m.topic === id).map(({ id, title, text, at }) => ({ id, title, text, at })),
      add: async ({ title = '', text = '' }) => { await memos.add({ title, text, topic: id }); },
      open: mid => openPanel({ id: mid, topic: id }),
      onChange: fn => { offs.push(memos.onChange(() => fn())); },
    },
    // 다른 공간이 빌려주는 것. registry에 share가 있는 공간만. 없으면 null. 예: await ctx.borrow('world')
    async borrow(kind) {
      const { spaces } = await import('./registry.js');
      const other = spaces.find(s => s.kind === kind && s.share);
      if (!other) return null;
      const its = createCtx(other, '');      // 저장은 빌려준 공간의 자리에 그대로
      offs.push(its._dispose);
      return (await other.share()).share(its);
    },
    // 빌려줄 공간이 있는지만 (그 공간의 코드는 불러오지 않아서 빠름)
    async canBorrow(kind) {
      const { spaces } = await import('./registry.js');
      return spaces.some(s => s.kind === kind && s.share);
    },
    // 아래 둘은 셸 전용
    _route(p) { ctx.path = p; routeFns.forEach(f => f(p)); },
    _dispose() { ctx.full(false); offs.forEach(f => f()); offs.length = 0; routeFns.length = 0; },
  };
  return ctx;
}
