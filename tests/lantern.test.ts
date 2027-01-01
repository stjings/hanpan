import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEDROCK, BLEED_S, DIRT, FLOOR, HEARTH_S, MAP_H, MAP_W, ORE, REVIVE_S, TICK_HZ, UNKNOWN, WOOD, create_lantern, give_item, input_lantern as input, max_hp, speed_of, tick_lantern, tile_at, view_gear, view_lantern, walk, type lantern_state } from '../src/shared/lantern.ts';
import { ITEMS, TORCH_WOOD, memory_stats } from '../src/shared/lantern-items.ts';
import { make_players, seeded } from './helpers.ts';
import { play_lantern } from './lantern_bot.ts';

const ctx = (seed = 1) => ({ now: 0, rng: seeded(seed), scale: 1 });
const dice = ctx(5);
const input_lantern = (s: lantern_state, id: string, a: any) => input(s, id, a, dice);
const run = (s: lantern_state, sec: number) => { for (let i = 0; i < sec * TICK_HZ; i++) { s.events = []; s.changed = []; tick_lantern(s, 1 / TICK_HZ, dice); } };
/** 벽도 몬스터도 없는 넓은 방. 한 가지 규칙만 떼어 보기 위한 것이다 */
function empty(n: number) {
    const s = create_lantern(make_players(n), ctx());
    s.tiles = s.tiles.map((t) => (t === BEDROCK ? t : FLOOR));
    s.mobs = []; s.chests = []; s.camp = { x: 4.5, y: 4.5 }; s.hearth.x = 38.5; s.hearth.y = 26.5;
    s.miners.forEach((m, i) => { m.x = 20.5 + i; m.y = 16.5; });
    return s;
}

