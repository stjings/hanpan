/** 지도, 이동, 시야. 게임 규칙과 브라우저가 함께 쓴다. 거리 단위는 '칸', 시간 단위는 '초'다 */
/** 옆으로는 막혀 있고 아래로는 끝이 없다. 그래서 칸 번호는 지도가 아무리 길어져도 그대로 쓸 수 있다 */
export const MAP_W = 72;
/** 한 층의 두께. 사람이 가까이 가면 그때 다음 층을 이어 붙인다 */
export const BAND_H = 32;
export const HALF = MAP_W / 2;
export const FLOOR = 0, DIRT = 1, ORE = 2, BEDROCK = 3, WOOD = 4, CRYSTAL = 5, GLOOM = 6, ODD = 7, FOSSIL = 8, UNKNOWN = 9, ROOT = 10, NEST = 11, LAMP = 12, SEAL = 13;
export const DIG_HITS: Record<number, number> = { [DIRT]: 3, [ORE]: 5, [WOOD]: 2, [CRYSTAL]: 7, [GLOOM]: 6, [ODD]: 4, [FOSSIL]: 6, [ROOT]: 2, [NEST]: 3, [LAMP]: 4 };
/** 칸마다 글자 하나로 줄여 보내고 저장한다 */
export const pack_tiles = (tiles: number[]) => tiles.map((t) => t.toString(36)).join('');
export const unpack_tiles = (text: string) => [...text].map((c) => parseInt(c, 36));
const BODY = 0.3;
const CRYSTAL_FLOOR = 3;

export interface point { x: number; y: number }
export const tile_at = (x: number, y: number) => Math.floor(y) * MAP_W + Math.floor(x);
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W;
/** Math.hypot 은 몇 배 느리다. 한 틱에 수천 번 부르므로 직접 계산한다 */
export const gap = (a: point, b: point) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); };
export const center = (i: number): point => ({ x: (i % MAP_W) + 0.5, y: Math.floor(i / MAP_W) + 0.5 });
/** 중심이 반경 안에 드는 칸들 */
export function around(c: point, r: number) {
    const out: number[] = [], low = Math.floor(c.y + r), right = Math.min(MAP_W - 1, Math.floor(c.x + r));
    for (let y = Math.max(0, Math.floor(c.y - r)); y <= low; y++) for (let x = Math.max(0, Math.floor(c.x - r)); x <= right; x++) { const dx = x + 0.5 - c.x, dy = y + 0.5 - c.y; if (dx * dx + dy * dy <= r * r) out.push(y * MAP_W + x); }
    return out;
}

export interface side_wish { rich: boolean; chests: number }
export interface band_wish { floor: number; boss: boolean; sides: [side_wish, side_wish]; camp: boolean; vault: boolean }
/** 물건과 몬스터를 두지 않을 둥근 자리 */
export interface pad extends point { r: number }
const MARGIN = 4, ODD_WALLS = 4, VAULT_W = 7, VAULT_H = 6;
export const ARENA = 7;

