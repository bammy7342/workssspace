// 켤 때 서버 연결·동기화가 끝났는지. 화면 틀은 먼저 그리고, 자료를 읽는 곳만 이것을 기다림
// (동기화가 받아 온 자료를 이 컴퓨터에 쓴 뒤에 읽어야 옛 자료가 보이지 않음)
let done;
export let isReady = false;
export const ready = new Promise(r => { done = r; });
export const setReady = () => { isReady = true; done(); };
