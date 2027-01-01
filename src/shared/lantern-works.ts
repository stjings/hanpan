/** 사람이 세우고 움직이는 것들: 쌓는 벽, 포탑, 수레와 레일, 접수방, 탐지기, 쏟아진 광석, 등에 메는 등불, 코스튬, 감정 표현 */
import type { rng } from './types.ts';
import { BEDROCK, FLOOR, NONE, ROOM, SEAL, WALL_1, around, center, clear_line, gap, room_at, room_spot, solid, tile_at, walk, type point } from './lantern-world.ts';
import { roll_item, type element } from './lantern-items.ts';
import { USE_RANGE, active, add_mob, break_tile, close_by, damage_scale, drop_unique, floor_at, give_item, hurt_mob, is_boss, light_hearth, log, open_room, set_tile, share, theme_at, wake, type hearth, type lantern_state, type miner, type mob, type mob_kind } from './lantern.ts';

// ---- 짓기 ----

/** 1단계는 보통 몬스터, 2단계는 보스, 3단계는 상위 보스까지 막는다 */
export const BUILDS: { id: string; name: string; text: string; wall?: 1 | 2 | 3; tower?: tower_kind; cost: { ore?: number; wood?: number; gel?: number; crystal?: number } }[] = [
    { id: 'wall_1', name: '나무 방벽', text: '보통 몬스터를 막는다', wall: 1, cost: { wood: 1 } },
    { id: 'wall_2', name: '돌벽', text: '보스까지 막는다', wall: 2, cost: { ore: 8, wood: 2 } },
    { id: 'wall_3', name: '수정 강철벽', text: '상위 보스까지 막는다', wall: 3, cost: { ore: 12, crystal: 1 } },
    { id: 'tower_bolt', name: '화살 포탑', text: '멀리 있는 적을 하나씩 쏜다', tower: 'bolt', cost: { ore: 12, wood: 4 } },
    { id: 'tower_fire', name: '화염 포탑', text: '둘레의 적을 한꺼번에 태운다', tower: 'fire', cost: { ore: 14, gel: 4 } },
    { id: 'tower_ice', name: '얼음 포탑', text: '둘레의 적을 느리게 한다', tower: 'ice', cost: { ore: 10, crystal: 1 } },
];
export type tower_kind = 'bolt' | 'fire' | 'ice';
export const TOWERS: Record<tower_kind, { range: number; every: number; power: number; element: element; hp: number }> = {
    bolt: { range: 6.5, every: 0.7, power: 0.9, element: 'none', hp: 90 }, fire: { range: 2.8, every: 0.7, power: 0.7, element: 'fire', hp: 130 }, ice: { range: 4, every: 0.7, power: 0.25, element: 'ice', hp: 110 },
};
/** 사람마다 이만큼만 세운다. 끝없이 세우면 세워 두고 구경만 하게 된다 */
export const TOWER_MAX = 4;
const BUILD_WAIT_S = 0.6;
const WALL_HALF = 2;
/** 막힌 몬스터가 이만큼 두드리면 무너진다 */
const WALL_HITS = [0, 6, 10, 16];
export interface tower extends point { id: number; kind: tower_kind; hp: number; max: number; owner: string; tick: number }
export const wall_level = (t: number) => (t >= WALL_1 && t < WALL_1 + 3 ? t - WALL_1 + 1 : 0);
/** 이 몬스터가 부술 수 있는 가장 높은 벽 */
const breaker = (kind: mob_kind) => (kind === 'boss_warden' ? 2 : is_boss(kind) || kind === 'ogre' ? 1 : 0);
/** 길이 막혀도 벽을 헐며 다가오는 것들 */
export const breaks = (kind: mob_kind) => kind === 'mole' || breaker(kind) > 0;

function pay(m: miner, cost: { ore?: number; wood?: number; gel?: number; crystal?: number }): string | null {
    const names = { ore: '광석', wood: '나무', gel: '점액', crystal: '수정' } as const, keys = Object.keys(names) as (keyof typeof names)[];
    const short = keys.find((k) => m[k] < (cost[k] ?? 0));
    if (short) return `${names[short]} ${cost[short]}개가 필요해요.${short === 'wood' ? ' 벽에 박힌 나무와 뿌리를 캐 보세요.' : ''}`;
    for (const k of keys) m[k] -= cost[k] ?? 0;
    m.rev++;
    return null;
}

