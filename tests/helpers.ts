import type { game_def, game_ctx, player } from '../src/shared/types.ts';

/** 같은 씨앗이면 항상 같은 난수. 실패한 판을 그대로 다시 돌려볼 수 있다 */
export function seeded(seed: number) {
    let a = (seed + 1) * 0x9e3779b9;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export const make_players = (n: number): player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, bot: false, color: i }));

export function play_bots(g: game_def<any>, n: number, rng: () => number, stash = {}) {
    const ctx: game_ctx = { now: 0, rng, scale: 1 };
    const state = g.create(make_players(n), ctx, stash);
    let turns = 0;
    const key_of = () => `${state.phase}:${state.index ?? state.floor ?? state.stage}`;
    while (!state.over) {
        if (turns++ > 400) throw new Error('끝나지 않는 판');
        const key = key_of();
        let moved = false;
        for (const p of state.seats) {
            if (state.over || key_of() !== key) break;
            const a = g.bot(state, p.id, ctx);
            const error = a && g.act(state, p.id, a, ctx);
            if (a) moved = true;
            if (error) throw new Error(`봇이 잘못된 행동: ${state.phase} ${JSON.stringify(a)} ${error}`);
        }
        if (!state.over && !moved) g.timeout(state, ctx);
    }
    return { state, results: g.results(state), turns };
}
