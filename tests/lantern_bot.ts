import { CRYSTAL, DIRT, FLOOR, FOSSIL, GLOOM, LAMP, MAP_W, NEST, ODD, ORE, ROOT, SEAL, SMASH, TICK_HZ, UNKNOWN, WOOD, around, clear_line, create_lantern, give_item, input_lantern, max_hp, theme_at, tick_lantern, tile_at, view_cooldowns, view_gear, view_lantern, type boss_kind, type gear_view, type lantern_view } from '../src/shared/lantern.ts';
import { SLOTS, def_of, roll_item, upgrade_cost } from '../src/shared/lantern-items.ts';
import { make_players, seeded } from './helpers.ts';

/**
 * 화면에 보이는 정보(view 와 known)만 보고 움직이는 시험용 봇. 서버 속 정답을 보면 난이도가 거짓으로 쉽게 나온다.
 * close: 앞사람을 따라 붙어 다닌다. 아니면 서로 기다리지 않는다. 단서가 같아서 이때도 길은 자주 겹친다.
 */
const HINT: Record<string, [number, number]> = { 동쪽: [1, 0], 남동쪽: [1, 1], 남쪽: [0, 1], 남서쪽: [-1, 1], 서쪽: [-1, 0], 북서쪽: [-1, -1], 북쪽: [0, -1], 북동쪽: [1, -1] };
export type memory = Record<string, { x: number; y: number }> & { waited?: any; rest?: any; hunt?: any; prize?: any; loot?: any; floor?: any };
const WAIT_TICKS = 25, REST_TICKS = 300, HUNT_TICKS = 450, LOOT_TICKS = 600;

/** 붙어 있으면 안전할 뿐 회복은 안 된다. 회복은 횃불이나 모닥불 곁에서만 된다 */
const is_warm = (v: lantern_view, known: number[], me: { x: number; y: number }) => [v.camp, ...v.fires, ...v.torches].some((t) => Math.hypot(t.x - me.x, t.y - me.y) < 4 && clear_line(known, t, me));

/** 움직임 말고 한 번씩 누르는 것들: 횃불, 물약, 스킬, 강화, 길 고르기 */
export function bot_taps(v: lantern_view, known: number[], gear: gear_view, cooldowns: number[], id: string): any[] {
    const me = v.miners.find((m) => m.id === id)!, out: any[] = [];
    if (me.home && me.status === 'ok') {
        const best = gear.bag.filter((g) => gear.sets[gear.set][def_of(g.id).slot] === g.uid).sort((a, b) => a.level - b.level)
            .find((g) => g.level < 5 && gear.ore >= upgrade_cost(g).ore && gear.crystal >= upgrade_cost(g).crystal);
        const arm = v.omen?.floor === v.cleared + 1 && gear.bag.find((g) => def_of(g.id).slot === 'weapon' && def_of(g.id).element === v.omen!.weak);
        if (arm && gear.sets[gear.set].weapon !== arm.uid) return [{ type: 'equip', uid: arm.uid }];
        if (best) return [{ type: 'upgrade', uid: best.uid }];
    }
    if (me.status !== 'ok') return out;
    const near = v.mobs.filter((o) => o.awake && Math.hypot(o.x - me.x, o.y - me.y) < 2.6).length;
    if ((!me.safe ? me.hp < me.max * 0.95 : me.hp < me.max * 0.45 && !is_warm(v, known, me) && !v.boss) && (gear.torches || gear.wood >= 2)) out.push({ type: 'torch' });
    if (me.hp < me.max * 0.4 && (gear.potions || gear.gel >= 3)) out.push({ type: 'potion' });
    if (near) cooldowns.forEach((c, n) => { if (!c) out.push({ type: 'skill', n }); });
    for (const g of gear.bag) { const now = gear.bag.find((o) => o.uid === gear.sets[gear.set][def_of(g.id).slot]); if (now && g.rarity > now.rarity) out.push({ type: 'equip', uid: g.uid }); }
    return out;
}

