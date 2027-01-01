import type { base_state, game_ctx, game_def, player, relic_item, rng } from './types.ts';
import { EVENTS, RELICS, item_value, pick, roll_grade } from './relics.ts';

export const MAX_FLOOR = 10;
export const LIFT_MAX = 100;
const EXPLORE_SEC = 40;
const REPORT_SEC = 14;
const RESCUE_SEC = 25;
const VOTE_SEC = 25;
/** 수리가 겹칠수록 효과가 준다. 그래야 누가 고칠지 말로 정하게 된다 */
const REPAIR_STEPS = [14, 7, 3];
/** 움직일 때마다 0~SHAKE 만큼 더 닳는다. 안전선 근처에서 도박이 되게 하는 값이다 */
export const SHAKE = 14;
const SOLO_RESCUE_ODDS = 0.75;
const DROP_ODDS = 0.35;

export type choice = 'safe' | 'deep' | 'guard' | 'repair' | 'bless' | 'prank';
interface seat extends player { status: 'ok' | 'trapped' | 'ghost'; bag: relic_item[]; fame: number }
interface pending { choice?: choice; target?: string; rescue?: string | null; vote?: 'down' | 'up' }
interface report_row { id: string; choice: choice | null; target?: string; found: number; trapped: boolean; fame: number }
export interface elevator_state extends base_state {
    phase: 'explore' | 'report' | 'rescue' | 'vote' | 'over';
    seats: seat[]; floor: number; lift: number; event: string; used_events: string[];
    pending: Record<string, pending>; ready: string[]; report: report_row[]; news: string[];
    outcome: 'escaped' | 'crashed' | null; seq: number;
}

const seat_of = (s: elevator_state, id: string) => s.seats.find((p) => p.id === id);
const alive = (s: elevator_state) => s.seats.filter((p) => p.status === 'ok');
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** 내려갈 때와 올라갈 때 드는 내구도. 화면에도 그대로 보여줘서 계산된 욕심을 부리게 한다. */
export const down_cost = (floor: number) => 7 + floor;
export const escape_odds = (lift: number, floor: number) => clamp((lift - up_cost(floor) + 1) / (SHAKE + 1), 0, 1);
const shake = (rng: rng) => Math.floor(rng() * (SHAKE + 1));
export const up_cost = (floor: number) => floor * 3;

export function risk_of(c: 'safe' | 'deep' | 'guard' | 'repair', floor: number, event_id: string, guards: number): number {
    const ev = EVENTS.find((e) => e.id === event_id)!;
    const shield = Math.min(24, guards * 10);
    if (c === 'safe') return clamp(4 + floor * 1.5 + ev.safe_risk - shield, 1, 70);
    if (c === 'deep') return clamp(16 + floor * 3.5 + ev.deep_risk - shield, 4, 85);
    return clamp(2 + floor, 1, 70);
}

function roll_relic(s: elevator_state, rng: rng): relic_item {
    const weight = (rarity: number) => [0, Math.max(1, 10 - s.floor), 6, 1 + s.floor * 0.6, s.floor * 0.3][rarity];
    let left = rng() * RELICS.reduce((sum, r) => sum + weight(r.rarity), 0);
    const found = RELICS.find((r) => (left -= weight(r.rarity)) < 0) ?? RELICS[0];
    return { uid: `e${s.seq++}`, relic: found.id, grade: roll_grade(rng) };
}

function enter(s: elevator_state, phase: elevator_state['phase'], sec: number, ctx: game_ctx) {
    s.phase = phase;
    s.deadline = ctx.now + sec * 1000 * ctx.scale;
    s.pending = {}; s.ready = [];
}

function finish(s: elevator_state, outcome: 'escaped' | 'crashed') {
    s.outcome = outcome;
    // 추락해도 가장 좋은 유물 하나는 남긴다. 전부 잃으면 마지막 순간이 허탈하기만 하다.
    if (outcome === 'crashed') for (const p of s.seats) p.bag = [...p.bag].sort((a, b) => item_value(b) - item_value(a)).slice(0, 1);
    s.phase = 'over'; s.over = true; s.deadline = 0;
}

