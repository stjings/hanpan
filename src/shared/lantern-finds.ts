/** 길가에 놓인 것들. 무엇이 어디에 놓이는지만 정하고, 얻는 것은 lantern.ts 가 정한다 */
import type { point } from './lantern-world.ts';

/** mush 밟으면 따는 버섯, bloom 은은히 빛나는 꽃, pot·barrel·crate 치면 깨지는 것, junk 뒤지는 쓰레기 더미, safe 금고, keg 치면 곧 터지는 화약통, shaft 여러 층을 떨어지는 구멍, unique 빛기둥과 함께 떨어진 유니크, giant 여럿이 캐면 훨씬 빠른 거대 광맥, switch 벽 속 기폭 장치 */
export type find_kind = 'mush' | 'bloom' | 'pot' | 'barrel' | 'crate' | 'junk' | 'safe' | 'keg' | 'shaft' | 'unique' | 'giant' | 'switch';
export interface find extends point { kind: find_kind; progress: number; found: boolean; noisy: number; /** 유니크 장비와 그 주인. 주인만 주울 수 있어 다투지 않는다. 스위치는 눌렀으면 on */ item?: string; owner?: string; /** 수직굴이 닿는 곳 */ to?: point }
export const FIND_NAMES: Record<find_kind, string> = { mush: '버섯', bloom: '빛꽃', pot: '항아리', barrel: '나무통', crate: '나무 상자', junk: '쓰레기 더미', safe: '금고', keg: '화약통', shaft: '수직굴', unique: '유니크', giant: '거대 광맥', switch: '기폭 스위치' };
/** E 를 누르고 있어야 하는 시간(초). 없는 것은 밟거나 쳐서 얻는다 */
export const OPEN_S: Partial<Record<find_kind, number>> = { bloom: 0.8, junk: 1.5, safe: 9, shaft: 1.2, giant: 16, switch: 0.7 };
export const SMASH: find_kind[] = ['pot', 'barrel', 'crate', 'keg'];
export const BLOOM_LIGHT = 2.2;

/** spike 밟으면 다치는 가시, snare 여럿일 때만 나오고 동료가 풀어 줘야 하는 덫 */
export interface trap extends point { kind: 'spike' | 'snare'; found: boolean; rest: number }
export const make_find = (kind: find_kind, at: point): find => ({ kind, x: at.x, y: at.y, progress: 0, found: false, noisy: 0 });
