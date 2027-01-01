import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BAND_H, BEDROCK, BLEED_S, DIRT, FLOOR, FREE_S, GLOOM, HEARTH_S, MAP_W, ODD, OPEN_S, ORE, REVIVE_S, SEAL, TICK_HZ, UNKNOWN, WOOD, create_lantern, give_item, hall_names_of, hall_size_of, input_lantern as input, leave_miner, return_miner, max_hp, pack_tiles, speed_of, unpack_tiles, tick_lantern, tile_at, view_gear, view_lantern, walk, type find_kind, type lantern_state } from '../src/shared/lantern.ts';
import { ITEMS, KITS, TORCH_WOOD, memory_stats } from '../src/shared/lantern-items.ts';
import { make_players, seeded } from './helpers.ts';
import { at_boss } from './lantern_bot.ts';

const ctx = (seed = 1) => ({ now: 0, rng: seeded(seed), scale: 1 });
const dice = ctx(5);
const input_lantern = (s: lantern_state, id: string, a: any) => input(s, id, a, dice);
const run = (s: lantern_state, sec: number) => { for (let i = 0; i < sec * TICK_HZ; i++) { s.events = []; s.changed = []; tick_lantern(s, 1 / TICK_HZ, dice); } };
/** 벽도 몬스터도 없는 넓은 방. 한 가지 규칙만 떼어 보기 위한 것이다 */
function empty(n: number) {
    const s = create_lantern(make_players(n), ctx());
    s.miners.forEach((m, i) => { m.x = 20.5 + i; m.y = 16.5; });
    // 한 걸음 움직여 아래층이 마저 생긴 뒤에 비워야 도중에 물건이 섞이지 않는다
    tick_lantern(s, 1 / TICK_HZ, ctx()); s.events = []; s.time = s.total = 0; s.torches = [];
    for (const m of s.miners) { m.hp = max_hp(m); m.dark = 0; m.gel = m.ore = m.wood = 0; }
    s.tiles = s.tiles.map((t, i) => (t === BEDROCK || i >= MAP_W * (BAND_H - 1) ? BEDROCK : FLOOR));
    s.mobs = []; s.chests = []; s.finds = []; s.traps = []; s.vaults = []; s.hearths = s.hearths.slice(0, 1); s.camp = { x: 4.5, y: 4.5 }; s.hearths[0].x = 38.5; s.hearths[0].y = 26.5;
    s.miners.forEach((m, i) => { m.x = 20.5 + i; m.y = 16.5; });
    return s;
}

