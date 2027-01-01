/** 길가에 놓인 것들. 무엇이 어디에 놓이는지만 정하고, 얻는 것은 lantern.ts 가 정한다 */
import { FLOOR, HALF, MAP_W, center, gap, type pad, type point } from './lantern-world.ts';

/** mush 밟으면 따는 버섯, bloom 은은히 빛나는 꽃, pot·barrel·crate 치면 깨지는 것, junk 뒤지는 쓰레기 더미, safe 금고, keg 치면 곧 터지는 화약통 */
export type find_kind = 'mush' | 'bloom' | 'pot' | 'barrel' | 'crate' | 'junk' | 'safe' | 'keg';
export interface find extends point { kind: find_kind; progress: number; found: boolean; noisy: number }
export const FIND_NAMES: Record<find_kind, string> = { mush: '버섯', bloom: '빛꽃', pot: '항아리', barrel: '나무통', crate: '나무 상자', junk: '쓰레기 더미', safe: '금고', keg: '화약통' };
/** E 를 누르고 있어야 하는 시간(초). 없는 것은 밟거나 쳐서 얻는다 */
export const OPEN_S: Partial<Record<find_kind, number>> = { bloom: 0.8, junk: 1.5, safe: 9 };
export const SMASH: find_kind[] = ['pot', 'barrel', 'crate', 'keg'];
export const BLOOM_LIGHT = 2.2;

export type find_wish = Record<find_kind, number>;
/** spike 밟으면 다치는 가시, snare 여럿일 때만 나오고 동료가 풀어 줘야 하는 덫 */
export interface trap extends point { kind: 'spike' | 'snare'; found: boolean; rest: number }
const SPIKES = 4, SNARES = 2;

/** 깨지는 것은 두세 개씩 모아 둔다. 하나씩 흩어 놓으면 누가 살던 자리처럼 보이지 않는다 */
const CLUSTER = 3;

/** 층의 왼쪽이나 오른쪽 절반에 놓는다. 절반마다 테마가 달라 놓이는 것도 다르다 */
export function place_finds(rng: () => number, tiles: number[], side: number, pads: pad[], wish: find_wish) {
    const open = (i: number) => tiles[i] === FLOOR;
    const walls = (i: number) => [i - 1, i + 1, i - MAP_W, i + MAP_W].filter((n) => !open(n)).length;
    const free = tiles.map((_, i) => i).filter((i) => open(i) && (i % MAP_W < HALF ? 0 : 1) === side && pads.every((p) => gap(p, center(i)) > p.r + 0.6));
    const inside = new Set(free), finds: find[] = [], traps: trap[] = [], taken = new Set<number>();
    const put = (kind: find_kind, i: number) => { taken.add(i); finds.push(make_find(kind, center(i))); };
    const pick = (ok: (i: number) => boolean) => { const list = free.filter((i) => !taken.has(i) && ok(i)); return list.length ? list[Math.floor(rng() * list.length)] : -1; };
    // 금고는 길 한가운데보다 구석이 어울리고, 여는 동안 등 뒤를 맡길 사람이 필요해진다
    for (let n = Math.floor(wish.safe) + (rng() < wish.safe % 1 ? 1 : 0); n > 0; n--) { const i = pick((k) => walls(k) >= 2); if (i >= 0) put('safe', i); }
    for (const kind of ['junk', 'bloom', 'mush', 'keg'] as const) for (let n = wish[kind]; n > 0; n--) { const i = pick((k) => walls(k) >= 1); if (i >= 0) put(kind, i); }
    for (const kind of ['pot', 'barrel', 'crate'] as const) for (let n = wish[kind]; n > 0;) {
        const first = pick((k) => walls(k) >= 1);
        if (first < 0) break;
        for (const i of [first, first + 1, first - 1, first + MAP_W, first - MAP_W].filter((k) => inside.has(k) && !taken.has(k)).slice(0, Math.min(n, CLUSTER))) { put(kind, i); n--; }
    }
    for (const [kind, n] of [['spike', SPIKES], ['snare', SNARES]] as const) for (let k = 0; k < n; k++) { const i = pick(() => true); if (i >= 0) { taken.add(i); traps.push({ kind, ...center(i), found: false, rest: 0 }); } }
    return { finds, traps };
}
export const make_find = (kind: find_kind, at: point): find => ({ kind, x: at.x, y: at.y, progress: 0, found: false, noisy: 0 });
