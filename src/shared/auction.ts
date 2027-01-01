import type { base_state, game_ctx, game_def, grade, player, relic_item, rng } from './types.ts';
import { GRADES, GRADE_ORDER, RELICS, get_relic, item_value, pick, roll_grade, shuffle } from './relics.ts';

export const START_COINS = 100;
export const PEEK_COST = 5;
export const PEEK_MAX = 2;
export const SET_SIZE = 3;
export const SET_BONUS = 30;
const BID_SEC = 45;
const RESULT_SEC = 12;

export type hint = 'none' | 'not_fake' | 'not_master' | 'at_least_real' | 'at_most_normal';
/** 힌트는 절대 거짓말하지 않는다. 거짓말은 사람이 하게 둔다. */
const HINT_ALLOWS: Record<hint, grade[]> = {
    none: GRADE_ORDER,
    not_fake: ['normal', 'real', 'master'],
    not_master: ['fake', 'normal', 'real'],
    at_least_real: ['real', 'master'],
    at_most_normal: ['fake', 'normal'],
};
const NO_HINT_ODDS = 0.25;

interface seat extends player { coins: number; items: relic_item[]; peeks: number }
interface lot extends relic_item { seller: string | null }
interface sold { lot: lot; bids: Record<string, number>; winner: string | null; price: number }
export interface auction_state extends base_state {
    phase: 'bid' | 'result' | 'over';
    seats: seat[]; lots: lot[]; index: number;
    bids: Record<string, number>; hints: Record<string, hint>; peeked: string[]; ready: string[];
    history: sold[];
}

const seat_of = (s: auction_state, id: string) => s.seats.find((p) => p.id === id);
const can_bid = (s: auction_state, p: seat) => s.lots[s.index].seller !== p.id;

export function set_bonus(items: relic_item[]): number {
    const count: Record<string, number> = {};
    for (const it of items) count[get_relic(it.relic).kind] = (count[get_relic(it.relic).kind] ?? 0) + 1;
    return Object.values(count).reduce((sum, n) => sum + Math.floor(n / SET_SIZE) * SET_BONUS, 0);
}
const score = (p: seat) => p.coins + p.items.reduce((sum, it) => sum + item_value(it), 0) + set_bonus(p.items);

function roll_hint(g: grade, rng: rng): hint {
    if (rng() < NO_HINT_ODDS) return 'none';
    const fits = (Object.keys(HINT_ALLOWS) as hint[]).filter((h) => h !== 'none' && HINT_ALLOWS[h].includes(g));
    return pick(fits, rng);
}

function open_lot(s: auction_state, ctx: game_ctx) {
    s.phase = 'bid';
    s.deadline = ctx.now + BID_SEC * 1000 * ctx.scale;
    s.bids = {}; s.peeked = []; s.ready = [];
    const g = s.lots[s.index].grade;
    s.hints = Object.fromEntries(s.seats.map((p) => [p.id, roll_hint(g, ctx.rng)]));
}

function close_lot(s: auction_state, ctx: game_ctx) {
    const lot = s.lots[s.index];
    const top = Math.max(0, ...Object.values(s.bids));
    const tied = Object.keys(s.bids).filter((id) => s.bids[id] === top);
    const winner = top > 0 ? pick(tied, ctx.rng) : null;
    const { seller, ...item } = lot;
    if (winner) {
        const p = seat_of(s, winner)!;
        p.coins -= top;
        p.items.push(item);
        if (seller) seat_of(s, seller)!.coins += top;
    } else if (seller) {
        seat_of(s, seller)!.items.push(item);
    }
    s.history.push({ lot, bids: { ...s.bids }, winner, price: top });
    s.phase = 'result';
    s.ready = [];
    s.deadline = ctx.now + RESULT_SEC * 1000 * ctx.scale;
}

function next_lot(s: auction_state, ctx: game_ctx) {
    if (s.index + 1 >= s.lots.length) { s.phase = 'over'; s.over = true; s.deadline = 0; return; }
    s.index += 1;
    open_lot(s, ctx);
}

