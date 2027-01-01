import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play_lantern } from './lantern_bot.ts';

// 시험 도구는 파일끼리만 동시에 돈다. 오래 걸리는 60판을 두 파일에 나눠 기다리는 시간을 줄인다
test('등불: 봇 30판이 멈추지 않고 4층을 깨거나 전멸한다 (2/2)', () => {
    for (let i = 1030; i < 1060; i++) { const r = play_lantern(1 + (i % 4), i, i % 8 < 4, { last: 4, limit: 900 }); assert.ok(!r.deaths.startsWith('멈춤'), `씨앗 ${i} ${r.deaths}`); }
});
