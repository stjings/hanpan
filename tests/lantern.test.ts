import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEDROCK, BLEED_S, DIRT, FLOOR, HEARTH_S, MAP_H, MAP_W, ORE, REVIVE_S, TICK_HZ, TORCH_COST, UNKNOWN, create_lantern, input_lantern, tick_lantern, tile_at, view_lantern, walk, type lantern_state } from '../src/shared/lantern.ts';
import { make_players, seeded } from './helpers.ts';
import { play_lantern } from './lantern_bot.ts';

const ctx = (seed = 1) => ({ now: 0, rng: seeded(seed), scale: 1 });
const run = (s: lantern_state, sec: number) => { for (let i = 0; i < sec * TICK_HZ; i++) { s.events = []; s.changed = []; tick_lantern(s, 1 / TICK_HZ); } };
/** 벽도 몬스터도 없는 넓은 방. 한 가지 규칙만 떼어 보기 위한 것이다 */
function empty(n: number) {
    const s = create_lantern(make_players(n), ctx());
    s.tiles = s.tiles.map((t) => (t === BEDROCK ? t : FLOOR));
    s.mobs = []; s.camp = { x: 4.5, y: 4.5 }; s.hearth.x = 38.5; s.hearth.y = 26.5;
    s.miners.forEach((m, i) => { m.x = 20.5 + i; m.y = 16.5; });
    return s;
}

test('등불 지도: 500개 모두 테두리가 막혀 있고 시작점과 화로가 비어 있다', () => {
    for (let i = 0; i < 500; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i));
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
    assert.equal(light(1), 'play'); assert.equal(light(2), 'clear');
});
test('등불: 광석은 70%를 똑같이, 30%를 기여대로 나눈다', () => {
    const s = empty(2); s.tiles[tile_at(19.5, 16.5)] = ORE; s.miners[0].face_x = -1;
    input_lantern(s, 'p1', { type: 'keys', attack: true }); run(s, 3);
    assert.equal(s.tiles[tile_at(19.5, 16.5)], FLOOR);
    assert.ok(Math.abs(s.miners[0].ore - 2.6) < 1e-9); assert.ok(Math.abs(s.miners[1].ore - 1.4) < 1e-9);
});
test('등불: 횃불이 없으면 광석으로 만들고, 둘 다 없으면 못 꽂는다', () => {
    const s = empty(1), m = s.miners[0]; m.torches = 0;
    input_lantern(s, 'p1', { type: 'torch' }); assert.equal(s.torches.length, 0);
    m.ore = TORCH_COST; input_lantern(s, 'p1', { type: 'torch' }); assert.equal(s.torches.length, 1); assert.equal(m.ore, 0);
});
test('등불: 입구에 걸치게 서서 밀어도 한 칸 굴로 들어간다', () => {
    const s = empty(1);
    for (let y = 1; y < MAP_H - 1; y++) if (y !== 16) s.tiles[y * MAP_W + 22] = DIRT;
    const p = { x: 21.5, y: 16.95 }; for (let i = 0; i < 30; i++) walk(s.tiles, p, 1, 0, 0.28);
    assert.ok(p.x > 23);
});
test('등불: 이상한 입력을 퍼부어도 벽을 뚫거나 값이 깨지지 않는다', () => {
    const rng = seeded(9), junk = [null, undefined, 1, 'x', [], {}, { type: 'keys', dx: 999, dy: -1e9 }, { type: 'keys', dx: 'NaN', dy: {} }, { type: 'keys', dx: Infinity, attack: 'yes', use: 1 }, { type: 'torch' }, { type: '__proto__' }, { type: 'keys', dx: 1, dy: 1, attack: true, use: true }];
    for (let i = 0; i < 40; i++) {
        const s = create_lantern(make_players(1 + (i % 4)), ctx(i));
        for (let t = 0; t < 400 && s.phase === 'play'; t++) {
            for (const m of s.miners) input_lantern(s, m.id, junk[Math.floor(rng() * junk.length)]);
            input_lantern(s, '없는 사람', { type: 'torch' });
            const before = s.miners.map((m) => [m.x, m.y]);
            run(s, 1 / TICK_HZ);
            s.miners.forEach((m, k) => {
                assert.ok([m.x, m.y, m.hp, m.ore].every(Number.isFinite)); assert.equal(s.tiles[tile_at(m.x, m.y)], FLOOR);
                assert.ok(Math.hypot(m.x - before[k][0], m.y - before[k][1]) < 0.5, '한 번에 멀리 뛰지 않는다');
            });
        }
    }
});
test('등불: 봇 80판이 멈추지 않고 모두 결판난다', () => {
    for (let i = 0; i < 80; i++) assert.notEqual(play_lantern(1 + (i % 4), 1000 + i, i % 8 < 4).phase, 'play', `씨앗 ${1000 + i}`);
});