/** 발밑에 벽을 떨어뜨리고 바라보는 쪽으로 한 칸 물러선다. 굴의 너비만큼 옆으로도 이어 쌓는다 */
export function build(s: lantern_state, m: miner): string | null {
    const b = BUILDS[m.build];
    if (m.status !== 'ok' || m.away || m.held > 0 || m.build_wait > 0) return null;
    const flat = Math.abs(m.face_x) >= Math.abs(m.face_y), fx = flat ? Math.sign(m.face_x) || 1 : 0, fy = flat ? 0 : Math.sign(m.face_y) || 1, cx = Math.floor(m.x), cy = Math.floor(m.y);
    const taken = (x: number, y: number) => { const p = { x: x + 0.5, y: y + 0.5 }; return solid(s.tiles, p.x, p.y) || [...s.hearths, ...s.chests.filter((c) => !c.open), ...s.finds, ...s.towers, ...s.carts, ...s.forts, ...s.vaults.flatMap((v) => v.plates)].some((o) => gap(o, p) < 0.8) || gap(s.camp, p) < 1.5; };
    if (b.tower) {
        const x = cx + fx, y = cy + fy;
        if (taken(x, y)) return '앞이 비어 있어야 세울 수 있어요.';
        const no = pay(m, b.cost);
        if (no) return no;
        const mine = s.towers.filter((t) => t.owner === m.id);
        if (mine.length >= TOWER_MAX) { s.towers = s.towers.filter((t) => t !== mine[0]); s.events.push({ e: 'smash', x: mine[0].x, y: mine[0].y, k: 'tower' }); }
        const hp = Math.round(TOWERS[b.tower].hp * damage_scale(floor_at(s, m)));
        s.towers.push({ id: s.seq++, kind: b.tower, x: x + 0.5, y: y + 0.5, hp, max: hp, owner: m.id, tick: 0.3 });
        m.build_wait = BUILD_WAIT_S;
        s.events.push({ e: 'build', x: x + 0.5, y: y + 0.5, k: b.id, id: 'all' });
        return null;
    }
    // 앞이 막혔으면 뒤에 쌓는다. 어느 쪽이든 몸이 벽에 끼지 않아야 한다
    const ahead = !solid(s.tiles, cx + 0.5 + fx, cy + 0.5 + fy), base = ahead ? { x: cx, y: cy } : { x: cx - fx, y: cy - fy }, spots: [number, number][] = [];
    const busy = (x: number, y: number) => s.miners.some((o) => o !== m && o.status !== 'dead' && Math.abs(o.x - x - 0.5) < 0.82 && Math.abs(o.y - y - 0.5) < 0.82) || s.mobs.some((o) => Math.abs(o.x - x - 0.5) < 0.82 && Math.abs(o.y - y - 0.5) < 0.82);
    if (taken(base.x, base.y) || busy(base.x, base.y)) return '여기에는 벽을 쌓을 수 없어요.';
    spots.push([base.x, base.y]);
    for (const turn of [-1, 1]) for (let k = 1; k <= WALL_HALF; k++) { const x = base.x + (flat ? 0 : k * turn), y = base.y + (flat ? k * turn : 0); if (taken(x, y) || busy(x, y)) break; spots.push([x, y]); }
    const no = pay(m, b.cost);
    if (no) return no;
    if (ahead) { m.x = cx + 0.5 + fx; m.y = cy + 0.5 + fy; } else { m.x = cx + 0.5; m.y = cy + 0.5; }
    for (const [x, y] of spots) { const i = tile_at(x, y); set_tile(s, i, WALL_1 + b.wall! - 1); delete s.cracks[i]; s.events.push({ e: 'build', x: x + 0.5, y: y + 0.5, k: b.id, id: 'all' }); }
    s.path_at = 0; m.build_wait = BUILD_WAIT_S;
    return null;
}

