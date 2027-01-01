/** 방 하나의 모양과 내용물. 무엇이 나올지(운명)는 lantern.ts 가 정하고, 여기서는 정해진 종류를 그린다 */
import { CRYSTAL, DIRT, FLOOR, FOSSIL, GLOOM, LAMP, MAP_W, NEST, ODD, ORE, ROOM, ROOT, SEAL, WOOD, type grid, type point } from './lantern-world.ts';
import { make_find, type find, type find_kind, type trap } from './lantern-finds.ts';
import type { rng } from './types.ts';

export type theme = 'cave' | 'ice' | 'fire' | 'poison' | 'moss' | 'water' | 'ruin';
/** 열기 전에 벽 너머로 새어 나오는 낌새. 무엇이 있는지까지는 몰라도 더 팔지 돌아갈지는 고를 수 있다 */
export type sign = 'boss' | 'nest' | 'hoard' | 'calm' | 'fort' | 'none';
export type room_kind = 'camp' | 'cavern' | 'burrow' | 'maze' | 'hall' | 'ruins' | 'nest' | 'hoard' | 'hush' | 'vein' | 'garden' | 'shelter' | 'shaft' | 'gauntlet' | 'vault' | 'lair' | 'great' | 'rock' | 'track' | 'fort' | 'den';
export const KIND_NAMES: Record<room_kind, string> = { camp: '시작 쉼터', cavern: '동굴', burrow: '좁은 굴', maze: '미로', hall: '기둥 홀', ruins: '무너진 집', nest: '몬스터 둥지', hoard: '보물방', hush: '텅 빈 곳', vein: '광맥', garden: '꽃밭', shelter: '작은 쉼터', shaft: '수직굴', gauntlet: '함정 길', vault: '봉인된 방', lair: '보스의 방', great: '큰 화로', rock: '꽉 막힌 땅', track: '수레 굴', fort: '접수할 방', den: '몬스터 소굴' };

/**
 * weight 기본 가중치, down 아래로 팔 때와 side 옆으로 팔 때의 배수, mobs 몬스터 수의 배수, loot 길가 물건의 최대 개수.
 * 아래로 파면 위험한 방이, 옆으로 파면 쉬거나 벌 수 있는 방이 잘 나온다. 그래서 깊이만 좇으면 점점 버거워진다
 */
export const KINDS: Record<room_kind, { weight: number; down: number; side: number; mobs: number; loot: number; sign: sign }> = {
    camp: { weight: 0, down: 1, side: 1, mobs: 0, loot: 0, sign: 'none' },
    cavern: { weight: 14, down: 1, side: 1, mobs: 1, loot: 6, sign: 'none' },
    burrow: { weight: 16, down: 1, side: 1, mobs: 0.8, loot: 4, sign: 'none' },
    maze: { weight: 6, down: 1, side: 1, mobs: 0.9, loot: 6, sign: 'none' },
    hall: { weight: 5, down: 1.2, side: 0.9, mobs: 1.2, loot: 4, sign: 'none' },
    ruins: { weight: 7, down: 0.9, side: 1.1, mobs: 1, loot: 9, sign: 'none' },
    nest: { weight: 7, down: 1.6, side: 0.6, mobs: 2.3, loot: 3, sign: 'nest' },
    hoard: { weight: 4, down: 1.1, side: 1.1, mobs: 0.7, loot: 4, sign: 'hoard' },
    hush: { weight: 4, down: 1, side: 1, mobs: 0, loot: 1, sign: 'none' },
    vein: { weight: 10, down: 0.6, side: 1.6, mobs: 0.5, loot: 2, sign: 'none' },
    garden: { weight: 4, down: 0.6, side: 1.5, mobs: 0.2, loot: 9, sign: 'calm' },
    shelter: { weight: 8, down: 0.9, side: 1.2, mobs: 0.5, loot: 2, sign: 'calm' },
    shaft: { weight: 2.5, down: 1.4, side: 0.8, mobs: 0.6, loot: 1, sign: 'none' },
    gauntlet: { weight: 5, down: 1.2, side: 0.9, mobs: 0.6, loot: 2, sign: 'none' },
    vault: { weight: 4, down: 0.8, side: 1.2, mobs: 0.6, loot: 2, sign: 'hoard' },
    lair: { weight: 1.4, down: 1.6, side: 0.8, mobs: 0.3, loot: 1, sign: 'boss' },
    great: { weight: 0, down: 1, side: 1, mobs: 0.5, loot: 2, sign: 'none' },
    // 파 들어가는 맛은 막혀 있어야 난다. 가장 흔한 방을 꽉 막힌 땅으로 둔다
    rock: { weight: 46, down: 1, side: 1, mobs: 0.5, loot: 2, sign: 'none' },
    track: { weight: 6, down: 0.6, side: 1.6, mobs: 0.6, loot: 2, sign: 'none' },
    fort: { weight: 3.5, down: 0.8, side: 1.3, mobs: 0.3, loot: 0, sign: 'fort' },
    /** 벽 속 스위치를 눌러야만 나온다 */
    den: { weight: 0, down: 1, side: 1, mobs: 3.2, loot: 5, sign: 'nest' },
};

