// 아직 안 만든 작업공간이 같이 쓰는 화면. 공간을 만들 때는 _template을 복사해 그 공간만의 화면을 만듦
export function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  root.append(ctx.h('main.soon', {}, ctx.h('h1', { text: ctx.title }), ctx.h('p', { text: '아직 준비 중이에요. 작품을 다 만든 다음에 차례로 채울게요.' })));
}

export function unmount() {}