/** 사람에게 가는 길이 벽으로 막혔을 때 몬스터가 하는 일. 두더지는 흙만 파고, 벽은 그 단계를 이기는 놈만 부순다 */
export function gnaw(s: lantern_state, rng: rng, o: mob, prey: point, dt: number): boolean {
    const dx = prey.x - o.x, dy = prey.y - o.y, flat = Math.abs(dx) >= Math.abs(dy), side = is_boss(o.kind) ? 1.3 : 0.8, strong = breaker(o.kind);
    for (const [ax, ay] of flat ? [[Math.sign(dx), 0], [0, Math.sign(dy)]] : [[0, Math.sign(dy)], [Math.sign(dx), 0]]) {
        if (!ax && !ay) continue;
        const i = tile_at(o.x + ax * side, o.y + ay * side), t = s.tiles.get(i), level = wall_level(t);
        if (t === FLOOR || t === NONE || t === SEAL || t === BEDROCK) continue;
        if (level ? level > strong : o.kind !== 'mole') continue;
        s.cracks[i] = (s.cracks[i] ?? 0) + dt * (is_boss(o.kind) ? 4 : o.kind === 'mole' ? 1.6 : 2.5);
        if (rng() < dt * 5) s.events.push({ e: 'dig', ...center(i) });
        if (s.cracks[i] >= (level ? WALL_HITS[level] : 3)) { set_tile(s, i, FLOOR); delete s.cracks[i]; s.path_at = 0; s.events.push({ e: 'break', ...center(i) }); }
        return true;
    }
    return false;
}

function run_towers(s: lantern_state, rng: rng, dt: number) {
    for (const t of s.towers) {
        if (!close_by(s, t)) continue;
        const d = TOWERS[t.kind], owner = s.miners.find((m) => m.id === t.owner);
        if (!owner || (t.tick -= dt) > 0) continue;
        const foes = s.mobs.filter((o) => gap(o, t) <= d.range + (is_boss(o.kind) ? 0.7 : 0) && (o.awake || gap(o, t) < 3) && clear_line(s.tiles, t, o)).sort((a, b) => gap(a, t) - gap(b, t));
        t.tick = foes.length ? d.every : 0.15;
        for (const o of t.kind === 'bolt' ? foes.slice(0, 1) : foes) {
            if (t.kind === 'bolt') s.events.push({ e: 'shot', x: t.x, y: t.y, x2: o.x, y2: o.y });
            if (t.kind === 'ice') o.slow = 1;
            hurt_mob(s, rng, o, 10 * d.power, owner, d.element);
        }
        if (foes.length && t.kind !== 'bolt') s.events.push({ e: 'pulse', x: t.x, y: t.y, n: d.range, k: t.kind });
    }
    for (const t of s.towers) if (t.hp <= 0) s.events.push({ e: 'smash', x: t.x, y: t.y, k: 'tower' });
    s.towers = s.towers.filter((t) => t.hp > 0);
}

// ---- 쏟아지는 광석 ----

export interface gem extends point { kind: 'ore' | 'crystal'; n: number; rest: number }
const GEM_PULL = 3.4, GEM_SPEED = 10, GEM_MAX = 160;
/** 값은 나눠 갖지만 줍는 재미는 모두의 것이다. 흩어진 것이 가까이 가면 빨려 온다 */
export function spill(s: lantern_state, rng: rng, at: point, count: number, each: number, crystals = 0, spread = 3.4) {
    for (let i = 0; i < count + crystals; i++) { const p = { x: at.x, y: at.y }, a = rng() * 6.283, far = spread * Math.sqrt(rng()); for (let k = 0; k < far / 0.3; k++) walk(s.tiles, p, Math.cos(a), Math.sin(a), 0.3); s.gems.push({ ...p, kind: i < count ? 'ore' : 'crystal', n: i < count ? each : 1, rest: 0.5 + rng() * 0.4 }); }
    s.gems = s.gems.slice(-GEM_MAX);
    s.events.push({ e: 'spill', x: at.x, y: at.y, id: 'all' });
}
function run_gems(s: lantern_state, dt: number) {
    if (!s.gems.length) return;
    const team = active(s), got = new Map<miner, number>();
    s.gems = s.gems.filter((c) => {
        if ((c.rest -= dt) > 0) return true;
        const m = team.filter((x) => gap(x, c) <= GEM_PULL).sort((a, b) => gap(a, c) - gap(b, c))[0];
        if (!m) return true;
        const d = gap(m, c), step = GEM_SPEED * (1.3 - d / GEM_PULL * 0.8) * dt;
        if (d > step + 0.35) { c.x += (m.x - c.x) / d * step; c.y += (m.y - c.y) / d * step; return true; }
        if (c.kind === 'crystal') { for (const x of s.miners) if (x.status !== 'dead') { x.crystal++; x.rev++; } s.events.push({ e: 'gain', x: m.x, y: m.y, n: 1, k: 'crystal' }); }
        else got.set(m, (got.get(m) ?? 0) + c.n);
        return false;
    });
    for (const [m, n] of got) { share(s, 'ore', n, { [m.id]: 1 }, m); s.events.push({ e: 'gem', x: m.x, y: m.y }); }
}

