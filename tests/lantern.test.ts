import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BAG_MAX, BAND_H, BLEED_S, BOSS_EVERY, CURSES, DIG_HITS, DIRT, DUOS, FLOOR, FREE_S, GLOOM, HALF, HEARTH_S, MAP_W, NONE, ODD, OPEN_S, ORE, REVIVE_S, SEAL, TICK_HZ, UNKNOWN, WOOD, center, create_lantern, deal_rate, drop_unique, end_lantern, floor_at, gap, give_item, grid, guarded, hall_names_of, hall_size_of, in_zone, input_lantern as input, leave_miner, max_hp, open_room, return_miner, room_at, room_of, speed_of, take_rate, tick_lantern, tile_at, view_gear, view_lantern, walk, type boss_kind, type find_kind, type lantern_state, type room_kind } from '../src/shared/lantern.ts';
import { ITEMS, KITS, TORCH_WOOD, UNIQUES, def_of, memory_stats, power_of, upgrade_cost } from '../src/shared/lantern-items.ts';
import { make_players, seeded } from './helpers.ts';
import { at_boss } from './lantern_bot.ts';

const ctx = (seed = 1) => ({ now: 0, rng: seeded(seed), scale: 1 });
const dice = ctx(5);
const input_lantern = (s: lantern_state, id: string, a: any) => input(s, id, a, dice);
const run = (s: lantern_state, sec: number) => { for (let i = 0; i < sec * TICK_HZ; i++) { s.events = []; s.changed = []; tick_lantern(s, 1 / TICK_HZ, dice); } };
/** 시험하는 자리. 시작 쉼터의 빛이 닿지 않는 첫 층 */
const X = HALF + 28.5, Y = 8.5;
/** 벽도 몬스터도 없는 넓은 곳. 한 가지 규칙만 떼어 보기 위한 것이다 */
function empty(n: number) {
    const s = create_lantern(make_players(n), ctx());
    for (let ry = 0; ry < 5; ry++) for (let rx = -3; rx < 6; rx++) { const key = ry * 1024 + HALF / 16 + rx; s.rooms.set(key, { kind: 'cavern', theme: 'cave', floor: 1 + ry, curses: [] }); s.tiles.rooms.set(key, new Uint8Array(256).fill(FLOOR)); }
    Object.assign(s, { time: 0, total: 0, torches: [], mobs: [], chests: [], finds: [], traps: [], vaults: [], hearths: [], promises: new Map(), events: [] });
    s.ver++;
    s.miners.forEach((m, i) => { m.x = X + i; m.y = Y; m.hp = max_hp(m); m.home = false; m.dark = 0; m.gel = m.ore = m.wood = 0; });
    return s;
}
const wall = (s: lantern_state, x: number, y: number, t: number) => { s.tiles.set(tile_at(x, y), t); s.ver++; };
const tile = (s: lantern_state, x: number, y: number) => s.tiles.get(tile_at(x, y));
const wear = (s: lantern_state, id: string, k = 0) => { const m = s.miners[k]; give_item(s, m, { id, rarity: 0, level: 0 }); const g = m.bag.find((x) => x.id === id)!; for (const set of m.sets) set[def_of(id).slot] = g.uid; input(s, m.id, { type: 'strip', slot: 'x' }, dice); give_item(s, m, { id: 'w_pick', rarity: 0, level: 0 }); return g; };
const hearth_at = (s: lantern_state, x: number, y: number, big = false) => { const h = { x, y, floor: floor_at(s, { x, y }), progress: 0, lit: false, found: true, woke: false, big, guard: null }; s.hearths.push(h); return h; };
const NEW_MOB = { damage: 0, awake: false, cooldown: 0, frozen: 0, hurt: {}, act: 9, next: 0, mark: null, stun: 0, shield: 0, raised: 0, chase: null, crowd: 2, home: { x: 0, y: 0 }, floor: 1, phase: 1, tell: null, idle: 0, slow: 0 };