export const auction: game_def<auction_state> = {
    id: 'auction',

    create(players, ctx, stash) {
        const lot_count = 8 + Math.floor(players.length / 2);
        // 앞선 탐험에서 건진 유물은 한 사람당 가장 비싼 것 하나만 출품한다. 부자가 판을 독점하지 않게 하려는 것이다.
        const offered: lot[] = players.flatMap((p) => {
            const best = [...(stash[p.id] ?? [])].sort((a, b) => item_value(b) - item_value(a))[0];
            return best ? [{ ...best, seller: p.id }] : [];
        });
        const house: lot[] = shuffle(RELICS, ctx.rng).slice(0, lot_count - offered.length)
            .map((r, i) => ({ uid: `h${i}`, relic: r.id, grade: roll_grade(ctx.rng), seller: null }));
        const s: auction_state = {
            phase: 'bid', deadline: 0, over: false, index: 0, history: [], bids: {}, hints: {}, peeked: [], ready: [],
            seats: players.map((p) => ({ ...p, coins: START_COINS, items: [], peeks: PEEK_MAX })),
            lots: shuffle([...offered, ...house], ctx.rng),
        };
        open_lot(s, ctx);
        return s;
    },

    act(s, id, a, ctx) {
        const p = seat_of(s, id);
        if (!p) return '구경 중에는 참여할 수 없어요.';
        if (s.phase === 'result' && a.type === 'ready') {
            if (!s.ready.includes(id)) s.ready.push(id);
            if (s.seats.every((x) => x.bot || s.ready.includes(x.id))) next_lot(s, ctx);
            return null;
        }
        if (s.phase !== 'bid') return '지금은 입찰 시간이 아니에요.';
        if (!can_bid(s, p)) return '내가 내놓은 유물이에요.';
        if (a.type === 'peek') {
            if (id in s.bids) return '이미 입찰했어요.';
            if (s.peeked.includes(id)) return '이미 감정했어요.';
            if (p.peeks < 1) return '감정 기회를 다 썼어요.';
            if (p.coins < PEEK_COST) return '코인이 모자라요.';
            p.peeks -= 1; p.coins -= PEEK_COST; s.peeked.push(id);
            return null;
        }
        if (a.type === 'bid') {
            if (id in s.bids) return '이미 입찰했어요.';
            if (!Number.isInteger(a.amount) || a.amount < 0 || a.amount > p.coins) return '가진 코인 안에서 입찰해 주세요.';
            s.bids[id] = a.amount;
            if (s.seats.every((x) => !can_bid(s, x) || x.id in s.bids)) close_lot(s, ctx);
            return null;
        }
        return '알 수 없는 행동이에요.';
    },

    timeout(s, ctx) {
        if (s.phase === 'bid') close_lot(s, ctx);
        else if (s.phase === 'result') next_lot(s, ctx);
    },

    view(s, id) {
        const lot = s.lots[s.index];
        const me = id ? seat_of(s, id) : undefined;
        const knows = !!me && s.phase === 'bid' && (lot.seller === me.id || s.peeked.includes(me.id));
        return {
            phase: s.phase, deadline: s.deadline, index: s.index, total: s.lots.length,
            lot: { relic: lot.relic, seller: lot.seller, grade: s.phase === 'bid' && !knows ? null : lot.grade },
            seats: s.seats.map((p) => ({
                id: p.id, name: p.name, bot: p.bot, color: p.color, coins: p.coins, items: p.items,
                done: s.phase === 'bid' ? p.id in s.bids || !can_bid(s, p) : s.ready.includes(p.id),
                peeked: s.peeked.includes(p.id),
            })),
            me: me && { hint: s.phase === 'bid' ? s.hints[me.id] : null, bid: s.bids[me.id] ?? null, peeks: me.peeks, seller: lot.seller === me.id },
            last: s.phase === 'result' ? s.history.at(-1) : null,
        };
    },

    bot(s, id, ctx) {
        const p = seat_of(s, id)!;
        if (s.phase === 'result') return s.ready.includes(id) ? null : { type: 'ready' };
        if (s.phase !== 'bid' || id in s.bids || !can_bid(s, p)) return null;
        const allowed = HINT_ALLOWS[s.hints[id]];
        const odds = allowed.reduce((sum, g) => sum + GRADES[g].odds, 0);
        const mean = allowed.reduce((sum, g) => sum + GRADES[g].mult * GRADES[g].odds, 0) / odds;
        const r = get_relic(s.lots[s.index].relic);
        const same = p.items.filter((it) => get_relic(it.relic).kind === r.kind).length;
        const want = r.base * mean + (same % SET_SIZE === SET_SIZE - 1 ? SET_BONUS : 0);
        const bid = ctx.rng() < 0.1 ? 0 : Math.round(want * (0.5 + ctx.rng() * 0.45));
        return { type: 'bid', amount: Math.min(p.coins, bid) };
    },

    results(s) {
        const rows = s.seats.map((p) => ({
            id: p.id, name: p.name, score: score(p), items: p.items,
            detail: `남은 코인 ${p.coins} · 유물 ${p.items.length}점 · 세트 보너스 ${set_bonus(p.items)}`,
        })).sort((a, b) => b.score - a.score);
        return { title: `${rows[0].name}, 오늘의 큰손!`, rows, stash: {} };
    },
};
