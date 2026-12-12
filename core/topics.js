// 왼쪽 메뉴에 나오는 작업공간
import { spaces } from './registry.js';

export const listTopics = async () => spaces.filter(s => !s.hidden);
export const findTopic = async id => (await listTopics()).find(t => t.id === id);