// ---- 수레와 레일 ----

export interface cart extends point { id: number; dx: number; dy: number; load: number; cap: number; hp: number; max: number; fuse: number; ran: number; push: number; fill: number }
/** 수레마다 튼튼함과 실을 수 있는 무게가 다르다. 타 봐야 안다 */
export const make_cart = (s: lantern_state, rng: rng, p: point) => { const cap = 2 + Math.floor(rng() * 4), hp = 3 + Math.floor(rng() * 6); s.carts.push({ id: s.seq++, x: p.x, y: p.y, dx: 0, dy: 0, load: 1 + Math.floor(rng() * 2), cap, hp, max: hp, fuse: 0, ran: 0, push: 0, fill: 0 }); };
const CART_SPEED = 5.2, CART_FUSE_S = 1, CART_BLAST = 2.3, CART_WEAR = 12, CART_PUSH_S = 0.06, CART_FILL_S = 0.6, RAILS_MAX = 700;
const BOMB_ORE = 4;
function run_carts(s: lantern_state, rng: rng, dt: number) {
    for (const c of [...s.carts]) {
        if (!close_by(s, c, 60)) continue;
        if (!c.dx && !c.dy) {
            // 몸으로 밀면 그쪽으로 떠난다. 따로 누를 것이 없다
            const m = active(s).find((x) => (x.dx || x.dy) && x.held <= 0 && gap(x, c) < 0.95 && (c.x - x.x) * x.dx + (c.y - x.y) * x.dy > 0.35);
            c.push = m ? c.push + dt : 0;
            if (m && c.push >= CART_PUSH_S) { if (Math.abs(c.x - m.x) > Math.abs(c.y - m.y)) c.dx = Math.sign(c.x - m.x); else c.dy = Math.sign(c.y - m.y); c.x = Math.floor(c.x) + 0.5; c.y = Math.floor(c.y) + 0.5; c.push = 0; s.events.push({ e: 'cart', x: c.x, y: c.y, id: 'all' }); }
            continue;
        }
        if (c.fuse > 0) {
            if ((c.fuse -= dt) > 0) continue;
            const by = active(s).sort((a, b) => gap(a, c) - gap(b, c))[0] ?? s.miners[0], at = { x: c.x + c.dx * 1.4, y: c.y + c.dy * 1.4 };
            c.load--; c.hp--;
            s.events.push({ e: 'boom', ...at, n: CART_BLAST + 0.4 });
            for (const i of around(at, CART_BLAST)) break_tile(s, rng, i, by, true);
            for (const o of [...s.mobs]) if (gap(o, at) <= CART_BLAST + 0.6) hurt_mob(s, rng, o, 32, by, 'none', 'heavy');
            wake(s, at, 11);
        } else {
            const step = CART_SPEED * dt, nx = c.x + c.dx * (step + 0.5), ny = c.y + c.dy * (step + 0.5);
            if (solid(s.tiles, nx, ny)) {
                const t = s.tiles.get(tile_at(nx, ny));
                if (ny < 0 || t === SEAL || !c.load) { c.dx = c.dy = 0; c.x = Math.floor(c.x) + 0.5; c.y = Math.floor(c.y) + 0.5; c.hp -= c.load ? 0 : 1; s.events.push({ e: 'slam', x: c.x, y: c.y, n: 0.6 }); }
                else { c.fuse = CART_FUSE_S; s.zones.push({ x: c.x + c.dx * 1.4, y: c.y + c.dy * 1.4, r: CART_BLAST, left: CART_FUSE_S, total: CART_FUSE_S, damage: 16 * damage_scale(floor_at(s, c)), element: 'none' }); s.events.push({ e: 'fuse', x: c.x, y: c.y }); }
            } else {
                c.x += c.dx * step; c.y += c.dy * step; c.ran += step;
                const i = tile_at(c.x, c.y);
                if (!s.rails.has(i)) s.rails.set(i, c.dx ? 0 : 1);
                if (s.rails.size > RAILS_MAX) s.rails.delete(s.rails.keys().next().value!);
                if (c.ran >= CART_WEAR) { c.ran = 0; c.hp--; }
                for (const o of [...s.mobs]) if (gap(o, c) < (is_boss(o.kind) ? 1.4 : 0.8) && (o.rest ?? 0) <= s.total) { o.rest = s.total + 0.8; const by = s.miners[0]; hurt_mob(s, rng, o, 26, by, 'none', 'heavy'); if (is_boss(o.kind)) c.hp--; }
            }
        }
        if (c.hp <= 0) { s.carts = s.carts.filter((x) => x !== c); s.events.push({ e: 'smash', x: c.x, y: c.y, k: 'cart' }); spill(s, rng, c, 4, 2, 0, 1.2); }
    }
}

