/** 사람이 짓고 움직이는 것들의 규칙. 벽, 포탑, 수레, 접수방, 탐지기, 등불, 코스튬, 말하기, 기록 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDS, BOSS_EVERY, COSTUMES, DIG_HITS, DIRT, FLOOR, HALF, LAMP_S, MOBS, NONE, ROOM, SAYS, TICK_HZ, TOWER_MAX, WALL_1, WAVES, add_mob, costumes_of, create_lantern, gap, gear_found, give_item, input_lantern, max_hp, open_room, room_at, room_spot, tick_lantern, tile_at, view_gear, view_lantern, type lantern_state, type mob_kind } from '../src/shared/lantern.ts';
import { def_of } from '../src/shared/lantern-items.ts';
import { make_players, seeded } from './helpers.ts';

const X = HALF + 28.5, Y = 8.5;
const ctx = (seed = 1) => ({ now: 0, rng: seeded(seed), scale: 1 });
const dice = ctx(5);
function empty(n: number) {
    const s = create_lantern(make_players(n), ctx());
    for (let ry = 0; ry < 5; ry++) for (let rx = -3; rx < 6; rx++) { const key = ry * 1024 + HALF / 16 + rx; s.rooms.set(key, { kind: 'cavern', theme: 'cave', floor: 1 + ry, curses: [] }); s.tiles.rooms.set(key, new Uint8Array(256).fill(FLOOR)); }
    Object.assign(s, { time: 0, total: 0, torches: [], mobs: [], chests: [], finds: [], traps: [], vaults: [], hearths: [], carts: [], forts: [], gems: [], rails: new Map(), promises: new Map(), events: [] });
    s.ver++;
    s.miners.forEach((m, i) => { m.x = X + i; m.y = Y; m.hp = max_hp(m); m.home = false; m.ore = m.wood = m.gel = m.crystal = 99; });
    return s;
}
const wall = (s: lantern_state, x: number, y: number, t: number) => { s.tiles.set(tile_at(x, y), t); s.ver++; };
const tile = (s: lantern_state, x: number, y: number) => s.tiles.get(tile_at(x, y));
const act = (s: lantern_state, a: any, id = 'p1') => input_lantern(s, id, a, dice);
const run = (s: lantern_state, sec: number, each: () => void = () => {}) => { const seen: lantern_state['events'] = []; for (let n = Math.round(sec * TICK_HZ); n > 0; n--) { each(); tick_lantern(s, 1 / TICK_HZ, dice); seen.push(...s.events); s.events = []; s.changed = []; } return seen; };
const wear = (s: lantern_state, id: string) => { const m = s.miners[0]; give_item(s, m, { id, rarity: 0, level: 0 }); act(s, { type: 'equip', uid: m.bag.find((g) => g.id === id)!.uid }); m.swap = 0; return m; };
const logs = (events: lantern_state['events']) => events.filter((e) => e.e === 'log').map((e) => e.k);

test('벽: 발밑에 쌓고 앞으로 나가며 굴을 막고, 재료가 없으면 이유를 알려 준다', () => {
    const s = empty(1), m = s.miners[0];
    for (let x = -4; x < 8; x++) for (const y of [-1, 1]) wall(s, X + x, Y + y, DIRT);
    m.face_x = 1; m.face_y = 0; assert.equal(act(s, { type: 'build' }), null);
    assert.equal(tile(s, X, Y), WALL_1); assert.ok(m.x > X + 0.9); assert.equal(m.wood, 98);
    assert.equal(tile(s, m.x, m.y), FLOOR, '몸이 벽에 끼지 않는다');
    run(s, 1); m.ore = 0; act(s, { type: 'pick', n: 1 }); assert.match(act(s, { type: 'build' })!, /광석/);
});
test('벽: 아무 데나 쌓아도 사람이 갇히거나 벽에 끼지 않는다', () => {
    for (let k = 0; k < 300; k++) {
        const s = empty(2), rng = seeded(k), m = s.miners[0]; for (let i = 0; i < 60; i++) { const x = X + Math.floor(rng() * 9) - 4, y = Y + Math.floor(rng() * 9) - 4; if (s.miners.every((o) => Math.abs(o.x - x) > 1 || Math.abs(o.y - y) > 1)) wall(s, x, y, DIRT); }
        m.x += rng() * 0.38 - 0.19; m.y += rng() * 0.38 - 0.19; m.face_x = Math.round(rng() * 2 - 1); m.face_y = Math.round(rng() * 2 - 1); act(s, { type: 'build' });
        for (const o of s.miners) for (const [a, b] of [[-0.3, -0.3], [0.3, 0.3], [0.3, -0.3], [-0.3, 0.3]]) assert.equal(tile(s, o.x + a, o.y + b), FLOOR, `씨앗 ${k}`);
    }
});
test('벽: 1단계는 보통 몬스터, 2단계는 보스, 3단계는 상위 보스까지 막는다', () => {
    const holds = (kind: mob_kind, level: number) => {
        const s = empty(1), m = s.miners[0]; for (let y = -2; y < 90; y++) wall(s, X + 3, y < 0 ? 0 : y, WALL_1 + level - 1);
        const o = add_mob(s, kind, { x: X + 6, y: Y }, 1, true); o.hp = o.max = 1e6;
        run(s, 25, () => { m.hp = 100; m.dark = 0; m.immune = 1; });
        return Array.from({ length: 79 }, (_, y) => tile(s, X + 3, y)).every((t) => t !== FLOOR);
    };
    for (const k of ['slime', 'golem', 'mole', 'skeleton'] as mob_kind[]) assert.ok(holds(k, 1), k);
    for (const k of ['ogre', 'boss_slime', 'boss_furnace'] as mob_kind[]) { assert.ok(!holds(k, 1), `${k} 는 1단계를 부순다`); assert.ok(holds(k, 2), `${k} 는 2단계에 막힌다`); }
    assert.ok(!holds('boss_warden', 2)); assert.ok(holds('boss_warden', 3));
});
test('두더지: 흙을 파고 찾아온다', () => {
    const s = empty(1), m = s.miners[0]; for (let y = 0; y < 79; y++) for (const x of [3, 4]) wall(s, X + x, y, DIRT);
    add_mob(s, 'mole', { x: X + 6, y: Y }, 1, true); run(s, 20, () => { m.hp = 100; m.dark = 0; });
    assert.ok(Array.from({ length: 79 }, (_, y) => tile(s, X + 3, y)).some((t) => t === FLOOR));
});
test('포탑: 혼자서도 적을 쏘고, 한 사람이 정해진 수만 세운다', () => {
    const s = empty(1), m = s.miners[0]; act(s, { type: 'auto', fight: false, use: true }); act(s, { type: 'pick', n: 3 });
    for (let i = 0; i < TOWER_MAX + 2; i++) { m.x = X + i * 2; m.face_x = 0; m.face_y = 1; assert.equal(act(s, { type: 'build' }), null); run(s, 1, () => { m.hp = 100; }); }
    assert.equal(s.towers.length, TOWER_MAX);
    const o = add_mob(s, 'golem', { x: X + 8, y: Y + 4 }, 1, true); run(s, 3, () => { m.hp = 100; }); assert.ok(o.hp < o.max);
});
test('수레: 밀면 달려가 벽을 터뜨리고, 짐과 내구도가 줄고, 레일이 깔린다', () => {
    const s = empty(1), m = s.miners[0]; for (let x = 8; x < 14; x++) for (let y = -4; y < 5; y++) wall(s, X + x, Y + y, DIRT);
    s.carts.push({ id: 900, x: X + 2, y: Y, dx: 0, dy: 0, load: 2, cap: 3, hp: 6, max: 6, fuse: 0, ran: 0, push: 0, fill: 0 });
    run(s, 2); assert.equal(s.carts[0].dx, 0, '건드리지 않으면 서 있다');
    m.use = true; run(s, 1); assert.equal(s.carts[0].load, 2, '멀면 싣지 못한다'); m.x = X + 1; run(s, 1); assert.equal(s.carts[0].load, 3); run(s, 2); assert.equal(s.carts[0].load, 3, '정해진 무게까지만');
    act(s, { type: 'keys', dx: 1 }); run(s, 0.6); act(s, { type: 'keys' }); assert.equal(s.carts[0].dx, 1);
    run(s, 5, () => { m.hp = 100; }); assert.ok(s.carts.length === 0 || s.carts[0].load < 3); assert.equal(tile(s, X + 8, Y), FLOOR); assert.ok(s.rails.size > 3);
});
test('접수방: 세 번 막으면 쉼터가 되고 광석이 쏟아지고, 심장이 깨지면 다시 도전한다', () => {
    const start = () => { const s = empty(2), key = room_at({ x: X, y: Y }) + 1024 * 2; s.rooms.delete(key); open_room(s, dice.rng, key, s.miners[0], false, 'fort'); s.mobs = []; const f = s.forts[0]; s.miners.forEach((m, i) => { m.x = f.x + i - 0.5; m.y = f.y + 1; }); assert.ok(s.rooms.get(key)!.kind === 'fort'); return { s, f }; };
    const { s, f } = start(); run(s, 3); assert.equal(f.state, 'idle', 'E 를 누르기 전에는 시작하지 않는다');
    s.miners[0].use = true; run(s, 2); assert.equal(f.state, 'fight'); s.miners[0].use = false;
    let most = 0; const seen = run(s, 90, () => { for (const m of s.miners) m.hp = 100; f.hp = f.max; most = Math.max(most, s.mobs.length); if (s.total % 5 < 0.07) s.mobs = s.mobs.filter((o) => !o.raid); });
    assert.equal(f.state, 'won'); assert.ok(most > 4); assert.equal(seen.filter((e) => e.e === 'wave').length, WAVES); assert.ok(s.hearths.some((h) => h.lit && gap(h, f) < 1)); assert.ok(logs(seen).includes('fort_won')); assert.ok(seen.some((e) => e.e === 'gem'), '다가가면 빨려 온다');
    const lose = start(); lose.s.miners[0].use = true; run(lose.s, 2); lose.s.miners[0].use = false; lose.f.hp = 0; run(lose.s, 0.2); assert.equal(lose.f.state, 'idle'); assert.ok(lose.f.rest > 5); assert.equal(lose.s.mobs.filter((o) => o.raid).length, 0);
});
test('접수방: 습격 온 몬스터는 심장을 때린다', () => {
    const s = empty(1), key = room_at({ x: X, y: Y }) + 2048; s.rooms.delete(key); open_room(s, dice.rng, key, s.miners[0], false, 'fort'); s.mobs = []; const f = s.forts[0], m = s.miners[0]; m.x = f.x; m.y = f.y + 1; act(s, { type: 'auto', fight: false, use: true }); m.use = true;
    run(s, 2); m.use = false; run(s, 25, () => { m.hp = 100; m.immune = 1; m.x = f.x - 6; m.y = f.y; }); assert.ok(f.hp < f.max);
});
test('탐지기: 가장 가까운 보물방을 비추고 목표로 남긴다. 남에게는 새지 않는다', () => {
    for (let k = 0; k < 20; k++) {
        const s: lantern_state = create_lantern(make_players(2), ctx(k), 3), m = s.miners[0]; wear(s, 't_seek'); s.events = []; m.mana = 100; act(s, { type: 'skill', n: 1 });
        assert.ok(s.goal && s.scene, `씨앗 ${k}`); const key = s.goal.key; assert.ok(s.chests.some((c) => room_at(c) === key) || s.finds.some((f) => f.kind === 'safe' && room_at(f) === key));
        assert.equal(view_lantern(s, 'p1').scene, true); assert.equal(view_lantern(s, 'p2').scene, false); const at = room_spot(key); assert.ok(view_lantern(s, 'p2').mobs.every((o) => !(o.x >= at.x && o.x < at.x + ROOM && o.y >= at.y && o.y < at.y + ROOM)));
        run(s, 5); assert.equal(s.scene, null); assert.ok(s.goal); m.x = at.x + 8.5; m.y = at.y + 8.5; run(s, 0.2); assert.equal(s.goal, null, '도착하면 사라진다');
    }
});
test('기폭 스위치: E 를 눌러야 하고, 오우거와 보물이 가득한 소굴이 모두에게 보인다', () => {
    const s = create_lantern(make_players(2), ctx(4), 4), m = s.miners[0]; s.finds.push({ kind: 'switch', x: m.x + 0.5, y: m.y, progress: 0, found: true, noisy: 0 }); s.miners[1].x = m.x; s.miners[1].y = m.y;
    run(s, 2); assert.equal(s.scene, null); m.use = true; const seen = run(s, 1), key = (s as lantern_state).scene!.key; assert.equal(s.rooms.get(key)!.kind, 'den');
    assert.ok(s.chests.filter((c) => room_at(c) === key).length >= 3); assert.ok(s.mobs.some((o) => o.kind === 'ogre')); assert.ok(s.mobs.filter((o) => room_at(o) === key).length > 5); assert.ok(view_lantern(s, 'p2').mobs.length > 3);
    assert.ok(logs(seen).includes('den')); run(s, 5); assert.equal(s.mobs.filter((o) => room_at(o) === key).length > 0, true); m.use = false; run(s, 1); m.use = true; s.goal = null; run(s, 2); assert.ok(!s.goal, '두 번 터지지 않는다');
});
test('등에 메는 등불: 곁의 동료까지 지켜 주고, 달리고 캐면 빨리 꺼진다', () => {
    const s = empty(2); s.miners[1].x = X + 3.8; assert.equal(act(s, { type: 'lamp' }), null); run(s, 20); assert.ok(s.miners.every((m) => m.safe && m.hp === 100)); assert.match(act(s, { type: 'lamp' })!, /남았/);
    const left = (busy: boolean) => { const x = empty(1); act(x, { type: 'lamp' }); if (busy) act(x, { type: 'keys', dx: 1, run: true }); run(x, 3); return x.miners[0].lamp; };
    assert.ok(left(true) < left(false) - 1); const x = empty(1); act(x, { type: 'lamp' }); const seen = run(x, LAMP_S + 1); assert.equal(x.miners[0].lamp, 0); assert.ok(seen.some((e) => e.e === 'lamp_out'));
    x.miners[0].wood = 0; x.miners[0].lamps = 0; assert.match(act(x, { type: 'lamp' })!, /나무/);
});
test('횃불: 직각으로 꺾인 모서리 안쪽에서도 피가 닳지 않는다', () => {
    const s = empty(1), m = s.miners[0]; for (let y = -6; y < 9; y++) for (let x = -6; x < 9; x++) if (!(y === 0 && x >= 0) && !(x === 0 && y >= 0)) wall(s, X + x, Math.max(0, Y + y), DIRT);
    m.x = X + 3; m.y = Y; act(s, { type: 'torch' }); m.x = X; m.y = Y + 1; run(s, 12); assert.ok(m.safe); assert.equal(m.hp, 100); m.y = Y + 7; run(s, 1); assert.ok(!m.safe, '멀면 여전히 어둡다');
});
test('여러 칸 캐기: 벽에 닿았을 때만 함께 캔다', () => {
    const open = (id: string) => { const s = empty(1), m = wear(s, id); for (let x = -5; x < 6; x++) for (let y = -5; y < 6; y++) if (Math.abs(x) > 1 || Math.abs(y) > 1 || (id === 'w_cross' && (x || y))) wall(s, X + x, Y + y, DIRT); m.x = X; act(s, { type: 'keys', dx: 1 }); run(s, 0.1); const early = Array.from(s.tiles.rooms.values()).length; run(s, 2.2, () => { m.hp = 100; }); return { s, early }; };
    const wide = open('w_wide').s; for (const y of [-1, 0, 1]) assert.equal(tile(wide, X + 2, Y + y), FLOOR);
    const cross = open('w_cross').s; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.equal(tile(cross, X + x, Y + y), FLOOR);
    const idle = empty(1); wear(idle, 'w_cross'); wall(idle, X, Y - 1, DIRT); act(idle, { type: 'keys', dx: 1 }); run(idle, 1); assert.deepEqual(idle.cracks, {}, '빈 곳을 걸을 때는 아무것도 캐지 않는다');
    for (const [id, spots] of [['t_burst', [[3, 3], [-3, 0], [0, -3]]], ['t_bore', [[5, 0], [-5, 0]]]] as const) { const s = empty(1), m = wear(s, id); m.y = Y + 20; for (let x = -7; x < 8; x++) for (let y = -7; y < 8; y++) if (x || y) wall(s, X + x, Y + 20 + y, DIRT); m.face_x = 1; m.face_y = 0; m.mana = 100; act(s, { type: 'skill', n: 1 }); for (const [x, y] of spots) assert.equal(tile(s, X + x, Y + 20 + y), FLOOR, `${id} ${x},${y}`); }
});
test('큰 화로: 근처에 있는 모두가 모여야 켜지고, 자리를 비운 사람은 기다리지 않는다', () => {
    const s = empty(2); s.hearths.push({ x: X, y: Y + 1, floor: BOSS_EVERY, progress: 0, lit: false, found: true, woke: false, big: true, guard: null }); const far = s.miners[1]; far.x = X + 10;
    let step = 0; const pace = () => { far.still = step++ ? 0 : 0; for (const m of s.miners) m.hp = 100; }; run(s, 8, pace); assert.equal(s.hearths[0].lit, false); assert.equal(s.miners[0].near, 'two');
    far.still = 99; run(s, 6, () => { for (const m of s.miners) m.hp = 100; }); assert.equal(s.hearths[0].lit, true);
});
test('거대 광맥: 여럿이 캐면 몇 배로 빠르고 광석이 쏟아진다', () => {
    const time = (n: number) => { const s = empty(n); s.miners.forEach((m, i) => { m.x = X + 0.3 * i; }); s.finds.push({ kind: 'giant', x: X + 0.5, y: Y + 1, progress: 0, found: true, noisy: 0 }); let sec = 0; while (s.finds.length && sec < 60) { run(s, 0.2, () => { for (const m of s.miners) m.hp = 100; }); sec += 0.2; } assert.ok(s.gems.length > 10); return sec; };
    assert.ok(time(1) > time(3) * 4);
});
test('코스튬: 가진 것만 입고, 얻으면 책에 남길 것으로 올라오고, 능력치와 도감 수에는 들지 않는다', () => {
    const s = empty(1), m = s.miners[0]; act(s, { type: 'dress', id: 'dragon' }); assert.equal(m.dress, ''); act(s, { type: 'dress', id: 'cat' }); assert.equal(view_lantern(s, 'p1').miners[0].dress, 'cat');
    const before = JSON.stringify(m.stat), count = view_gear(s, 'p1')!.found.length; for (let i = 0; i < 400; i++) { s.chests.push({ x: m.x, y: m.y, open: false, found: true }); run(s, 0.07, () => { m.bag = m.bag.slice(0, 2); m.hp = 100; m.dark = 0; }); s.chests = []; }
    assert.ok(costumes_of(m.found).length >= 10); assert.ok(s.learned.some((l) => l.item.startsWith('c_'))); assert.equal(new Set(costumes_of(m.found)).size, costumes_of(m.found).length); assert.ok(gear_found(m.found).every((id) => def_of(id))); assert.ok(count <= view_gear(s, 'p1')!.found.length); assert.ok(before.length); assert.equal(new Set(COSTUMES.map((c) => c.id)).size, 16);
});
test('준비된 말: 머리 위에 잠깐 뜨고 멀리 있어도 들리고, 도배는 막고, 쓰러져도 부를 수 있다', () => {
    const s = empty(2); s.miners[1].x = X + 40; act(s, { type: 'say', n: 0 }); act(s, { type: 'say', n: 1 }); assert.equal(s.events.filter((e) => e.e === 'say').length, 1);
    assert.ok(view_lantern(s, 'p2').events.some((e) => e.e === 'say' && e.id === 'p1' && e.k === SAYS[0].id)); assert.equal(view_lantern(s, 'p2').miners[0].mood, 'help'); run(s, 4); assert.equal(view_lantern(s, 'p2').miners[0].mood, '');
    s.miners[0].hp = 0; run(s, 0.2); act(s, { type: 'say', n: 0 }); assert.equal(s.miners[0].mood, 'help'); for (const n of [-1, 99, 1.5, 'x', null]) act(s, { type: 'say', n });
});
test('기록: 층, 상자, 위험, 쓰러짐, 구조가 누가 했는지와 함께 모두에게 간다', () => {
    const s = empty(2); s.chests.push({ x: X, y: Y + 1, open: false, found: true }); let seen = run(s, 0.3); const chest = seen.find((e) => e.k === 'chest' && e.e === 'log')!; assert.ok(['p1', 'p2'].includes(chest.id!));
    s.miners[0].hp = 20; seen = run(s, 0.3, () => { s.miners[0].hp = 20; }); assert.equal(seen.filter((e) => e.k === 'danger').length, 1, '한 번만 알린다'); s.miners[0].hp = 0; seen = run(s, 4); assert.ok(logs(seen).includes('down')); const saved = seen.find((e) => e.k === 'rescue')!; assert.equal(saved.id, 'p2'); assert.equal(saved.w, s.miners[0].name);
    s.miners[0].y += 16; assert.ok(logs(run(s, 0.2)).includes('floor'));
});
test('새 몬스터: 첫 두 층에는 순한 것만 나오고, 모든 종류가 탈 없이 움직인다', () => {
    for (let i = 0; i < 60; i++) { const s = create_lantern(make_players(1), ctx(i)); for (const k of [1, 2, 1024, 1025]) if (!s.rooms.has(room_at(s.camp) + k)) open_room(s, seeded(i), room_at(s.camp) + k, s.miners[0]); assert.ok(s.mobs.every((o) => !MOBS[o.kind].shoots && !MOBS[o.kind].armor)); }
    for (const kind of Object.keys(MOBS) as mob_kind[]) { const s = empty(2); add_mob(s, kind, { x: X + 4, y: Y }, 2, true); run(s, 6); assert.ok(s.miners.every((m) => Number.isFinite(m.x) && Number.isFinite(m.hp)), kind); }
});
test('막힌 지도: 대부분 벽이고, 어떤 방도 파서 지나갈 수 있다', () => {
    let floor = 0, all = 0; for (let i = 0; i < 300; i++) { const s = create_lantern(make_players(1), ctx(i), 5), key = room_at(s.camp) + 1025; open_room(s, seeded(i + 900), key, s.miners[0]); const t = s.tiles.rooms.get(key)!; assert.ok(!t.includes(NONE)); floor += t.filter((x) => x === FLOOR).length; all += 256; }
    console.log(`빈칸 비율 ${(floor / all * 100).toFixed(1)}%`); assert.ok(floor / all < 0.4); assert.ok([WALL_1, WALL_1 + 1, WALL_1 + 2].every((t) => DIG_HITS[t] > 0)); assert.equal(BUILDS.length, 6);
});