/** 테마마다 잘 놓이는 것의 비율 */
const WARES: Record<theme, Partial<Record<find_kind, number>>> = {
    cave: { mush: 4, pot: 3, barrel: 3, crate: 3, junk: 2, keg: 2, bloom: 1 }, ice: { mush: 2, pot: 3, crate: 4, junk: 2, keg: 1, bloom: 2 },
    fire: { pot: 3, barrel: 3, keg: 4, crate: 2, junk: 2, mush: 1 }, poison: { mush: 7, pot: 2, junk: 2, bloom: 2, barrel: 1 },
    moss: { mush: 7, bloom: 4, barrel: 2, junk: 1, pot: 1 }, water: { barrel: 4, crate: 4, junk: 3, mush: 2, bloom: 2, pot: 1 }, ruin: { pot: 5, crate: 4, barrel: 3, junk: 4, keg: 1, bloom: 1 },
};
export interface room_wish { kind: room_kind; theme: theme; floor: number; /** 물건과 보물이 얼마나 후한가 */ bounty: number; /** 방에서 몬스터를 둘 만한 곳은 밖에서 고른다 */ x: number; y: number }
export interface room_plan { hearth: point | null; chests: point[]; finds: find[]; traps: trap[]; vault: { seals: number[]; plates: point[] } | null; cart: point | null; rails: number[]; fort: point | null; /** 몬스터를 둘 수 있는 빈칸 */ free: point[]; middle: point }
const CRYSTAL_FLOOR = 5, SWITCH_FLOOR = 3;
const N = ROOM;

