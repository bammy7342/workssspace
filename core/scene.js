// 배경 풍경. 목록은 core/config.js의 backgrounds, 사진은 scenes
import { config } from './config.js';
import { createStore } from './store.js';

const store = createStore('_core');
const find = id => scenes.find(s => s.id === id) ?? scenes.find(s => s.id === config.scene) ?? scenes[0];

export const scenes = config.backgrounds;
export const sceneUrl = s => `url("${new URL(config.scenes[s.id], document.baseURI)}")`;
export const currentScene = async () => find(await store.get('scene', config.scene));
// 홈 배경, 양옆 흐린 풍경, 프로필 작업공간이 --scene 하나를 같이 씀
export const applyScene = s => document.documentElement.style.setProperty('--scene', sceneUrl(s));
export async function setScene(id) {
  applyScene(find(id));
  await store.set('scene', id);
}
