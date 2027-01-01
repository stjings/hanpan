import type { game_ctx, player } from './types.ts';

/** 거리 단위는 모두 '칸', 시간 단위는 '초'다 */
export const MAP_W = 44;
export const MAP_H = 32;
export const TICK_HZ = 15;
export const LANTERN_SEATS = 4;
export const FLOOR = 0, DIRT = 1, ORE = 2, BEDROCK = 3, UNKNOWN = 9;
export const PLAYER_HP = 100;
export const PLAYER_SPEED = 4.2;
export const LIGHT_TORCH = 5;
export const LIGHT_CAMP = 6;
/** 혼자 든 등불은 앞만 비출 뿐 몸을 지켜 주지 못한다. 둘이 모여야 안전한 빛이 된다 */
export const LIGHT_ALONE = 3.2;
export const LIGHT_MERGED = 5.5;
export const MERGE_RANGE = 3.5;
export const TORCH_COST = 8;
export const HEARTH_S = 4;
export const REVIVE_S = 2.5;
export const BLEED_S = 25;

const BODY = 0.3;
const START_TORCHES = 3;
const DARK_GRACE_S = 2;
const DARK_DRAIN = 3;
const DARK_RAMP = 1;
const DARK_MAX = 12;
const LIGHT_HEAL = 3;
const SWING_S = 0.35;
const SWING_DAMAGE = 10;
const SWING_RANGE = 1.7;
const USE_RANGE = 1.6;
const DIG_HITS: Record<number, number> = { [DIRT]: 3, [ORE]: 5 };
const ORE_VEIN = 4;
const SHARE_EQUAL = 0.7;
const REVIVE_HP = 40;
const WAKE_RANGE = 5.5;
const NOISE_RANGE = 5;
const HEARTH_WAKE_RANGE = 14;
const PATH_REFRESH_S = 0.4;

export type mob_kind = 'slime' | 'bat';
export const MOBS: Record<mob_kind, { hp: number; speed: number; damage: number; cooldown: number; ore: number }> = {
    slime: { hp: 40, speed: 2.1, damage: 11, cooldown: 1, ore: 6 },
    bat: { hp: 20, speed: 3.5, damage: 7, cooldown: 0.8, ore: 4 },
};

export interface miner extends player {
    x: number; y: number; dx: number; dy: number; face_x: number; face_y: number;
    hp: number; status: 'ok' | 'down' | 'dead'; away: boolean;
    attack: boolean; use: boolean; swing: number; dark: number; safe: boolean;
    bleed: number; revive: number; ore: number; torches: number;
    stats: { damage: number; dug: number; rescued: number; kills: number };
}
export interface mob { id: number; kind: mob_kind; x: number; y: number; hp: number; max: number; awake: boolean; cooldown: number; hurt: Record<string, number> }
export interface point { x: number; y: number }
export interface lantern_event { e: string; x: number; y: number; n?: number; id?: string }
export interface lantern_state {
    phase: 'play' | 'clear' | 'dead'; time: number; tiles: number[]; cracks: Record<number, number>;
    /** 파티가 마지막으로 본 모습. 안 보이는 곳에서 바뀐 것은 다시 가 봐야 안다 */
    known: number[]; miners: miner[]; mobs: mob[]; torches: point[]; camp: point;
    hearth: point & { progress: number; found: boolean; woke: boolean };
    path: number[]; path_at: number;
    seen: boolean[]; changed: number[]; events: lantern_event[];
}

export const tile_at = (x: number, y: number) => Math.floor(y) * MAP_W + Math.floor(x);
const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
const gap = (a: point, b: point) => Math.hypot(a.x - b.x, a.y - b.y);
const center = (i: number): point => ({ x: (i % MAP_W) + 0.5, y: Math.floor(i / MAP_W) + 0.5 });

// ---- 지도 ----

function carve(tiles: number[], c: point, r: number) {
    for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) if (Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) <= r) tiles[y * MAP_W + x] = FLOOR;
}