export function bot_keys(v: lantern_view, known: number[], id: string, close: boolean, plan: memory = {}) {
    const me = v.miners.find((m) => m.id === id)!;
    const stop = { type: 'keys', dx: 0, dy: 0, attack: false, use: false };
    if (me.status !== 'ok' || me.held || v.phase !== 'play') return stop;
    if (plan.floor !== v.cleared) { for (const k of Object.keys(plan)) delete plan[k]; plan.floor = v.cleared; }
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - me.x, p.y - me.y);
    const danger = v.zones.find((z) => far(z) < z.r + 0.3);
    if (danger) {
        // 막히지 않은 쪽 중 경고에서 가장 멀어지는 방향으로 피한다
        const ways = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].filter(([x, y]) => known[tile_at(me.x + x, me.y + y)] === FLOOR);
        ways.sort((a, b) => Math.hypot(me.x + b[0] - danger.x, me.y + b[1] - danger.y) - Math.hypot(me.x + a[0] - danger.x, me.y + a[1] - danger.y));
        if (ways[0]) return { ...stop, dx: ways[0][0], dy: ways[0][1], attack: true };
    }
    const mates = v.miners.filter((m) => m.id !== id && m.status === 'ok' && !m.away);
    const fallen = v.miners.find((m) => (m.status === 'down' || m.held) && m.id !== id && !m.away);
    const chaser = v.boss?.chase === id && v.mobs.find((o) => o.id === v.boss!.id);
    if (chaser && far(chaser) < 4) {
        // 쫓기는 사람은 싸우지 않고 보스 둘레를 돌며 시간을 끈다
        const ax = me.x - chaser.x, ay = me.y - chaser.y, ways = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].filter(([x, y]) => known[tile_at(me.x + x, me.y + y)] === FLOOR);
        ways.sort((a, b) => (b[0] * (ax - ay) + b[1] * (ay + ax)) - (a[0] * (ax - ay) + a[1] * (ay + ax)));
        if (ways[0]) return { ...stop, dx: ways[0][0], dy: ways[0][1] };
    }
    const pillar = v.boss?.shield && v.mobs.filter((o) => o.kind === 'pillar').sort((a, b) => far(a) - far(b))[0];
    const foes = v.mobs.filter((o) => far(o) < (o.kind === 'imp' ? 7 : 4.5)).sort((a, b) => far(a) - far(b));
    const reach = me.look.includes('w_bow') ? 5 : 1.7;
    if (fallen && far(fallen) < 1.5) return { ...stop, use: true };
    if (pillar) return far(pillar) < 1.5 ? { ...stop, attack: true } : { ...stop, ...route(known, me, pillar, v.traps) };
    // 모서리 너머에 있는 놈은 휘둘러도 안 닿는다
    if (foes.length && far(foes[0]) < reach && clear_line(known, me, foes[0])) return { ...stop, attack: true };
    if (v.finds.some((f) => SMASH.includes(f.kind) && far(f) < 1.2 && clear_line(known, me, f))) return { ...stop, attack: true };
    plan.waited ??= {}; plan.rest ??= {}; plan.hunt ??= {};
    if (!foes.length) plan.waited[id] = 0;
    // 벽으로 막혀 못 오는 몬스터도 있으니 기다리는 데 한도를 둔다. 멀리서 쏘는 놈은 기다리면 손해라 다가간다
    else if (foes[0].awake && !['imp', 'boss_slime', 'boss_furnace'].includes(foes[0].kind) && (plan.waited[id] = (plan.waited[id] ?? 0) + 1) < WAIT_TICKS) return stop;
    const boss = v.mobs.find((o) => o.kind.startsWith('boss_')), sealed = (c: { x: number; y: number }) => around(c, 2.7).some((i) => known[i] === SEAL), chest = v.chests.find((c) => !c.open && !sealed(c));
    // 거리 경계에서 가다 말다 하지 않게 한번 고른 것은 끝까지 간다. 그래도 한 층에서 쓰는 시간에는 한도를 둔다
    plan.prize ??= {}; plan.loot ??= {};
    const same = (f: { x: number; y: number }) => f.x === plan.prize[id]?.x && f.y === plan.prize[id]?.y;
    const prize = (plan.loot[id] ?? 0) < LOOT_TICKS ? v.finds.find(same) ?? v.finds.filter((f) => !sealed(f)).filter((f) => f.kind === 'safe' || (f.kind === 'junk' && far(f) < 5)).sort((a, b) => far(a) - far(b))[0] : undefined;
    plan.prize[id] = prize;
    let goal: { x: number; y: number };
    if (fallen) { if (far(fallen) < 1.5) return { ...stop, use: true }; goal = fallen; }
    // 어둠 속에서 쏘는 놈이 있으면 쉬어도 낫지 않는다. 쉬는 데도 한도를 둔다
    else if (me.hp < me.max * 0.6 && is_warm(v, known, me) && !v.boss && !v.shots.some((b) => !b.mine) && (plan.rest[id] = (plan.rest[id] ?? 0) + 1) < REST_TICKS) return stop;
    else if (chest) { if (far(chest) < 1.5) return { ...stop, use: true }; goal = chest; }
    // 금고와 쓰레기 더미는 보이면 뒤진다. 몬스터가 깨면 위의 싸움 쪽이 먼저 걸린다
    else if (!v.guarded && prize) { plan.loot[id] = (plan.loot[id] ?? 0) + 1; if (far(prize) < 1.4) return { ...stop, use: true }; goal = prize; }
    else if (!v.guarded && v.hearth && far(v.hearth) < 1.5) return { ...stop, use: true };
    // 봉인된 방은 혼자면 발판 하나로 열린다
    else if (v.miners.length === 1 && v.plates[0] && !v.guarded && far(v.plates[0]) < 14 && (plan.loot[id] = (plan.loot[id] ?? 0) + 1) < LOOT_TICKS) goal = v.plates[0];
    else if (close && mates[0] && me.id > mates[0].id) { if (far(mates[0]) < 1.6) return { ...stop, use: true }; goal = mates[0]; }
    else if (close && mates.some((m) => far(m) > 3)) return stop;
    else if (boss) goal = boss;
    // 보였다 숨었다 하는 놈을 쫓다 말다 하면 제자리만 맴돈다. 한 층에서 쫓는 시간에 한도를 둔다
    else if (foes[0]?.kind === 'imp' && (plan.hunt[id] = (plan.hunt[id] ?? 0) + 1) < HUNT_TICKS) goal = foes[0];
    else if (v.hearth) goal = v.hearth;
    else {
        // 목표가 몸을 따라 움직이면 두 길 사이에서 떨기만 한다. 닿을 때까지 그대로 둔다
        if (!plan[id] || far(plan[id]) < 1.5 || sealed(plan[id])) { const [x, y] = HINT[v.hint]; plan[id] = { x: Math.min(MAP_W - 1.5, Math.max(1.5, me.x + x * 5)), y: Math.max(1.5, me.y + y * 5) };
            // 봉인된 방 쪽이면 옆으로 비켜 돌아간다
            if (sealed(plan[id])) plan[id] = { x: me.x + (me.x < MAP_W / 2 ? 9 : -9), y: Math.max(1.5, me.y + y * 3) }; }
        goal = plan[id];
    }
    return { ...stop, ...route(known, me, goal, v.traps) };
}

