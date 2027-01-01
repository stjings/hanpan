import { DIRT, FLOOR, MAP_H, MAP_W, ORE, TICK_HZ, UNKNOWN, create_lantern, input_lantern, tick_lantern, tile_at, view_lantern, type lantern_view } from '../src/shared/lantern.ts';
import { make_players, seeded } from './helpers.ts';

/**
 * 화면에 보이는 정보(view 와 known)만 보고 움직이는 시험용 봇. 서버 속 정답을 보면 난이도가 거짓으로 쉽게 나온다.
 * close: 앞사람을 따라 붙어 다닌다. 아니면 서로 기다리지 않는다. 단서가 같아서 이때도 길은 자주 겹친다.
 */
const HINT: Record<string, [number, number]> = { 동쪽: [1, 0], 남동쪽: [1, 1], 남쪽: [0, 1], 남서쪽: [-1, 1], 서쪽: [-1, 0], 북서쪽: [-1, -1], 북쪽: [0, -1], 북동쪽: [1, -1] };

type memory = Record<string, { x: number; y: number }> & { waited?: any };
const WAIT_TICKS = 25;

export function bot_keys(v: lantern_view, known: number[], id: string, close: boolean, plan: memory = {}) {
    const me = v.miners.find((m) => m.id === id)!;
    const stop = { type: 'keys', dx: 0, dy: 0, attack: false, use: false };
    if (me.status !== 'ok') return stop;
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - me.x, p.y - me.y);
    const mates = v.miners.filter((m) => m.id !== id && m.status === 'ok');
    const fallen = v.miners.find((m) => m.status === 'down');
    const foes = v.mobs.filter((o) => far(o) < 4).sort((a, b) => far(a) - far(b));
    if (foes.length && far(foes[0]) < 1.7) return { ...stop, attack: true };
    // 벽으로 막혀 못 오는 몬스터도 있으니 기다리는 데 한도를 둔다
    plan.waited ??= {};
    if (!foes.length) plan.waited[id] = 0;
    else if (foes[0].awake && (plan.waited[id] = (plan.waited[id] ?? 0) + 1) < WAIT_TICKS) return stop;
    let goal: { x: number; y: number };
    if (fallen) { if (far(fallen) < 1.5) return { ...stop, use: true }; goal = fallen; }
    else if (me.hp < 45 && me.safe && !me.merged) return stop;
    else if (v.hearth && far(v.hearth) < 1.5) return { ...stop, use: true };
    else if (close && mates[0] && me.id > mates[0].id) { if (far(mates[0]) < 1.6) return { ...stop, use: true }; goal = mates[0]; }
    else if (close && mates.some((m) => far(m) > 3)) return stop;
    else if (v.hearth) goal = v.hearth;
    else {
        // 목표가 몸을 따라 움직이면 두 길 사이에서 떨기만 한다. 닿을 때까지 그대로 둔다
        if (!plan[id] || far(plan[id]) < 1.5) { const [x, y] = HINT[v.hint]; plan[id] = { x: Math.min(MAP_W - 1.5, Math.max(1.5, me.x + x * 5)), y: Math.min(MAP_H - 1.5, Math.max(1.5, me.y + y * 5)) }; }
        goal = plan[id];
    }
    return { ...stop, ...route(known, me, goal) };
}

/** 아는 칸은 그대로, 벽은 캐는 시간만큼 비싸게 쳐서 가장 싼 길의 첫걸음을 고른다 */
function route(known: number[], me: { x: number; y: number }, goal: { x: number; y: number }) {
    const from = tile_at(me.x, me.y), h = known.length / MAP_W;
    const to = Math.min(h - 2, Math.max(1, Math.floor(goal.y))) * MAP_W + Math.min(MAP_W - 2, Math.max(1, Math.floor(goal.x)));
    const price = (i: number) => (known[i] === FLOOR ? 1 : known[i] === DIRT ? 5 : known[i] === ORE ? 6 : known[i] === UNKNOWN ? 3 : Infinity);
    const cost = known.map(() => Infinity);
    // 값이 작은 정수라서 비용별 통에 담으면 정렬 없이 가장 싼 칸부터 꺼낼 수 있다
    const bins: number[][] = [[to]];
    cost[to] = 0;
    for (let c = 0; c < bins.length; c++) {
        for (const i of bins[c] ?? []) {
            if (cost[i] !== c) continue;
            for (const n of [i - 1, i + 1, i - MAP_W, i + MAP_W]) { const sum = c + price(i); if (sum < (cost[n] ?? -1)) { cost[n] = sum; (bins[sum] ??= []).push(n); } }
        }
        if (cost[from] <= c) break;
    }
    const next = [from - 1, from + 1, from - MAP_W, from + MAP_W].sort((a, b) => cost[a] + price(a) - cost[b] - price(b))[0];
    const x = (next % MAP_W) + 0.5 - me.x, y = Math.floor(next / MAP_W) + 0.5 - me.y;
    const side = Math.abs(next - from) === 1;
    // 옆으로 갈 때는 먼저 줄을 맞춰야 모서리에 걸리지 않는다
    const off = side ? y : x;
    if (Math.abs(off) > 0.25) return side ? { dx: 0, dy: Math.sign(off) } : { dx: Math.sign(off), dy: 0 };
    return { dx: side ? Math.sign(x) : 0, dy: side ? 0 : Math.sign(y), attack: known[next] === DIRT || known[next] === ORE };
}

export function play_lantern(n: number, seed: number, close = true, limit = 240) {
    const ctx = { now: 0, rng: seeded(seed), scale: 1 };
    const s = create_lantern(make_players(n), ctx);
    const plan: memory = {};
    while (s.phase === 'play' && s.time < limit) {
        for (const m of s.miners) {
            input_lantern(s, m.id, bot_keys(view_lantern(s, m.id), s.known, m.id, close, plan));
            if (!m.safe && m.dark > 1.5) input_lantern(s, m.id, { type: 'torch' });
        }
        s.events = []; s.changed = [];
        tick_lantern(s, 1 / TICK_HZ);
    }
    return s;
}
