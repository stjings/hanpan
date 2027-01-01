/** 지도, 이동, 시야. 게임 규칙과 브라우저가 함께 쓴다. 거리 단위는 '칸', 시간 단위는 '초'다 */
export const MAP_W = 44;
export const MAP_H = 32;
export const FLOOR = 0, DIRT = 1, ORE = 2, BEDROCK = 3, WOOD = 4, CRYSTAL = 5, GLOOM = 6, UNKNOWN = 9;
export const DIG_HITS: Record<number, number> = { [DIRT]: 3, [ORE]: 5, [WOOD]: 2, [CRYSTAL]: 7, [GLOOM]: 6 };
const BODY = 0.3;
const CRYSTAL_FLOOR = 3;

export interface point { x: number; y: number }
export const tile_at = (x: number, y: number) => Math.floor(y) * MAP_W + Math.floor(x);
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
export const gap = (a: point, b: point) => Math.hypot(a.x - b.x, a.y - b.y);
export const center = (i: number): point => ({ x: (i % MAP_W) + 0.5, y: Math.floor(i / MAP_W) + 0.5 });
/** 중심이 반경 안에 드는 칸들 */
export function around(c: point, r: number) {
    const out: number[] = [];
    for (let y = Math.max(0, Math.floor(c.y - r)); y <= Math.min(MAP_H - 1, c.y + r); y++)
        for (let x = Math.max(0, Math.floor(c.x - r)); x <= Math.min(MAP_W - 1, c.x + r); x++) if (Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) <= r) out.push(y * MAP_W + x);
    return out;
}

export interface map_wish { floor: number; rich: boolean; boss: boolean; chests: number }

/** 안쪽 벽은 모두 캘 수 있다. 그래서 길이 이어지는지 검사하지 않아도 절대 갇히지 않는다 */
export function make_map(rng: () => number, wish: map_wish) {
    let tiles: number[] = Array.from({ length: MAP_W * MAP_H }, () => (rng() < 0.53 ? DIRT : FLOOR));
    const edge = (i: number) => { const x = i % MAP_W, y = Math.floor(i / MAP_W); return x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1; };
    for (let pass = 0; pass < 4; pass++) {
        const old = tiles;
        tiles = old.map((_, i) => {
            const x = i % MAP_W, y = Math.floor(i / MAP_W);
            let walls = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inside(x + dx, y + dy) || old[(y + dy) * MAP_W + x + dx] !== FLOOR) walls++;
            return walls >= 5 ? DIRT : FLOOR;
        });
    }
    // 보스 방은 화로 둘레가 넓어야 피할 자리가 있다. 그만큼 화로를 가장자리에서 떼어 놓는다
    const arena = wish.boss ? 7 : 2.5, rim = Math.ceil(arena) + 2;
    const spot = (pad: number): point => ({ x: pad + 0.5 + Math.floor(rng() * (MAP_W - pad * 2)), y: pad + 0.5 + Math.floor(rng() * (MAP_H - pad * 2)) });
    let camp = { x: 5.5, y: 6.5 }, hearth = { x: 29.5, y: 20.5 };
    for (let i = 0; i < 300; i++) {
        const a = spot(5), b = spot(Math.max(5, rim));
        if (gap(a, b) >= 21 && gap(a, b) <= 29) { camp = a; hearth = b; break; }
    }
    for (const [c, r] of [[camp, 3], [hearth, arena]] as [point, number][]) for (const i of around(c, r)) tiles[i] = FLOOR;
    const ore = wish.rich ? 0.17 : 0.09;
    tiles = tiles.map((t, i) => {
        if (edge(i)) return BEDROCK;
        if (t !== DIRT) return t;
        const roll = rng();
        if (roll < ore) return ORE;
        if (roll < ore + 0.06) return WOOD;
        return wish.floor >= CRYSTAL_FLOOR && roll > (wish.rich ? 0.98 : 0.99) ? CRYSTAL : DIRT;
    });
    // 어둠광석은 불빛에 닿으면 평범해진다. 시작 모닥불이 비추는 곳에는 두지 않는다
    const veins = tiles.map((t, i) => ({ t, i })).filter(({ t, i }) => t === DIRT && gap(center(i), camp) > 9 && gap(center(i), hearth) > arena + 1).map(({ i }) => i);
    for (let n = wish.rich ? 9 : 6; n > 0 && veins.length; n--) tiles[veins.splice(Math.floor(rng() * veins.length), 1)[0]] = GLOOM;
    // 상자는 사방이 벽인 곳에 묻는다. 지나가다 줍는 것이 아니라 찾아 파야 비밀 방 같은 맛이 난다
    const chests: point[] = [];
    for (let i = 0; i < 300 && chests.length < wish.chests; i++) {
        const c = spot(3);
        if (gap(c, camp) < 7 || gap(c, hearth) < arena + 3 || chests.some((o) => gap(o, c) < 8)) continue;
        for (const k of around(c, 2.3)) if (!edge(k) && tiles[k] === FLOOR) tiles[k] = DIRT;
        for (const k of around(c, 1)) tiles[k] = FLOOR;
        chests.push(c);
    }
    return { tiles, camp, hearth, chests };
}

