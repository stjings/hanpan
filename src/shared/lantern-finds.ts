/** 길가에 놓인 것들. 무엇이 어디에 놓이는지만 정하고, 얻는 것은 lantern.ts 가 정한다 */
import { FLOOR, MAP_W, center, gap, type point } from './lantern-world.ts';

/** mush 밟으면 따는 버섯, bloom 은은히 빛나는 꽃, pot·barrel·crate 치면 깨지는 것, junk 뒤지는 쓰레기 더미, safe 금고 */
export type find_kind = 'mush' | 'bloom' | 'pot' | 'barrel' | 'crate' | 'junk' | 'safe';
export interface find extends point { kind: find_kind; progress: number; found: boolean; noisy: number }
export const FIND_NAMES: Record<find_kind, string> = { mush: '버섯', bloom: '빛꽃', pot: '항아리', barrel: '나무통', crate: '나무 상자', junk: '쓰레기 더미', safe: '금고' };
/** E 를 누르고 있어야 하는 시간(초). 없는 것은 밟거나 쳐서 얻는다 */
export const OPEN_S: Partial<Record<find_kind, number>> = { bloom: 0.8, junk: 1.5, safe: 9 };
export const SMASH: find_kind[] = ['pot', 'barrel', 'crate'];
export const BLOOM_LIGHT = 2.2;

export type find_wish = Record<Exclude<find_kind, 'safe'>, number> & { safe: number };

/** 깨지는 것은 두세 개씩 모아 둔다. 하나씩 흩어 놓으면 누가 살던 자리처럼 보이지 않는다 */
const CLUSTER = 3;
const CAMP_PAD = 3.5;

export function place_finds(rng: () => number, tiles: number[], camp: point, hearth: point, chests: point[], arena: number, wish: find_wish): find[] {
    const open = (i: number) => tiles[i] === FLOOR;
    const walls = (i: number) => [i - 1, i + 1, i - MAP_W, i + MAP_W].filter((n) => !open(n)).length;
    const free = tiles.map((_, i) => i).filter((i) => open(i) && gap(center(i), camp) > CAMP_PAD && gap(center(i), hearth) > arena && chests.every((c) => gap(c, center(i)) > 2));
    const out: find[] = [], taken = new Set<number>();
    const put = (kind: find_kind, i: number) => { taken.add(i); out.push({ kind, ...center(i), progress: 0, found: false, noisy: 0 }); };
    const pick = (ok: (i: number) => boolean) => { const list = free.filter((i) => !taken.has(i) && ok(i)); return list.length ? list[Math.floor(rng() * list.length)] : -1; };
    // 금고는 길 한가운데보다 구석이 어울리고, 여는 동안 등 뒤를 맡길 사람이 필요해진다
    for (let n = Math.floor(wish.safe) + (rng() < wish.safe % 1 ? 1 : 0); n > 0; n--) { const i = pick((k) => walls(k) >= 2 && gap(center(k), camp) > 9); if (i >= 0) put('safe', i); }
    for (const kind of ['junk', 'bloom', 'mush'] as const) for (let n = wish[kind]; n > 0; n--) { const i = pick((k) => walls(k) >= 1); if (i >= 0) put(kind, i); }
    for (const kind of ['pot', 'barrel', 'crate'] as const) for (let n = wish[kind]; n > 0;) {
        const first = pick((k) => walls(k) >= 1);
        if (first < 0) break;
        for (const i of [first, first + 1, first - 1, first + MAP_W, first - MAP_W].filter((k) => free.includes(k) && !taken.has(k)).slice(0, Math.min(n, CLUSTER))) { put(kind, i); n--; }
    }
    return out;
}
