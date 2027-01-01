import { BAND_H, CRYSTAL, DIRT, FLOOR, FOSSIL, GLOOM, LAMP, MAP_W, NEST, ODD, ORE, ROOT, SEAL, LAMP_COST, TICK_HZ, UNKNOWN, WALL_1, WOOD, add_mob, around, clear_line, create_lantern, give_item, grid, in_zone, input_lantern, max_hp, open_room, room_at, tick_lantern, tile_at, view_cooldowns, view_gear, view_lantern, type boss_kind, type gear_view, type lantern_view, type point } from '../src/shared/lantern.ts';
import { RANGED, SLOTS, can_upgrade, def_of, power_of, roll_item, upgrade_cost } from '../src/shared/lantern-items.ts';
import { make_players, seeded } from './helpers.ts';

/**
 * 화면에 보이는 정보(view 와 known)만 보고 움직이는 시험용 봇. 서버 속 정답을 보면 난이도가 거짓으로 쉽게 나온다.
 * dive: 장비가 모자라도 아래로만 판다. roam: 장비가 층을 따라올 때까지 옆으로 돌며 모은다.
 */
export type style = 'dive' | 'roam';
export type memory = Record<string, any>;
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const LOOT_TICKS = 500, REST_TICKS = 300, ROOMS_PER_FLOOR = 7;

const is_warm = (v: lantern_view, known: grid, me: point) => [v.camp, ...v.hearths.filter((h) => h.lit), ...v.torches].some((t) => Math.hypot(t.x - me.x, t.y - me.y) < 6 && clear_line(known, t, me));
const worn_of = (gear: gear_view) => SLOTS.map((k) => gear.bag.find((g) => g.uid === gear.sets[gear.set][k]));
/** 지금 장비가 몇 층짜리인가 */
const fit_of = (gear: gear_view) => { const on = worn_of(gear), w = on[0] ? power_of(on[0]) : 0, a = on.slice(3).reduce((n, g) => n + (g ? power_of(g) : 0), 0) / 3; return Math.min(w, a + 3); };

/** 움직임 말고 한 번씩 누르는 것들: 횃불, 물약, 스킬, 유니크, 강화, 갈아입기 */
export function bot_taps(v: lantern_view, known: grid, gear: gear_view, cooldowns: number[], id: string): any[] {
    const me = v.miners.find((m) => m.id === id)!, out: any[] = [], on = worn_of(gear), worth = (g: { rarity: number; deep: number; level: number }) => power_of(g) + g.rarity * 2;
    if (me.status !== 'ok') return out;
    for (const g of gear.bag) { const slot = def_of(g.id).slot, now = on[SLOTS.indexOf(slot)], arm = slot === 'weapon' && v.boss && def_of(g.id).element === v.omen?.weak; if (!now || worth(g) > worth(now) + 2 || (arm && def_of(now.id).element !== v.omen?.weak && worth(g) > worth(now) - 4)) { out.push({ type: 'equip', uid: g.uid }); break; } }
    if (me.home) {
        const best = on.filter((g) => !!g).filter((g) => can_upgrade(g, gear.deepest) && gear.ore >= upgrade_cost(g).ore && gear.crystal >= upgrade_cost(g).crystal).sort((a, b) => power_of(a) - power_of(b))[0];
        if (best) return [...out, { type: 'upgrade', uid: best.uid }];
    }
    if (gear.bag.length > 20) { const junk = gear.bag.filter((g) => !gear.sets.some((set) => SLOTS.some((k) => set[k] === g.uid))).sort((a, b) => worth(a) - worth(b))[0]; if (junk) out.push({ type: 'salvage', uid: junk.uid }); }
    const near = v.mobs.filter((o) => o.awake && Math.hypot(o.x - me.x, o.y - me.y) < 2.6).length;
    // 어두운 데서는 등불부터 멘다
    if (!me.safe && v.self && !v.self.lamp && (v.self.lamps || (gear.wood >= LAMP_COST.wood + 2 && gear.gel >= LAMP_COST.gel))) out.push({ type: 'lamp' });
    else if ((!me.safe ? me.hp < me.max * 0.95 : me.hp < me.max * 0.45 && !is_warm(v, known, me) && !v.boss) && (gear.torches || gear.wood >= 2)) out.push({ type: 'torch' });
    if (me.hp < me.max * 0.4 && (gear.potions || gear.gel >= 3)) out.push({ type: 'potion' });
    if (near) { cooldowns.forEach((c, n) => { if (!c) out.push({ type: 'skill', n }); }); if (v.self?.unique && v.self.unique.charge >= v.self.unique.need) out.push({ type: 'power' }); }
    return out;
}