/** 한 층을 만든다. 좌표는 층 안에서의 것이다. 안쪽 벽은 거의 모두 캘 수 있어서 길이 이어지는지 검사하지 않아도 갇히지 않는다 */
export function make_band(rng: () => number, wish: band_wish) {
    // 위아래를 넉넉히 만들어 잘라 낸다. 그러지 않으면 층이 만나는 줄마다 벽이 두껍게 생겨 끊어진 방처럼 보인다
    const tall = BAND_H + MARGIN * 2;
    let rough: number[] = Array.from({ length: MAP_W * tall }, () => (rng() < 0.53 ? DIRT : FLOOR));
    for (let pass = 0; pass < 4; pass++) {
        const old = rough;
        rough = old.map((_, i) => {
            const x = i % MAP_W, y = Math.floor(i / MAP_W);
            let walls = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inside(x + dx, y + dy) || old[(y + dy) * MAP_W + x + dx] !== FLOOR) walls++;
            return walls >= 5 ? DIRT : FLOOR;
        });
    }
    let tiles = rough.slice(MARGIN * MAP_W, (MARGIN + BAND_H) * MAP_W);
    const edge = (i: number) => { const x = i % MAP_W; return x === 0 || x === MAP_W - 1 || (wish.camp && i < MAP_W); };
    const between = (a: number, b: number) => a + 0.5 + Math.floor(rng() * (b - a + 1));
    const camp = wish.camp ? { x: HALF + 0.5, y: 5.5 } : null;
    const spot = (ok: (p: point) => boolean, make: () => point) => { let p = make(); for (let i = 0; i < 300 && !ok(p); i++) p = make(); return p; };
    const hearths = wish.boss ? [spot(() => true, () => ({ x: between(28, 43), y: between(20, 22) }))]
        : [0, 1].map((side) => spot((p) => !camp || gap(p, camp) >= 17, () => ({ x: between(side * HALF + 6, side * HALF + 29), y: between(10, 24) })));
    const room = wish.boss ? ARENA : 2.5;
    const pads: pad[] = [...(camp ? [{ ...camp, r: 3 }] : []), ...hearths.map((h) => ({ ...h, r: room }))];
    for (const c of pads) for (const i of around(c, c.r)) if (i < tiles.length) tiles[i] = FLOOR;
    tiles = tiles.map((t, i) => {
        if (edge(i)) return BEDROCK;
        if (t !== DIRT) return t;
        const rich = wish.sides[i % MAP_W < HALF ? 0 : 1].rich, roll = rng();
        let sum = 0;
        for (const [kind, odds] of [[ORE, rich ? 0.17 : 0.09], [WOOD, 0.045], [ROOT, 0.03], [FOSSIL, 0.015], [NEST, 0.018], [LAMP, 0.012], [CRYSTAL, wish.floor < CRYSTAL_FLOOR ? 0 : rich ? 0.02 : 0.01]]) if (roll < (sum += odds)) return kind;
        return DIRT;
    });
    // 어둠광석은 불빛에 닿으면 평범해진다. 시작 모닥불이 비추는 곳에는 두지 않는다
    for (const side of [0, 1]) {
        const plain = tiles.map((t, i) => ({ t, i })).filter(({ t, i }) => t === DIRT && (i % MAP_W < HALF ? 0 : 1) === side && pads.every((p) => gap(center(i), p) > p.r + 4)).map(({ i }) => i);
        const put = (kind: number, n: number) => { for (; n > 0 && plain.length; n--) tiles[plain.splice(Math.floor(rng() * plain.length), 1)[0]] = kind; };
        put(GLOOM, wish.sides[side].rich ? 7 : 5); put(ODD, ODD_WALLS);
    }
    // 상자는 사방이 벽인 곳에 묻는다. 지나가다 줍는 것이 아니라 찾아 파야 비밀 방 같은 맛이 난다
    const chests: point[] = [];
    wish.sides.forEach((w, side) => {
        for (let i = 0, n = 0; i < 300 && n < w.chests; i++) {
            const c = { x: between(side * HALF + 3, side * HALF + 32), y: between(3, BAND_H - 4) };
            if (pads.some((p) => gap(c, p) < p.r + 3.5) || chests.some((o) => gap(o, c) < 8)) continue;
            for (const k of around(c, 2.3)) if (!edge(k) && tiles[k] === FLOOR) tiles[k] = DIRT;
            for (const k of around(c, 1)) tiles[k] = FLOOR;
            chests.push(c); n++;
        }
    });
    // 봉인된 방. 벽은 무엇으로도 뚫리지 않고, 양옆의 발판을 함께 밟아야 열린다
    let vault: { seals: number[]; plates: point[]; middle: point } | null = null;
    for (let i = 0; i < 200 && wish.vault && !vault; i++) {
        const x = 7 + Math.floor(rng() * (MAP_W - 14 - VAULT_W)), y = 3 + Math.floor(rng() * (BAND_H - 6 - VAULT_H)), middle = { x: x + VAULT_W / 2, y: y + VAULT_H / 2 };
        const plates = [{ x: x - 2.5, y: y + 3.5 }, { x: x + VAULT_W + 2.5, y: y + 3.5 }];
        if ([...pads, ...chests.map((c) => ({ ...c, r: 2 }))].some((p) => gap(p, middle) < p.r + 9)) continue;
        const seals: number[] = [];
        for (let ty = y; ty < y + VAULT_H; ty++) for (let tx = x; tx < x + VAULT_W; tx++) {
            const k = ty * MAP_W + tx, rim = tx === x || ty === y || tx === x + VAULT_W - 1 || ty === y + VAULT_H - 1;
            tiles[k] = rim ? SEAL : FLOOR;
            if (rim) seals.push(k);
        }
        for (const p of plates) for (const k of around(p, 1.1)) if (tiles[k] !== SEAL) tiles[k] = FLOOR;
        vault = { seals, plates, middle };
        pads.push({ ...middle, r: 4.7 }, ...plates.map((p) => ({ ...p, r: 1 })));
    }
    return { tiles, camp, hearths, chests, vault, pads: [...pads, ...chests.map((c) => ({ ...c, r: 2 }))] };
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