/** 안쪽 벽은 모두 캘 수 있다. 그래서 길이 이어지는지 검사하지 않아도 절대 갇히지 않는다 */
function make_map(rng: () => number) {
    let tiles: number[] = Array.from({ length: MAP_W * MAP_H }, () => (rng() < 0.53 ? DIRT : FLOOR));
    const edge = (x: number, y: number) => x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
    for (let pass = 0; pass < 4; pass++) {
        const old = tiles;
        tiles = old.map((_, i) => {
            const x = i % MAP_W, y = Math.floor(i / MAP_W);
            let walls = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inside(x + dx, y + dy) || old[(y + dy) * MAP_W + x + dx] !== FLOOR) walls++;
            return walls >= 5 ? DIRT : FLOOR;
        });
    }
    const spot = (): point => ({ x: 5.5 + Math.floor(rng() * (MAP_W - 10)), y: 5.5 + Math.floor(rng() * (MAP_H - 10)) });
    let camp = { x: 5.5, y: 5.5 }, hearth = { x: 29.5, y: 20.5 };
    for (let i = 0; i < 200; i++) {
        const a = spot(), b = spot();
        if (gap(a, b) >= 23 && gap(a, b) <= 29) { camp = a; hearth = b; break; }
    }
    carve(tiles, camp, 3);
    carve(tiles, hearth, 2.5);
    tiles = tiles.map((t, i) => (edge(i % MAP_W, Math.floor(i / MAP_W)) ? BEDROCK : t === DIRT && rng() < 0.1 ? ORE : t));
    return { tiles, camp, hearth };
}

export function create_lantern(players: player[], ctx: game_ctx): lantern_state {
    const { tiles, camp, hearth } = make_map(ctx.rng);
    const s: lantern_state = {
        phase: 'play', time: 0, tiles, cracks: {}, known: tiles.map(() => UNKNOWN), miners: [], mobs: [], torches: [], camp,
        hearth: { ...hearth, progress: 0, found: false, woke: false },
        path: [], path_at: 0, seen: [], changed: [], events: [],
    };
    for (const p of players) add_miner(s, p);
    // 사람이 늘면 수와 체력만 올린다. 공격력까지 올리면 한 번 실수로 끝나 버린다
    const crowd = players.length - 1;
    const spots = tiles.map((t, i) => ({ t, p: center(i) })).filter(({ t, p }) => t === FLOOR && gap(p, camp) > 9).map(({ p }) => p);
    for (let i = 0; i < 14 + crowd * 5 && spots.length; i++) {
        const p = spots.splice(Math.floor(ctx.rng() * spots.length), 1)[0];
        const kind: mob_kind = ctx.rng() < 0.6 ? 'slime' : 'bat';
        const hp = Math.round(MOBS[kind].hp * (1 + crowd * 0.35));
        s.mobs.push({ id: i + 1, kind, ...p, hp, max: hp, awake: false, cooldown: 0, hurt: {} });
    }
    look(s);
    return s;
}

export function add_miner(s: lantern_state, p: player) {
    const turn = s.miners.length * Math.PI / 2;
    s.miners.push({
        ...p, x: s.camp.x + Math.cos(turn) * 1.3, y: s.camp.y + Math.sin(turn) * 1.3, dx: 0, dy: 0, face_x: 1, face_y: 0,
        hp: PLAYER_HP, status: 'ok', away: false, attack: false, use: false, swing: 0, dark: 0, safe: true,
        bleed: 0, revive: 0, ore: 0, torches: START_TORCHES, stats: { damage: 0, dug: 0, rescued: 0, kills: 0 },
    });
}

// ---- 이동. 브라우저도 내 캐릭터를 미리 움직일 때 같은 함수를 쓴다 ----

const solid = (tiles: number[], x: number, y: number) => !inside(x, y) || tiles[tile_at(x, y)] !== FLOOR;
const fits = (tiles: number[], x: number, y: number) =>
    !solid(tiles, x - BODY, y - BODY) && !solid(tiles, x + BODY, y - BODY) && !solid(tiles, x - BODY, y + BODY) && !solid(tiles, x + BODY, y + BODY);