// ---- 접수방 ----

/** 깃발이 선 방. 수정 심장을 세 번의 습격에서 지켜 내면 쉼터가 된다 */
export interface fort extends point { key: number; state: 'idle' | 'fight' | 'won'; hp: number; max: number; wave: number; left: number; rest: number }
export const WAVES = 3;
const HOLD_OUT_S = 15;
const FORT_HP = 260, WAVE_REST_S = 5, WAVE_S = 45, FORT_COOL_S = 15;
export const FORT_START_S = 1.5;
export const FORT_LIGHT = 7;
const RAID: mob_kind[][] = [['slime', 'bat'], ['slime', 'skeleton', 'bat', 'archer'], ['skeleton', 'hound', 'archer', 'golem']];
export const make_fort = (s: lantern_state, p: point) => s.forts.push({ x: p.x, y: p.y, key: room_at(p), state: 'idle', hp: FORT_HP, max: FORT_HP, wave: 0, left: 0, rest: 0 });
export function start_fort(s: lantern_state, f: fort) {
    f.max = f.hp = Math.round(FORT_HP * damage_scale(floor_at(s, f))); f.state = 'fight'; f.wave = 0; f.left = 0; f.rest = 2;
    s.events.push({ e: 'fort', x: f.x, y: f.y, k: 'start', id: 'all' }); log(s, 'fort_start', f, active(s).sort((a, b) => gap(a, f) - gap(b, f))[0] ?? null);
}
function run_forts(s: lantern_state, rng: rng, dt: number) {
    for (const f of s.forts) {
        if (f.state === 'idle') { f.rest = Math.max(0, f.rest - dt); continue; }
        if (f.state !== 'fight') continue;
        const team = active(s).filter((m) => gap(m, f) <= 24), raiders = s.mobs.filter((o) => o.raid === f.key);
        const quit = (k: string) => { s.mobs = s.mobs.filter((o) => o.raid !== f.key); f.state = k === 'won' ? 'won' : 'idle'; f.rest = FORT_COOL_S; s.events.push({ e: 'fort', x: f.x, y: f.y, k, id: 'all' }); log(s, `fort_${k}`, f, null); };
        if (f.hp <= 0 || !team.length) { quit('lost'); continue; }
        if (f.rest > 0) { if ((f.rest -= dt) <= 0) {
            f.wave++; f.left = WAVE_S;
            const crowd = team.length, count = Math.round((3 + f.wave * 2) * (1 + (crowd - 1) * 0.6)), at = room_spot(f.key), gates = [{ x: at.x + 8, y: at.y + 1.5 }, { x: at.x + 8, y: at.y + ROOM - 1.5 }, { x: at.x + 1.5, y: at.y + 8 }, { x: at.x + ROOM - 1.5, y: at.y + 8 }];
            for (let i = 0; i < count; i++) { const g = gates[(i + f.wave) % gates.length], o = add_mob(s, RAID[f.wave - 1][Math.floor(rng() * RAID[f.wave - 1].length)], { x: g.x + (rng() - 0.5) * 1.2, y: g.y + (rng() - 0.5) * 1.2 }, 1, true); o.raid = f.key; }
            if (f.wave === WAVES) { const o = add_mob(s, 'ogre', gates[Math.floor(rng() * 4)], crowd, true); o.raid = f.key; }
            s.events.push({ e: 'wave', x: f.x, y: f.y, n: f.wave, id: 'all' }); log(s, 'wave', f, null, f.wave);
        } continue; }
        f.left -= dt;
        if (raiders.length && f.left > 0) continue;
        if (f.wave < WAVES) { f.rest = WAVE_REST_S; continue; }
        // 벽을 쌓아 끝까지 버텨 내도 지킨 것이다
        if (raiders.length && f.left > -HOLD_OUT_S) continue;
        quit('won');
        // 지켜 낸 방은 쉼터가 되고, 수정 심장이 부서지며 광석이 쏟아진다
        const h: hearth = { x: f.x, y: f.y, floor: floor_at(s, f), progress: 0, lit: false, found: true, woke: true, big: false, guard: null };
        s.hearths.push(h); light_hearth(s, rng, h);
        spill(s, rng, f, 26 + team.length * 8, 3, 2, 5.5);
        for (const m of s.miners) if (!m.away) { if (m.status !== 'dead') give_item(s, m, roll_item(rng, floor_at(s, f), m.stat.luck, { least: 2 })); drop_unique(s, rng, m, { x: f.x, y: f.y + 1.5 }, 0.12); drop_costume(s, rng, m, 0.45); }
    }
}
/** 접수방의 심장과 포탑은 몬스터의 표적이 된다 */
export function raid_target(s: lantern_state, o: mob): (point & { hp: number }) | null {
    const f = o.raid ? s.forts.find((x) => x.key === o.raid && x.state === 'fight') : undefined, t = s.towers.filter((x) => gap(x, o) < 1.5).sort((a, b) => gap(a, o) - gap(b, o))[0];
    return t ?? f ?? null;
}