/** 아는 칸은 그대로, 벽은 캐는 시간만큼 비싸게 쳐서 가장 싼 길의 첫걸음을 고른다. 지도가 끝없이 길어서 나와 목표 둘레만 본다 */
const PRICE: Record<number, number> = { [FLOOR]: 1, [DIRT]: 5, [ORE]: 6, [WOOD]: 4, [ROOT]: 4, [NEST]: 5, [ODD]: 6, [LAMP]: 6, [FOSSIL]: 7, [CRYSTAL]: 8, [GLOOM]: 8, [UNKNOWN]: 3 };
function route(known: number[], me: { x: number; y: number }, goal: { x: number; y: number }, avoid: { x: number; y: number }[] = []) {
    const top = Math.max(0, Math.floor(Math.min(me.y, goal.y)) - 12), low = Math.floor(Math.max(me.y, goal.y)) + 12, from = tile_at(me.x, me.y);
    const to = Math.max(1, Math.floor(goal.y)) * MAP_W + Math.min(MAP_W - 2, Math.max(1, Math.floor(goal.x))), bad = new Set(avoid.map((p) => tile_at(p.x, p.y)));
    const price = (i: number) => { const y = Math.floor(i / MAP_W); return y < top || y > low ? Infinity : (PRICE[known[i] ?? UNKNOWN] ?? Infinity) + (bad.has(i) ? 15 : 0); };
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
    return { dx: side ? Math.sign(x) : 0, dy: side ? 0 : Math.sign(y), attack: known[next] !== FLOOR && (known[next] ?? UNKNOWN) !== UNKNOWN };
}