export function bot_keys(v: lantern_view, known: grid, gear: gear_view, id: string, close: boolean, style: style, plan: memory) {
    const me = v.miners.find((m) => m.id === id)!, stop = { type: 'keys', dx: 0, dy: 0, attack: false, use: false, run: false }, far = (p: point) => Math.hypot(p.x - me.x, p.y - me.y);
    if (me.status !== 'ok' || me.held || v.phase !== 'play') return stop;
    const my = plan[id] ??= { side: id.charCodeAt(1) % 2 ? 1 : -1, rooms: new Set<number>(), loot: 0, rest: 0, floor: 0, hunt: 0 };
    if (v.floor > my.floor) Object.assign(my, { floor: v.floor, rooms: new Set(), loot: 0, rest: 0, hunt: 0, goal: null, prize: null });
    my.rooms.add(room_at(me));
    const open = (x: number, y: number) => known.get(tile_at(x, y)) === FLOOR;
    if (v.zones.some((z) => in_zone({ ...z, r: z.r + 0.3 }, me))) {
        // 경고가 없는 가장 가까운 자리로 달린다. 칠흑이면 그곳이 바닥의 빛이다
        const spots = [...v.zones.flatMap((z) => z.safe ?? []), ...[0.9, 1.8, 2.7, 3.6].flatMap((d) => DIRS8.map(([x, y]) => { const k = d / Math.hypot(x, y); return { x: me.x + x * k, y: me.y + y * k }; }))].filter((p) => open(p.x, p.y) && clear_line(known, me, p) && !v.zones.some((z) => in_zone({ ...z, r: z.r + 0.2 }, p))).sort((a, b) => far(a) - far(b));
        if (spots[0]) return { ...stop, dx: Math.abs(spots[0].x - me.x) > 0.2 ? Math.sign(spots[0].x - me.x) : 0, dy: Math.abs(spots[0].y - me.y) > 0.2 ? Math.sign(spots[0].y - me.y) : 0, run: true };
    }
    const mates = v.miners.filter((m) => m.id !== id && m.status === 'ok' && !m.away), fallen = v.miners.find((m) => (m.status === 'down' || m.held) && m.id !== id && !m.away && far(m) < 30);
    const go = (p: point) => ({ ...stop, ...route(known, me, p, v.traps) });
    const chaser = v.boss?.chase === id && v.mobs.find((o) => o.id === v.boss!.id);
    if (chaser && far(chaser) < 4) {
        // 쫓기는 사람은 싸우지 않고 보스 둘레를 돌며 시간을 끈다
        const ax = me.x - chaser.x, ay = me.y - chaser.y, ways = DIRS8.filter(([x, y]) => open(me.x + x, me.y + y)).sort((a, b) => (b[0] * (ax - ay) + b[1] * (ay + ax)) - (a[0] * (ax - ay) + a[1] * (ay + ax)));
        if (ways[0]) return { ...stop, dx: ways[0][0], dy: ways[0][1] };
    }
    const pillar = v.boss?.shield && v.mobs.filter((o) => o.kind === 'pillar').sort((a, b) => far(a) - far(b))[0];
    if (fallen) return far(fallen) < 1.3 ? { ...stop, use: true } : go(fallen);
    if (pillar) return far(pillar) < 1.4 ? { ...stop, attack: true } : go(pillar);
    const foes = v.mobs.filter((o) => o.awake && far(o) < 6).sort((a, b) => far(a) - far(b)), gun = worn_of(gear)[0], reach = RANGED[gun?.id ?? ''] ?? 1.6;
    if (foes.length && far(foes[0]) < reach && clear_line(known, me, foes[0])) return stop;
    const boss = v.mobs.find((o) => o.kind.startsWith('boss_')), sealed = (c: point) => around(c, 2.7).some((i) => known.get(i) === SEAL);
    // 장비가 모자라면 깊은 층의 보스에게 먼저 덤비지 않는다
    const ready = style === 'dive' || fit_of(gear) >= v.floor - 1 || my.rooms.size > ROOMS_PER_FLOOR * 2;
    if (me.hp < me.max * 0.6 && is_warm(v, known, me) && !v.boss && !v.shots.some((b) => !b.mine) && my.rest++ < REST_TICKS) return stop;
    if (v.boss && boss && (v.boss.stun || far(boss) > reach)) return go(boss);
    // 벽으로 막혀 못 오는 몬스터도 있으니 쫓는 데 한도를 둔다
    if (foes.length && my.hunt++ < 400) return go(foes[0]);
    const hearth = v.hearths.filter((h) => !h.lit && (!h.guarded || ready)).sort((a, b) => far(a) - far(b))[0];
    if (hearth && far(hearth) < 22) { if (!hearth.guarded && far(hearth) < 1.3) return stop; return go(hearth); }
    // 거리 경계에서 가다 말다 하지 않게 한번 고른 것은 끝까지 간다. 그래도 한 층에서 쓰는 시간에는 한도를 둔다
    const same = (f: point) => f.x === my.prize?.x && f.y === my.prize?.y, prizes = [...v.chests.filter((c) => !c.open), ...v.finds.filter((f) => f.kind === 'safe' || (f.kind === 'unique' && f.owner === id) || (style === 'roam' && ['junk', 'mush', 'pot', 'crate', 'barrel'].includes(f.kind) && far(f) < 6))].filter((p) => !sealed(p));
    const prize: (point & { kind?: string }) | undefined = my.loot++ < LOOT_TICKS ? prizes.find(same) ?? prizes.sort((a, b) => far(a) - far(b))[0] : undefined;
    my.prize = prize;
    if (prize) return far(prize) < (prize.kind === 'unique' ? 0.5 : 1) && clear_line(known, me, prize) ? stop : go(prize);
    // 접수방은 갈 만할 때만 건다
    const fort = style === 'roam' && ready && me.hp > me.max * 0.8 ? v.forts.find((f) => (f.state === 'idle' && !f.cool) || f.state === 'fight') : undefined;
    if (fort) return far(fort) < 1.4 ? { ...stop, use: true } : go(fort);
    const spilled = v.gems.sort((a, b) => far(a) - far(b))[0];
    if (spilled && clear_line(known, me, spilled)) return go(spilled);
    if (close && mates[0] && me.id > mates[0].id) { if (far(mates[0]) > 2) return go(mates[0]); return stop; }
    if (close && mates.some((m) => far(m) > 9 && far(m) < 40)) return stop;
    // 강화할 만큼 모았으면 가까운 쉼터에 들른다
    const home = v.hearths.filter((h) => h.lit).sort((a, b) => far(a) - far(b))[0], weak = worn_of(gear).filter((g) => !!g).some((g) => can_upgrade(g, gear.deepest) && gear.ore >= upgrade_cost(g).ore * 1.2 && gear.crystal >= upgrade_cost(g).crystal);
    if (style === 'roam' && home && weak && far(home) < 26 && !me.home) return go(home);
    if (!my.goal || far(my.goal) < 1.5 || sealed(my.goal)) {
        if (my.goal && sealed(my.goal)) my.side *= -1;
        my.goal = ready && (style === 'dive' || my.rooms.size > 2 || v.floor < 2) ? { x: me.x + (sealed({ x: me.x, y: me.y + 5 }) ? 8 * my.side : 0), y: me.y + 5 } : { x: me.x + 6 * my.side, y: (Math.floor(me.y / BAND_H) + 0.5) * BAND_H };
    }
    return go(my.goal);
}