// ---- 탐지기와 기폭 스위치 ----

export const SCENE_S = 4.5;
/** 잠깐 그 방을 비춰 주고 목표로 남긴다. 보는 동안에는 다치지 않는다 */
function show_room(s: lantern_state, key: number, who: miner[], name: string) {
    const at = room_spot(key), mid = { x: at.x + 8, y: at.y + 8 };
    for (let y = 0; y < ROOM; y++) for (let x = 0; x < ROOM; x++) { const i = tile_at(at.x + x, at.y + y), t = s.tiles.get(i); if (s.known.get(i) !== t) { s.known.set(i, t); s.changed.push(i); } }
    for (const p of [...s.chests, ...s.finds, ...s.hearths]) if (room_at(p) === key) p.found = true;
    s.scene = { key, until: s.total + SCENE_S, who: who.map((m) => m.id) }; s.goal = { ...mid, key, name };
    for (const m of who) { m.immune = Math.max(m.immune, SCENE_S + 0.5); s.events.push({ e: 'scene', ...mid, k: name, id: m.id, n: SCENE_S }); }
}
/** 가장 가까운 안 연 보물방. 없으면 근처에 하나 만든다 */
export function seek(s: lantern_state, rng: rng, m: miner) {
    const here = room_at(m), hold = new Map<number, number>();
    for (const p of [...s.chests.filter((c) => !c.open), ...s.finds.filter((f) => f.kind === 'safe')]) { const k = room_at(p); if (k !== here && gap(p, m) < 60) hold.set(k, Math.min(hold.get(k) ?? 99, gap(p, m))); }
    let key = [...hold].sort((a, b) => a[1] - b[1])[0]?.[0];
    if (key === undefined) {
        const row = Math.floor(here / 1024), free = [-3, -2, 2, 3].map((d) => here + d).concat(row > 0 ? [here - 1024 + 1, here - 1024 - 1] : []).filter((k) => !s.rooms.has(k) && Math.floor(k / 1024) >= 0);
        key = free[Math.floor(rng() * free.length)];
        if (key === undefined) return;
        open_room(s, rng, key, m, false, rng() < 0.75 ? 'hoard' : 'vault');
    }
    show_room(s, key, [m], '보물방');
}
/** 벽 속 기폭 장치. 멀리서 다이너마이트가 터지며 소굴이 드러난다 */
export function blast_den(s: lantern_state, rng: rng, m: miner) {
    const here = room_at(m), free = [-3, 3, -2, 2, -4, 4].map((d) => here + d).filter((k) => !s.rooms.has(k)), key = free[Math.floor(rng() * Math.min(2, free.length))];
    if (key === undefined) return;
    open_room(s, rng, key, m, false, 'den');
    const at = room_spot(key), side = key > here ? 0 : ROOM - 1;
    for (let y = 6; y < 10; y++) for (let k = 0; k < 4; k++) { const i = tile_at(at.x + (side ? side - k : k), at.y + y), t = s.tiles.get(i); if (t !== FLOOR && t !== SEAL) { set_tile(s, i, FLOOR); if (k < 2 && y % 2) s.events.push({ e: 'boom', ...center(i), n: 2.2, id: 'all' }); } }
    show_room(s, key, active(s), '몬스터 소굴');
    s.events.push({ e: 'den', x: m.x, y: m.y, id: 'all' }); log(s, 'den', m, m);
}

