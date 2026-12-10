// 공간 진입점. 셸이 mount(root, ctx)로 시작하고 나갈 때 unmount() 호출
// 바깥 기능은 ctx만 사용 (ctx.store / ctx.go / ctx.back / ctx.onRoute / ctx.loadCss / ctx.memos / ctx.ask / ctx.sure)
// 지금은 빈 화면. 이 공간에서 만들 것을 정하면 여기에 채움

export function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
}

export function unmount() {}