function arrive(s: elevator_state, ctx: game_ctx) {
    const fits = EVENTS.filter((e) => e.min_floor <= s.floor);
    const fresh = fits.filter((e) => !s.used_events.includes(e.id));
    const ev = pick(fresh.length ? fresh : fits, ctx.rng);
    s.event = ev.id;
    s.used_events.push(ev.id);
    s.lift = clamp(s.lift - ev.wear, 0, LIFT_MAX);
    if (s.lift <= 0) return finish(s, 'crashed');
    enter(s, 'explore', EXPLORE_SEC, ctx);
}

function resolve_explore(s: elevator_state, ctx: game_ctx) {
    const todo = s.pending;
    const ev = EVENTS.find((e) => e.id === s.event)!;
    // 시간 안에 못 고른 사람은 조심히 수색한 것으로 본다
    const chosen = (p: seat): choice | null => todo[p.id]?.choice ?? (p.status === 'ok' ? 'safe' : null);
    const guards = alive(s).filter((p) => chosen(p) === 'guard').length;
    let repairs = 0;
    s.report = []; s.news = [];
    for (const p of alive(s)) {
        const c = chosen(p) as 'safe' | 'deep' | 'guard' | 'repair';
        let risk = risk_of(c, s.floor, s.event, guards);
        for (const g of s.seats) {
            const t = todo[g.id];
            if (g.status === 'ghost' && t?.target === p.id) risk += t.choice === 'bless' ? -12 : 12;
        }
        const trapped = ctx.rng() * 100 < risk;
        const row: report_row = { id: p.id, choice: c, found: 0, trapped, fame: 0 };
        const wanted = c === 'deep' ? 2 + ev.loot : c === 'safe' ? (ctx.rng() < 0.7 ? 1 : 0) : 0;
        row.found = trapped ? Math.min(1, wanted) : wanted;
        for (let i = 0; i < row.found; i++) p.bag.push(roll_relic(s, ctx.rng));
        if (c === 'safe' && wanted === 0) row.fame = 4;
        if (c === 'deep') s.lift -= 2;
        if (c === 'repair') { s.lift += REPAIR_STEPS[repairs++] ?? 0; row.fame = 6; }
        if (trapped) p.status = 'trapped';
        s.report.push(row);
    }
    const safe_deep = s.report.filter((r) => r.choice === 'deep' && !r.trapped).length;
    for (const r of s.report) if (r.choice === 'guard') r.fame = 6 + safe_deep * 3;
    for (const g of s.seats.filter((p) => p.status === 'ghost')) {
        const t = todo[g.id];
        const hit = s.report.find((r) => r.id === t?.target);
        const won = !!hit && (t!.choice === 'bless' ? !hit.trapped : hit.trapped);
        s.report.push({ id: g.id, choice: t?.choice ?? null, target: t?.target, found: 0, trapped: false, fame: won ? 5 : 0 });
    }
    for (const r of s.report) seat_of(s, r.id)!.fame += r.fame;
    s.lift = clamp(s.lift, 1, LIFT_MAX);
    enter(s, 'report', REPORT_SEC, ctx);
}

function after_report(s: elevator_state, ctx: game_ctx) {
    const trapped = s.seats.filter((p) => p.status === 'trapped');
    if (!trapped.length) return to_vote(s, ctx);
    if (alive(s).length) return enter(s, 'rescue', RESCUE_SEC, ctx);
    for (const p of trapped) {
        p.status = 'ok';
        for (let n = Math.ceil(p.bag.length / 2); n > 0; n--) p.bag.splice(Math.floor(ctx.rng() * p.bag.length), 1);
    }
    s.news = ['모두 갇혔다! 서로 붙잡고 겨우 빠져나왔지만 각자 유물 절반을 잃었다.'];
    to_vote(s, ctx, true);
}

function resolve_rescue(s: elevator_state, ctx: game_ctx) {
    const todo = s.pending;
    const helpers = alive(s);
    s.news = [];
    for (const p of s.seats.filter((x) => x.status === 'trapped')) {
        const team = helpers.filter((h) => todo[h.id]?.rescue === p.id);
        const ok = team.length > 1 || (team.length === 1 && ctx.rng() < SOLO_RESCUE_ODDS);
        for (const h of team) {
            h.fame += 10;
            if (h.bag.length && ctx.rng() < DROP_ODDS) {
                h.bag.splice(Math.floor(ctx.rng() * h.bag.length), 1);
                s.news.push(`${h.name}: 구하러 뛰다가 유물 하나를 떨어뜨렸다.`);
            }
        }
        if (ok) { p.status = 'ok'; s.news.push(`${p.name}: ${team.map((h) => h.name).join(', ')} 덕분에 살았다!`); }
        else {
            p.status = 'ghost'; p.bag = [];
            s.news.push(team.length ? `${p.name}: 손이 미끄러졌다. 유령이 되었다.` : `${p.name}: 아무도 오지 않았다. 유령이 되었다.`);
        }
    }
    to_vote(s, ctx, true);
}

