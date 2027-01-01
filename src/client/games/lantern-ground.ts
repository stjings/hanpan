/** 바닥과 벽, 장식, 불빛 무늬. 칸은 한 번만 구워 두고 바뀐 칸만 다시 굽는다. 매번 그리면 장식이 늘수록 느려진다 */
import { BEDROCK, CRYSTAL, FLOOR, FOSSIL, GLOOM, LAMP, MAP_W, NEST, ODD, ORE, ROOT, ROOM, SEAL, UNKNOWN, WALL_1, WOOD, grid, room_of, type theme } from '../../shared/lantern.ts';
import sprites from '../sprites.json';
import { paint } from '../sprite.tsx';
import decor from '../lantern-decor.json';

export const T = 16;
export const GLINT = '#7DF5E1';
const PALETTE = sprites.palette as Record<string, string>;
export interface look { floor: string[]; top: string[]; face: string[]; rim: string; /** 어둠에 섞는 색 */ dark: string; /** 모르는 칸 */ deep: string[]; glow: string[]; /** 떠다니는 것이 초당 움직이는 픽셀 */ drift: number[] }
export const LOOKS = decor.looks as Record<theme, look>;
/** 글자는 팔레트에 1 테두리, 2·3 벽 앞면, 4·5 포인트 빛, 6 바닥 밝음, 7 바닥 어두움을 더한 것이다 */
const MINIS = decor.minis as unknown as Record<string, { art: string[]; sway?: boolean; glow?: [number, number] }>;
const RULES = decor.rules as unknown as Record<theme, { floor: [string, 'corner' | 'side' | 'lump' | 'any', number][]; wall: [string, number][] }>;
/** 벽 윗면에 얹는 무늬. 앞면을 그리면 위아래 색이 갈라져 보여 앞면은 생략한다 */
const INLAY: Record<number, string> = { [ODD]: 'odd', [FOSSIL]: 'fossil', [ROOT]: 'root', [NEST]: 'nest', [LAMP]: 'lamp', [WALL_1]: 'wall_1', [WALL_1 + 1]: 'wall_2', [WALL_1 + 2]: 'wall_3' };
const CHUNK = 16;
const CHUNK_MAX = 60;
/** 너무 멀리 지나온 지도는 잊는다 */
const KNOWN_MAX = 3000;
/** 테마가 바뀌는 선을 곧게 두면 자로 그은 듯 보여 이만큼 흔든다 */
const WOBBLE = 5;
const LAMP_GLOW = '#5FE0FF';

export interface spark { x: number; y: number; r: number; color: string }
interface mini { id: string; x: number; y: number; flip: boolean }
interface live { minis: mini[]; wet: boolean }

/** 칸 번호로 정해지는 난수. 프레임마다 무늬가 바뀌면 바닥이 지글거린다 */
export const noise = (i: number, n: number) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
/** 이웃한 값끼리 부드럽게 이어지는 난수. 장식과 얼룩을 덩어리로 모은다 */
function soft(x: number, y: number, n: number) {
    const x0 = Math.floor(x), y0 = Math.floor(y), ease = (v: number) => v * v * (3 - 2 * v), fx = ease(x - x0), fy = ease(y - y0);
    const at = (a: number, b: number) => noise((y0 + b) * 1009 + x0 + a, n);
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

const baked = new Map<string, HTMLCanvasElement>();
function small(m: mini, c: look) {
    const key = `${m.id}:${m.flip}:${c.rim}`, hit = baked.get(key);
    if (hit) return hit;
    const rows = MINIS[m.id].art, out = document.createElement('canvas'), colors: Record<string, string> = { 1: c.rim, 2: c.face[0], 3: c.face[1], 4: c.glow[0], 5: c.glow[1], 6: c.floor[2], 7: c.floor[1] };
    out.width = rows[0].length; out.height = rows.length;
    const g = out.getContext('2d')!;
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = colors[ch] ?? PALETTE[ch]; g.fillRect(m.flip ? row.length - 1 - x : x, y, 1, 1); } }));
    baked.set(key, out);
    return out;
}
const inlays = new Map<string, HTMLCanvasElement>();
function inlay(id: string) { let c = inlays.get(id); if (!c) inlays.set(id, c = paint(id)); return c; }