/** 아는 칸은 그대로, 벽은 캐는 시간만큼 비싸게 쳐서 가장 싼 길의 첫걸음을 고른다. 지도가 끝없이 길어서 나와 목표 둘레만 본다 */
const PRICE: Record<number, number> = { [FLOOR]: 1, [DIRT]: 5, [ORE]: 6, [WOOD]: 4, [ROOT]: 4, [NEST]: 5, [ODD]: 6, [LAMP]: 6, [FOSSIL]: 7, [CRYSTAL]: 8, [GLOOM]: 8, [UNKNOWN]: 3, [WALL_1]: 6, [WALL_1 + 1]: 8, [WALL_1 + 2]: 10 };
function route(known: grid, me: { x: number; y: number }, goal: { x: number; y: number }, avoid: { x: number; y: number }[] = []) {
    const top = Math.max(0, Math.floor(Math.min(me.y, goal.y)) - 12), low = Math.floor(Math.max(me.y, goal.y)) + 12, from = tile_at(me.x, me.y), left = Math.floor(Math.min(me.x, goal.x)) - 12, right = Math.floor(Math.max(me.x, goal.x)) + 12;
    const to = Math.max(0, Math.floor(goal.y)) * MAP_W + Math.min(MAP_W - 2, Math.max(1, Math.floor(goal.x))), bad = new Set(avoid.map((p) => tile_at(p.x, p.y)));
    const price = (i: number) => { const y = Math.floor(i / MAP_W), x = i % MAP_W; return y < top || y > low || x < left || x > right ? Infinity : (PRICE[known.get(i)] ?? Infinity) + (bad.has(i) ? 15 : 0); };
    const cost = new Map<number, number>([[to, 0]]), bins: number[][] = [[to]];
    // 값이 작은 정수라서 비용별 통에 담으면 정렬 없이 가장 싼 칸부터 꺼낼 수 있다
    for (let c = 0; c < bins.length; c++) {
        for (const i of bins[c] ?? []) {
            if (cost.get(i) !== c) continue;
            for (const n of [i - 1, i + 1, i - MAP_W, i + MAP_W]) { const sum = c + price(i); if (sum < (cost.get(n) ?? Infinity)) { cost.set(n, sum); (bins[sum] ??= []).push(n); } }
        }
        if ((cost.get(from) ?? Infinity) <= c) break;
    }
    const at = (i: number) => (cost.get(i) ?? Infinity) + price(i);
    const next = [from - 1, from + 1, from - MAP_W, from + MAP_W].sort((a, b) => at(a) - at(b))[0];
    const x = (next % MAP_W) + 0.5 - me.x, y = Math.floor(next / MAP_W) + 0.5 - me.y;
    const side = Math.abs(next - from) === 1;
    // 옆으로 갈 때는 먼저 줄을 맞춰야 모서리에 걸리지 않는다
    const off = side ? y : x;
    if (Math.abs(off) > 0.25) return side ? { dx: 0, dy: Math.sign(off) } : { dx: Math.sign(off), dy: 0 };
    return { dx: side ? Math.sign(x) : 0, dy: side ? 0 : Math.sign(y), attack: ![FLOOR, UNKNOWN].includes(known.get(next)) };
}