function to_vote(s: elevator_state, ctx: game_ctx, keep_news = false) {
    if (!keep_news) s.news = [];
    enter(s, 'vote', VOTE_SEC, ctx);
}

function resolve_vote(s: elevator_state, ctx: game_ctx) {
    const votes = alive(s).map((p) => s.pending[p.id]?.vote).filter(Boolean);
    const down = votes.filter((v) => v === 'down').length;
    // 동점이면 내려간다. 욕심 쪽으로 기울어야 설득할 이유가 생긴다.
    const go_down = s.floor < MAX_FLOOR && down >= votes.length - down;
    if (go_down) {
        s.lift -= down_cost(s.floor) + shake(ctx.rng);
        if (s.lift <= 0) return finish(s, 'crashed');
        s.floor += 1;
        return arrive(s, ctx);
    }
    finish(s, s.lift >= up_cost(s.floor) + shake(ctx.rng) ? 'escaped' : 'crashed');
}

const bag_value = (p: seat) => p.bag.reduce((sum, it) => sum + item_value(it), 0);
const team_bonus = (s: elevator_state) => (s.outcome === 'escaped' ? s.floor * 4 : 0);
export function team_rank(s: elevator_state): string {
    if (s.outcome !== 'escaped') return 'F';
    const mean = s.seats.reduce((sum, p) => sum + bag_value(p), 0) / s.seats.length;
    return mean >= 170 ? 'S' : mean >= 110 ? 'A' : mean >= 60 ? 'B' : 'C';
}