test('등불 지도: 300개 모두 테두리가 막혀 있고 시작점과 화로가 비어 있다', () => {
    for (let i = 0; i < 300; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i), 1 + (i % 20));
        s.tiles.forEach((t, k) => { const x = k % MAP_W, y = Math.floor(k / MAP_W); assert.equal(t === BEDROCK, x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1); });
        for (const p of [s.hearth, ...s.miners]) assert.equal(s.tiles[tile_at(p.x, p.y)], FLOOR);
        assert.ok(s.mobs.every((o) => Math.hypot(o.x - s.camp.x, o.y - s.camp.y) > 9), '시작하자마자 맞지 않는다');
    }
});
test('등불: 안 보이는 몬스터, 화로, 지형이 새지 않는다', () => {
    const s = create_lantern(make_players(2), ctx(3));
    const v = view_lantern(s, 'p1');
    assert.equal(v.hearth, null);
    assert.equal(v.mobs.length, 0);
    assert.ok(s.known.filter((t) => t === UNKNOWN).length > 1000);
    assert.ok(!JSON.stringify(v).includes(`"x":${s.hearth.x},"y":${s.hearth.y}`));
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
    for (let y = 1; y < MAP_H - 1; y++) s.tiles[y * MAP_W + 21] = DIRT;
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
    const light = (n: number) => { const s = empty(n); s.miners.forEach((m) => { m.x = 38.5; m.y = 27.5; input_lantern(s, m.id, { type: 'keys', use: true }); }); run(s, HEARTH_S / 2 + 0.2); return s.phase; };
    assert.equal(light(1), 'play'); assert.equal(light(2), 'camp');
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
    const uid = (id: string) => m.bag.find((g) => g.id === id)!.uid, slow = speed_of(s, m);
    input_lantern(s, 'p1', { type: 'skill', n: 0 }); assert.ok(m.cooldowns[uid('w_pick')] > 0);
    input_lantern(s, 'p1', { type: 'set', n: 1 }); input_lantern(s, 'p1', { type: 'equip', uid: uid('w_sword') });
    assert.equal(m.set, 1); assert.ok(speed_of(s, m) > slow);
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
    assert.match(input_lantern(s, 'p1', { type: 'upgrade', uid: g.uid })!, /쉼터/); assert.equal(g.level, 0);
    s.phase = 'camp';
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
    s.mobs = [{ id: 999, kind: 'golem', x: m.x + 2, y: m.y, hp: 500, max: 500, damage: 0, awake: false, cooldown: 0, frozen: 99, hurt: {}, act: 9, next: 0 }]; run(s, 3);
    assert.ok(s.mobs[0].hp < 500);
});
test('등불: 나무 벽에서 나무가 나오고, 폭탄은 벽을 한꺼번에 부순다', () => {
    const s = empty(1), m = s.miners[0]; s.tiles[tile_at(19.5, 16.5)] = WOOD; s.tiles[tile_at(21.5, 16.5)] = DIRT; s.tiles[tile_at(20.5, 18.5)] = DIRT;
    input_lantern(s, 'p1', { type: 'skill', n: 1 }); run(s, 1.6);
    assert.equal(m.wood, 2); assert.ok([[19.5, 16.5], [21.5, 16.5], [20.5, 18.5]].every(([x, y]) => s.tiles[tile_at(x, y)] === FLOOR));
});
test('등불: 쉼터에서 모두 길을 골라야 내려가고, 죽은 사람도 쉼터에서 일어난다', () => {
    const s = empty(2); s.miners[0].status = 'dead'; s.miners[1].x = 38.5; s.miners[1].y = 27.5; input_lantern(s, 'p2', { type: 'keys', use: true }); run(s, HEARTH_S + 0.3);
    assert.equal(s.phase, 'camp'); assert.equal(s.miners[0].status, 'ok'); assert.equal(s.exits.length, 3);
    input_lantern(s, 'p1', { type: 'vote', n: 1 }); run(s, 1); assert.equal(s.floor, 1);
    const way = s.exits[1]; input_lantern(s, 'p2', { type: 'vote', n: 1 }); run(s, 0.1);
    assert.equal(s.floor, 2); assert.equal(s.phase, 'play'); assert.equal(s.theme, way.theme);
});
test('보스: 살아 있으면 화로를 못 켜고, 쓰러뜨리면 모두 희귀 이상 장비와 수정을 받는다', () => {
    const s = create_lantern(make_players(2), ctx(4), 10), boss = s.mobs.find((o) => o.kind.startsWith('boss_'))!;
    assert.ok(boss); assert.ok(view_lantern(s, 'p1').guarded); assert.equal(view_lantern(s, 'p1').boss, null);
    s.mobs = [boss]; boss.hp = 1; boss.awake = true; boss.frozen = 9;
    for (const m of s.miners) { m.x = s.hearth.x; m.y = s.hearth.y - 1; input_lantern(s, m.id, { type: 'keys', use: true }); }
    run(s, 1); assert.equal(s.hearth.progress, 0);
    input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 0.5);
    assert.ok(!view_lantern(s, 'p1').guarded); assert.ok(s.miners.every((m) => m.crystal === 2 && m.bag.length === 3 && m.bag[2].rarity >= 1));
});
test('장비: 남의 가방과 도감은 내 화면 정보에 섞이지 않는다', () => {
    const s = create_lantern(make_players(2), ctx(3)); give_item(s, s.miners[1], { id: 'r_moon', rarity: 2, level: 0 });
    assert.ok(!JSON.stringify(view_gear(s, 'p1')).includes('r_moon')); assert.ok(!JSON.stringify(view_lantern(s, 'p1').miners.map(({ look, ...m }) => m)).includes('r_moon'));
});
test('등불: 입구에 걸치게 서서 밀어도 한 칸 굴로 들어간다', () => {
    const s = empty(1);
    for (let y = 1; y < MAP_H - 1; y++) if (y !== 16) s.tiles[y * MAP_W + 22] = DIRT;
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
test('등불: 봇 60판이 멈추지 않고 4층을 깨거나 전멸한다', () => {
    for (let i = 0; i < 60; i++) { const r = play_lantern(1 + (i % 4), 1000 + i, i % 8 < 4, { last: 4, limit: 900 }); assert.ok(!r.deaths.startsWith('멈춤'), `씨앗 ${1000 + i} ${r.deaths}`); }
});