export function walk(tiles: number[], p: point, dx: number, dy: number, dist: number) {
    const len = Math.hypot(dx, dy);
    if (!len) return;
    const mx = dx / len * dist, my = dy / len * dist;
    const ok_x = mx !== 0 && fits(tiles, p.x + mx, p.y);
    if (ok_x) p.x += mx;
    const ok_y = my !== 0 && fits(tiles, p.x, p.y + my);
    if (ok_y) p.y += my;
    // 한 칸짜리 굴 입구 모서리에 걸리면 답답하다. 앞 칸이 비어 있으면 입구 가운데로 슬쩍 밀어 준다
    if (ok_x || ok_y) return;
    const slide = (from: number) => { const to = Math.floor(from) + 0.5 - from; return Math.sign(to) * Math.min(Math.abs(to), dist); };
    if (mx && !solid(tiles, p.x + Math.sign(mx) * 0.9, p.y)) { const d = slide(p.y); if (fits(tiles, p.x, p.y + d)) p.y += d; }
    else if (my && !solid(tiles, p.x, p.y + Math.sign(my) * 0.9)) { const d = slide(p.x); if (fits(tiles, p.x + d, p.y)) p.x += d; }
}

// ---- 빛과 시야 ----

const active = (s: lantern_state) => s.miners.filter((m) => m.status === 'ok' && !m.away);