export const elevator: game_def<elevator_state> = {
    id: 'elevator',

    create(players, ctx) {
        const s: elevator_state = {
            phase: 'explore', deadline: 0, over: false, floor: 1, lift: LIFT_MAX, event: '', used_events: [],
            seats: players.map((p) => ({ ...p, status: 'ok', bag: [], fame: 0 })),
            pending: {}, ready: [], report: [], news: [], outcome: null, seq: 0,
        };
        arrive(s, ctx);
        return s;
    },

    act(s, id, a, ctx) {
        const p = seat_of(s, id);
        if (!p) return '구경 중에는 참여할 수 없어요.';
        const mine = (s.pending[id] ??= {});
        if (s.phase === 'report' && a.type === 'ready') {
            if (!s.ready.includes(id)) s.ready.push(id);
            if (s.seats.every((x) => x.bot || s.ready.includes(x.id))) after_report(s, ctx);
            return null;
        }
        if (s.phase === 'explore' && a.type === 'choose') {
            const allowed = p.status === 'ok' ? ['safe', 'deep', 'guard', 'repair'] : ['bless', 'prank'];
            if (!allowed.includes(a.choice)) return '지금 할 수 없는 행동이에요.';
            if (p.status === 'ghost' && seat_of(s, a.target)?.status !== 'ok') return '대상을 골라 주세요.';
            mine.choice = a.choice;
            if (p.status === 'ghost') mine.target = a.target;
            if (s.seats.every((x) => s.pending[x.id]?.choice)) resolve_explore(s, ctx);
            return null;
        }
        if (p.status !== 'ok') return '지금은 기다려 주세요.';
        if (s.phase === 'rescue' && a.type === 'rescue') {
            if (a.target !== null && seat_of(s, a.target)?.status !== 'trapped') return '구할 사람을 골라 주세요.';
            mine.rescue = a.target;
            if (alive(s).every((x) => s.pending[x.id]?.rescue !== undefined)) resolve_rescue(s, ctx);
            return null;
        }
        if (s.phase === 'vote' && a.type === 'vote') {
            if (a.vote !== 'down' && a.vote !== 'up') return '알 수 없는 투표예요.';
            mine.vote = a.vote;
            if (alive(s).every((x) => s.pending[x.id]?.vote)) resolve_vote(s, ctx);
            return null;
        }
        return '지금 할 수 없는 행동이에요.';
    },

    timeout(s, ctx) {
        if (s.phase === 'explore') resolve_explore(s, ctx);
        else if (s.phase === 'report') after_report(s, ctx);
        else if (s.phase === 'rescue') resolve_rescue(s, ctx);
        else if (s.phase === 'vote') resolve_vote(s, ctx);
    },

    view(s, id) {
        const me = id ? seat_of(s, id) : undefined;
        const decided = (p: seat) => {
            const t = s.pending[p.id];
            if (s.phase === 'report') return s.ready.includes(p.id);
            if (s.phase === 'explore') return !!t?.choice;
            if (p.status !== 'ok') return true;
            return s.phase === 'rescue' ? t?.rescue !== undefined : !!t?.vote;
        };
        return {
            phase: s.phase, deadline: s.deadline, floor: s.floor, max_floor: MAX_FLOOR, lift: s.lift, event: s.event,
            down_cost: down_cost(s.floor), up_cost: up_cost(s.floor), shake: SHAKE, escape_odds: escape_odds(s.lift, s.floor),
            risks: { safe: risk_of('safe', s.floor, s.event, 0), deep: risk_of('deep', s.floor, s.event, 0), guard: risk_of('guard', s.floor, s.event, 0), repair: risk_of('repair', s.floor, s.event, 0) },
            // 남의 가방은 개수만 보인다. 무엇을 주웠는지는 본인이 말하기 나름이다.
            seats: s.seats.map((p) => ({ id: p.id, name: p.name, bot: p.bot, color: p.color, status: p.status, bag: p.bag.length, fame: p.fame, done: decided(p) })),
            me: me && { status: me.status, bag: me.bag, value: bag_value(me), pending: s.pending[me.id] ?? {} },
            report: s.phase === 'explore' ? [] : s.report, news: s.news,
        };
    },

    bot(s, id, ctx) {
        const p = seat_of(s, id)!;
        const roll = ctx.rng();
        if (s.phase === 'report') return s.ready.includes(id) ? null : { type: 'ready' };
        if (s.phase === 'explore') {
            if (s.pending[id]?.choice) return null;
            if (p.status === 'ghost') return { type: 'choose', choice: roll < 0.6 ? 'bless' : 'prank', target: pick(alive(s), ctx.rng).id };
            const weak = s.lift < up_cost(s.floor + 1) + down_cost(s.floor) + 15;
            if (weak && roll < 0.6) return { type: 'choose', choice: 'repair' };
            return { type: 'choose', choice: roll < 0.35 ? 'deep' : roll < 0.7 ? 'safe' : roll < 0.87 ? 'guard' : 'repair' };
        }
        if (p.status !== 'ok') return null;
        if (s.phase === 'rescue') {
            if (s.pending[id]?.rescue !== undefined) return null;
            return { type: 'rescue', target: roll < 0.65 ? pick(s.seats.filter((x) => x.status === 'trapped'), ctx.rng).id : null };
        }
        if (s.phase === 'vote') {
            if (s.pending[id]?.vote) return null;
            const spare = s.lift - down_cost(s.floor) - up_cost(s.floor + 1) - SHAKE;
            const greedy = spare > 20 ? 0.9 : spare > 5 ? 0.6 : spare > -8 ? 0.35 : 0.1;
            return { type: 'vote', vote: roll < greedy ? 'down' : 'up' };
        }
        return null;
    },

    results(s) {
        const rows = s.seats.map((p) => ({
            id: p.id, name: p.name, items: p.bag, score: bag_value(p) + p.fame + team_bonus(s),
            detail: `유물 ${bag_value(p)} · 활약 ${p.fame} · 탈출 보너스 ${team_bonus(s)}${p.status === 'ghost' ? ' · 유령' : ''}`,
        })).sort((a, b) => b.score - a.score);
        const title = s.outcome === 'escaped' ? `지하 ${s.floor}층에서 탈출! 팀 등급 ${team_rank(s)}` : `지하 ${s.floor}층에서 추락… 각자 유물 하나만 건졌다`;
        return { title, rows, stash: Object.fromEntries(s.seats.map((p) => [p.id, p.bag])) };
    },
};