export class ground {
    known = new grid(UNKNOWN);
    /** 방 번호마다의 테마. 벽 너머로 비치는 방도 들어 있다 */
    themes = new Map<number, theme>();
    chunks = new Map<string, HTMLCanvasElement>();
    lives = new Map<number, live>();
    /** 움직이는 것들의 발. 풀이 비켜 눕는다 */
    feet: { x: number; y: number }[] = [];

    reset(known: grid) { this.known = known; this.themes.clear(); this.clear(); }
    clear() { this.chunks.clear(); this.lives.clear(); }
    learn(rooms: [number, theme][]) {
        for (const [key, name] of rooms) {
            if (this.themes.get(key) === name) continue;
            this.themes.set(key, name);
            // 옆방의 테마를 알게 되면 맞닿은 벽의 색이 달라진다
            const x = key % 1024, y = Math.floor(key / 1024);
            for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) this.chunks.delete(`${x + dx},${y + dy}`);
        }
        if (this.known.rooms.size > KNOWN_MAX) for (const k of [...this.known.rooms.keys()].slice(0, this.known.rooms.size - KNOWN_MAX + 50)) this.known.rooms.delete(k);
    }
    set(i: number, t: number) {
        this.known.set(i, t);
        const x = i % MAP_W, y = Math.floor(i / MAP_W);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const tx = x + dx, ty = y + dy, c = this.chunks.get(`${Math.floor(tx / CHUNK)},${Math.floor(ty / CHUNK)}`);
            if (c) this.tile(c.getContext('2d')!, tx, ty);
        }
    }

    theme_at(x: number, y: number): theme {
        const at = (tx: number, ty: number) => this.themes.get(Math.floor(ty / ROOM) * 1024 + Math.floor(tx / ROOM));
        return at(x + (soft(0, y / 4, 62) - 0.5) * WOBBLE, y + (soft(x / 4, 0, 61) - 0.5) * WOBBLE) ?? at(x, y) ?? 'cave';
    }
    /** 이 벽 너머가 다른 테마면 그 테마와 가장자리까지의 칸 수. 파기 전에 무엇이 나올지 벽이 먼저 말해 준다 */
    beyond(tx: number, ty: number): { name: theme; dx: number; dy: number; deep: number } | null {
        const key = Math.floor(ty / ROOM) * 1024 + Math.floor(tx / ROOM), mine = this.themes.get(key), x = ((tx % ROOM) + ROOM) % ROOM, y = ((ty % ROOM) + ROOM) % ROOM;
        for (const [far, k, dx, dy] of [[x, key - 1, -1, 0], [ROOM - 1 - x, key + 1, 1, 0], [y, key - 1024, 0, -1], [ROOM - 1 - y, key + 1024, 0, 1]]) { const name = this.themes.get(k); if (far < 3 && name && name !== mine) return { name, dx, dy, deep: far }; }
        return null;
    }

    draw(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, now: number): spark[] {
        const size = CHUNK * T, sparks: spark[] = [];
        for (let y = Math.floor(cy / size); y * size < cy + h; y++) for (let x = Math.floor(cx / size); x * size < cx + w; x++) g.drawImage(this.chunk(x, y), x * size - cx, y * size - cy);
        // 흔들리고 반짝이는 것만 매번 그린다
        for (let y = Math.max(0, Math.floor(cy / T) - 1); y <= (cy + h) / T + 1; y++) for (let x = Math.max(0, Math.floor(cx / T) - 1); x <= Math.min(MAP_W - 1, (cx + w) / T + 1); x++) {
            const i = y * MAP_W + x, life = this.lives.get(i);
            if (this.known.get(i) === LAMP) sparks.push({ x: x + 0.5, y: y + 0.5, r: 1.6, color: LAMP_GLOW });
            if (!life) continue;
            const px = x * T - cx, py = y * T - cy, c = LOOKS[this.theme_at(x, y)];
            if (life.wet) { const step = Math.floor(now * 2 + noise(i, 44) * 6) % 6; if (step < 3) { g.fillStyle = '#8fe9f0'; g.fillRect(px + 3 + Math.floor(noise(i, 45) * 7) + step, py + 5 + Math.floor(noise(i, 46) * 6), 3, 1); } }
            for (const m of life.minis) {
                const kind = MINIS[m.id];
                if (kind.sway) {
                    const foot = this.feet.find((f) => Math.abs(f.x - x - 0.5) < 0.9 && Math.abs(f.y - y - 0.5) < 0.8), push = foot ? (foot.x > x + 0.5 ? -3 : 3) : 0;
                    g.drawImage(small(m, c), px + m.x + push + Math.round(Math.sin(now * (foot ? 9 : 1.6) + i) * (foot ? 1 : 0.6)), py + m.y + (foot ? 1 : 0));
                }
                if (kind.glow) sparks.push({ x: x + (m.x + 4) / T, y: y + (m.y + 4) / T, r: kind.glow[0], color: c.glow[kind.glow[1]] });
            }
        }
        return sparks;
    }

    chunk(x: number, y: number) {
        const key = `${x},${y}`;
        let c = this.chunks.get(key);
        if (c) return c;
        // 지나온 길을 모두 들고 있으면 깊이 내려갈수록 메모리가 는다
        if (this.chunks.size >= CHUNK_MAX) this.chunks.delete(this.chunks.keys().next().value!);
        c = document.createElement('canvas'); c.width = c.height = CHUNK * T;
        const g = c.getContext('2d')!;
        for (let ty = 0; ty < CHUNK; ty++) for (let tx = 0; tx < CHUNK; tx++) this.tile(g, x * CHUNK + tx, y * CHUNK + ty);
        this.chunks.set(key, c);
        return c;
    }

    /** 이동을 막지 않는 그림일 뿐이다 */
    wet(tx: number, ty: number) { return this.known.get(ty * MAP_W + tx) === FLOOR && this.theme_at(tx, ty) === 'water' && soft(tx / 3, ty / 3, 41) > 0.56; }

    tile(g: CanvasRenderingContext2D, tx: number, ty: number) {
        const off = tx < 0 || ty < 0 || tx >= MAP_W, i = off ? 1e9 + tx : ty * MAP_W + tx, t = off ? BEDROCK : this.known.get(i), name = this.theme_at(tx, ty), c = LOOKS[name];
        const x = (((tx % CHUNK) + CHUNK) % CHUNK) * T, y = (((ty % CHUNK) + CHUNK) % CHUNK) * T, at = (d: number) => this.known.get(i + d), open = (d: number) => at(d) === FLOOR;
        const box = (color: string, bx: number, by: number, bw: number, bh: number) => { g.fillStyle = color; g.fillRect(x + bx, y + by, bw, bh); };
        if (!off) this.lives.delete(i);
        if (t === UNKNOWN) {
            // 지도 밖도 같은 암반으로 채운다. 비워 두면 끝이 칼로 자른 듯 드러난다
            box(c.deep[0], 0, 0, T, T);
            for (let k = 0; k < 3; k++) { const w = 3 + Math.floor(noise(i, k + 60) * 5); box(c.deep[1], Math.floor(noise(i, k + 2) * (16 - w)), Math.floor(noise(i, k + 7) * 14), w, 2); }
            return;
        }
        if (t === SEAL) { g.drawImage(inlay('seal'), x, y); return; }
        if (t === FLOOR) {
            box(c.floor[0], 0, 0, T, T);
            for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const n = soft((tx + a / 4) / 2.6, (ty + b / 4) / 2.6, 5); if (n < 0.4 || n > 0.64) box(c.floor[n < 0.4 ? 1 : 2], a * 4, b * 4, 4, 4); }
            if (name === 'ruin' && soft(tx / 3, ty / 3, 9) > 0.42) for (const [px, py, pw, ph] of [[0, 0, 9, 7], [10, 0, 6, 7], [0, 8, 5, 7], [6, 8, 10, 7]]) if (noise(i, px + py * 3) < 0.8) { box(c.floor[2], px, py, pw, ph); box(c.floor[1], px, py + ph, pw, 1); box(c.floor[1], px + pw, py, Math.min(1, T - px - pw), ph); }
            for (let k = 0; k < 2; k++) box(c.floor[1], Math.floor(noise(i, k + 2) * 14), Math.floor(noise(i, k + 7) * 14), 2, 1);
            const wet = this.wet(tx, ty);
            if (wet) {
                // 이웃한 물끼리는 이어지고 뭍 쪽 가장자리에만 거품을 준다
                const u = this.wet(tx, ty - 1), d = this.wet(tx, ty + 1), l = this.wet(tx - 1, ty), r = this.wet(tx + 1, ty), x0 = l ? 0 : 1, y0 = u ? 0 : 1;
                box('#1f6f88', x0, y0, (r ? T : T - 1) - x0, (d ? T : T - 1) - y0); box('#185a72', l ? 0 : 4, u ? 0 : 5, T - (l ? 0 : 4) - (r ? 0 : 4), T - (u ? 0 : 5) - (d ? 0 : 3));
                if (!u) box('#7fdfe6', 2, 1, 12, 1); if (!d) box('#7fdfe6', 2, 14, 12, 1); if (!l) box('#7fdfe6', 1, 2, 1, 12); if (!r) box('#7fdfe6', 14, 2, 1, 12);
                for (const [a, b, ox, oy] of [[u, l, 0, 0], [u, r, 1, 0], [d, l, 0, 1], [d, r, 1, 1]] as [boolean, boolean, number, number][]) if (!a && !b) box(c.floor[0], ox * 14, oy * 14, 2, 2);
            }
            // 벽 아래 그늘이 있어야 벽이 서 있는 것으로 읽힌다
            if (!open(-MAP_W) && at(-MAP_W) !== UNKNOWN) { box('rgba(0,0,0,.28)', 0, 0, T, 3); box('rgba(0,0,0,.14)', 0, 3, T, 2); }
            if (!open(-1) && at(-1) !== UNKNOWN) box('rgba(0,0,0,.16)', 0, 0, 2, T);
            const minis = wet ? [] : this.minis(name, i, tx, ty);
            for (const m of minis) if (!MINIS[m.id].sway) g.drawImage(small(m, c), x + m.x, y + m.y);
            const moving = minis.filter((m) => MINIS[m.id].sway || MINIS[m.id].glow);
            if (wet || moving.length) this.lives.set(i, { minis: moving, wet });
            return;
        }
        // 캘 수 없는 벽은 어디서나 같은 보라 회색 테두리로 알린다
        const rock = t === BEDROCK, top = rock ? ['#1d1b27', '#272433'] : c.top, face = rock ? ['#37334a', '#2a2738'] : c.face, rim = rock ? '#565070' : c.rim;
        box(top[0], 0, 0, T, T);
        for (let k = 0; k < 3; k++) { const w = 3 + Math.floor(noise(i, k + 60) * 4); box(top[1], 1 + Math.floor(noise(i, k + 2) * (14 - w)), 1 + Math.floor(noise(i, k + 7) * 12), w, 2); }
        if (open(MAP_W)) {
            if (INLAY[t]) { box(rim, 0, T - 1, T, 1); }
            else {
                box(face[0], 0, 8, T, 8); box(face[1], 0, 14, T, 2);
                if (name === 'ruin' && !rock) { box(face[1], 0, 9, T, 1); box(face[1], tx % 2 ? 2 : 11, 8, 2, 8); if (noise(i, 33) < 0.16) { box('#1B1410', 5, 9, 5, 5); box('#4a5f9a', 6, 10, 3, 3); } }
                else for (let k = 0; k < 2; k++) { const px = Math.floor(noise(i, k + 3) * 12); box(face[1], px, 10 + k * 2, 3, 1); box(face[1], px, 10, 1, 3); }
                box(rim, 0, 8, T, 1);
            }
        }
        if (open(-MAP_W)) box(rim, 0, 0, T, 1); if (open(-1)) box(rim, 0, 0, 1, T); if (open(1)) box(rim, 15, 0, 1, T);
        // 모서리를 2픽셀 깎아 네모 상자로 보이지 않게 한다
        for (const [dx, dy, ox, oy] of [[-1, -1, 0, 0], [1, -1, 1, 0], [-1, 1, 0, 1], [1, 1, 1, 1]]) if (open(dx) && open(dy * MAP_W) && open(dx + dy * MAP_W)) { box(c.floor[1], ox * 14, oy * 15, 2, 1); box(c.floor[1], ox * 15, oy * 14, 1, 2); }
        // 사람이 쌓은 벽은 테마와 상관없이 같은 모양이라 어디를 막았는지 바로 보인다
        if (t >= WALL_1) { g.drawImage(inlay(INLAY[t]), x, y); return; }
        const next = rock ? null : this.beyond(tx, ty);
        if (next && !INLAY[t] && t !== WOOD && t !== CRYSTAL && t !== GLOOM) {
            // 가장자리에 가까울수록 너머의 흙과 빛이 많이 배어 나온다
            const o = LOOKS[next.name], thick = 3 - next.deep;
            for (let k = 0; k < thick * 4; k++) { const w = 2 + Math.floor(noise(i, k + 140) * 4), a = Math.floor(noise(i, k + 150) * 13), b = Math.floor(noise(i, k + 160) * 13); box(k % 3 === 2 ? o.face[0] : o.floor[2], a, b, next.dy ? 2 : w, next.dy ? w : 2); }
            for (let k = 0; k < thick; k++) { const a = 2 + Math.floor(noise(i, k + 170) * 11), b = 2 + Math.floor(noise(i, k + 180) * 11); box(o.glow[k % o.glow.length], a, b, 2, 2); if (k) box(o.glow[0], a + (next.dx ? 2 : 0), b + (next.dy ? 2 : 0), next.dx ? 3 : 1, next.dy ? 3 : 1); }
        }
        if (INLAY[t]) g.drawImage(inlay(INLAY[t]), x, y);
        else for (const m of rock ? [] : this.minis(name, i, tx, ty)) { g.drawImage(small(m, c), x + m.x, y + m.y); }
        if (t === WOOD) for (const [bx, by, bw, bh] of [[2, 1, 3, 14], [11, 1, 3, 14], [1, 3, 14, 3]]) { box('#1B1410', bx - 1, by - 1, bw + 2, bh + 2); box('#C08A4E', bx, by, bw, bh); box('#8A5A2B', bx + (bw > 4 ? 0 : bw - 1), by + (bw > 4 ? bh - 1 : 0), bw > 4 ? bw : 1, bw > 4 ? 1 : bh); }
        if (t === CRYSTAL) for (const [bx, by, bh] of [[3, 5, 8], [7, 2, 12], [11, 6, 7]]) { box('#1B1410', bx - 1, by - 1, 5, bh + 2); box('#B57BEA', bx, by, 3, bh); box('#F0D9FF', bx, by, 1, bh - 2); }
        if (t === GLOOM) for (const [bx, by, bw] of [[3, 3, 4], [9, 6, 4], [4, 10, 3]]) { box('#0A1620', bx - 1, by - 1, bw + 2, bw + 2); box('#2FA89B', bx, by, bw, bw); box(GLINT, bx, by, bw - 1, 1); box(GLINT, bx, by, 1, bw - 1); }
        if (t === ORE) for (let k = 0; k < 4; k++) { const ox = 2 + Math.floor(noise(i, k + 30) * 10), oy = 2 + Math.floor(noise(i, k + 50) * 10); box('#1B1410', ox - 1, oy - 1, 4, 4); box('#FFD34D', ox, oy, 2, 2); box('#FFF8E7', ox, oy, 1, 1); }
    }

    /** 장식은 벽 옆과 덩어리로 모은다. 가운데는 비워야 싸움과 경고가 보인다 */
    minis(name: theme, i: number, tx: number, ty: number): mini[] {
        const wall = (d: number) => { const t = this.known.get(i + d); return t !== FLOOR && t !== UNKNOWN; }, out: mini[] = [], rules = RULES[name];
        if (this.known.get(i) !== FLOOR) {
            if (this.known.get(i + MAP_W) !== FLOOR) return out;
            rules.wall.forEach(([id, rate], k) => { if (!out.length && noise(i, 110 + k) < rate) out.push({ id, flip: noise(i, 120 + k) < 0.5, x: Math.floor(noise(i, 130 + k) * (17 - MINIS[id].art[0].length)), y: 8 }); });
            return out;
        }
        const side = wall(-MAP_W) || wall(MAP_W) || wall(-1) || wall(1), corner = wall(-MAP_W) && (wall(-1) || wall(1)), left = wall(-1);
        rules.floor.forEach(([id, where, rate], k) => {
            const odds = where === 'corner' ? (corner ? rate : 0) : where === 'side' ? (side ? rate : rate * 0.15) : where === 'lump' ? (soft(tx / 2.6, ty / 2.6, 30 + k) > 0.56 ? rate : rate * 0.08) : rate;
            if (out.length >= 2 || noise(i, 70 + k) >= odds) return;
            const w = MINIS[id].art[0].length, h = MINIS[id].art.length;
            out.push(where === 'corner' ? { id, flip: !left, x: left ? 0 : 16 - w, y: 0 } : { id, flip: noise(i, 90 + k) < 0.5, x: Math.floor(noise(i, 80 + k) * (17 - w)), y: Math.floor(noise(i, 85 + k) * (17 - h)) });
        });
        return out;
    }
}

