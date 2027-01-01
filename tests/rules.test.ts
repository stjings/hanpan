import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auction, set_bonus } from '../src/shared/auction.ts';
import { elevator, up_cost } from '../src/shared/elevator.ts';
import { GAMES } from '../src/shared/games.ts';
import { RELICS, EVENTS } from '../src/shared/relics.ts';
import { make_players, play_bots, seeded } from './helpers.ts';

test('데이터 형식이 맞다', () => {
    assert.equal(RELICS.length, 24);
    assert.equal(new Set(RELICS.map((r) => r.id)).size, 24);
    for (const kind of ['toy', 'royal', 'cursed', 'machine']) assert.equal(RELICS.filter((r) => r.kind === kind).length, 6);
    assert.ok(EVENTS.some((e) => e.min_floor <= 1), '1층에서 나올 사건이 있어야 한다');
});

for (const id of Object.keys(GAMES)) {
    test(`${id}: 2~6명이 1500판을 끝까지 마친다`, () => {
        for (let i = 0; i < 1500; i++) {
            const { results } = play_bots(GAMES[id], 2 + (i % 5), seeded(i));
            assert.equal(results.rows.length, 2 + (i % 5));
            assert.ok(results.rows.every((r) => Number.isFinite(r.score) && r.score >= 0));
        }
    });
    test(`${id}: 아무도 누르지 않아도 시간 초과만으로 끝난다`, () => {
        for (let i = 0; i < 200; i++) {
            const ctx = { now: 0, rng: seeded(i), scale: 1 };
            const s = GAMES[id].create(make_players(3), ctx, {});
            let n = 0;
            while (!s.over) { assert.ok(n++ < 200); GAMES[id].timeout(s, ctx); }
        }
    });
}

test('경매: 등급과 남의 입찰액, 남의 힌트가 새지 않는다', () => {
    const ctx = { now: 0, rng: seeded(7), scale: 1 };
    const s = auction.create(make_players(3), ctx, {});
    auction.act(s, 'p1', { type: 'bid', amount: 77 }, ctx);
    const seen = auction.view(s, 'p2');
    assert.equal(seen.lot.grade, null);
    assert.ok(!JSON.stringify(seen).includes('77'));
    assert.equal(JSON.stringify(seen).match(/"hint"/g)?.length, 1);
    auction.act(s, 'p2', { type: 'peek' }, ctx);
    assert.equal(auction.view(s, 'p2').lot.grade, s.lots[0].grade);
    assert.equal(auction.view(s, 'p3').lot.grade, null);
});

test('경매: 잘못된 입찰을 막는다', () => {
    const ctx = { now: 0, rng: seeded(1), scale: 1 };
    const s = auction.create(make_players(3), ctx, {});
    for (const amount of [-1, 101, 1.5, NaN, '5', null]) assert.ok(auction.act(s, 'p1', { type: 'bid', amount }, ctx));
    assert.equal(auction.act(s, 'p1', { type: 'bid', amount: 100 }, ctx), null);
    assert.ok(auction.act(s, 'p1', { type: 'bid', amount: 1 }, ctx), '두 번 입찰할 수 없다');
    assert.ok(auction.act(s, '없는사람', { type: 'bid', amount: 1 }, ctx));
});

test('경매: 출품자는 입찰할 수 없고 판매 대금을 받는다', () => {
    const ctx = { now: 0, rng: seeded(3), scale: 1 };
    const item = { uid: 'x', relic: 'r01', grade: 'master' as const };
    const s = auction.create(make_players(3), ctx, { p1: [item] });
    s.index = s.lots.findIndex((l) => l.seller === 'p1');
    assert.ok(auction.act(s, 'p1', { type: 'bid', amount: 1 }, ctx));
    auction.act(s, 'p2', { type: 'bid', amount: 30 }, ctx);
    auction.act(s, 'p3', { type: 'bid', amount: 10 }, ctx);
    assert.equal(s.seats[0].coins, 130);
    assert.equal(s.seats[1].coins, 70);
    assert.equal(s.seats[1].items[0].relic, 'r01');
});

test('세트 보너스는 같은 분류 3점마다 붙는다', () => {
    const toys = RELICS.filter((r) => r.kind === 'toy').map((r, i) => ({ uid: `${i}`, relic: r.id, grade: 'fake' as const }));
    assert.equal(set_bonus(toys.slice(0, 2)), 0);
    assert.equal(set_bonus(toys.slice(0, 3)), 30);
    assert.equal(set_bonus(toys), 60);
});

test('엘리베이터: 남의 가방 내용이 새지 않는다', () => {
    const ctx = { now: 0, rng: seeded(5), scale: 1 };
    const s = elevator.create(make_players(3), ctx, {});
    s.seats[0].bag.push({ uid: 'secret-uid', relic: 'r01', grade: 'master' });
    assert.ok(!JSON.stringify(elevator.view(s, 'p2')).includes('secret-uid'));
    assert.ok(JSON.stringify(elevator.view(s, 'p1')).includes('secret-uid'));
    assert.ok(!JSON.stringify(elevator.view(s, null)).includes('secret-uid'));
});

test('엘리베이터: 내구도가 모자라면 추락하고 유물 하나만 남는다', () => {
    const ctx = { now: 0, rng: seeded(5), scale: 1 };
    const s = elevator.create(make_players(2), ctx, {});
    s.phase = 'vote'; s.floor = 5; s.lift = up_cost(5) - 1;
    s.seats[0].bag = [{ uid: 'a', relic: 'r01', grade: 'fake' }, { uid: 'b', relic: 'r01', grade: 'master' }];
    elevator.act(s, 'p1', { type: 'vote', vote: 'up' }, ctx);
    elevator.act(s, 'p2', { type: 'vote', vote: 'up' }, ctx);
    assert.equal(s.outcome, 'crashed');
    assert.deepEqual(s.seats[0].bag.map((b) => b.uid), ['b']);
});