test('방: 벽 너머는 정해지지 않았다가, 부수거나 보이는 순간 생긴다', () => {
    for (let i = 0; i < 100; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i), 1 + (i % 20));
        assert.ok(s.rooms.size <= 4, '시작할 때 지도를 미리 만들지 않는다'); assert.equal(s.rooms.get(room_at(s.camp))?.kind, 'camp');
        for (const p of s.miners) assert.equal(s.tiles.get(tile_at(p.x, p.y)), FLOOR);
        assert.ok(s.mobs.every((o) => Math.hypot(o.x - s.camp.x, o.y - s.camp.y) > 5), '시작하자마자 맞지 않는다');
    }
    const s = create_lantern(make_players(1), ctx(3)), key = room_at(s.camp) + 1026, before = s.rooms.size;
    assert.equal(s.tiles.get(tile_at(s.camp.x + 32, s.camp.y + 16)), NONE);
    open_room(s, dice.rng, key, s.miners[0]); assert.equal(s.rooms.size, before + 1); assert.equal(s.tiles.rooms.get(key)!.includes(NONE), false);
});
test('방: 같은 자리라도 여는 사람과 판에 따라 다르고, 모든 종류가 나온다', () => {
    const seen = new Set<string>(), shapes = new Set<string>();
    for (let i = 0; i < 400; i++) { const s = create_lantern(make_players(2), ctx(i), 12), key = room_at(s.camp) + 1025; open_room(s, seeded(i), key, s.miners[i % 2]); seen.add(s.rooms.get(key)!.kind); shapes.add(s.tiles.rooms.get(key)!.join('')); }
    assert.equal(shapes.size, 400); assert.ok(seen.size >= 13, [...seen].join());
});
test('방: 1000층까지 계속 이어지고, 먼 방은 버려서 저장 크기가 늘지 않는다', () => {
    const s = create_lantern(make_players(1), ctx(7)), m = s.miners[0];
    for (let k = 0; k < 1000; k++) { m.x = HALF + 8.5; m.y = k * BAND_H + 8.5; m.hp = 100; s.events = []; s.mobs = []; if (s.tiles.get(tile_at(m.x, m.y)) !== FLOOR) { if (s.tiles.get(tile_at(m.x, m.y)) === NONE) open_room(s, dice.rng, room_at(m), m); s.tiles.set(tile_at(m.x, m.y), FLOOR); } tick_lantern(s, 1 / TICK_HZ, dice); m.status = 'ok'; }
    assert.equal(s.deepest, 1000); assert.ok(s.rooms.size <= 490); assert.ok(s.rooms.has(room_at(s.camp)));
    const text = s.tiles.pack(), back = grid.unpack(text, NONE); assert.equal(back.pack(), text); assert.ok(text.length + s.known.pack().length < 400_000, `지도 ${text.length}`);
    assert.ok(JSON.stringify(view_lantern(s, 'p1')).length < 60_000, '보내는 양');
});
test('등불: 안 보이는 몬스터, 화로, 보물, 지형이 새지 않는다', () => {
    for (let i = 0; i < 60; i++) {
        const s = create_lantern(make_players(2), ctx(i), 9), m = s.miners[0];
        for (const k of [1, 1024, 1025]) open_room(s, seeded(i), room_at(s.camp) + k, m, false, (['hoard', 'shelter', 'nest'] as room_kind[])[i % 3]);
        const v = view_lantern(s, 'p1'), text = JSON.stringify(v);
        for (const o of s.mobs) if (!s.seen.has(tile_at(o.x, o.y))) assert.ok(!v.mobs.some((x) => x.id === o.id));
        for (const p of [...s.hearths, ...s.chests, ...s.finds, ...s.traps]) if (!p.found) assert.ok(!text.includes(`"x":${p.x},"y":${p.y}`));
        assert.ok(v.borders.every((b) => b.kind === undefined), '방울이 없으면 낌새까지만 안다');
        assert.ok(!text.includes('promises') && !('plan' in v) && !('fate' in v.miners[0]));
    }
});
test('등불: 혼자 어둠에 있으면 쓰러졌다가 마지막 화로에서 가진 것 그대로 일어난다', () => {
    const dark = empty(1), m = dark.miners[0]; run(dark, 2); assert.equal(m.hp, 100);
    m.ore = 77; m.crystal = 3; const bag = m.bag.length; run(dark, 21); assert.notEqual(m.status, 'ok'); run(dark, 9);
    assert.equal(m.status, 'ok'); assert.equal(dark.phase, 'play'); assert.ok(Math.hypot(m.x - dark.last.x, m.y - dark.last.y) < 3);
    assert.equal(m.ore, 77); assert.equal(m.crystal, 3); assert.equal(m.bag.length, bag); assert.equal(dark.tombs.length, 1);
    const lit = empty(1); input_lantern(lit, 'p1', { type: 'torch' }); run(lit, 60);
    assert.equal(lit.miners[0].hp, 100); assert.equal(lit.miners[0].torches, 2);
});
test('부활: 나중에 켠 화로가 있으면 거기서 일어난다', () => {
    const s = empty(1), m = s.miners[0], h = hearth_at(s, X + 1, Y + 20); m.x = X; m.y = Y + 20; run(s, HEARTH_S + 0.3); assert.ok(h.lit); m.x = X; m.y = Y; m.hp = 0; run(s, 8);
    assert.equal(m.status, 'ok'); assert.ok(gap(m, h) < 3);
});
test('횃불 등급: 윗등급은 재료를 더 쓰고 더 넓다', () => {
    const r = [0, 1, 2].map((n) => { const s = empty(1), m = s.miners[0]; m.gel = 2; m.crystal = 1; input_lantern(s, 'p1', { type: 'tier', n }); assert.equal(input_lantern(s, 'p1', { type: 'torch' }), null); assert.deepEqual([m.gel, m.crystal], [n === 1 ? 0 : 2, n === 2 ? 0 : 1]); return view_lantern(s, 'p1').torches[0].r; });
    assert.ok(r[0] < r[1] && r[1] < r[2]);
    const s = empty(1); input_lantern(s, 'p1', { type: 'tier', n: 2 }); assert.match(input_lantern(s, 'p1', { type: 'torch' })!, /수정/); assert.equal(s.miners[0].torches, 3);
});
test('자동 채굴: 벽에 딱 붙어 밀 때만 캐고, 붙어서 밀면 반드시 뚫는다', () => {
    const rng = seeded(31), dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const t of Object.keys(DIG_HITS).map(Number)) for (const [dx, dy] of dirs) for (let k = 0; k < 6; k++) {
        const s = empty(1), m = s.miners[0]; m.x = X + rng() * 0.38 - 0.19; m.y = Y + rng() * 0.38 - 0.19; for (let i = -3; i <= 3; i++) wall(s, X + dx * 3 + (dx ? 0 : i), Y + dy * 3 + (dy ? 0 : i), t);
        input_lantern(s, 'p1', { type: 'keys', dx, dy });
        let hits = 0;
        for (let n = 0; n < 12 * TICK_HZ && (dx ? Math.abs(m.x - X) : Math.abs(m.y - Y)) < 3.6; n++) {
            s.events = []; s.finds = []; s.mobs = []; s.zones = []; m.hp = 100; m.immune = 9; tick_lantern(s, 1 / TICK_HZ, dice);
            if (s.events.some((e) => e.e === 'dig')) { hits++; const d = dx ? Math.abs(Math.abs(m.x - X) - 2.2) : Math.abs(Math.abs(m.y - Y) - 2.2); assert.ok(d < 0.01, `벽에서 ${d} 떨어져 캤다`); }
        }
        assert.ok(hits >= 1 && (dx ? Math.abs(m.x - X) : Math.abs(m.y - Y)) >= 3.6, `타일 ${t} 방향 ${dx},${dy} 에서 못 뚫었다`);
    }
});
test('자동 채굴: 걷거나, 벽을 스쳐 가거나, 등지거나, 서 있으면 캐지 않는다', () => {
    const quiet = (set: (s: lantern_state) => void, keys: any, sec = 2) => { const s = empty(1); set(s); input_lantern(s, 'p1', { type: 'keys', ...keys }); let digs = 0; for (let n = 0; n < sec * TICK_HZ; n++) { s.events = []; tick_lantern(s, 1 / TICK_HZ, dice); digs += s.events.filter((e) => e.e === 'dig').length; } return digs; };
    const side = (s: lantern_state) => { for (let i = -6; i <= 8; i++) wall(s, X + 1, Y + i, DIRT); };
    assert.equal(quiet(() => {}, { dx: 1 }), 0, '빈 곳을 걷는다');
    assert.equal(quiet((s) => { side(s); s.miners[0].x = X + 0.2; s.miners[0].y = Y - 4; }, { dx: 1, dy: 1 }, 1), 0, '벽에 비비며 미끄러진다');
    assert.equal(quiet((s) => { side(s); s.miners[0].x = X + 0.2; }, { dx: -1 }), 0, '벽을 등지고 간다');
    assert.equal(quiet((s) => { side(s); s.miners[0].x = X + 0.2; }, {}), 0, '벽 옆에 서 있다');
    assert.equal(quiet((s) => { side(s); s.miners[0].x = X - 3; }, { dx: 1 }, 0.5), 0, '아직 벽에 닿지 않았다');
    assert.ok(quiet((s) => { side(s); s.miners[0].x = X + 0.2; }, { dx: 1 }) >= DIG_HITS[DIRT]);
});
test('자동 채굴: 어느 자리에서 어느 쪽으로 밀어도 멈춰 서지 않는다', () => {
    const rng = seeded(77), dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (let k = 0; k < 400; k++) {
        const s = empty(1), m = s.miners[0], [dx, dy] = dirs[k % 8]; m.x = X + rng() * 3; m.y = Y + 16 + rng() * 3;
        for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (rng() < 0.55) wall(s, X + x, Y + 17 + y, DIRT);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) wall(s, m.x + a * 0.31, m.y + b * 0.31, FLOOR);
        wall(s, m.x, m.y, FLOOR); input_lantern(s, 'p1', { type: 'keys', dx, dy });
        let still = 0;
        for (let n = 0; n < 5 * TICK_HZ; n++) { const at = { x: m.x, y: m.y }; s.events = []; m.hp = 100; tick_lantern(s, 1 / TICK_HZ, dice); still = gap(at, m) > 0.0005 || s.events.some((e) => e.e === 'dig') || m.swing > 0 ? 0 : still + 1; assert.ok(still < 3, `씨앗 ${k} 에서 멈췄다`); }
        assert.ok(gap(m, { x: X + 1.5, y: Y + 17.5 }) > 1, '앞으로 나아간다');
    }
});
test('자동 공격: 누르지 않아도 닿은 적과 싸우고, 끄면 멈춘다', () => {
    const hit = (fight: boolean) => { const s = empty(1), m = s.miners[0]; input_lantern(s, 'p1', { type: 'torch' }); input_lantern(s, 'p1', { type: 'auto', fight, use: true }); s.mobs = [{ ...NEW_MOB, id: 9, kind: 'slime', x: m.x + 1, y: m.y, hp: 900, max: 900, frozen: 99 }]; run(s, 2); return 900 - s.mobs[0].hp; };
    assert.ok(hit(true) > 12); assert.equal(hit(false), 0);
});
test('등불: 둘이 붙으면 어둠에서도 안전하고, 벽이 가르면 아니다', () => {
    const s = empty(2); run(s, 30);
    assert.ok(s.miners.every((m) => m.hp === 100 && m.safe));
    for (let y = 0; y < 20; y++) wall(s, X + 1, y, DIRT);
    s.miners[1].x = X + 2; run(s, 1);
    assert.ok(s.miners.every((m) => !m.safe));
});
test('등불: 쓰러진 동료는 곁에 가기만 하면 일으키고, 1분이 지나면 묘비가 되어 화로에서 일어난다', () => {
    const s = empty(2); s.miners[0].hp = 0; run(s, 0.2);
    assert.equal(s.miners[0].status, 'down'); run(s, REVIVE_S + 0.2);
    assert.equal(s.miners[0].status, 'ok'); assert.equal(s.miners[1].stats.rescued, 1);
    const late = empty(2); late.miners[1].x = late.camp.x; late.miners[1].y = late.camp.y; late.miners[0].hp = 0; run(late, BLEED_S - 1); assert.equal(late.miners[0].status, 'down'); run(late, 1.5);
    assert.equal(late.miners[0].status, 'dead'); assert.equal(late.tombs.length, 1); run(late, 4); assert.equal(late.miners[0].status, 'ok'); assert.ok(late.miners[0].home);
});
test('등불: 기다리기 싫으면 바로 화로에서 일어날 수 있다', () => { const s = empty(2); s.miners[1].x = s.camp.x; s.miners[0].hp = 0; run(s, 2); input_lantern(s, 'p1', { type: 'giveup' }); run(s, 4); assert.equal(s.miners[0].status, 'ok'); });
test('등불: 둘이 켜면 화로가 두 배 빨리 켜진다', () => {
    const light = (n: number) => { const s = empty(n); hearth_at(s, X, Y + 1); run(s, HEARTH_S / 2 + 0.2); return +s.hearths[0].lit; };
    assert.equal(light(1), 0); assert.equal(light(2), 1);
});
test('등불: 광석은 70%를 똑같이, 30%를 기여대로 나눈다', () => {
    const s = empty(2); wall(s, X - 1, Y, ORE); s.miners[0].face_x = -1;
    input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 3);
    assert.equal(tile(s, X - 1, Y), FLOOR);
    assert.ok(Math.abs(s.miners[0].ore - 2.6) < 1e-9); assert.ok(Math.abs(s.miners[1].ore - 1.4) < 1e-9);
});
test('등불: 횃불이 없으면 나무로 만들고, 둘 다 없으면 이유를 알려 준다', () => {
    const s = empty(1), m = s.miners[0]; m.torches = 0; m.ore = 999;
    assert.match(input_lantern(s, 'p1', { type: 'torch' })!, /나무/); assert.equal(s.torches.length, 0);
    m.wood = TORCH_WOOD; assert.equal(input_lantern(s, 'p1', { type: 'torch' }), null); assert.equal(s.torches.length, 1); assert.equal(m.wood, 0);
});
test('장비: 유니크까지 정해진 범위 안이고, 영구 보너스가 지나치지 않다', () => {
    assert.equal(new Set(ITEMS.map((d) => d.id)).size, ITEMS.length); assert.equal(UNIQUES.length, 10);
    for (const d of ITEMS) {
        if (['weapon', 'tool', 'relic'].includes(d.slot)) assert.ok(d.skill, d.id);
        if (d.skill) { assert.ok(d.skill.kind, d.id); assert.ok(d.skill.cooldown >= 5 && d.skill.cooldown <= 40, d.id); }
        for (const v of Object.values(d.stats)) assert.ok(Math.abs(v) <= 60, d.id);
    }
    assert.ok(Object.values(memory_stats(ITEMS.map((d) => d.id))).every((v) => v <= 20), JSON.stringify(memory_stats(ITEMS.map((d) => d.id))));
});
test('장비: 세트를 바꾸면 스킬과 능력치가 바뀌고, 쿨타임은 장비마다 따로 돈다', () => {
    const s = empty(1), m = s.miners[0];
    for (const id of ['w_sword', 'b_feather']) give_item(s, m, { id, rarity: 0, level: 0 });
    const uid = (id: string) => m.bag.find((g) => g.id === id)!.uid, slow = speed_of('cave', m);
    input_lantern(s, 'p1', { type: 'skill', n: 0 }); assert.ok(m.cooldowns[uid('w_pick')] > 0);
    input_lantern(s, 'p1', { type: 'set', n: 1 }); run(s, 1.6); input_lantern(s, 'p1', { type: 'equip', uid: uid('w_sword') });
    assert.equal(m.set, 1); assert.ok(speed_of('cave', m) > slow);
    input_lantern(s, 'p1', { type: 'set', n: 0 }); assert.equal(m.set, 1, '연달아 바꾸지는 못한다');
    input_lantern(s, 'p1', { type: 'skill', n: 0 }); assert.ok(m.cooldowns[uid('w_sword')] > 0);
    run(s, 2); input_lantern(s, 'p1', { type: 'set', n: 0 });
    const left = m.cooldowns[uid('w_pick')]; input_lantern(s, 'p1', { type: 'skill', n: 0 }); assert.equal(m.cooldowns[uid('w_pick')], left, '쿨타임 중에는 못 쓴다');
});
test('장비: 최대 HP 옷을 입고 벗어도 공짜로 회복되지 않는다', () => {
    const s = empty(1), m = s.miners[0]; give_item(s, m, { id: 's_fur', rarity: 3, level: 5 });
    m.hp = 50;
    for (let i = 0; i < 5; i++) { input_lantern(s, 'p1', { type: 'strip', slot: 'suit' }); input_lantern(s, 'p1', { type: 'equip', uid: m.bag.at(-1)!.uid }); }
    assert.equal(m.hp, 50); assert.ok(m.hp <= max_hp(m));
});
test('장비: 강화와 제작은 화로 곁에서만, 재료가 있을 때만, 깊이에 맞게만 된다', () => {
    const s = empty(1), m = s.miners[0], g = m.bag[0]; m.ore = 1000; m.crystal = 9;
    assert.match(input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid })!, /화로/); assert.equal(g.level, 0);
    m.x = s.camp.x; m.y = s.camp.y; run(s, 0.1); const cost = upgrade_cost(g).ore;
    assert.equal(input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid }), null); assert.equal(m.ore, 1000 - cost);
    for (let i = 0; i < 20; i++) input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid });
    assert.ok(power_of(g) <= s.deepest + 6); assert.match(input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid })!, /깊이/); s.deepest = 20; assert.equal(input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid }), null, '더 내려가면 다시 강화된다');
    input_lantern(s, 'p1', { type: 'craft', slot: 'hat' }); assert.ok(m.bag.at(-1)!.id.startsWith('h_') && m.bag.at(-1)!.rarity >= 1);
    m.ore = 0; assert.match(input_lantern(s, 'p1', { type: 'craft', slot: 'hat' })!, /모자라요/);
});
test('위력: 장비가 층보다 낮으면 약해지고, 1층이든 1000층이든 모자란 만큼 똑같다', () => {
    assert.equal(deal_rate(5, 10), deal_rate(995, 1000)); assert.ok(deal_rate(5, 15) < 0.5 && take_rate(5, 15) > 2); assert.ok(deal_rate(20, 10) < 2);
    const s = empty(1), m = s.miners[0]; give_item(s, m, { id: 'w_sword', rarity: 0, level: 0, deep: 500 }); assert.ok(power_of(m.bag.at(-1)!) < 10, '깊은 곳에 몰래 내려가도 장비가 건너뛰지 않는다');
});
test('장비: 들고만 있어도 드릴은 벽을, 반딧불은 적을 저절로 처리한다', () => {
    const s = empty(1), m = s.miners[0]; wear(s, 't_drill');
    wall(s, X + 2, Y, DIRT); input_lantern(s, 'p1', { type: 'keys', dx: 1 }); run(s, 4);
    assert.ok(m.x > X + 2.5); input_lantern(s, 'p1', { type: 'keys' });
    wear(s, 'r_firefly'); input_lantern(s, 'p1', { type: 'auto', fight: false, use: true });
    s.mobs = [{ ...NEW_MOB, id: 999, kind: 'golem', x: m.x + 2, y: m.y, hp: 500, max: 500, frozen: 99 }]; run(s, 3);
    assert.ok(s.mobs[0].hp < 500);
});
test('등불: 나무 벽에서 나무가 나오고, 폭탄은 벽을 한꺼번에 부순다', () => {
    const s = empty(1), m = s.miners[0]; wall(s, X - 1, Y, WOOD); wall(s, X + 1, Y, DIRT); wall(s, X, Y + 2, DIRT);
    input_lantern(s, 'p1', { type: 'skill', n: 1 }); run(s, 1.6);
    assert.equal(m.wood, 2); assert.ok([[X - 1, Y], [X + 1, Y], [X, Y + 2]].every(([x, y]) => tile(s, x, y) === FLOOR));
});
test('쉼터: 화로를 켜면 그 자리가 쉼터가 되고, 죽은 사람이 일어나고, 몬스터가 못 들어온다', () => {
    const s = empty(2), [dead, m] = s.miners, h = hearth_at(s, X + 1, Y + 1); dead.status = 'dead'; dead.bleed = 99; m.hp = 20; run(s, HEARTH_S + 0.3);
    assert.ok(h.lit); assert.equal(s.cleared, 1); assert.equal(dead.status, 'ok'); assert.ok(m.home && m.hp >= 70);
    s.mobs = [{ ...NEW_MOB, id: 900, kind: 'slime', x: m.x + 8, y: m.y, hp: 900, max: 900, damage: 50, awake: true }]; const hp = m.hp; run(s, 8);
    assert.ok(m.hp >= hp, '쉼터에는 몬스터가 들어오지 못한다');
});
test('큰 화로: 지나치면 어둠이 더 빨리 스며든다', () => {
    const drain = (big: number) => { const s = empty(1), m = s.miners[0]; s.first = 31; s.big = big; m.dark = 4.1; run(s, 2); return 100 - m.hp; };
    assert.ok(drain(0) > drain(30) * 2.5);
});
test('보스: 살아 있으면 큰 화로를 못 켜고, 쓰러뜨리면 모두 희귀 이상 장비와 수정을 받는다', () => {
    const { s, hearth, boss } = at_boss(2, 4, 'boss_slime'); assert.ok(hearth.big && guarded(s, hearth)); assert.equal(view_lantern(s, 'p1').boss, null);
    s.mobs = [boss]; s.finds = []; s.chests = []; boss.hp = 1; boss.awake = true; boss.frozen = 9; s.miners.forEach((m) => { m.crystal = 0; });
    for (const m of s.miners) { m.x = hearth.x; m.y = hearth.y - 1; input_lantern(s, m.id, { type: 'auto', fight: false }); } const bags = s.miners.map((m) => m.bag.length);
    run(s, 1); assert.equal(hearth.progress, 0);
    input_lantern(s, 'p1', { type: 'keys', attack: true }); s.events = []; run(s, 0.5);
    assert.ok(!guarded(s, hearth)); assert.ok(s.miners.every((m, i) => m.crystal >= 2 && m.bag.length > bags[i] && m.bag.at(-1)!.rarity >= 1));
});
test('어둠광석: 횃불이 닿으면 평범해지고, 등불로만 캐면 더 많이 나온다', () => {
    const dig_one = (torch: boolean) => {
        const s = empty(1), m = s.miners[0]; wall(s, X - 1, Y, GLOOM); m.face_x = -1;
        if (torch) input_lantern(s, 'p1', { type: 'torch' });
        input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 4);
        assert.equal(tile(s, X - 1, Y), FLOOR); return m.ore;
    };
    assert.equal(dig_one(true), 4); assert.equal(dig_one(false), 14);
});
test('어둠광석: 먼 곳의 반짝임은 알려 주지 않는다', () => {
    const s = empty(1); wall(s, X + 6, Y, GLOOM); wall(s, X + 18, Y, GLOOM); run(s, 0.3);
    assert.deepEqual(view_lantern(s, 'p1').glints, [tile_at(X + 6, Y)]);
});
test('연계: 얼림과 돌진 다음에 맞는 공격이 이어지고, 동료가 이으면 더 세다', () => {
    const strike = (mark: 'ice' | 'dash' | null, weapon: string, by: string) => {
        const s = empty(2), m = s.miners[0]; s.miners[1].x = X - 20; wear(s, weapon); input_lantern(s, 'p1', { type: 'auto', fight: false });
        s.mobs = [1, 2].map((k) => ({ ...NEW_MOB, id: 900 + k, kind: 'slime' as const, x: m.x - k, y: m.y, hp: 900, max: 900, frozen: 99, hurt: {}, mark: mark && k === 1 ? { kind: mark, by, left: 9 } : null }));
        m.swing = 0; run(s, 1 / TICK_HZ); // 불빛이 닿아야 겨눌 수 있다
        input_lantern(s, 'p1', { type: 'keys', attack: true }); tick_lantern(s, 1 / TICK_HZ, dice);
        return { hit: 900 - s.mobs[0].hp, splash: 900 - s.mobs[1].hp, combo: s.events.find((e) => e.e === 'combo')?.k };
    };
    const plain = strike(null, 'w_hammer', 'p1'), alone = strike('ice', 'w_hammer', 'p1'), team = strike('ice', 'w_hammer', 'p2');
    assert.equal(plain.combo, undefined); assert.equal(alone.combo, 'shatter'); assert.ok(alone.hit > plain.hit * 2); assert.ok(team.hit > alone.hit);
    const steam = strike('ice', 'w_ember', 'p2'); assert.equal(steam.combo, 'steam'); assert.ok(steam.splash > 0);
    assert.equal(strike('dash', 'w_hammer', 'p2').combo, 'crush'); assert.equal(strike('dash', 'w_ember', 'p2').combo, undefined);
});
/** 보스 바로 앞에 선 상태. 저절로 싸우면 무엇을 시험하는지 흐려져서 꺼 둔다 */
function boss_room(n: number, kind: boss_kind = 'boss_slime') {
    const { s, boss, hearth } = at_boss(n, 3, kind); s.mobs = [boss]; s.finds = []; s.traps = []; s.chests = [];
    for (const m of s.miners) input_lantern(s, m.id, { type: 'auto', fight: false });
    s.miners.forEach((m, i) => { m.x = hearth.x - 1 + i; m.y = hearth.y; });
    run(s, 1 / TICK_HZ); assert.ok(boss.awake); boss.act = 99; boss.damage = 0;
    return { s, boss, hearth };
}
test('보스 방패: 여럿이면 한 명을 쫓고, 기둥을 다 부수면 쓰러져 무방비가 된다', () => {
    for (const n of [2, 3, 4]) {
        const { s, boss } = boss_room(n); boss.hp = boss.max * 0.6; run(s, 0.2);
        const pillars = () => s.mobs.filter((o) => o.kind === 'pillar');
        assert.equal(pillars().length, n - 1); assert.ok(boss.shield && s.miners.some((m) => m.id === boss.chase));
        assert.ok(pillars().every((o) => tile(s, o.x, o.y) === FLOOR));
        assert.equal(view_lantern(s, 'p1').mobs.filter((o) => o.kind === 'pillar').length, n - 1, '어두워도 기둥은 보인다');
        for (let k = 0; k < 40 && pillars().length; k++) { for (const o of pillars()) o.hp = 1; const o = pillars()[0], m = s.miners[0]; m.x = o.x; m.y = o.y + 0.5; m.hp = 100; s.miners.forEach((x) => { x.hp = Math.max(x.hp, 60); }); input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.4); }
        assert.equal(boss.shield, 0); assert.ok(boss.stun > 0); assert.equal(boss.chase, null);
        run(s, 0.5); assert.equal(boss.raised, 1, '같은 구간에서 두 번 쓰지 않는다');
    }
});
test('보스 방패: 도중에 혼자 남으면 기믹이 풀린다', () => {
    const { s, boss } = boss_room(2); boss.hp = boss.max * 0.6; run(s, 0.2); assert.ok(boss.shield);
    s.miners[1].away = true; run(s, 0.2); assert.equal(boss.shield, 0); assert.equal(boss.stun, 0, '창을 닫아 기절을 얻지는 못한다'); assert.ok(!s.mobs.some((o) => o.kind === 'pillar'));
});
test('보스: 혼자면 방패도 붙잡기도 없고 체력도 훨씬 적다', () => {
    const solo = boss_room(1), duo = boss_room(2); assert.ok(solo.boss.max < duo.boss.max * 0.6);
    solo.boss.hp = solo.boss.max * 0.2; solo.boss.act = 0;
    for (let i = 0; i < 40 * TICK_HZ; i++) { solo.s.miners[0].hp = 100; solo.s.events = []; tick_lantern(solo.s, 1 / TICK_HZ, dice); assert.ok(!solo.boss.shield && !solo.s.zones.some((z) => z.hold) && !solo.s.miners[0].held); }
});
test('보스 붙잡기: 한 명만 묶이고, 묶이면 못 움직이며, 동료가 E로 풀어 준다', () => {
    const { s } = boss_room(3), m = s.miners[0]; s.miners.slice(1).forEach((x, i) => { x.y = m.y + 4; x.x = m.x + i; });
    s.zones = s.miners.map((x) => ({ x: x.x, y: x.y, r: 1.5, left: 0.01, total: 1, damage: 1, element: 'none' as const, hold: true })); run(s, 0.1);
    assert.equal(s.miners.filter((x) => x.held > 0).length, 1); assert.ok(m.held > 0 && view_lantern(s, 'p2').miners[0].held);
    const x = m.x; input_lantern(s, 'p1', { type: 'keys', dx: -1, attack: true }); input_lantern(s, 'p1', { type: 'skill', n: 0 }); run(s, 0.5);
    assert.equal(m.x, x); assert.equal(Object.keys(m.cooldowns).length, 0);
    s.miners[1].x = m.x + 1; s.miners[1].y = m.y; input_lantern(s, 'p2', { type: 'keys', use: true }); run(s, FREE_S + 0.2);
    assert.equal(m.held, 0); assert.equal(s.miners[1].stats.rescued, 1);
});
test('보스 예고: 세 층 전부터 알려 주고 약점 무기를 주며, 그대로 큰 화로에 나온다', () => {
    for (let i = 0; i < 6; i++) {
        const c = ctx(i), s = create_lantern(make_players(2), c, 7), m = s.miners[0]; assert.equal(view_lantern(s, 'p1').omen, null); tick_lantern(s, 1 / TICK_HZ, c);
        const omen = view_lantern(s, 'p1').omen!; assert.equal(omen.floor, 10); const gift = omen.weak === 'fire' ? 'w_ember' : 'w_frost'; assert.ok(s.miners.every((x) => x.bag.some((g) => g.id === gift)));
        const key = room_at(s.camp) + 3 * 1024; open_room(s, c.rng, key, m, false, 'great'); const h = s.hearths.find((x) => x.big)!; assert.equal(s.mobs.find((o) => o.id === h.guard)?.kind, omen.kind);
    }
    const s = create_lantern(make_players(1), ctx(2), 18); tick_lantern(s, 1 / TICK_HZ, dice); assert.equal(view_lantern(s, 'p1').omen!.kind, 'boss_warden', '20층마다 상위 보스');
});
test('큰 화로: 10층에는 반드시 있고, 한 줄에서 가까이 겹치지 않는다', () => {
    for (let i = 0; i < 30; i++) { const s = create_lantern(make_players(1), ctx(i), 10), at = room_at(s.camp), got: number[] = []; for (let k = 1; k <= 12; k++) { open_room(s, seeded(i * 50 + k), at + k, s.miners[0]); if (s.rooms.get(at + k)!.kind === 'great') got.push(k); } assert.ok(got.length >= 2 && got.every((k, n) => !n || k - got[n - 1] > 5), got.join()); }
});
test('상위 보스: 세 단계로 바뀌고, 모든 큰 공격은 피할 자리와 빈틈이 있다', () => {
    for (const n of [1, 3]) {
        const { s, boss, hearth } = boss_room(n, 'boss_warden'), phases = new Set<number>(), moves = new Set<string>(); boss.act = 0.1; boss.damage = 24; let stunned = 0;
        for (let t = 0; t < 120 * TICK_HZ; t++) {
            if (t === 30 * TICK_HZ) boss.hp = boss.max * 0.6; if (t === 70 * TICK_HZ) boss.hp = boss.max * 0.3;
            for (const m of s.miners) { m.hp = max_hp(m); m.status = 'ok'; if (gap(m, hearth) > 7) { m.x = hearth.x; m.y = hearth.y + 2; } } s.events = []; tick_lantern(s, 1 / TICK_HZ, dice); phases.add(boss.phase); if (boss.stun > 0) stunned++;
            const v = view_lantern(s, 'p1'); if (v.boss?.tell) moves.add(v.boss.tell);
            for (const z of s.zones) { assert.ok(z.total >= 0.9, '피할 시간을 준다'); if (z.shape === 'night') assert.ok(z.safe!.length >= Math.max(2, n) && z.safe!.every((p) => !in_zone(z, p) && tile(s, p.x, p.y) === FLOOR)); }
        }
        assert.equal(phases.size, 3); assert.ok(['sweep', 'slam', 'ring', 'night', 'cross', 'rain', 'phase'].every((k) => moves.has(k)), [...moves].join()); assert.ok(stunned > 3 * TICK_HZ);
    }
});
test('유니크: 주인만 줍고, 쓰면 비고, 정해진 일을 하면 다시 찬다', () => {
    const s = empty(2), [a, b] = s.miners; b.x = X + 5; drop_unique(s, () => 0, b, { x: a.x, y: a.y }, 1); const f = s.finds[0]; assert.equal(f.kind, 'unique'); run(s, 0.3); assert.equal(s.finds.length, 1, '남의 것은 못 줍는다');
    b.x = f.x; b.y = f.y; run(s, 0.2); assert.equal(s.finds.length, 0); assert.ok(b.bag.some((g) => g.id === f.item && g.rarity === 3));
    for (const id of UNIQUES) { const t = empty(1), m = t.miners[0], u = def_of(id).unique!; wear(t, id); t.mobs = [{ ...NEW_MOB, id: 5, kind: 'slime', x: X + 4, y: Y, hp: 5000, max: 5000, frozen: 0 }]; assert.equal(input_lantern(t, 'p1', { type: 'power' }), null, id); assert.equal(m.charge[id], 0); assert.match(input_lantern(t, 'p1', { type: 'power' })!, /더/); run(t, 0.1); assert.ok(u.need > 0); }
});
test('유니크 협동: 정해진 짝을 서로 다른 사람이 이어 쓰면 터진다', () => {
    for (const [k, d] of Object.entries(DUOS)) { const s = empty(2); wear(s, d.pair[0], 0); wear(s, d.pair[1], 1); s.mobs = [{ ...NEW_MOB, id: 5, kind: 'slime', x: X + 4, y: Y, hp: 9000, max: 9000 }]; input_lantern(s, 'p1', { type: 'power' }); assert.ok(!s.events.some((e) => e.e === 'duo')); s.miners[1].x = s.miners[0].x + 1; s.miners[1].y = s.miners[0].y; input_lantern(s, 'p2', { type: 'power' }); assert.equal(s.events.find((e) => e.e === 'duo')?.k, k); run(s, 0.3); }
});
test('수직굴: 여러 층을 내려가지만 안 켠 큰 화로는 지나치지 못한다', () => {
    for (let i = 0; i < 40; i++) { const s = create_lantern(make_players(1), ctx(i), 8), m = s.miners[0]; s.mobs = []; s.finds.push({ kind: 'shaft', x: m.x, y: m.y, progress: 0, found: true, noisy: 0 }); m.home = false; run(s, 2); assert.equal(s.deepest, 8, 'E 를 눌러야 뛰어내린다'); input_lantern(s, 'p1', { type: 'keys', use: true }); for (let t = 0; t < 30 && s.deepest === 8; t++) { s.events = []; tick_lantern(s, 1 / TICK_HZ, ctx(i)); } assert.ok(s.deepest > 8 && s.deepest <= BOSS_EVERY, String(s.deepest)); assert.equal(tile(s, m.x, m.y), FLOOR); }
});
test('달리기와 마력: 달리면 기력이 닳고, 스킬은 마력이 있어야 나간다', () => {
    const s = empty(1), m = s.miners[0]; m.x = X - 20; input_lantern(s, 'p1', { type: 'keys', dx: 1, run: true }); run(s, 1); const fast = m.x; assert.ok(m.stamina < 90 && fast > X - 20 + 5.5); run(s, 6); assert.ok(m.tired || m.stamina < 40);
    const t = empty(1), k = t.miners[0]; k.mana = 0; input_lantern(t, 'p1', { type: 'skill', n: 0 }); assert.equal(Object.keys(k.cooldowns).length, 0); assert.ok(t.events.some((e) => e.e === 'dry')); k.mana = 100; input_lantern(t, 'p1', { type: 'skill', n: 0 }); assert.ok(k.mana < 100);
});
test('원거리 무기: 쏘면 날아가며 어둠을 비추고 멀리 있는 적을 맞힌다', () => {
    for (const id of ['w_wand', 'w_disc', 'w_lance', 'w_bow']) { const s = empty(1), m = s.miners[0]; wear(s, id); s.mobs = [{ ...NEW_MOB, id: 5, kind: 'slime', x: m.x + 4, y: m.y, hp: 900, max: 900, frozen: 99 }]; run(s, 1.5); assert.ok(s.mobs[0].hp < 900, id); }
});
test('변이: 깊은 층에서 쌓이고 늘 좋은 일과 나쁜 일이 함께 온다', () => { let n = 0; for (let i = 0; i < 60; i++) { const s = create_lantern(make_players(1), ctx(i), 60); for (let k = 1; k < 8; k++) open_room(s, seeded(i * 9 + k), room_at(s.camp) + k, s.miners[0]); n += s.miners[0].fate.curses.length; assert.ok(s.miners[0].fate.curses.length <= 2); } assert.ok(n > 20); assert.ok(Object.values(CURSES).every((c) => c.bad && c.good)); });
test('마치기: 방장이 끝내면 입력이 멈춘다', () => { const s = empty(1); end_lantern(s); assert.equal(s.phase, 'dead'); input_lantern(s, 'p1', { type: 'keys', dx: 1 }); assert.equal(s.miners[0].dx, 0); });
test('보스: 모두 달아나면 제자리로 돌아가 잠든다', () => {
    const { s, boss } = boss_room(2); for (const m of s.miners) { m.x = s.camp.x; m.y = s.camp.y; } boss.x += 5; run(s, 8);
    assert.equal(boss.awake, false); assert.ok(Math.hypot(boss.x - s.hearths[0].x, boss.y - s.hearths[0].y) < 3.5);
});
test('명예의 전당: 도중에 나간 사람은 세고, 잠깐 들른 유령은 안 센다', () => {
    assert.deepEqual([1, 2, 3, 4].map((n) => hall_size_of(empty(n))), [1, 2, 3, 3]);
    const s = empty(4); run(s, 21); s.miners.slice(1).forEach((m) => { m.away = true; }); run(s, 1); assert.equal(hall_size_of(s), 3); assert.equal(hall_names_of(s).length, 4);
    const ghost = empty(2); ghost.crowd = ghost.crowd_max = 1; ghost.miners[1].away = true; run(ghost, 1); assert.equal(hall_size_of(ghost), 1); assert.deepEqual(hall_names_of(ghost), ['P1']);
});
test('드나들기: 창을 닫았다 들어와도 보스가 약해지지 않고, 사람이 늘면 세진다', () => {
    const { s: full } = at_boss(4, 3, 'boss_slime'); full.miners.forEach((m, i) => { m.played = 99; if (i) leave_miner(full, m); }); run(full, 4);
    const { boss } = boss_room(4), cheat = full.mobs.find((o) => o.kind === 'boss_slime')!; full.miners[0].x = full.hearths[0].x; full.miners[0].y = full.hearths[0].y; full.miners[0].hp = 100; run(full, 0.1); assert.ok(cheat.awake); assert.equal(cheat.max, boss.max);
    const solo = boss_room(1), duo = boss_room(2), { s } = solo; s.miners.push({ ...duo.s.miners[1] }); run(s, 0.1);
    assert.ok(Math.abs(solo.boss.max - duo.boss.max) < 3);
});
test('드나들기: 창을 닫아도 3초는 몸이 남고, 돌아오면 그대로 이어진다', () => {
    const s = empty(2), m = s.miners[1]; leave_miner(s, m); run(s, 1); assert.equal(m.away, false); return_miner(m); run(s, 5); assert.equal(m.away, false);
    leave_miner(s, m); run(s, 3.2); assert.equal(m.away, true);
});
test('장비: 가방이 차면 안 입은 가장 낮은 등급을 대신 바꾼다', () => {
    const s = empty(1), m = s.miners[0]; while (m.bag.length < BAG_MAX) give_item(s, m, { id: 'w_sword', rarity: 1, level: 0 });
    give_item(s, m, { id: 'w_hammer', rarity: 3, level: 0 }); assert.equal(m.bag.length, BAG_MAX); assert.ok(m.bag.some((g) => g.id === 'w_hammer'));
    give_item(s, m, { id: 'w_bow', rarity: 0, level: 0 }); assert.ok(!m.bag.some((g) => g.id === 'w_bow'));
});
test('장비: 싸우는 중에 스킬 장비를 연달아 갈아 끼우지 못한다', () => {
    const s = empty(1), m = s.miners[0]; for (const id of ['w_sword', 'w_hammer']) give_item(s, m, { id, rarity: 0, level: 0 });
    const [a, b] = m.bag.slice(-2); assert.equal(input_lantern(s, 'p1', { type: 'equip', uid: a.uid }), null); assert.match(input_lantern(s, 'p1', { type: 'equip', uid: b.uid })!, /기다려/); assert.equal(m.sets[0].weapon, a.uid);
});
test('시작 꾸러미: 고른 장비를 입고 시작하고, 넷 모두 도구와 유물이 하나씩 있다', () => {
    const s = create_lantern(make_players(4).map((p, kit) => ({ ...p, kit })), ctx());
    s.miners.forEach((m, i) => { assert.deepEqual(m.bag.map((g) => g.id), ['w_pick', ...KITS[i].gear]); assert.ok(m.sets.every((set) => set.weapon && set.tool && set.relic)); assert.equal(m.hp, max_hp(m)); });
});
test('장비: 남의 가방과 도감은 내 화면 정보에 섞이지 않는다', () => {
    const s = create_lantern(make_players(2), ctx(3)); give_item(s, s.miners[1], { id: 'r_moon', rarity: 2, level: 0 });
    assert.ok(!JSON.stringify(view_gear(s, 'p1')).includes('r_moon')); assert.ok(!JSON.stringify(view_lantern(s, 'p1').miners.map(({ look, ...m }) => m)).includes('r_moon'));
});
test('등불: 입구에 걸치게 서서 밀어도 한 칸 굴로 들어간다', () => {
    const s = empty(1);
    for (let y = 0; y < 16; y++) if (y !== 8) wall(s, X + 1, y, DIRT);
    const p = { x: X, y: Y + 0.45 }; for (let i = 0; i < 30; i++) walk(s.tiles, p, 1, 0, 0.28);
    assert.ok(p.x > X + 1.5);
});
test('등불: 이상한 입력을 퍼부어도 벽을 뚫거나 값이 깨지지 않는다', () => {
    const rng = seeded(9), junk = [null, undefined, 1, 'x', [], {}, { type: 'keys', dx: 999, dy: -1e9 }, { type: 'keys', dx: 'NaN', dy: {} }, { type: 'keys', dx: Infinity, attack: 'yes', use: 1 }, { type: 'torch' }, { type: '__proto__' }, { type: 'skill', n: 0 }, { type: 'skill', n: 1 }, { type: 'skill', n: '__proto__' }, { type: 'set', n: 1 }, { type: 'set', n: 1.5 }, { type: 'copy', n: 2 }, { type: 'equip', uid: 'x' }, { type: 'strip', slot: '__proto__' }, { type: 'salvage', uid: 'g1' }, { type: 'craft', slot: 'x' }, { type: 'auto', fight: 3 }, { type: 'power' }, { type: 'giveup' }, { type: 'tier', n: 99 }, { type: 'tier', n: 1 }, { type: 'potion' }, { type: 'keys', dx: 1, dy: 1, attack: true, use: true }];
    for (let i = 0; i < 40; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i));
        for (let t = 0; t < 400 && s.phase === 'play'; t++) {
            for (const m of s.miners) input_lantern(s, m.id, junk[Math.floor(rng() * junk.length)]);
            input_lantern(s, '없는 사람', { type: 'torch' });
            const before = s.miners.map((m) => [m.x, m.y]);
            run(s, 1 / TICK_HZ);
            s.miners.forEach((m, k) => {
                assert.ok([m.x, m.y, m.hp, m.ore, m.stat.attack].every(Number.isFinite)); assert.equal(tile(s, m.x, m.y), FLOOR);
                if (m.status === 'ok' && !s.events.some((e) => ['fall', 'revive'].includes(e.e))) assert.ok(Math.hypot(m.x - before[k][0], m.y - before[k][1]) < 5, '한 번에 멀리 뛰지 않는다');
            });
        }
    }
});
test('채집: 놓인 것은 모두 빈칸에 있고 겹치지 않으며, 아무것도 없는 방도 가득한 방도 나온다', () => {
    const counts: number[] = [];
    for (let i = 0; i < 300; i++) {
        const s = create_lantern(make_players(1), ctx(i), 1 + i % 30), key = room_at(s.camp) + 1026; s.finds = []; s.traps = []; open_room(s, seeded(i), key, s.miners[0]); counts.push(s.finds.length);
        for (const f of [...s.finds, ...s.traps, ...s.chests, ...s.hearths]) assert.equal(tile(s, f.x, f.y), FLOOR);
        assert.equal(new Set(s.finds.map((f) => tile_at(f.x, f.y))).size, s.finds.length, '겹쳐 놓지 않는다');
    }
    assert.ok(Math.min(...counts) === 0 && Math.max(...counts) >= 6);
});
const lay = (s: lantern_state, kind: find_kind, x: number, y: number) => { const f = { kind, x, y, progress: 0, found: true, noisy: 0 }; s.finds.push(f); return f; };
test('채집: 버섯은 밟으면 점액이 되고, 항아리는 치면 깨지고, 빛꽃은 따면 횃불이 된다', () => {
    const s = empty(1), m = s.miners[0]; m.hp = 50;
    lay(s, 'mush', m.x, m.y); run(s, 0.1); assert.equal(m.gel, 1); assert.ok(m.hp >= 57); assert.equal(s.finds.length, 0);
    input_lantern(s, 'p1', { type: 'auto', use: false }); lay(s, 'barrel', m.x + 1.2, m.y); input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.1); assert.equal(m.wood, 2); assert.equal(s.finds.length, 0);
    const torches = m.torches; lay(s, 'bloom', m.x + 1, m.y); run(s, 1); assert.ok(m.safe, '꽃 곁은 안전하다');
    input_lantern(s, 'p1', { type: 'keys', use: true }); run(s, 1); assert.equal(m.torches, torches + 1);
});
test('금고: 함께 열면 빠르고, 몬스터를 깨우고, 폭탄으로 따면 장비가 부서진다', () => {
    const open = (n: number, sec: number) => { const s = empty(n); lay(s, 'safe', X + 0.5, Y); run(s, sec); return s; };
    assert.equal(open(1, OPEN_S.safe! - 1).finds.length, 1);
    const pair = open(2, OPEN_S.safe! / 2 + 2.5); assert.ok(!pair.finds.some((f) => f.kind === 'safe'));
    assert.ok(Math.abs(pair.miners[0].ore + pair.miners[1].ore - 16) < 1e-6); for (const m of pair.miners) { assert.ok(m.ore > 5); assert.ok(m.bag.length >= 2); }
    const s = empty(1), m = s.miners[0]; lay(s, 'safe', m.x + 1, m.y); const before = m.bag.length;
    s.props.push({ kind: 'bomb', x: m.x, y: m.y, left: 0.1, power: 1, tick: 0, owner: 'p1' }); run(s, 2.5);
    assert.equal(s.finds.length, 0); assert.equal(m.ore, 8); assert.equal(m.bag.length, before);
});
test('이상한 벽: 좋은 일과 나쁜 일이 섞이고, 나쁜 일도 피할 틈을 준다', () => {
    const seen: Record<string, number> = {};
    for (let i = 0; i < 300; i++) {
        const s = empty(1); wall(s, X + 1, Y, ODD); input(s, 'p1', { type: 'keys', attack: true }, dice);
        for (let t = 0; t < 40 && tile(s, X + 1, Y) === ODD; t++) { s.events = []; tick_lantern(s, 1 / TICK_HZ, dice); }
        const e = s.events.find((x) => x.e === 'lucky' || x.e === 'cursed')!; seen[`${e.e}:${e.k}`] = (seen[`${e.e}:${e.k}`] ?? 0) + 1;
        assert.ok(!s.events.some((x) => x.e === 'hurt'), '여는 순간 맞지는 않는다'); assert.ok(s.zones.every((z) => z.left > 0.8));
    }
    assert.equal(Object.keys(seen).length, 9); const good = Object.entries(seen).filter(([k]) => k.startsWith('lucky')).reduce((n, [, v]) => n + v, 0); assert.ok(good > 135 && good < 195, String(good));
});
test('함정: 가시는 다치게 하고, 덫은 여럿일 때만 물며 동료가 풀어 줘야 한다', () => {
    const set = (n: number, kind: 'spike' | 'snare') => { const s = empty(n), m = s.miners[0]; s.traps = [{ kind, x: m.x, y: m.y, found: true, rest: 0 }]; for (const x of s.miners.slice(1)) x.x = m.x + 1.2; return s; };
    const hurt = set(1, 'spike'); run(hurt, 1); assert.ok(hurt.miners[0].hp < 88 && hurt.miners[0].hp > 75, String(hurt.miners[0].hp)); assert.equal(hurt.traps.length, 1);
    const solo = set(1, 'snare'); run(solo, 1); assert.equal(solo.miners[0].held, 0); assert.equal(view_lantern(solo, 'p1').traps.length, 0, '혼자면 보이지도 않는다');
    const duo = set(2, 'snare'), [m, friend] = duo.miners; input_lantern(duo, 'p2', { type: 'auto', use: false }); assert.equal(view_lantern(duo, 'p2').traps.length, 1); run(duo, 15); assert.ok(m.held > 0 && m.snared, '시간이 지나도 저절로 풀리지 않는다'); assert.ok(m.hp > 60);
    input_lantern(duo, 'p2', { type: 'keys', use: true }); run(duo, FREE_S + 0.2); assert.equal(m.held, 0); assert.equal(friend.stats.rescued, 1);
    const left = set(2, 'snare'); run(left, 1); left.miners[1].away = true; run(left, 0.2); assert.equal(left.miners[0].held, 0, '구해 줄 사람이 없으면 놓아준다');
});
test('봉인된 방: 무엇으로도 안 뚫리고, 여럿이면 두 발판을 함께, 혼자면 하나로 열린다', () => {
    const room = (n: number) => { const s = empty(n), seals = [tile_at(X + 5, Y), tile_at(X + 5, Y + 1)]; for (const i of seals) s.tiles.set(i, SEAL); s.vaults = [{ seals, plates: [{ x: X - 10, y: Y }, { x: X + 10, y: Y }], floor: 1 }]; s.props.push({ kind: 'bomb', x: X + 5, y: Y - 1, left: 0.1, power: 1, tick: 0, owner: 'p1' }); run(s, 0.3); assert.equal(s.tiles.get(seals[0]), SEAL); return s; };
    const duo = room(2); duo.miners[0].x = X - 10; run(duo, 0.2); assert.equal(duo.vaults.length, 1); duo.miners[1].x = X + 10; run(duo, 0.2); assert.equal(duo.vaults.length, 0); assert.equal(tile(duo, X + 5, Y), FLOOR);
    const solo = room(1); solo.miners[0].x = X + 10; run(solo, 0.2); assert.equal(solo.vaults.length, 0);
    for (let i = 0; i < 30; i++) { const s = create_lantern(make_players(2), ctx(i), 3); open_room(s, seeded(i), room_at(s.camp) + 1026, s.miners[0], false, 'vault'); const v = s.vaults[0]; assert.ok(v && v.plates.every((p) => tile(s, p.x, p.y) === FLOOR) && v.seals.every((k) => s.tiles.get(k) === SEAL && room_of(k) === room_at(v.plates[0]))); assert.ok(s.chests.some((c) => v.seals.length && center(v.seals[0]).x < c.x)); }
});
test('화약통: 치면 잠시 뒤 터져 벽을 부순다', () => {
    const s = empty(1), m = s.miners[0]; lay(s, 'keg', m.x + 1, m.y); wall(s, m.x + 2, m.y, DIRT); input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.1); input_lantern(s, 'p1', { type: 'keys' });
    assert.equal(tile(s, m.x + 2, m.y), DIRT); run(s, 1.5); assert.equal(tile(s, m.x + 2, m.y), FLOOR);
});