/** 둘레의 이미 있는 방과 이어지게 방을 새긴다. 벽은 봉인만 빼면 모두 캘 수 있어 어떤 모양이 나와도 갇히지 않는다 */
export function carve_room(rng: rng, tiles: grid, w: room_wish): room_plan {
    const open = new Array<boolean>(N * N).fill(false), at = (x: number, y: number) => y * N + x;
    const dig = (x: number, y: number, on = true) => { if (x >= 0 && y >= 0 && x < N && y < N) open[at(x, y)] = on; };
    const disc = (cx: number, cy: number, r: number, on = true) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) dig(x, y, on); };
    const between = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1)), middle = { x: between(6, 9) + 0.5, y: between(6, 9) + 0.5 };
    const cave = (fill: number) => {
        let old = open.map(() => rng() < fill);
        for (let pass = 0; pass < 4; pass++) old = old.map((_, i) => {
            const x = i % N, y = Math.floor(i / N);
            let walls = 0;
            // 바깥은 벽이라고 본다. 그래야 방과 방 사이에 뚫을 벽이 남는다
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N || old[at(nx, ny)]) walls++; }
            return walls >= 5;
        });
        old.forEach((wall, i) => { if (!wall) open[i] = true; });
    };
    const worm = (steps: number, wide: boolean) => {
        let x = middle.x, y = middle.y, a = rng() * 7;
        for (let i = 0; i < steps; i++) { a += (rng() - 0.5) * 1.5; x = Math.min(N - 2, Math.max(1, x + Math.cos(a))); y = Math.min(N - 2, Math.max(1, y + Math.sin(a))); dig(Math.floor(x), Math.floor(y)); dig(Math.floor(x) + 1, Math.floor(y)); if (wide) { dig(Math.floor(x), Math.floor(y) + 1); dig(Math.floor(x) + 1, Math.floor(y) + 1); } }
    };
    let hearth: point | null = null, vault: room_plan['vault'] = null, cart: point | null = null, fort: point | null = null, rail = -1;
    let giant = false;
    const chests: point[] = [], seals = new Set<number>(), loot: point[] = [];
    switch (w.kind) {
        case 'camp': middle.x = middle.y = 7.5; cave(0.5); disc(7.5, 6.5, 3.4); break;
        case 'cavern': cave(0.48 + rng() * 0.09); break;
        case 'rock': for (let i = between(0, 3); i > 0; i--) disc(between(3, 12) + rng(), between(3, 12) + rng(), 0.9 + rng() * 0.9); break;
        case 'track': rail = between(4, 11); cave(0.58); for (let x = 1; x < N - 1; x++) { dig(x, rail); if (rng() < 0.5) dig(x, rail - 1); if (rng() < 0.5) dig(x, rail + 1); } cart = { x: rng() < 0.5 ? 3.5 : 12.5, y: rail + 0.5 }; break;
        case 'fort': disc(8, 8, 7.4); fort = { x: 8.5, y: 8.5 }; break;
        case 'den': disc(8, 8, 7.2); break;
        case 'burrow': for (let i = between(2, 4); i > 0; i--) worm(between(14, 30), rng() < 0.3); break;
        case 'maze': {
            // 두 칸마다 방을 두고 사이 벽을 튼다. 외길이면 답답해서 벽을 몇 개 더 튼다
            const been = new Set([at(1, 1)]), stack = [[1, 1]];
            dig(1, 1);
            while (stack.length) {
                const [x, y] = stack.at(-1)!, ways = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => x + dx > 0 && y + dy > 0 && x + dx < N && y + dy < N && !been.has(at(x + dx, y + dy)));
                if (!ways.length) { stack.pop(); continue; }
                const [dx, dy] = ways[Math.floor(rng() * ways.length)];
                dig(x + dx / 2, y + dy / 2); dig(x + dx, y + dy); been.add(at(x + dx, y + dy)); stack.push([x + dx, y + dy]);
            }
            for (let i = 0; i < 12; i++) dig(between(1, 14), between(1, 14));
            break;
        }
        case 'hall': { const gapx = between(3, 5), gapy = between(3, 5); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) dig(x, y, !(x % gapx === 0 && y % gapy === 0) && rng() > 0.03); break; }
        case 'ruins': {
            const cutx = between(5, 10), cuty = between(5, 10);
            for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) dig(x, y, x !== cutx && y !== cuty);
            for (const [x, y] of [[cutx, between(2, cuty - 1)], [cutx, between(cuty + 1, 13)], [between(2, cutx - 1), cuty], [between(cutx + 1, 13), cuty]]) if (rng() < 0.8) dig(x, y);
            for (let i = 0; i < 14; i++) { const x = between(1, 14), y = between(1, 14); dig(x, y, rng() < 0.5); }
            break;
        }
        case 'nest': disc(7.5, 7.5, 5.5 + rng()); cave(0.55); break;
        case 'hoard': disc(middle.x, middle.y, 2.6); loot.push(middle); break;
        case 'hush': disc(7.5 + rng(), 7.5 + rng(), 6.3); break;
        case 'vein': worm(between(10, 18), false); if (rng() < 0.6) { disc(middle.x, middle.y, 1.9); giant = true; } break;
        case 'garden': disc(7.5, 7.5, 5); cave(0.5); break;
        case 'shelter': cave(0.56); disc(middle.x, middle.y, 2.7); hearth = { ...middle }; break;
        case 'great': disc(8, 8, 7); for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) dig(x, y, false); hearth = { x: 8.5, y: 8.5 }; break;
        case 'lair': disc(8, 8, 7.2); hearth = null; break;
        case 'shaft': cave(0.52); disc(middle.x, middle.y, 2.6); break;
        case 'gauntlet': { const y = between(5, 10); for (let x = 1; x < N - 1; x++) for (let k = 0; k < 3; k++) dig(x, y + k); const end = rng() < 0.5 ? 2.5 : 13.5; disc(end, y + 1.5, 2); chests.push({ x: end, y: y + 1.5 }); break; }
        case 'vault': {
            // 벽은 무엇으로도 뚫리지 않고, 떨어진 발판을 함께 밟아야 열린다
            cave(0.5); disc(8, 8, 6);
            for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) { const rim = x === 5 || y === 5 || x === 10 || y === 10; dig(x, y, !rim); if (rim) seals.add(at(x, y)); }
            chests.push({ x: 7.5, y: 7.5 });
        }
    }
    const grow = (p: point) => ({ x: p.x + w.x, y: p.y + w.y }), tile = (x: number, y: number) => (w.y + y) * MAP_W + w.x + x;
    // 옆방이 이미 트여 있으면 이쪽도 몇 칸 이어 준다. 안 그러면 모든 방이 네모 상자로 보인다
    for (let k = 1; k < N - 1; k++) for (const [ox, oy, x, y, dx, dy] of [[-1, k, 0, k, 1, 0], [N, k, N - 1, k, -1, 0], [k, -1, k, 0, 0, 1], [k, N, k, N - 1, 0, -1]])
        if (w.y + oy >= 0 && tiles.get(tile(ox, oy)) === FLOOR && rng() < 0.35) for (let d = 0; d < 3 && !(d && open[at(x + dx * d, y + dy * d)]); d++) if (!seals.has(at(x + dx * d, y + dy * d))) dig(x + dx * d, y + dy * d);

    const rich = w.kind === 'vein' ? 2.4 : 1;
    const walls: [number, number][] = [[ORE, 0.085 * rich], [WOOD, 0.04], [ROOT, w.theme === 'moss' ? 0.07 : 0.025], [FOSSIL, 0.013 * rich], [NEST, w.kind === 'nest' ? 0.07 : 0.016], [LAMP, 0.01], [GLOOM, 0.02 * rich], [ODD, 0.014], [CRYSTAL, w.floor < CRYSTAL_FLOOR ? 0 : 0.008 * rich]];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = at(x, y);
        let t = open[i] ? FLOOR : DIRT;
        if (seals.has(i)) t = SEAL;
        else if (t === DIRT) { let roll = rng(); for (const [kind, odds] of walls) if ((roll -= odds) < 0) { t = kind; break; } }
        tiles.set(tile(x, y), t);
    }

    const free: point[] = [], finds: find[] = [], traps: trap[] = [], edge: point[] = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (!open[at(x, y)]) continue;
        const p = { x: x + 0.5, y: y + 0.5 };
        if ([hearth, cart, fort, ...chests, ...(w.kind === 'shaft' || giant ? [middle] : [])].some((c) => c && Math.hypot(c.x - p.x, c.y - p.y) < 1.5) || (w.kind === 'vault' && x > 4 && x < 11 && y > 4 && y < 11)) continue;
        free.push(p);
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !open[at(Math.min(15, Math.max(0, x + dx)), Math.min(15, Math.max(0, y + dy)))])) edge.push(p);
    }
    const take = (list: point[]) => { const i = Math.floor(rng() * list.length), p = list[i]; if (!p) return null; for (const l of [free, edge]) { const k = l.indexOf(p); if (k >= 0) l.splice(k, 1); } return p; };
    const put = (kind: find_kind, p: point | null) => { if (p) finds.push(make_find(kind, grow(p))); };
    if (w.kind === 'shaft') put('shaft', { ...middle });
    if (w.kind === 'hoard') { for (let i = between(1, 3); i > 0; i--) { const p = take(free); if (p) chests.push(p); } for (let i = between(0, 2); i > 0; i--) put('safe', take(free)); }
    if (w.kind === 'vault') { put('safe', { x: 9.5, y: 8.5 }); for (const [x, y] of [[6.5, 9.5], [9.5, 6.5]]) put('pot', { x, y }); const a = { x: 2.5, y: 8 }, b = { x: 13.5, y: 8 }; vault = { seals: [...seals].map((i) => tile(i % N, Math.floor(i / N))), plates: [a, b].map(grow) }; for (const p of [a, b]) for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) tiles.set(tile(Math.floor(p.x) + dx, Math.floor(p.y) + dy), FLOOR); }
    if (giant) put('giant', { ...middle });
    if (w.kind === 'den') { for (let i = 0; i < 4; i++) { const p = take(edge); if (p) chests.push(p); } for (let i = 0; i < 2; i++) put('safe', take(edge)); }
    if (!['camp', 'great', 'lair', 'den', 'fort'].includes(w.kind) && w.floor >= SWITCH_FLOOR && rng() < 0.06) put('switch', take(edge));
    if (!['hoard', 'camp', 'den', 'fort'].includes(w.kind) && rng() < 0.13 * w.bounty) { const p = take(edge); if (p) chests.push(p); }
    if (!['camp', 'fort'].includes(w.kind) && rng() < 0.07 * w.bounty) put('safe', take(edge));
    // 개수를 정해 두면 몇 판 만에 외워 버린다. 아무것도 없는 방과 가득한 방이 모두 나와야 한다
    const wares = Object.entries(WARES[w.theme]) as [find_kind, number][], sum = wares.reduce((n, [, v]) => n + v, 0);
    for (let n = Math.floor(rng() ** 1.4 * (KINDS[w.kind].loot + 1) * w.bounty); n > 0;) {
        let roll = rng() * sum, kind: find_kind = w.kind === 'garden' && rng() < 0.6 ? (rng() < 0.7 ? 'mush' : 'bloom') : wares[0][0];
        if (w.kind !== 'garden') for (const [k, v] of wares) if ((roll -= v) < 0) { kind = k; break; }
        const first = take(edge.length ? edge : free);
        if (!first) break;
        put(kind, first); n--;
        // 깨지는 것은 모아 둔다. 하나씩 흩어 놓으면 누가 살던 자리처럼 보이지 않는다
        if (['pot', 'barrel', 'crate'].includes(kind)) for (const p of free.filter((q) => Math.abs(q.x - first.x) + Math.abs(q.y - first.y) === 1).slice(0, Math.min(n, 2))) { for (const l of [free, edge]) { const k = l.indexOf(p); if (k >= 0) l.splice(k, 1); } put(kind, p); n--; }
    }
    const lay = (kind: trap['kind'], n: number) => { for (; n > 0; n--) { const p = take(free); if (p) traps.push({ kind, ...grow(p), found: false, rest: 0 }); } };
    if (!['camp', 'garden', 'shelter', 'great', 'lair', 'hush', 'fort', 'den'].includes(w.kind)) { lay('spike', w.kind === 'gauntlet' ? between(6, 10) : Math.floor(rng() * 3)); lay('snare', w.kind === 'gauntlet' ? between(1, 3) : rng() < 0.3 ? 1 : 0); }
    return { hearth: hearth && grow(hearth), chests: chests.map(grow), finds, traps, vault, cart: cart && grow(cart), rails: rail < 0 ? [] : Array.from({ length: N - 2 }, (_, x) => tile(x + 1, rail)), fort: fort && grow(fort), free: free.map(grow), middle: grow(middle) };
}
