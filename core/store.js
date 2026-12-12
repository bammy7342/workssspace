// 어떤 저장소를 쓸지 고르는 곳. 서버가 생기면 여기서 서버와 같이 쓰는 저장소로 교체
export { createStore, dump, replaceAll, SYNC, LOCAL } from './store.local.js';