// ---- 등에 메는 등불 ----

/** 다 타면 사라진다. 가만히 두면 2분 남짓이고, 달리고 캐고 싸울수록 빨리 탄다 */
export const LAMP_S = 130;
export const LAMP_LIGHT = 8;
export const LAMP_COST = { wood: 3, gel: 3 };
const LAMP_RUN = 0.7, LAMP_WORK = 0.35;
export const burn_lamp = (m: miner) => { if (m.lamp > 0) m.lamp -= LAMP_WORK; };
function run_lamps(s: lantern_state, dt: number) {
    for (const m of active(s)) {
        m.build_wait = Math.max(0, m.build_wait - dt); m.mood_left = Math.max(0, m.mood_left - dt); m.say_wait = Math.max(0, m.say_wait - dt);
        if (m.lamp <= 0) continue;
        m.lamp -= dt * (1 + (m.run && m.moved > 0 ? LAMP_RUN : 0)) * (m.home ? 0 : 1) * (theme_at(s, m) === 'water' ? 1.3 : 1);
        if (m.lamp <= 0) { m.lamp = 0; s.events.push({ e: 'lamp_out', x: m.x, y: m.y, id: m.id }); }
    }
}
export function light_lamp(s: lantern_state, m: miner): string | null {
    if (m.status !== 'ok' || m.away) return null;
    if (m.lamp > 0) return `등에 멘 등불이 아직 ${Math.ceil(m.lamp)}초 남았어요.`;
    if (m.lamps > 0) m.lamps--;
    else { const no = pay(m, LAMP_COST); if (no) return `메는 등불이 없어요. 나무 ${LAMP_COST.wood}개와 점액 ${LAMP_COST.gel}개로 만들 수 있어요.`; }
    m.lamp = LAMP_S; m.rev++;
    s.events.push({ e: 'lamp_on', x: m.x, y: m.y, id: m.id });
    return null;
}

// ---- 코스튬 ----

/** 능력치가 없는 겉모습. 그래서 마음에 드는 것을 입어도 손해가 없다 */
export const COSTUMES: { id: string; name: string; rare: 0 | 1 | 2 }[] = [
    { id: 'cat', name: '고양이 잠옷', rare: 0 }, { id: 'rabbit', name: '토끼 잠옷', rare: 0 }, { id: 'bear', name: '곰 인형옷', rare: 0 }, { id: 'frog', name: '개구리 우비', rare: 0 }, { id: 'chick', name: '병아리 옷', rare: 0 }, { id: 'pig', name: '아기 돼지 옷', rare: 0 },
    { id: 'fox', name: '여우 망토', rare: 1 }, { id: 'panda', name: '판다 옷', rare: 1 }, { id: 'penguin', name: '펭귄 옷', rare: 1 }, { id: 'shark', name: '상어 침낭', rare: 1 }, { id: 'bee', name: '꿀벌 옷', rare: 1 }, { id: 'sheep', name: '양털 옷', rare: 1 },
    { id: 'dragon', name: '꼬마 용', rare: 2 }, { id: 'unicorn', name: '무지개 유니콘', rare: 2 }, { id: 'pumpkin', name: '호박 등불', rare: 2 }, { id: 'king', name: '광산 임금님', rare: 2 },
];
/** 누구나 처음부터 입을 수 있는 두 벌. 옷장이 있다는 것을 바로 알게 한다 */
export const FIRST_COSTUMES = ['cat', 'chick'];
const COSTUME = 'c_';
/** 도감과 같은 책에 저장한다 */
export const costumes_of = (found: string[]) => [...FIRST_COSTUMES, ...COSTUMES.map((c) => c.id).filter((id) => !FIRST_COSTUMES.includes(id) && found.includes(COSTUME + id))];
export const gear_found = (found: string[]) => found.filter((id) => !id.startsWith(COSTUME));
export function drop_costume(s: lantern_state, rng: rng, m: miner, odds: number) {
    if (rng() >= odds) return;
    const own = costumes_of(m.found), roll = rng(), rare = roll < 0.12 ? 2 : roll < 0.42 ? 1 : 0, left = COSTUMES.filter((c) => !own.includes(c.id)), pool = left.filter((c) => c.rare === rare), c = (pool.length ? pool : left)[Math.floor(rng() * (pool.length || left.length))];
    if (!c) return;
    m.found.push(COSTUME + c.id); s.learned.push({ player: m.id, item: COSTUME + c.id }); m.rev++;
    s.events.push({ e: 'costume', x: m.x, y: m.y, id: m.id, k: c.id }); log(s, 'costume', m, m, c.rare, c.id);
}