export interface run_result { s: ReturnType<typeof create_lantern>; floors: { time: number; boss: boolean }[]; deaths: string }
/** 9층까지 온 사람이 가질 만한 장비로 바로 보스가 있는 10층에 세운다. 끝까지 내려가는 판만 세면 표본이 거의 안 모인다 */
export function at_boss(n: number, seed: number, kind: boss_kind) {
    const ctx = { now: 0, rng: seeded(seed), scale: 1 }, s = create_lantern(make_players(n).map((p, kit) => ({ ...p, kit })), ctx, 10, kind);
    for (const m of s.miners) for (const slot of SLOTS) if (slot !== 'weapon') give_item(s, m, { ...roll_item(ctx.rng, 9, 0, { slot }), level: 1 });
    for (const m of s.miners) { give_item(s, m, { id: kind === 'boss_slime' ? 'w_ember' : 'w_frost', rarity: 0, level: 0 }); for (const set of m.sets) set.weapon = m.bag.at(-1)!.uid; m.hp = max_hp(m); }
    s.bands[0] = [{ theme: 'cave', perk: 'vault' }, { theme: 'cave', perk: 'vault' }];
    return { s, ctx };
}
/** 전멸하거나 정한 층의 화로를 켤 때까지 내려간다. limit 은 화로 하나를 켜는 데 주는 시간이다 */
export function play_lantern(n: number, seed: number, close = true, o: { last?: number; first?: number; limit?: number; boss?: boss_kind; kit?: number } = {}): run_result {
    const last = o.last ?? 1, limit = o.limit ?? 300;
    const fresh = { now: 0, rng: seeded(seed), scale: 1 }, { s, ctx } = o.boss ? at_boss(n, seed, o.boss) : { s: create_lantern(make_players(n).map((p, i) => ({ ...p, kit: o.kit ?? i })), fresh, o.first), ctx: fresh };
    const plan: memory = {}, floors: run_result['floors'] = [];
    for (let t = 0; s.phase !== 'dead' && s.time < limit && s.cleared < last; t++) {
        for (const m of s.miners) {
            const v = view_lantern(s, m.id);
            input_lantern(s, m.id, bot_keys(v, s.known, m.id, close, plan), ctx);
            if (t % 3 === 0) for (const a of bot_taps(v, s.known, view_gear(s, m.id)!, view_cooldowns(s, m.id), m.id)) input_lantern(s, m.id, a, ctx);
        }
        s.events = []; s.changed = []; s.learned = [];
        const before = s.cleared, time = s.time;
        tick_lantern(s, 1 / TICK_HZ, ctx);
        if (s.cleared > before) floors.push({ time, boss: !!s.plan[s.cleared] });
    }
    const at = s.cleared + 1, where = s.miners.map((m) => theme_at(s, m))[0];
    return { s, floors, deaths: s.phase === 'dead' ? `${at}층 ${where}${s.plan[at] ? ' 보스' : ''}` : s.cleared < last ? `멈춤 ${at}층` : '' };
}
