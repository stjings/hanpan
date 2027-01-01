/** 지도, 이동, 시야. 게임 규칙과 브라우저가 함께 쓴다. 거리 단위는 '칸', 시간 단위는 '초'다 */
/** 방은 벽을 치거나 눈에 들어온 순간에 생긴다. 그래서 지도는 옆으로도 아래로도 미리 만들어 두지 않는다 */
export const ROOM = 16;
/** 칸 번호 하나로 자리를 가리키려고 폭을 정해 둔다. 가운데에서 시작하므로 좌우로 각각 512방이라 사람이 끝에 닿을 일은 없다 */
export const MAP_W = 1024 * ROOM;
export const HALF = MAP_W / 2;
/** 방 하나의 높이가 곧 한 층이다 */
export const BAND_H = ROOM;
export const FLOOR = 0, DIRT = 1, ORE = 2, BEDROCK = 3, WOOD = 4, CRYSTAL = 5, GLOOM = 6, ODD = 7, FOSSIL = 8, UNKNOWN = 9, ROOT = 10, NEST = 11, LAMP = 12, SEAL = 13, /** 아직 정해지지 않은 곳 */ NONE = 14, /** 사람이 쌓은 벽 1단계. 16과 17이 2, 3단계다 */ WALL_1 = 15;
export const DIG_HITS: Record<number, number> = { [DIRT]: 2, [ORE]: 4, [WOOD]: 2, [CRYSTAL]: 7, [GLOOM]: 6, [ODD]: 4, [FOSSIL]: 6, [ROOT]: 2, [NEST]: 3, [LAMP]: 4, [WALL_1]: 3, [WALL_1 + 1]: 5, [WALL_1 + 2]: 7 };
/** 방 번호. 칸 번호에서 바로 나온다 */
export const room_of = (i: number) => (i >>> 18) * 1024 + ((i >>> 4) & 1023);
export const room_at = (p: point) => Math.floor(p.y / ROOM) * 1024 + Math.floor(p.x / ROOM);
export const room_spot = (key: number) => ({ x: (key % 1024) * ROOM, y: Math.floor(key / 1024) * ROOM });
/** 가 본 방만 들고 있는 지도. 배열 하나로 펼치면 깊이 내려갈수록 빈칸까지 모두 짊어진다 */
export class grid {
    rooms = new Map<number, Uint8Array>();
    blank: number;
    constructor(blank: number) { this.blank = blank; }
    get(i: number) { const r = this.rooms.get(room_of(i)); return r ? r[((i >>> 10) & 240) | (i & 15)] : this.blank; }
    set(i: number, t: number) {
        const key = room_of(i);
        let r = this.rooms.get(key);
        if (!r) this.rooms.set(key, r = new Uint8Array(ROOM * ROOM).fill(this.blank));
        r[((i >>> 10) & 240) | (i & 15)] = t;
    }
    pack() { return [...this.rooms].map(([k, r]) => `${k.toString(36)}:${Array.from(r, (t) => t.toString(36)).join('')}`).join(','); }
    static unpack(text: string, blank: number) {
        const out = new grid(blank);
        for (const part of text.split(',')) { const [k, tiles] = part.split(':'); if (tiles) out.rooms.set(parseInt(k, 36), Uint8Array.from(tiles, (c) => parseInt(c, 36))); }
        return out;
    }
}
const BODY = 0.3;
/** 벽에 딱 붙어도 소수점 오차로 벽 안에 든 것으로 보이지 않게 두는 틈 */
const SKIN = 0.001;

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

export const solid = (tiles: grid, x: number, y: number) => !inside(x, y) || tiles.get(tile_at(x, y)) !== FLOOR;
const fits = (tiles: grid, x: number, y: number) =>
    !solid(tiles, x - BODY, y - BODY) && !solid(tiles, x + BODY, y - BODY) && !solid(tiles, x - BODY, y + BODY) && !solid(tiles, x + BODY, y + BODY);

/** 걸음이 벽까지 남은 틈보다 길면 그 틈만큼만 가서 딱 붙인다. 떠 있는 채로 멈추면 벽에 닿지도 않았는데 캐는 것처럼 보인다 */
function flush(tiles: grid, p: point, mx: number, my: number) {
    const step = mx || my, from = mx ? p.x : p.y, edge = step > 0 ? Math.ceil(from + BODY - 1e-6) - BODY - SKIN : Math.floor(from - BODY + 1e-6) + BODY + SKIN;
    const to = step > 0 ? Math.max(from, Math.min(from + step, edge)) : Math.min(from, Math.max(from + step, edge));
    return fits(tiles, mx ? to : p.x, mx ? p.y : to) ? to : from;
}

/** 브라우저도 내 캐릭터를 미리 움직일 때 같은 함수를 쓴다. 막혔으면 false */
export function walk(tiles: grid, p: point, dx: number, dy: number, dist: number): boolean {
    const len = Math.hypot(dx, dy);
    if (!len) return true;
    const mx = dx / len * dist, my = dy / len * dist;
    const ok_x = mx !== 0 && fits(tiles, p.x + mx, p.y);
    if (ok_x) p.x += mx; else if (mx) p.x = flush(tiles, p, mx, 0);
    const ok_y = my !== 0 && fits(tiles, p.x, p.y + my);
    if (ok_y) p.y += my; else if (my) p.y = flush(tiles, p, 0, my);
    // 한 칸짜리 굴 입구 모서리에 걸리면 답답하다. 앞 칸이 비어 있으면 입구 가운데로 슬쩍 밀어 준다
    if (ok_x || ok_y) return true;
    const slide = (from: number) => { const to = Math.floor(from) + 0.5 - from; return Math.sign(to) * Math.min(Math.abs(to), dist); };
    if (mx && !solid(tiles, p.x + Math.sign(mx) * 0.9, p.y)) { const d = slide(p.y); if (fits(tiles, p.x, p.y + d)) { p.y += d; return true; } }
    else if (my && !solid(tiles, p.x, p.y + Math.sign(my) * 0.9)) { const d = slide(p.x); if (fits(tiles, p.x + d, p.y)) { p.x += d; return true; } }
    return false;
}

export function clear_line(tiles: grid, a: point, b: point) {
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
export const roomy_line = (tiles: grid, a: point, b: point) => [[-BODY, -BODY], [BODY, -BODY], [-BODY, BODY], [BODY, BODY]].every(([x, y]) => clear_line(tiles, { x: a.x + x, y: a.y + y }, { x: b.x + x, y: b.y + y }));