// ---- 감정 표현과 준비된 말 ----

/** key 는 바로 쓰는 단축키. loud 는 기록에서도 눈에 띄어야 하는 것 */
export const SAYS: { id: string; text: string; key?: string; loud?: boolean }[] = [
    { id: 'help', text: '도와줘!', key: '4', loud: true }, { id: 'come', text: '여기로 모여!', key: '5', loud: true }, { id: 'danger', text: '위험해!', key: '6', loud: true }, { id: 'ok', text: '좋아!', key: '7' }, { id: 'thanks', text: '고마워!', key: '8' }, { id: 'dance', text: '둠칫둠칫', key: '9' },
    { id: 'sorry', text: '미안…' }, { id: 'joy', text: '신난다!' }, { id: 'sad', text: '흑흑' }, { id: 'angry', text: '으으!' }, { id: 'wow', text: '우와!' }, { id: 'sleep', text: '졸려…' }, { id: 'love', text: '최고야!' }, { id: 'laugh', text: '하하하!' },
];
const MOOD_S = 3.2, SAY_WAIT_S = 0.8;
export function say(s: lantern_state, m: miner, n: number) {
    const w = SAYS[n];
    // 쓰러진 사람도 도와 달라고는 할 수 있어야 한다
    if (!w || m.away || m.say_wait > 0) return;
    m.mood = w.id; m.mood_left = MOOD_S; m.say_wait = SAY_WAIT_S;
    s.events.push({ e: 'say', x: m.x, y: m.y, id: m.id, k: w.id });
}

// ---- 한 틱 ----

/** E 를 누르고 있어야 하는 것. 저절로 되면 안 되는 큰일만 모았다 */
export function hold_works(s: lantern_state, rng: rng, hands: miner[], dt: number) {
    const busy = new Set<miner>();
    for (const c of s.carts) {
        if (c.dx || c.dy || c.load >= c.cap) continue;
        const m = hands.find((x) => gap(x, c) <= USE_RANGE);
        if (!m) { c.fill = 0; continue; }
        if (!m.use || m.ore < BOMB_ORE) { m.near = m.ore < BOMB_ORE ? 'cart_poor' : 'cart'; continue; }
        busy.add(m); c.fill += dt; m.doing = { kind: 'cart', rate: c.fill / CART_FILL_S };
        if (c.fill >= CART_FILL_S) { c.fill = 0; c.load++; m.ore -= BOMB_ORE; m.rev++; s.events.push({ e: 'load', x: c.x, y: c.y }); }
    }
    for (const f of s.forts) {
        if (f.state !== 'idle' || f.rest > 0) continue;
        const near = hands.filter((x) => gap(x, f) <= USE_RANGE + 0.3), m = near.find((x) => x.use);
        for (const x of near) if (!m) x.near = 'fort';
        if (!m) { f.left = 0; continue; }
        busy.add(m); f.left += dt; m.doing = { kind: 'fort', rate: f.left / FORT_START_S };
        if (f.left >= FORT_START_S) start_fort(s, f);
    }
    return busy;
}
export function run_works(s: lantern_state, rng: rng, dt: number) {
    run_lamps(s, dt); run_towers(s, rng, dt); run_carts(s, rng, dt); run_forts(s, rng, dt); run_gems(s, dt);
    if (s.scene && s.total > s.scene.until) s.scene = null;
    if (s.goal && active(s).some((m) => room_at(m) === s.goal!.key)) s.goal = null;
}