function clear_line(tiles: number[], a: point, b: point) {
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
const roomy_line = (tiles: number[], a: point, b: point) => [[-BODY, -BODY], [BODY, -BODY], [-BODY, BODY], [BODY, BODY]].every(([x, y]) => clear_line(tiles, { x: a.x + x, y: a.y + y }, { x: b.x + x, y: b.y + y }));
export const merged = (s: lantern_state, m: miner) => active(s).some((o) => o !== m && gap(o, m) <= MERGE_RANGE && clear_line(s.tiles, m, o));

const fixed_lights = (s: lantern_state) => [{ ...s.camp, r: LIGHT_CAMP }, ...s.torches.map((t) => ({ ...t, r: LIGHT_TORCH }))];
const is_lit = (s: lantern_state, p: point) => fixed_lights(s).some((l) => gap(l, p) <= l.r && clear_line(s.tiles, l, p));

function look(s: lantern_state) {
    s.seen = s.tiles.map(() => s.phase === 'clear');
    const lights = [...fixed_lights(s), ...active(s).map((m) => ({ x: m.x, y: m.y, r: merged(s, m) ? LIGHT_MERGED : LIGHT_ALONE }))];
    for (const l of lights) {
        for (let y = Math.max(0, Math.floor(l.y - l.r)); y <= Math.min(MAP_H - 1, l.y + l.r); y++) {
            for (let x = Math.max(0, Math.floor(l.x - l.r)); x <= Math.min(MAP_W - 1, l.x + l.r); x++) {
                const i = y * MAP_W + x, c = { x: x + 0.5, y: y + 0.5 };
                if (!s.seen[i] && gap(c, l) <= l.r && clear_line(s.tiles, l, c)) s.seen[i] = true;
            }
        }
    }
    s.seen.forEach((v, i) => { if (v && s.known[i] !== s.tiles[i]) { s.known[i] = s.tiles[i]; s.changed.push(i); } });
    if (s.seen[tile_at(s.hearth.x, s.hearth.y)]) s.hearth.found = true;
}

// ---- 행동 ----

/** 브라우저가 보낸 값은 믿지 않는다. 방향은 -1, 0, 1 로만 바꿔서 받는다 */
export function input_lantern(s: lantern_state, id: string, a: any) {
    const m = s.miners.find((p) => p.id === id);
    if (!m || !a || typeof a !== 'object') return;
    if (a.type === 'torch') return plant(s, m);
    if (a.type !== 'keys') return;
    m.dx = Math.sign(Number(a.dx)) || 0;
    m.dy = Math.sign(Number(a.dy)) || 0;
    m.attack = a.attack === true;
    m.use = a.use === true;
}

function plant(s: lantern_state, m: miner) {
    if (s.phase !== 'play' || m.status !== 'ok' || m.away) return;
    if (s.torches.some((t) => gap(t, m) < 1)) return;
    if (m.torches > 0) m.torches--;
    else if (m.ore >= TORCH_COST) m.ore -= TORCH_COST;
    else return;
    s.torches.push({ x: m.x, y: m.y });
    s.events.push({ e: 'torch', x: m.x, y: m.y });
}

/** 기여가 아무리 커도 70%는 똑같이 나눈다. 잘하는 사람만 강해져 격차가 벌어지는 것을 막는다 */
function share(s: lantern_state, ore: number, effort: Record<string, number>, at: point) {
    const team = s.miners.filter((m) => m.status !== 'dead' && !m.away);
    const total = team.reduce((n, m) => n + (effort[m.id] ?? 0), 0);
    for (const m of team) m.ore += ore * (total ? SHARE_EQUAL / team.length + (1 - SHARE_EQUAL) * (effort[m.id] ?? 0) / total : 1 / team.length);
    s.events.push({ e: 'ore', x: at.x, y: at.y, n: ore });
}

function wake(s: lantern_state, at: point, range: number) {
    for (const o of s.mobs) if (!o.awake && gap(o, at) <= range) o.awake = true;
}

function swing(s: lantern_state, m: miner) {
    m.swing = SWING_S;
    const foe = s.mobs.filter((o) => gap(o, m) <= SWING_RANGE && clear_line(s.tiles, m, o)).sort((a, b) => gap(a, m) - gap(b, m))[0];
    if (foe) {
        const d = gap(foe, m) || 1;
        m.face_x = (foe.x - m.x) / d; m.face_y = (foe.y - m.y) / d;
        const dealt = Math.min(SWING_DAMAGE, foe.hp);
        foe.hp -= dealt; foe.awake = true;
        foe.hurt[m.id] = (foe.hurt[m.id] ?? 0) + dealt;
        m.stats.damage += dealt;
        walk(s.tiles, foe, m.face_x, m.face_y, 0.45);
        s.events.push({ e: 'hit', x: foe.x, y: foe.y, n: dealt });
        if (foe.hp > 0) return;
        m.stats.kills++;
        s.mobs = s.mobs.filter((o) => o !== foe);
        s.events.push({ e: 'kill', x: foe.x, y: foe.y });
        share(s, MOBS[foe.kind].ore, foe.hurt, foe);
        return;
    }
    const sx = Math.abs(m.face_x) > 0.3 ? Math.sign(m.face_x) : 0, sy = Math.abs(m.face_y) > 0.3 ? Math.sign(m.face_y) : 0;
    // 대각선을 볼 때는 바로 옆 벽부터 캔다. 모서리만 뚫리면 몸이 지나가지 못한다
    const aim = [[sx, 0], [0, sy], [sx, sy]].filter(([x, y]) => x || y).map(([x, y]) => tile_at(m.x + x * 0.9, m.y + y * 0.9)).find((i) => DIG_HITS[s.tiles[i]]);
    if (aim === undefined) return;
    const at = center(aim);
    s.cracks[aim] = (s.cracks[aim] ?? 0) + 1;
    wake(s, at, NOISE_RANGE);
    s.events.push({ e: 'dig', x: at.x, y: at.y });
    if (s.cracks[aim] < DIG_HITS[s.tiles[aim]]) return;
    const vein = s.tiles[aim] === ORE;
    s.tiles[aim] = FLOOR;
    delete s.cracks[aim];
    m.stats.dug++;
    s.path_at = 0;
    s.events.push({ e: 'break', x: at.x, y: at.y });
    if (vein) share(s, ORE_VEIN, { [m.id]: 1 }, at);
}

// ---- 시간 ----

/** 모든 몬스터가 같은 '사람까지의 거리 지도'를 본다. 몬스터마다 길을 찾으면 수가 늘 때 느려진다 */
function find_path(s: lantern_state) {
    const dist = s.tiles.map(() => Infinity);
    const queue = active(s).map((m) => tile_at(m.x, m.y));
    for (const i of queue) dist[i] = 0;
    for (let q = 0; q < queue.length; q++) {
        const i = queue[q];
        for (const n of [i - 1, i + 1, i - MAP_W, i + MAP_W]) if (s.tiles[n] === FLOOR && dist[n] === Infinity) { dist[n] = dist[i] + 1; queue.push(n); }
    }
    return dist;
}

function move_mob(s: lantern_state, o: mob, dt: number) {
    const prey = active(s).sort((a, b) => gap(a, o) - gap(b, o))[0];
    o.cooldown = Math.max(0, o.cooldown - dt);
    if (!prey) return;
    if (!o.awake) { if (gap(prey, o) <= WAKE_RANGE && clear_line(s.tiles, o, prey)) o.awake = true; return; }
    const kind = MOBS[o.kind], near = gap(prey, o);
    if (near <= 0.9) {
        if (o.cooldown) return;
        o.cooldown = kind.cooldown;
        prey.hp -= kind.damage;
        s.events.push({ e: 'hurt', x: prey.x, y: prey.y, n: kind.damage, id: prey.id });
        return;
    }
    let to: point = prey;
    if (!roomy_line(s.tiles, o, prey)) {
        const i = tile_at(o.x, o.y);
        const best = [i - 1, i + 1, i - MAP_W, i + MAP_W].sort((a, b) => (s.path[a] ?? Infinity) - (s.path[b] ?? Infinity))[0];
        if (!Number.isFinite(s.path[best] ?? Infinity)) return;
        to = center(best);
    }
    walk(s.tiles, o, to.x - o.x, to.y - o.y, Math.min(kind.speed * dt, gap(to, o)));
    // 한 점에 겹치면 몇 마리인지 알 수 없어서 서로 조금 밀어낸다
    for (const other of s.mobs) if (other !== o && gap(other, o) < 0.6) walk(s.tiles, o, o.x - other.x || 0.1, o.y - other.y || 0.1, dt);
}

function hold_use(s: lantern_state, dt: number) {
    const hands = active(s).filter((m) => m.use && !m.dx && !m.dy);
    for (const d of s.miners) {
        if (d.status !== 'down') continue;
        const medic = hands.find((m) => gap(m, d) <= USE_RANGE);
        d.revive = medic ? d.revive + dt : 0;
        if (!medic) continue;
        if (d.revive < REVIVE_S) continue;
        d.status = 'ok'; d.hp = REVIVE_HP; d.dark = 0; d.revive = 0;
        medic.stats.rescued++;
        s.events.push({ e: 'revive', x: d.x, y: d.y, id: d.id });
    }
    // 여럿이 함께 붙으면 그만큼 빨리 켜진다
    const fire = hands.filter((m) => gap(m, s.hearth) <= USE_RANGE && !s.miners.some((d) => d.status === 'down' && gap(d, m) <= USE_RANGE)).length;
    s.hearth.progress = Math.max(0, s.hearth.progress + (fire ? fire * dt : -dt * 0.5));
    if (fire && !s.hearth.woke) { s.hearth.woke = true; wake(s, s.hearth, HEARTH_WAKE_RANGE); s.events.push({ e: 'roar', x: s.hearth.x, y: s.hearth.y }); }
    if (s.hearth.progress >= HEARTH_S) { s.phase = 'clear'; s.mobs = []; s.events.push({ e: 'clear', x: s.hearth.x, y: s.hearth.y }); }
}

export function tick_lantern(s: lantern_state, dt: number) {
    if (s.phase !== 'play') return;
    s.time += dt;
    for (const m of active(s)) {
        if (m.dx || m.dy) { m.face_x = m.dx; m.face_y = m.dy; walk(s.tiles, m, m.dx, m.dy, PLAYER_SPEED * dt); }
        m.swing = Math.max(0, m.swing - dt);
        if (m.attack && !m.swing) swing(s, m);
        const lit = is_lit(s, m);
        m.safe = lit || merged(s, m);
        if (m.safe) { m.dark = 0; if (lit) m.hp = Math.min(PLAYER_HP, m.hp + LIGHT_HEAL * dt); }
        else { m.dark += dt; if (m.dark > DARK_GRACE_S) m.hp -= Math.min(DARK_MAX, DARK_DRAIN + (m.dark - DARK_GRACE_S) * DARK_RAMP) * dt; }
    }
    if (s.time >= s.path_at) { s.path = find_path(s); s.path_at = s.time + PATH_REFRESH_S; }
    for (const o of s.mobs) move_mob(s, o, dt);
    for (const m of s.miners) {
        if (m.status === 'down') { m.bleed -= dt; if (m.bleed <= 0) { m.status = 'dead'; s.events.push({ e: 'dead', x: m.x, y: m.y, id: m.id }); } }
        else if (m.status === 'ok' && m.hp <= 0) { m.hp = 0; m.status = 'down'; m.bleed = BLEED_S; m.revive = 0; s.events.push({ e: 'down', x: m.x, y: m.y, id: m.id }); }
    }
    hold_use(s, dt);
    // 멀쩡한 사람이 새로고침하느라 잠깐 끊긴 것일 수 있다. 그때는 쓰러진 사람의 남은 시간만큼 기다려 준다
    const here = s.miners.filter((m) => !m.away);
    const hopeless = s.miners.every((m) => m.status !== 'ok') || here.every((m) => m.status === 'dead');
    if (s.phase === 'play' && here.length && hopeless) s.phase = 'dead';
    look(s);
}

// ---- 보기 ----

const DIRS = ['동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽', '북쪽', '북동쪽'];
const short = (n: number) => Math.round(n * 100) / 100;

/** 어둠 속 몬스터와 화로는 아예 담지 않는다. 화면에서만 가리면 개발자 도구로 다 보인다 */
export function view_lantern(s: lantern_state, id: string) {
    const me = s.miners.find((m) => m.id === id);
    const visible = (p: point) => s.seen[tile_at(p.x, p.y)];
    const angle = me ? Math.atan2(s.hearth.y - me.y, s.hearth.x - me.x) : 0;
    return {
        phase: s.phase, time: short(s.time), camp: s.camp, torches: s.torches.map((t) => ({ x: short(t.x), y: short(t.y) })),
        hearth: s.hearth.found ? { x: s.hearth.x, y: s.hearth.y, progress: short(s.hearth.progress) } : null,
        hint: DIRS[(Math.round(angle / (Math.PI / 4)) + 8) % 8],
        miners: s.miners.map((m) => ({
            id: m.id, name: m.name, color: m.color, x: short(m.x), y: short(m.y), fx: short(m.face_x), fy: short(m.face_y), moving: !!(m.dx || m.dy),
            hp: Math.ceil(m.hp), status: m.status, away: m.away, swing: short(m.swing), safe: m.safe, merged: m.status === 'ok' && !m.away && merged(s, m), bleed: Math.ceil(m.bleed), revive: short(m.revive),
            ore: Math.floor(m.ore), torches: m.torches, stats: m.stats,
        })),
        mobs: s.mobs.filter(visible).map((o) => ({ id: o.id, kind: o.kind, x: short(o.x), y: short(o.y), hp: o.hp, max: o.max, awake: o.awake })),
        cracks: Object.entries(s.cracks).filter(([i]) => s.seen[+i]).map(([i, n]) => [+i, n]),
        events: s.events.filter((e) => e.id || visible(e)).map((e) => ({ ...e, x: short(e.x), y: short(e.y) })),
    };
}
export type lantern_view = ReturnType<typeof view_lantern>;
