import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all_dials, clue_holds, wheel, wire_answer, type wheel_state } from '../src/shared/wheel.ts';
import { make_players, seeded } from './helpers.ts';

/** 원하는 종류의 문제가 나올 때까지 단계를 넘긴다 */
function* puzzles(kind: string, count: number, people: number[]) {
    for (const n of people) for (let i = 0, got = 0; got < count; i++) {
        const ctx = { now: 0, rng: seeded(i * 7 + n), scale: 1 };
        const s = wheel.create(make_players(n), ctx, {});
        s.pins = 99;
        while (!s.over) { if (s.phase === 'solve' && s.puzzle.kind === kind) { got++; yield { s, n, ctx }; } wheel.timeout(s, ctx); }
    }
}
const ids = (s: wheel_state) => s.seats.map((p) => p.id);
const MANY = [2, 3, 4, 5, 6];

test('바늘: 모두의 단서를 합치면 답이 하나, 혼자서는 못 푼다', () => {
    for (const { s } of puzzles('dial', 30, MANY)) {
        const p = s.puzzle as Extract<typeof s.puzzle, { kind: 'dial' }>;
        const every = all_dials(p.owner.length);
        const fit = (who?: string) => every.filter((v) => p.clues.every((c) => (who && c.to !== who) || clue_holds(c.clue, v)));
        assert.deepEqual(fit(), [p.target]);
        for (const id of ids(s)) assert.ok(fit(id).length > 1);
    }
});
test('무늬: 정답 그림을 보는 사람과 단추를 가진 사람이 다르고, 그림끼리 헷갈리지 않는다', () => {
    for (const { s } of puzzles('glyph', 60, MANY)) {
        const p = s.puzzle as Extract<typeof s.puzzle, { kind: 'glyph' }>;
        assert.equal(new Set(p.buttons.map((b) => b.glyph)).size, p.buttons.length);
        p.order.forEach((g, i) => assert.notEqual(p.buttons.find((b) => b.glyph === g)!.owner, p.viewer[i]));
        for (const id of ids(s)) assert.ok(p.buttons.some((b) => b.owner === id), '모두 단추를 하나 이상 가진다');
    }
});
test('짐: 균형이 되는 배치가 있고, 내 짐의 무게는 내 화면에 없다', () => {
    for (const { s } of puzzles('crate', 60, MANY)) {
        const p = s.puzzle as Extract<typeof s.puzzle, { kind: 'crate' }>;
        const sums = Array.from({ length: 64 }, (_, m) => p.crates.reduce((t, c, i) => t + (m >> i & 1 ? c.weight : -c.weight), 0));
        assert.ok(sums.includes(0));
        for (const id of ids(s)) {
            const v = wheel.view(s, id);
            assert.ok(v.know.every((k: any) => p.crates[k.crate].owner !== id));
            assert.ok(!JSON.stringify(v.board).includes('weight'));
        }
    }
});
test('전선: 답이 항상 있고, 만지는 사람은 설명서를, 나머지는 선을 못 본다', () => {
    const used = new Set<number>();
    for (const { s } of puzzles('wire', 60, MANY)) {
        const p = s.puzzle as Extract<typeof s.puzzle, { kind: 'wire' }>;
        for (const b of p.boxes) { const a = wire_answer(p.rules, b.wires); used.add(a.rule); assert.ok(b.wires[a.index]); }
        for (const id of ids(s)) {
            const v = wheel.view(s, id);
            assert.equal(!!v.board.wires, id === p.boxes[0].operator);
            if (v.board.wires) assert.equal(v.know.length, 0);
        }
    }
    assert.equal(used.size, 5, '다섯 규칙이 모두 쓰인다');
});
test('화면으로 보내는 내용에 정답이 섞이지 않는다', () => {
    for (const kind of ['dial', 'glyph', 'crate', 'wire']) for (const { s } of puzzles(kind, 10, [3])) {
        for (const id of [...ids(s), null]) assert.doesNotMatch(JSON.stringify(wheel.view(s, id)), /"(target|order|viewer|boxes|reader|clues)"/);
        assert.deepEqual(wheel.view(s, null).know, []);
    }
});
test('틀리면 안전핀이 빠지고, 다 빠지면 끝난다', () => {
    for (const { s, ctx } of puzzles('wire', 1, [2])) {
        s.pins = 2;
        const p = s.puzzle as Extract<typeof s.puzzle, { kind: 'wire' }>;
        for (const left of [1, 0]) {
            const b = p.boxes[p.at];
            const bad = (wire_answer(p.rules, b.wires).index + 1) % b.wires.length;
            assert.equal(wheel.act(s, b.operator, { type: 'cut', index: bad }, ctx), null);
            assert.equal(s.pins, left);
        }
        assert.equal(s.outcome, 'stuck');
        break;
    }
});
test('아무 행동이나 마구 보내도 깨지지 않고 반드시 끝난다', () => {
    const junk = [undefined, null, -1, 0, 1, 2, 3, 5, 99, 1.5, 'L', 'R', 'p1', 'p2', '__proto__', {}];
    for (let i = 0; i < 400; i++) {
        const rng = seeded(i), ctx = { now: 0, rng, scale: 1 }, any = () => junk[Math.floor(rng() * junk.length)];
        const s = wheel.create(make_players(1 + (i % 6)).map((p, n) => ({ ...p, bot: i % 6 === 0 && n > 0 })).concat(i % 6 === 0 ? [{ id: 'b1', name: '봇', bot: true, color: 1 }] : []), ctx, {});
        for (let n = 0; n < 3000 && !s.over; n++) {
            const type = ['set', 'lock', 'press', 'place', 'cut', 'thanks', 'ready', 'shout'][Math.floor(rng() * 8)];
            wheel.act(s, s.seats[Math.floor(rng() * s.seats.length)].id, { type, needle: any(), value: any(), id: any(), crate: any(), side: any(), index: any(), target: any() }, ctx);
            if (rng() < 0.02) wheel.timeout(s, ctx);
            assert.ok(s.pins >= 0 && s.pins <= 5);
        }
        assert.ok(s.over);
    }
});