const masks = new Map<string, HTMLCanvasElement>();
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], LEVELS = [0, 0.16, 0.34, 0.66, 0.84, 1];
/** 불빛이 어둠을 걷는 무늬. 점묘로 끊어 픽셀 그림과 어울리게 하고, 안전한 반경에서만 눈에 띄게 한 단 떨어진다 */
export function light_mask(r: number, safe: boolean) {
    const size = Math.round(r * T), key = `${size}:${safe}`, hit = masks.get(key);
    if (hit) return hit;
    const half = Math.ceil(size * 1.45), c = document.createElement('canvas');
    c.width = c.height = half * 2;
    const g = c.getContext('2d')!, img = g.createImageData(half * 2, half * 2);
    for (let y = 0; y < half * 2; y++) for (let x = 0; x < half * 2; x++) {
        const d = Math.hypot(x + 0.5 - half, y + 0.5 - half) / size, a = (d < 1 ? 1 - Math.max(0, d - 0.55) / 0.45 * 0.34 : Math.max(0, 0.36 * (1 - (d - 1) / 0.45))) * (safe ? 1 : 0.78);
        let k = 0;
        while (k < 4 && LEVELS[k + 1] <= a) k++;
        const mix = (a - LEVELS[k]) / (LEVELS[k + 1] - LEVELS[k]);
        img.data[(y * half * 2 + x) * 4 + 3] = (mix > (BAYER[(y % 4) * 4 + x % 4] + 0.5) / 16 ? LEVELS[k + 1] : LEVELS[k]) * 255;
    }
    g.putImageData(img, 0, 0);
    masks.set(key, c);
    return c;
}