export const solid = (tiles: number[], x: number, y: number) => !inside(x, y) || tiles[tile_at(x, y)] !== FLOOR;
const fits = (tiles: number[], x: number, y: number) =>
    !solid(tiles, x - BODY, y - BODY) && !solid(tiles, x + BODY, y - BODY) && !solid(tiles, x - BODY, y + BODY) && !solid(tiles, x + BODY, y + BODY);

/** 브라우저도 내 캐릭터를 미리 움직일 때 같은 함수를 쓴다. 막혔으면 false */
export function walk(tiles: number[], p: point, dx: number, dy: number, dist: number): boolean {
    const len = Math.hypot(dx, dy);
    if (!len) return true;
    const mx = dx / len * dist, my = dy / len * dist;
    const ok_x = mx !== 0 && fits(tiles, p.x + mx, p.y);
    if (ok_x) p.x += mx;
    const ok_y = my !== 0 && fits(tiles, p.x, p.y + my);
    if (ok_y) p.y += my;
    // 한 칸짜리 굴 입구 모서리에 걸리면 답답하다. 앞 칸이 비어 있으면 입구 가운데로 슬쩍 밀어 준다
    if (ok_x || ok_y) return true;
    const slide = (from: number) => { const to = Math.floor(from) + 0.5 - from; return Math.sign(to) * Math.min(Math.abs(to), dist); };
    if (mx && !solid(tiles, p.x + Math.sign(mx) * 0.9, p.y)) { const d = slide(p.y); if (fits(tiles, p.x, p.y + d)) { p.y += d; return true; } }
    else if (my && !solid(tiles, p.x, p.y + Math.sign(my) * 0.9)) { const d = slide(p.x); if (fits(tiles, p.x + d, p.y)) { p.x += d; return true; } }
    return false;
}

export function clear_line(tiles: number[], a: point, b: point) {
    const steps = Math.ceil(gap(a, b) * 3);
    const end = tile_at(b.x, b.y);
    for (let i = 1; i < steps; i++) {
        const x = a.x + (b.x - a.x) * i / steps, y = a.y + (b.y - a.y) * i / steps;
        if (tile_at(x, y) === end) return true;
        if (solid(tiles, x, y)) return false;
    }
    return true;
}
/** 중심선만 보면 몸이 모서리에 걸린 채 영영 제자리걸음을 한다 */
export const roomy_line = (tiles: number[], a: point, b: point) => [[-BODY, -BODY], [BODY, -BODY], [-BODY, BODY], [BODY, BODY]].every(([x, y]) => clear_line(tiles, { x: a.x + x, y: a.y + y }, { x: b.x + x, y: b.y + y }));
