import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play_lantern } from './lantern_bot.ts';

// 시험 도구는 파일끼리만 동시에 돈다. 오래 걸리는 60판을 두 파일에 나눠 기다리는 시간을 줄인다
test('등불: 봇 20판이 막히지 않고 깊어진다 (1/2)', () => {
    for (let i = 1000; i < 1020; i++) { const r = play_lantern(1 + (i % 4), i, i % 8 < 4, { limit: 240, style: i % 2 ? 'dive' : 'roam' }); assert.ok(r.s.rooms.size > 6, `씨앗 ${i} 방 ${r.s.rooms.size}개`); }
});