test('등불 지도: 300개 모두 옆과 위가 막혀 있고, 시작점과 화로가 비어 있고, 아래로 이어진다', () => {
    for (let i = 0; i < 300; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i), 1 + (i % 20));
        assert.equal(s.tiles.length, s.bands.length * BAND_H * MAP_W); assert.ok(s.bands.length >= 2);
        s.tiles.forEach((t, k) => { const x = k % MAP_W, y = Math.floor(k / MAP_W); assert.equal(t === BEDROCK, x === 0 || y === 0 || x === MAP_W - 1); });
        for (const p of [...s.hearths, ...s.miners]) assert.equal(s.tiles[tile_at(p.x, p.y)], FLOOR);
        assert.ok(s.mobs.every((o) => Math.hypot(o.x - s.camp.x, o.y - s.camp.y) > 9), '시작하자마자 맞지 않는다');
    }
});
test('등불: 안 보이는 몬스터, 화로, 지형이 새지 않는다', () => {
    const s = create_lantern(make_players(2), ctx(3));
    const v = view_lantern(s, 'p1');
    assert.equal(v.hearth, null); assert.equal(v.below, false, '화로를 켜기 전에는 아래층을 알려 주지 않는다'); assert.ok(v.regions.every(([n]) => n <= 1));
    assert.equal(v.mobs.length, 0);
    assert.ok(s.known.filter((t) => t === UNKNOWN).length > 1000);
    for (const h of s.hearths) assert.ok(!JSON.stringify(v).includes(`"x":${h.x},"y":${h.y}`));
});
test('등불: 혼자 어둠에 있으면 죽고, 횃불 곁이면 산다', () => {
    const dark = empty(1); run(dark, 2); assert.equal(dark.miners[0].hp, 100);
    run(dark, 28); assert.equal(dark.phase, 'dead');
    const lit = empty(1); input_lantern(lit, 'p1', { type: 'torch' }); run(lit, 60);
    assert.equal(lit.phase, 'play'); assert.equal(lit.miners[0].hp, 100); assert.equal(lit.miners[0].torches, 2);
});
test('등불: 둘이 붙으면 어둠에서도 안전하고, 벽이 가르면 아니다', () => {
    const s = empty(2); run(s, 30);
    assert.ok(s.miners.every((m) => m.hp === 100 && m.safe));
    for (let y = 1; y < BAND_H - 1; y++) s.tiles[y * MAP_W + 21] = DIRT;
    s.miners[1].x = 22.5; run(s, 1);
    assert.ok(s.miners.every((m) => !m.safe));
});
test('등불: 쓰러진 동료를 구할 수 있고, 늦으면 죽는다', () => {
    const s = empty(2); s.miners[0].hp = 0; run(s, 0.2);
    assert.equal(s.miners[0].status, 'down'); assert.equal(s.phase, 'play');
    input_lantern(s, 'p2', { type: 'keys', dx: 0, dy: 0, use: true }); run(s, REVIVE_S + 0.2);
    assert.equal(s.miners[0].status, 'ok'); assert.equal(s.miners[1].stats.rescued, 1);
    const late = empty(2); late.miners[1].x = 4.5; late.miners[1].y = 4.5; late.miners[0].hp = 0; run(late, BLEED_S + 0.5);
    assert.equal(late.miners[0].status, 'dead'); assert.equal(late.phase, 'play');
});
test('등불: 서 있던 사람이 잠깐 끊겨도 바로 전멸하지 않는다', () => {
    const s = empty(2); s.miners[0].hp = 0; run(s, 0.2); s.miners[1].away = true; run(s, 3);
    assert.equal(s.phase, 'play');
    run(s, BLEED_S); assert.equal(s.phase, 'dead');
});
test('등불: 둘이 켜면 화로가 두 배 빨리 켜진다', () => {
    const light = (n: number) => { const s = empty(n); s.miners.forEach((m) => { m.x = 38.5; m.y = 27.5; input_lantern(s, m.id, { type: 'keys', use: true }); }); run(s, HEARTH_S / 2 + 0.2); return s.cleared; };
    assert.equal(light(1), 0); assert.equal(light(2), 1);
});
test('등불: 광석은 70%를 똑같이, 30%를 기여대로 나눈다', () => {
    const s = empty(2); s.tiles[tile_at(19.5, 16.5)] = ORE; s.miners[0].face_x = -1;
    input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 3);
    assert.equal(s.tiles[tile_at(19.5, 16.5)], FLOOR);
    assert.ok(Math.abs(s.miners[0].ore - 2.6) < 1e-9); assert.ok(Math.abs(s.miners[1].ore - 1.4) < 1e-9);
});
test('등불: 횃불이 없으면 나무로 만들고, 둘 다 없으면 이유를 알려 준다', () => {
    const s = empty(1), m = s.miners[0]; m.torches = 0; m.ore = 999;
    assert.match(input_lantern(s, 'p1', { type: 'torch' })!, /나무/); assert.equal(s.torches.length, 0);
    m.wood = TORCH_WOOD; assert.equal(input_lantern(s, 'p1', { type: 'torch' }), null); assert.equal(s.torches.length, 1); assert.equal(m.wood, 0);
});
test('장비: 30종이 정해진 범위 안이고, 영구 보너스는 능력치마다 10을 넘지 않는다', () => {
    assert.equal(ITEMS.length, 30); assert.equal(new Set(ITEMS.map((d) => d.id)).size, 30);
    for (const d of ITEMS) {
        assert.equal(!!d.skill, ['weapon', 'tool', 'relic'].includes(d.slot), d.id);
        if (d.skill) { assert.ok(d.skill.kind, d.id); assert.ok(d.skill.cooldown >= 5 && d.skill.cooldown <= 40, d.id); }
        for (const v of Object.values(d.stats)) assert.ok(Math.abs(v) <= 60, d.id);
    }
    assert.ok(Object.values(memory_stats(ITEMS.map((d) => d.id))).every((v) => v <= 10));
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
test('장비: 강화와 제작은 쉼터에서만, 재료가 있을 때만 된다', () => {
    const s = empty(1), m = s.miners[0], g = m.bag[0]; m.ore = 1000; m.crystal = 9;
    assert.match(input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid })!, /화로/); assert.equal(g.level, 0);
    m.x = s.camp.x; m.y = s.camp.y; run(s, 0.1);
    for (let i = 0; i < 8; i++) input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid });
    assert.equal(g.level, 5); assert.equal(m.ore, 1000 - 8 * 15); assert.equal(m.crystal, 7);
    input_lantern(s, 'p1', { type: 'craft', slot: 'hat' }); assert.ok(m.bag.at(-1)!.id.startsWith('h_') && m.bag.at(-1)!.rarity >= 1);
    m.ore = 0; assert.match(input_lantern(s, 'p1', { type: 'craft', slot: 'hat' })!, /모자라요/);
});
test('장비: 들고만 있어도 드릴은 벽을, 반딧불은 적을 저절로 처리한다', () => {
    const s = empty(1), m = s.miners[0]; give_item(s, m, { id: 't_drill', rarity: 0, level: 0 }); m.sets[0].tool = m.bag.at(-1)!.uid;
    s.tiles[tile_at(22.5, 16.5)] = DIRT; input_lantern(s, 'p1', { type: 'keys', dx: 1 }); run(s, 4);
    assert.ok(m.x > 23); input_lantern(s, 'p1', { type: 'keys' });
    give_item(s, m, { id: 'r_firefly', rarity: 0, level: 0 });
    s.mobs = [{ id: 999, kind: 'golem', x: m.x + 2, y: m.y, hp: 500, max: 500, damage: 0, awake: false, cooldown: 0, frozen: 99, hurt: {}, act: 9, next: 0, mark: null, stun: 0, shield: 0, raised: 0, chase: null, crowd: 1 }]; run(s, 3);
    assert.ok(s.mobs[0].hp < 500);
});
test('등불: 나무 벽에서 나무가 나오고, 폭탄은 벽을 한꺼번에 부순다', () => {
    const s = empty(1), m = s.miners[0]; s.tiles[tile_at(19.5, 16.5)] = WOOD; s.tiles[tile_at(21.5, 16.5)] = DIRT; s.tiles[tile_at(20.5, 18.5)] = DIRT;
    input_lantern(s, 'p1', { type: 'skill', n: 1 }); run(s, 1.6);
    assert.equal(m.wood, 2); assert.ok([[19.5, 16.5], [21.5, 16.5], [20.5, 18.5]].every(([x, y]) => s.tiles[tile_at(x, y)] === FLOOR));
});
test('무한 광산: 화로를 켜도 세계는 그대로 이어지고, 그 자리가 쉼터가 되고, 죽은 사람이 일어난다', () => {
    const s = empty(2), [dead, m] = s.miners; s.hearths.push({ ...s.hearths[0], floor: 2, y: 50.5 }); dead.status = 'dead'; m.x = 38.5; m.y = 27.5; m.hp = 20; const tiles = s.tiles.length; input_lantern(s, 'p2', { type: 'keys', use: true }); run(s, HEARTH_S + 0.3);
    assert.equal(s.phase, 'play'); assert.equal(s.cleared, 1); assert.equal(dead.status, 'ok'); assert.ok(m.home && m.hp >= 70); assert.ok(s.tiles.length >= tiles);
    const below = view_lantern(s, 'p2').below; assert.ok(below && below.length === 2 && below[0].theme !== below[1].theme);
    s.mobs = [{ ...NEW_MOB, id: 900, kind: 'slime', x: m.x + 8, y: m.y, hp: 900, max: 900, damage: 50, awake: true, frozen: 0 }]; const hp = m.hp; run(s, 8);
    assert.ok(m.hp >= hp, '쉼터에는 몬스터가 들어오지 못한다');
});
test('무한 광산: 내려가는 만큼 계속 생기고, 먼 아래층의 테마는 알려 주지 않는다', () => {
    const s = create_lantern(make_players(1), ctx(7)), m = s.miners[0];
    for (let k = 0; k < 40; k++) {
        m.x = 36.5; m.y = k * BAND_H + 16.5; m.hp = 100; s.mobs = []; s.tiles[tile_at(m.x, m.y)] = FLOOR; tick_lantern(s, 1 / TICK_HZ, dice);
        assert.ok(s.tiles.length > (k + 1.9) * BAND_H * MAP_W); assert.equal(s.deepest, k + 1);
        assert.ok(view_lantern(s, 'p1').regions.every(([n]) => Math.abs(n - k) <= 1));
    }
    assert.equal(s.known.length, s.tiles.length); assert.deepEqual(unpack_tiles(pack_tiles(s.tiles)), s.tiles);
    assert.ok(view_lantern(s, 'p1').skipped >= 38);
});
test('무한 광산: 화로를 건너뛰면 어둠이 더 빨리 스며든다', () => {
    const drain = (k: number) => { const s = create_lantern(make_players(1), ctx(7)), m = s.miners[0]; for (let i = 0; i <= k; i++) { m.x = 36.5; m.y = i * BAND_H + 16.5; tick_lantern(s, 1 / TICK_HZ, dice); } s.mobs = []; s.finds = []; s.traps = []; for (const b of s.bands) for (const r of b) r.theme = 'cave'; m.hp = 100; m.dark = 0; run(s, 5); return 100 - m.hp; };
    assert.ok(drain(2) > drain(0) * 2.5);
});
test('보스: 살아 있으면 화로를 못 켜고, 쓰러뜨리면 모두 희귀 이상 장비와 수정을 받는다', () => {
    const s = create_lantern(make_players(2), ctx(4), 10, 'boss_slime'), hearth = s.hearths[0], boss = s.mobs.find((o) => o.kind.startsWith('boss_'))!;
    assert.ok(boss); assert.ok(view_lantern(s, 'p1').guarded); assert.equal(view_lantern(s, 'p1').boss, null);
    s.mobs = [boss]; s.finds = []; boss.hp = 1; boss.awake = true; boss.frozen = 9;
    for (const m of s.miners) { m.x = hearth.x; m.y = hearth.y - 1; input_lantern(s, m.id, { type: 'keys', use: true }); }
    run(s, 1); assert.equal(hearth.progress, 0);
    input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.5);
    assert.ok(!view_lantern(s, 'p1').guarded); assert.ok(s.miners.every((m) => m.crystal === 2 && m.bag.length === 3 && m.bag[2].rarity >= 1));
});
const NEW_MOB = { damage: 0, awake: false, cooldown: 0, hurt: {}, act: 9, next: 0, mark: null, stun: 0, shield: 0, raised: 0, chase: null, crowd: 2 };
test('어둠광석: 횃불이 닿으면 평범해지고, 등불로만 캐면 더 많이 나온다', () => {
    const dig_one = (torch: boolean) => {
        const s = empty(1), m = s.miners[0]; s.tiles[tile_at(19.5, 16.5)] = GLOOM; m.face_x = -1;
        if (torch) input_lantern(s, 'p1', { type: 'torch' });
        input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 4);
        assert.equal(s.tiles[tile_at(19.5, 16.5)], FLOOR); return m.ore;
    };
    assert.equal(dig_one(true), 4); assert.equal(dig_one(false), 14);
});
test('어둠광석: 먼 곳의 반짝임은 알려 주지 않는다', () => {
    const s = empty(1); s.tiles[tile_at(26.5, 16.5)] = GLOOM; s.tiles[tile_at(38.5, 16.5)] = GLOOM; run(s, 0.3);
    assert.deepEqual(view_lantern(s, 'p1').glints, [tile_at(26.5, 16.5)]);
});
test('연계: 얼림과 돌진 다음에 맞는 공격이 이어지고, 동료가 이으면 더 세다', () => {
    const strike = (mark: 'ice' | 'dash' | null, weapon: string, by: string) => {
        const s = empty(2), m = s.miners[0]; s.miners[1].x = 4.5; s.miners[1].y = 4.5;
        give_item(s, m, { id: weapon, rarity: 0, level: 0 }); m.sets[0].weapon = m.bag.at(-1)!.uid;
        s.mobs = [1, 2].map((k) => ({ ...NEW_MOB, id: 900 + k, kind: 'slime' as const, x: m.x - k, y: m.y, hp: 900, max: 900, frozen: 99, hurt: {}, mark: mark && k === 1 ? { kind: mark, by, left: 9 } : null }));
        run(s, 1 / TICK_HZ); // 불빛이 닿아야 겨눌 수 있다
        input_lantern(s, 'p1', { type: 'keys', attack: true }); tick_lantern(s, 1 / TICK_HZ, dice);
        return { hit: 900 - s.mobs[0].hp, splash: 900 - s.mobs[1].hp, combo: s.events.find((e) => e.e === 'combo')?.k };
    };
    const plain = strike(null, 'w_hammer', 'p1'), alone = strike('ice', 'w_hammer', 'p1'), team = strike('ice', 'w_hammer', 'p2');
    assert.equal(plain.combo, undefined); assert.equal(alone.combo, 'shatter'); assert.ok(alone.hit > plain.hit * 2); assert.ok(team.hit > alone.hit);
    const steam = strike('ice', 'w_ember', 'p2'); assert.equal(steam.combo, 'steam'); assert.ok(steam.splash > 0);
    assert.equal(strike('dash', 'w_hammer', 'p2').combo, 'crush'); assert.equal(strike('dash', 'w_ember', 'p2').combo, undefined);
});
/** 보스 바로 앞에 선 상태 */
function boss_room(n: number, kind: 'boss_slime' | 'boss_furnace' = 'boss_slime') {
    const { s } = at_boss(n, 3, kind);
    const boss = s.mobs.find((o) => o.kind === kind)!, hearth = s.hearths[0]; s.mobs = [boss]; s.finds = []; s.traps = [];
    s.miners.forEach((m, i) => { m.x = hearth.x - 1 + i; m.y = hearth.y; });
    run(s, 1 / TICK_HZ); assert.ok(boss.awake); boss.act = 99; boss.damage = 0;
    return { s, boss };
}
test('보스 방패: 여럿이면 한 명을 쫓고, 기둥을 다 부수면 쓰러져 무방비가 된다', () => {
    for (const n of [2, 3, 4]) {
        const { s, boss } = boss_room(n); boss.hp = boss.max * 0.6; run(s, 0.2);
        const pillars = () => s.mobs.filter((o) => o.kind === 'pillar');
        assert.equal(pillars().length, n - 1); assert.ok(boss.shield && s.miners.some((m) => m.id === boss.chase));
        assert.ok(pillars().every((o) => s.tiles[tile_at(o.x, o.y)] === FLOOR));
        assert.equal(view_lantern(s, 'p1').mobs.filter((o) => o.kind === 'pillar').length, n - 1, '어두워도 기둥은 보인다');
        for (let k = 0; k < 40 && pillars().length; k++) { for (const o of pillars()) o.hp = 1; const o = pillars()[0], m = s.miners[0]; m.x = o.x; m.y = o.y + 0.5; m.hp = 100; input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.4); }
        assert.equal(boss.shield, 0); assert.ok(boss.stun > 0); assert.equal(boss.chase, null);
        run(s, 0.5); assert.equal(boss.raised, 1, '같은 구간에서 두 번 쓰지 않는다');
    }
});
test('보스 방패: 도중에 혼자 남으면 기믹이 풀린다', () => {
    const { s, boss } = boss_room(2); boss.hp = boss.max * 0.6; run(s, 0.2); assert.ok(boss.shield);
    s.miners[1].away = true; run(s, 0.2); assert.equal(boss.shield, 0); assert.equal(boss.stun, 0, '창을 닫아 기절을 얻지는 못한다'); assert.ok(!s.mobs.some((o) => o.kind === 'pillar'));
});
test('보스: 혼자면 방패도 붙잡기도 없고 체력도 훨씬 적다', () => {
    const solo = boss_room(1), duo = boss_room(2); assert.ok(solo.boss.max < duo.boss.max * 0.5);
    solo.boss.hp = solo.boss.max * 0.2; solo.boss.act = 0;
    for (let i = 0; i < 40 * TICK_HZ; i++) { solo.s.miners[0].hp = 100; solo.s.events = []; tick_lantern(solo.s, 1 / TICK_HZ, dice); assert.ok(!solo.boss.shield && !solo.s.zones.some((z) => z.hold) && !solo.s.miners[0].held); }
});
test('보스 붙잡기: 한 명만 묶이고, 묶이면 못 움직이며, 동료가 E로 풀어 준다', () => {
    const { s } = boss_room(3), m = s.miners[0];
    s.zones = s.miners.map((x) => ({ x: x.x, y: x.y, r: 1.5, left: 0.01, total: 1, damage: 1, element: 'none' as const, hold: true })); run(s, 0.1);
    assert.equal(s.miners.filter((x) => x.held > 0).length, 1); assert.ok(m.held > 0 && view_lantern(s, 'p2').miners[0].held);
    const x = m.x; input_lantern(s, 'p1', { type: 'keys', dx: -1, attack: true }); input_lantern(s, 'p1', { type: 'skill', n: 0 }); run(s, 0.5);
    assert.equal(m.x, x); assert.equal(Object.keys(m.cooldowns).length, 0);
    s.miners[1].x = m.x + 1; s.miners[1].y = m.y; input_lantern(s, 'p2', { type: 'keys', use: true }); run(s, FREE_S + 0.2);
    assert.equal(m.held, 0); assert.equal(s.miners[1].stats.rescued, 1);
});
test('보스 예고: 두 층 전부터 알려 주고 그대로 나오며, 직전 화로에서 약점 무기를 받는다', () => {
    for (let i = 0; i < 8; i++) {
        const c = ctx(i), s = create_lantern(make_players(2), c, 8); s.plan[9] = null; s.plan[10] = i % 2 ? 'boss_slime' : 'boss_furnace';
        const light = (floor: number) => { s.mobs = s.mobs.filter((o) => o.kind.startsWith('boss_')); s.finds = []; const h = s.hearths.find((x) => x.floor === floor)!; h.progress = HEARTH_S; s.miners.forEach((m) => { m.x = h.x; m.y = h.y; m.hp = 100; input(s, m.id, { type: 'keys', use: true }, c); }); tick_lantern(s, 1 / TICK_HZ, c); assert.equal(s.cleared, floor); };
        assert.equal(view_lantern(s, 'p1').omen, null); light(8); const omen = view_lantern(s, 'p1').omen!; assert.equal(omen.floor, 10); assert.equal(omen.kind, s.plan[10]);
        light(9); const gift = omen.weak === 'fire' ? 'w_ember' : 'w_frost'; assert.ok(s.miners.every((m) => m.bag.some((g) => g.id === gift)));
        const guard = s.hearths.find((h) => h.floor === 10)!.guard; assert.equal(s.mobs.find((o) => o.id === guard)?.kind, omen.kind);
    }
});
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
test('드나들기: 죽은 동료만 남아도 새로고침하는 사람을 기다려 준다', () => {
    const s = empty(2); s.miners[0].status = 'dead'; s.miners[1].away = true; run(s, 5); assert.equal(s.phase, 'play');
    return_miner(s.miners[1]); run(s, 1); assert.equal(s.phase, 'play');
});
test('장비: 가방이 차면 안 입은 가장 낮은 등급을 대신 바꾼다', () => {
    const s = empty(1), m = s.miners[0]; while (m.bag.length < 18) give_item(s, m, { id: 'w_sword', rarity: 1, level: 0 });
    give_item(s, m, { id: 'w_hammer', rarity: 3, level: 0 }); assert.equal(m.bag.length, 18); assert.ok(m.bag.some((g) => g.id === 'w_hammer'));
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
    for (let y = 1; y < BAND_H - 1; y++) if (y !== 16) s.tiles[y * MAP_W + 22] = DIRT;
    const p = { x: 21.5, y: 16.95 }; for (let i = 0; i < 30; i++) walk(s.tiles, p, 1, 0, 0.28);
    assert.ok(p.x > 23);
});
test('등불: 이상한 입력을 퍼부어도 벽을 뚫거나 값이 깨지지 않는다', () => {
    const rng = seeded(9), junk = [null, undefined, 1, 'x', [], {}, { type: 'keys', dx: 999, dy: -1e9 }, { type: 'keys', dx: 'NaN', dy: {} }, { type: 'keys', dx: Infinity, attack: 'yes', use: 1 }, { type: 'torch' }, { type: '__proto__' }, { type: 'skill', n: 0 }, { type: 'skill', n: 1 }, { type: 'skill', n: '__proto__' }, { type: 'set', n: 1 }, { type: 'set', n: 1.5 }, { type: 'copy', n: 2 }, { type: 'equip', uid: 'x' }, { type: 'strip', slot: '__proto__' }, { type: 'salvage', uid: 'g1' }, { type: 'craft', slot: 'x' }, { type: 'vote', n: 99 }, { type: 'vote', n: 'length' }, { type: 'potion' }, { type: 'keys', dx: 1, dy: 1, attack: true, use: true }];
    for (let i = 0; i < 40; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i));
        for (let t = 0; t < 400 && s.phase === 'play'; t++) {
            for (const m of s.miners) input_lantern(s, m.id, junk[Math.floor(rng() * junk.length)]);
            input_lantern(s, '없는 사람', { type: 'torch' });
            const before = s.miners.map((m) => [m.x, m.y]);
            run(s, 1 / TICK_HZ);
            s.miners.forEach((m, k) => {
                assert.ok([m.x, m.y, m.hp, m.ore, m.stat.attack].every(Number.isFinite)); assert.equal(s.tiles[tile_at(m.x, m.y)], FLOOR);
                assert.ok(Math.hypot(m.x - before[k][0], m.y - before[k][1]) < 5, '한 번에 멀리 뛰지 않는다');
            });
        }
    }
});
test('채집: 놓인 것은 모두 빈칸에 있고, 불빛이 닿기 전에는 알려 주지 않는다', () => {
    for (let i = 0; i < 60; i++) {
        const s = create_lantern(make_players(1), ctx(i), 1 + i % 12);
        assert.ok(s.finds.length > 8);
        for (const f of s.finds) { assert.equal(s.tiles[tile_at(f.x, f.y)], FLOOR); assert.ok(Math.hypot(f.x - s.camp.x, f.y - s.camp.y) > 3); }
        assert.equal(new Set(s.finds.map((f) => tile_at(f.x, f.y))).size, s.finds.length, '겹쳐 놓지 않는다');
        assert.equal(view_lantern(s, 'p1').finds.length, s.finds.filter((f) => f.found).length);
    }
});
const lay = (s: lantern_state, kind: find_kind, x: number, y: number) => { const f = { kind, x, y, progress: 0, found: true, noisy: 0 }; s.finds.push(f); return f; };
test('채집: 버섯은 밟으면 점액이 되고, 항아리는 치면 깨지고, 빛꽃은 따면 횃불이 된다', () => {
    const s = empty(1), m = s.miners[0]; m.hp = 50;
    lay(s, 'mush', m.x, m.y); run(s, 0.1); assert.equal(m.gel, 1); assert.ok(m.hp >= 57); assert.equal(s.finds.length, 0);
    lay(s, 'barrel', m.x + 1, m.y); input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.1); assert.equal(m.wood, 2); assert.equal(s.finds.length, 0);
    const torches = m.torches; lay(s, 'bloom', m.x + 1, m.y); run(s, 1); assert.ok(m.safe, '꽃 곁은 안전하다');
    input_lantern(s, 'p1', { type: 'keys', use: true }); run(s, 1); assert.equal(m.torches, torches + 1);
});
test('금고: 함께 열면 빠르고, 몬스터를 깨우고, 폭탄으로 따면 장비가 부서진다', () => {
    const open = (n: number, sec: number) => { const s = empty(n); lay(s, 'safe', 21, 16.5); s.miners.forEach((m) => input_lantern(s, m.id, { type: 'keys', use: true })); run(s, sec); return s; };
    assert.equal(open(1, OPEN_S.safe! - 1).finds.length, 1);
    const pair = open(2, OPEN_S.safe! / 2 + 0.3); assert.equal(pair.finds.length, 0);
    for (const m of pair.miners) { assert.equal(m.ore, 8); assert.ok(m.bag.length >= 2); }
    const s = empty(1), m = s.miners[0]; lay(s, 'safe', m.x + 1, m.y); const before = m.bag.length;
    s.props.push({ kind: 'bomb', x: m.x, y: m.y, left: 0.1, power: 1, tick: 0, owner: 'p1' }); run(s, 0.3);
    assert.equal(s.finds.length, 0); assert.equal(m.ore, 8); assert.equal(m.bag.length, before);
});
test('길: 층마다 좌우 테마가 다르고, 초반에는 견딜 만한 쪽이 꼭 있다', () => {
    for (let i = 0; i < 60; i++) {
        const s = create_lantern(make_players(1), ctx(i));
        for (const b of s.bands.slice(1)) assert.notEqual(b[0].theme, b[1].theme);
        assert.ok(s.bands[1].some((b) => ['cave', 'moss', 'water', 'ruin'].includes(b.theme)));
    }
});
test('이상한 벽: 좋은 일과 나쁜 일이 섞이고, 나쁜 일도 피할 틈을 준다', () => {
    const seen: Record<string, number> = {};
    for (let i = 0; i < 300; i++) {
        const s = empty(1), m = s.miners[0]; s.tiles[tile_at(21.5, 16.5)] = ODD; input(s, 'p1', { type: 'keys', attack: true }, dice);
        for (let t = 0; t < 40 && s.tiles[tile_at(21.5, 16.5)] === ODD; t++) { s.events = []; tick_lantern(s, 1 / TICK_HZ, dice); }
        const e = s.events.find((x) => x.e === 'lucky' || x.e === 'cursed')!; seen[`${e.e}:${e.k}`] = (seen[`${e.e}:${e.k}`] ?? 0) + 1;
        assert.ok(!s.events.some((x) => x.e === 'hurt'), '여는 순간 맞지는 않는다'); assert.ok(s.zones.every((z) => z.left > 0.8));
    }
    assert.equal(Object.keys(seen).length, 9); const good = Object.entries(seen).filter(([k]) => k.startsWith('lucky')).reduce((n, [, v]) => n + v, 0); assert.ok(good > 135 && good < 195, String(good));
});
test('함정: 가시는 다치게 하고, 덫은 여럿일 때만 물며 동료가 풀어 줘야 한다', () => {
    const set = (n: number, kind: 'spike' | 'snare') => { const s = empty(n), m = s.miners[0]; s.traps = [{ kind, x: m.x, y: m.y, found: true, rest: 0 }]; for (const x of s.miners.slice(1)) x.x = m.x + 1.2; return s; };
    const hurt = set(1, 'spike'); run(hurt, 1); assert.equal(hurt.miners[0].hp, 86); assert.equal(hurt.traps.length, 1);
    const solo = set(1, 'snare'); run(solo, 1); assert.equal(solo.miners[0].held, 0); assert.equal(view_lantern(solo, 'p1').traps.length, 0, '혼자면 보이지도 않는다');
    const duo = set(2, 'snare'), [m, friend] = duo.miners; assert.equal(view_lantern(duo, 'p2').traps.length, 1); run(duo, 15); assert.ok(m.held > 0 && m.snared, '시간이 지나도 저절로 풀리지 않는다'); assert.ok(m.hp > 60);
    input_lantern(duo, 'p2', { type: 'keys', use: true }); run(duo, FREE_S + 0.2); assert.equal(m.held, 0); assert.equal(friend.stats.rescued, 1);
    const left = set(2, 'snare'); run(left, 1); left.miners[1].away = true; run(left, 0.2); assert.equal(left.miners[0].held, 0, '구해 줄 사람이 없으면 놓아준다');
});
test('봉인된 방: 무엇으로도 안 뚫리고, 여럿이면 두 발판을 함께, 혼자면 하나로 열린다', () => {
    const room = (n: number) => { const s = empty(n), seals = [tile_at(25.5, 16.5), tile_at(25.5, 17.5)]; for (const i of seals) s.tiles[i] = SEAL; s.vaults = [{ seals, plates: [{ x: 10.5, y: 10.5 }, { x: 30.5, y: 10.5 }], floor: 1 }]; s.props.push({ kind: 'bomb', x: 25.5, y: 15.5, left: 0.1, power: 1, tick: 0, owner: 'p1' }); run(s, 0.3); assert.equal(s.tiles[seals[0]], SEAL); return s; };
    const duo = room(2); duo.miners[0].x = 10.5; duo.miners[0].y = 10.5; run(duo, 0.2); assert.equal(duo.vaults.length, 1); duo.miners[1].x = 30.5; duo.miners[1].y = 10.5; run(duo, 0.2); assert.equal(duo.vaults.length, 0); assert.equal(duo.tiles[tile_at(25.5, 16.5)], FLOOR);
    const solo = room(1); solo.miners[0].x = 30.5; solo.miners[0].y = 10.5; run(solo, 0.2); assert.equal(solo.vaults.length, 0);
    let made = 0; for (let i = 0; i < 40; i++) made += create_lantern(make_players(2), ctx(i), 3).vaults.length; assert.ok(made > 10);
});
test('화약통: 치면 잠시 뒤 터져 벽을 부순다', () => {
    const s = empty(1), m = s.miners[0]; lay(s, 'keg', m.x + 1, m.y); s.tiles[tile_at(m.x + 2, m.y)] = DIRT; input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.1); input_lantern(s, 'p1', { type: 'keys' });
    assert.equal(s.tiles[tile_at(m.x + 2, m.y)], DIRT); run(s, 1.5); assert.equal(s.tiles[tile_at(m.x + 2, m.y)], FLOOR);
});
