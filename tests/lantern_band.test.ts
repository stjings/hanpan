import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES } from '../src/shared/lantern.ts';
import { compile, SONGS } from '../src/client/lantern-band.ts';

test('음악: 모든 테마와 쉼터, 보스에 서로 다른 곡이 있고 몇 바퀴째든 악보가 펴진다', () => {
    const ids = [...Object.keys(THEMES), 'camp', 'boss', 'warden'], tunes = new Set<string>();
    for (const id of ids) {
        assert.ok(SONGS[id], `${id} 곡이 없다`);
        tunes.add(JSON.stringify(SONGS[id].phrases));
        for (let pass = 0; pass <= SONGS[id].again.length + 1; pass++) {
            const { notes, length } = compile(id, pass);
            assert.ok(length > 60, `${id} 가 너무 짧다`);
            assert.ok(notes.some((n) => n.main) && notes.every((n) => n.t >= 0 && n.d > 0 && Number.isFinite(n.v)), `${id} ${pass}바퀴째 음표가 깨졌다`);
        }
    }
    assert.equal(tunes.size, ids.length);
});