export interface run_result { s: ReturnType<typeof create_lantern>; floors: number[]; deaths: number; tired: string }
/** 그 층에 온 사람이 가질 만한 장비를 입혀 보스 방 한쪽에 세운다 */
export function at_boss(n: number, seed: number, kind: boss_kind, floor = kind === 'boss_warden' ? 20 : 10) {
    const ctx = { now: 0, rng: seeded(seed), scale: 1 }, s = create_lantern(make_players(n).map((p, kit) => ({ ...p, kit })), ctx, floor), arm = kind === 'boss_furnace' ? 'w_frost' : 'w_ember';
    for (const m of s.miners) { for (const slot of SLOTS) if (slot !== 'weapon') { give_item(s, m, { ...roll_item(ctx.rng, floor - 1, 0, { slot }), level: 1 }); m.bag.at(-1)!.deep = floor - 1; for (const set of m.sets) if (!['tool', 'relic'].includes(slot)) set[slot] = m.bag.at(-1)!.uid; } give_item(s, m, { id: arm, rarity: 0, level: 1, deep: floor - 1 }); m.bag.at(-1)!.deep = floor - 1; for (const set of m.sets) set.weapon = m.bag.at(-1)!.uid; }
    s.plan[floor] = kind;
    const key = room_at(s.camp) + 1;
    s.promises.set(key, { kind: 'great', theme: 'cave' });
    open_room(s, ctx.rng, key, s.miners[0]);
    const hearth = s.hearths[0];
    s.rooms.get(key)!.curses = [];
    s.miners.forEach((m, i) => { m.x = hearth.x - 4 + (i % 2); m.y = hearth.y + 1.5 + Math.floor(i / 2); input_lantern(s, m.id, { type: 'strip', slot: 'x' }, ctx); m.hp = max_hp(m); });
    return { s, ctx, hearth, boss: s.mobs.find((o) => o.kind === kind)! };
}
export function play_lantern(n: number, seed: number, close = true, o: { last?: number; first?: number; limit?: number; boss?: boss_kind; kit?: number; style?: style; deaths?: number } = {}): run_result {
    const limit = o.limit ?? 600, last = o.last ?? 999, fresh = { now: 0, rng: seeded(seed), scale: 1 }, { s, ctx } = o.boss ? at_boss(n, seed, o.boss) : { s: create_lantern(make_players(n).map((p, i) => ({ ...p, kit: o.kit ?? i })), fresh, o.first), ctx: fresh };
    const plan: memory = {}, floors: number[] = [];
    let deaths = 0;
    for (let t = 0; s.total < limit && s.big < last && deaths < (o.deaths ?? Infinity); t++) {
        for (const m of s.miners) {
            const v = view_lantern(s, m.id), gear = view_gear(s, m.id)!;
            input_lantern(s, m.id, bot_keys(v, s.known, gear, m.id, close, o.style ?? 'roam', plan), ctx);
            if (t % 3 === 0) for (const a of bot_taps(v, s.known, gear, view_cooldowns(s, m.id), m.id)) input_lantern(s, m.id, a, ctx);
        }
        s.events = []; s.changed = []; s.learned = [];
        tick_lantern(s, 1 / TICK_HZ, ctx);
        deaths += s.events.filter((e) => e.e === 'dead').length;
        while (floors.length < s.deepest - s.first) floors.push(s.total);
    }
    return { s, floors, deaths, tired: `${s.deepest}층` };
}
export { add_mob };
