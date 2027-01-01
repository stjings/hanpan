import type { base_state, game_ctx, game_def, player, relic_item, rng } from './types.ts';
import { RELICS, pick, roll_grade, shuffle } from './relics.ts';

export const STAGES = 5;
export const PINS = 5;
export const DIAL_MAX = 6;
export const NEEDLES = ['가', '나', '다', '라', '마', '바'];
export const GLYPH_SIZE = 7;
const CRATES = 6;
const SOLVE_SEC = 150;
const REPORT_SEC = 18;
const THANKS = 5;

export type puzzle_kind = 'dial' | 'glyph' | 'crate' | 'wire';
export type wire = 'r' | 'b' | 'y' | 'w' | 'g';
const WIRES: wire[] = ['r', 'b', 'y', 'w', 'g'];

/** 단서는 글이 아니라 구조로 보낸다. 그래야 문장을 바꿔도 시험이 그대로 통과 여부를 잴 수 있다 */
export type dial_clue = { k: 'exact'; a: number; n: number } | { k: 'diff' | 'sum'; a: number; b: number; n: number } | { k: 'even' | 'odd' | 'max'; a: number };
export type wire_rule = {
    when: { c: 'count'; color: wire; n: number } | { c: 'many' | 'none' | 'last'; color: wire } | { c: 'ends' } | { c: 'else' };
    cut: { k: 'nth'; n: number } | { k: 'first_of' | 'last_of'; color: wire };
};

interface dial_puzzle { kind: 'dial'; owner: string[]; target: number[]; value: number[]; locked: string[]; clues: { to: string; clue: dial_clue }[] }
interface glyph_puzzle { kind: 'glyph'; order: string[]; viewer: string[]; step: number; buttons: { id: number; glyph: string; owner: string }[] }
interface crate_puzzle { kind: 'crate'; crates: { weight: number; owner: string; viewer: string; side: 'L' | 'R' | null }[]; locked: string[] }
interface wire_puzzle { kind: 'wire'; rules: wire_rule[]; reader: string[][]; boxes: { operator: string; wires: wire[] }[]; at: number }
export type puzzle = dial_puzzle | glyph_puzzle | crate_puzzle | wire_puzzle;

interface seat extends player { fame: number }
export interface wheel_state extends base_state {
    phase: 'solve' | 'report' | 'over';
    seats: seat[]; stage: number; kinds: puzzle_kind[]; pins: number; puzzle: puzzle;
    shouted: string[]; ready: string[]; thanks: Record<string, string>;
    log: { kind: puzzle_kind; ok: boolean; left: number }[]; note: string; misses: number;
    outcome: 'landed' | 'stuck' | null; prizes: Record<string, relic_item[]>;
}

// ---- 바늘 맞추기: 관계를 모아 추리한다 ----

export function clue_holds(c: dial_clue, v: number[]): boolean {
    switch (c.k) {
        case 'exact': return v[c.a] === c.n;
        case 'diff': return v[c.a] - v[c.b] === c.n;
        case 'sum': return v[c.a] + v[c.b] === c.n;
        case 'even': return v[c.a] % 2 === 0;
        case 'odd': return v[c.a] % 2 === 1;
        case 'max': return v.every((x, i) => i === c.a || x < v[c.a]);
    }
}
const DIALS = new Map<number, number[][]>();
export function all_dials(count: number): number[][] {
    const old = DIALS.get(count);
    if (old) return old;
    let list: number[][] = [[]];
    for (let i = 0; i < count; i++) list = list.flatMap((v) => Array.from({ length: DIAL_MAX }, (_, n) => [...v, n + 1]));
    DIALS.set(count, list);
    return list;
}

function make_dial(seats: seat[], humans: seat[], rng: rng): dial_puzzle {
    const count = humans.length <= 2 ? humans.length * 2 : humans.length;
    const owner = Array.from({ length: count }, (_, i) => humans[i % humans.length].id);
    const every = all_dials(count);
    for (;;) {
        const target = owner.map(() => 1 + Math.floor(rng() * DIAL_MAX));
        const soft: dial_clue[] = [], exact: dial_clue[] = [];
        for (let a = 0; a < count; a++) {
            exact.push({ k: 'exact', a, n: target[a] });
            soft.push({ k: target[a] % 2 ? 'odd' : 'even', a });
            if (count > 2 && target.every((x, i) => i === a || x < target[a])) soft.push({ k: 'max', a });
            for (let b = 0; b < count; b++) {
                if (target[a] > target[b]) soft.push({ k: 'diff', a, b, n: target[a] - target[b] });
                if (a < b) soft.push({ k: 'sum', a, b, n: target[a] + target[b] });
            }
        }
        // 정답을 바로 말해 주는 단서는 하나만 먼저 주고, 나머지는 관계로 풀게 한다
        const [hint, ...rest] = shuffle(exact, rng);
        const clues: dial_clue[] = [];
        let left = every;
        for (const c of [...shuffle([hint, ...shuffle(soft, rng)], rng), ...rest]) {
            const next = left.filter((v) => clue_holds(c, v));
            if (next.length < left.length) { clues.push(c); left = next; }
            if (left.length === 1) break;
        }
        const given: dial_puzzle['clues'] = [];
        for (const clue of clues) {
            const about = [clue.a, 'b' in clue ? clue.b : clue.a].map((i) => owner[i]);
            // 내 바늘 이야기는 되도록 남이 들고 있게 한다
            const cost = (p: seat) => about.filter((o) => o === p.id).length * 10 + given.filter((g) => g.to === p.id).length + rng() * 0.5;
            given.push({ to: [...seats].sort((a, b) => cost(a) - cost(b))[0].id, clue });
        }
        // 혼자 가진 단서만으로 다 풀리면 말할 필요가 없어지므로 다시 만든다
        const alone = humans.length > 1 && humans.some((p) => every.filter((v) => given.every((g) => g.to !== p.id || clue_holds(g.clue, v))).length === 1);
        if (!alone) return { kind: 'dial', owner, target, value: owner.map(() => 1), locked: [], clues: given };
    }
}

// ---- 이상한 무늬: 이름 없는 그림을 말로 설명한다 ----

const distance = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length;
function roll_glyph(rng: rng): string {
    for (;;) {
        // 좌우대칭으로 만들면 무작위 점이 얼굴이나 벌레처럼 보인다
        const rows = Array.from({ length: GLYPH_SIZE }, () => {
            const half = Array.from({ length: 4 }, () => (rng() < 0.52 ? '1' : '0'));
            return [...half, ...half.slice(0, 3).reverse()].join('');
        });
        const on = [...rows.join('')].filter((c) => c === '1').length;
        if (on >= 20 && on <= 32 && rows[0].includes('1') && rows[6].includes('1')) return rows.join('');
    }
}

function make_glyph(seats: seat[], humans: seat[], hard: boolean, rng: rng): glyph_puzzle {
    const length = hard ? 5 : 4;
    const total = Math.max(8, Math.min(18, humans.length * 4));
    const glyphs: string[] = [];
    while (glyphs.length < total) {
        const g = roll_glyph(rng);
        if (glyphs.every((x) => distance(x, g) >= 12)) glyphs.push(g);
    }
    const order = glyphs.slice(0, length);
    const owners = shuffle(Array.from({ length: total }, (_, i) => humans[i % humans.length].id), rng);
    const buttons = shuffle(glyphs.map((glyph, i) => ({ id: i, glyph, owner: owners[i] })), rng);
    buttons.forEach((b, i) => { b.id = i; });
    const count: Record<string, number> = {};
    const viewer = order.map((g) => {
        const own = buttons.find((b) => b.glyph === g)!.owner;
        // 단추를 가진 사람이 정답 그림까지 보면 설명할 일이 없다
        const to = shuffle(seats.filter((p) => p.id !== own), rng).sort((a, b) => (count[a.id] ?? 0) - (count[b.id] ?? 0))[0].id;
        count[to] = (count[to] ?? 0) + 1;
        return to;
    });
    return { kind: 'glyph', order, viewer, step: 0, buttons };
}

// ---- 짐 균형: 내 짐의 무게는 친구만 안다 ----

function make_crate(seats: seat[], humans: seat[], hard: boolean, rng: rng): crate_puzzle {
    const top = hard ? 19 : 9;
    for (;;) {
        const w = Array.from({ length: CRATES - 1 }, () => 1 + Math.floor(rng() * top));
        const last = w[0] + w[1] + w[2] - w[3] - w[4];
        const all = [...w, last];
        if (last < 1 || last > top || new Set(all).size < CRATES) continue;
        const owners = shuffle(all.map((_, i) => humans[i % humans.length].id), rng);
        const count: Record<string, number> = {};
        const crates = shuffle(all, rng).map((weight, i) => {
            const viewer = shuffle(seats.filter((p) => p.id !== owners[i]), rng).sort((a, b) => (count[a.id] ?? 0) - (count[b.id] ?? 0))[0].id;
            count[viewer] = (count[viewer] ?? 0) + 1;
            return { weight, owner: owners[i], viewer, side: null };
        });
        return { kind: 'crate', crates, locked: [] };
    }
}
const tilt = (p: crate_puzzle) => p.crates.reduce((sum, c) => sum + (c.side === 'L' ? c.weight : -c.weight), 0);

// ---- 전선 자르기: 한 사람은 선을, 나머지는 설명서를 본다 ----

export function wire_answer(rules: wire_rule[], wires: wire[]): { rule: number; index: number } {
    const count = (c: wire) => wires.filter((w) => w === c).length;
    const rule = rules.findIndex(({ when: w }) => {
        switch (w.c) {
            case 'count': return count(w.color) === w.n;
            case 'many': return count(w.color) >= 2;
            case 'none': return count(w.color) === 0;
            case 'last': return wires.at(-1) === w.color;
            case 'ends': return wires[0] === wires.at(-1);
            case 'else': return true;
        }
    });
    const { cut } = rules[rule];
    return { rule, index: cut.k === 'nth' ? cut.n - 1 : cut.k === 'first_of' ? wires.indexOf(cut.color) : wires.lastIndexOf(cut.color) };
}

function make_rules(length: number, rng: rng): wire_rule[] {
    const nth = (): wire_rule['cut'] => ({ k: 'nth', n: 1 + Math.floor(rng() * length) });
    const of = (color: wire): wire_rule['cut'] => (rng() < 0.6 ? { k: rng() < 0.5 ? 'first_of' : 'last_of', color } : nth());
    const colors = shuffle(WIRES, rng);
    const pool: wire_rule[] = [
        { when: { c: 'count', color: colors[0], n: 1 }, cut: nth() },
        { when: { c: 'many', color: colors[1] }, cut: of(colors[1]) },
        { when: { c: 'none', color: colors[2] }, cut: nth() },
        { when: { c: 'last', color: colors[3] }, cut: nth() },
        { when: { c: 'ends' }, cut: nth() },
        { when: { c: 'count', color: colors[4], n: 2 }, cut: of(colors[4]) },
    ];
    return [...shuffle(pool, rng).slice(0, 4), { when: { c: 'else' }, cut: nth() }];
}
function roll_wires(rules: wire_rule[], length: number, rng: rng): wire[] {
    const wanted = Math.floor(rng() * rules.length);
    let wires: wire[] = [];
    // 뒤쪽 규칙이 거의 안 쓰이는 일을 막으려고 걸릴 규칙을 먼저 정하고 맞는 배열을 찾는다
    for (let i = 0; i < 200; i++) {
        wires = Array.from({ length }, () => pick(WIRES, rng));
        if (wire_answer(rules, wires).rule === wanted) break;
    }
    return wires;
}
function make_wire(seats: seat[], humans: seat[], hard: boolean, rng: rng): wire_puzzle {
    const length = hard ? 6 : 5;
    const rules = make_rules(length, rng);
    const order = shuffle(humans, rng);
    const boxes = Array.from({ length: hard ? 3 : 2 }, (_, i) => ({ operator: order[i % order.length].id, wires: roll_wires(rules, length, rng) }));
    // 상자마다 만지는 사람이 달라서, 그때그때 만지는 사람을 뺀 나머지가 설명서를 나눠 갖는다
    const reader = boxes.map((b) => { const rest = shuffle(seats.filter((p) => p.id !== b.operator), rng); return rules.map((_, i) => rest[i % rest.length].id); });
    return { kind: 'wire', rules, reader, boxes, at: 0 };
}

// ---- 공통 흐름 ----

const humans_of = (s: { seats: seat[] }) => s.seats.filter((p) => !p.bot);

function open_stage(s: wheel_state, ctx: game_ctx) {
    const hard = s.stage === STAGES - 1;
    const humans = humans_of(s);
    const kind = s.kinds[s.stage];
    s.puzzle = kind === 'dial' ? make_dial(s.seats, humans, ctx.rng) : kind === 'glyph' ? make_glyph(s.seats, humans, hard, ctx.rng)
        : kind === 'crate' ? make_crate(s.seats, humans, hard, ctx.rng) : make_wire(s.seats, humans, hard, ctx.rng);
    s.phase = 'solve'; s.shouted = []; s.ready = []; s.thanks = {}; s.note = '';
    s.deadline = ctx.now + SOLVE_SEC * 1000 * ctx.scale;
}

function finish(s: wheel_state, outcome: 'landed' | 'stuck', ctx: game_ctx) {
    s.outcome = outcome; s.phase = 'over'; s.over = true; s.deadline = 0;
    const count = { S: 3, A: 2, B: 1, C: 0, F: 0 }[wheel_rank(s)];
    for (const p of s.seats) {
        s.prizes[p.id] = Array.from({ length: count }, (_, i) => ({ uid: `w${p.id}${i}`, relic: pick(RELICS, ctx.rng).id, grade: roll_grade(ctx.rng) }));
    }
}

function close_stage(s: wheel_state, ok: boolean, ctx: game_ctx) {
    s.log.push({ kind: s.puzzle.kind, ok, left: ok ? Math.max(0, Math.round((s.deadline - ctx.now) / 1000 / ctx.scale)) : 0 });
    s.phase = 'report'; s.ready = [];
    s.deadline = ctx.now + REPORT_SEC * 1000 * ctx.scale;
}

/** 틀리면 안전핀이 빠진다. 다 빠지면 그 자리에서 끝난다 */
function miss(s: wheel_state, note: string, ctx: game_ctx) {
    s.pins -= 1; s.misses += 1; s.note = note;
    if (s.pins <= 0) finish(s, 'stuck', ctx);
}

function after_report(s: wheel_state, ctx: game_ctx) {
    for (const [from, to] of Object.entries(s.thanks)) if (from !== to) s.seats.find((p) => p.id === to)!.fame += THANKS;
    if (s.stage + 1 >= STAGES) return finish(s, 'landed', ctx);
    s.stage += 1;
    open_stage(s, ctx);
}

export function wheel_rank(s: Pick<wheel_state, 'outcome' | 'log' | 'pins'>): 'S' | 'A' | 'B' | 'C' | 'F' {
    if (s.outcome !== 'landed') return 'F';
    const solved = s.log.filter((l) => l.ok).length;
    return solved === STAGES ? (s.pins >= PINS - 1 ? 'S' : 'A') : solved >= 3 ? 'B' : 'C';
}
const team_score = (s: wheel_state) => s.log.reduce((sum, l) => sum + (l.ok ? 20 + Math.floor(l.left / 10) : 0), 0) + s.pins * 5;

/** 그 사람만 아는 것. 봇이 큰 소리로 불러줄 때도 같은 함수를 써서 새는 길을 하나로 묶는다 */
function know(p: puzzle, id: string) {
    switch (p.kind) {
        case 'dial': return p.clues.filter((c) => c.to === id).map((c) => c.clue);
        case 'glyph': return p.order.flatMap((glyph, i) => (p.viewer[i] === id ? [{ n: i + 1, glyph }] : []));
        case 'crate': return p.crates.flatMap((c, i) => (c.viewer === id ? [{ crate: i, weight: c.weight }] : []));
        case 'wire': return p.rules.flatMap((rule, i) => (p.reader[p.at][i] === id ? [{ n: i + 1, ...rule }] : []));
    }
}
/** 모두가 봐도 되는 것과 내가 만질 수 있는 것 */
function board(p: puzzle, id: string | null) {
    switch (p.kind) {
        case 'dial': return { kind: p.kind, needles: p.owner.map((owner, i) => ({ owner, value: p.value[i] })), locked: p.locked };
        case 'glyph': return { kind: p.kind, step: p.step, length: p.order.length, buttons: p.buttons.filter((b) => b.owner === id).map((b) => ({ id: b.id, glyph: b.glyph, used: p.order.indexOf(b.glyph) >= 0 && p.order.indexOf(b.glyph) < p.step })) };
        case 'crate': return { kind: p.kind, crates: p.crates.map((c) => ({ owner: c.owner, side: c.side })), locked: p.locked };
        case 'wire': { const b = p.boxes[p.at]; return { kind: p.kind, at: p.at, total: p.boxes.length, operator: b.operator, wires: b.operator === id ? b.wires : null }; }
    }
}

function lock(s: wheel_state, p: dial_puzzle | crate_puzzle, id: string): boolean {
    if (p.locked.includes(id)) { p.locked = p.locked.filter((x) => x !== id); return false; }
    p.locked.push(id);
    const owners = new Set(p.kind === 'dial' ? p.owner : p.crates.map((c) => c.owner));
    return [...owners].every((o) => p.locked.includes(o));
}

function solve_act(s: wheel_state, id: string, a: any, ctx: game_ctx): string | null {
    const p = s.puzzle;
    const nope = '지금 할 수 없는 행동이에요.';
    if (p.kind === 'dial') {
        if (!p.owner.includes(id)) return nope;
        if (a.type === 'set') {
            if (p.owner[a.needle] !== id) return '내 바늘이 아니에요.';
            if (p.locked.includes(id)) return '먼저 고정을 풀어 주세요.';
            if (!Number.isInteger(a.value) || a.value < 1 || a.value > DIAL_MAX) return nope;
            p.value[a.needle] = a.value;
            return null;
        }
        if (a.type !== 'lock') return nope;
        if (!lock(s, p, id)) return null;
        if (p.value.every((v, i) => v === p.target[i])) close_stage(s, true, ctx);
        else { p.locked = []; miss(s, `바늘 ${p.value.filter((v, i) => v === p.target[i]).length}개만 맞았어요.`, ctx); }
        return null;
    }
    if (p.kind === 'glyph') {
        const b = a.type === 'press' ? p.buttons[a.id] : undefined;
        if (!b || b.owner !== id) return nope;
        if (p.order.indexOf(b.glyph) >= 0 && p.order.indexOf(b.glyph) < p.step) return '이미 누른 무늬예요.';
        if (b.glyph !== p.order[p.step]) miss(s, '그 무늬가 아니에요!', ctx);
        else { p.step += 1; s.note = ''; if (p.step === p.order.length) close_stage(s, true, ctx); }
        return null;
    }
    if (p.kind === 'crate') {
        if (!p.crates.some((c) => c.owner === id)) return nope;
        if (a.type === 'place') {
            const c = Number.isInteger(a.crate) ? p.crates[a.crate] : undefined;
            if (!c || c.owner !== id) return '내 짐이 아니에요.';
            if (p.locked.includes(id)) return '먼저 확정을 풀어 주세요.';
            if (a.side !== 'L' && a.side !== 'R') return nope;
            c.side = a.side;
            return null;
        }
        if (a.type !== 'lock') return nope;
        if (p.crates.some((c) => c.owner === id && !c.side)) return '내 짐을 모두 올려 주세요.';
        if (!lock(s, p, id)) return null;
        const diff = tilt(p);
        if (!diff) close_stage(s, true, ctx);
        else { p.locked = []; miss(s, `${diff > 0 ? '왼쪽' : '오른쪽'}이 ${Math.abs(diff)}만큼 더 무거워요.`, ctx); }
        return null;
    }
    const box = p.boxes[p.at];
    if (a.type !== 'cut' || box.operator !== id || !Number.isInteger(a.index) || !box.wires[a.index]) return nope;
    if (a.index === wire_answer(p.rules, box.wires).index) {
        s.note = ''; p.at += 1;
        if (p.at === p.boxes.length) { p.at -= 1; close_stage(s, true, ctx); }
        else s.shouted = [];
    } else {
        // 같은 선을 두면 찍어서 맞힐 수 있으니 새 상자로 바꾼다
        box.wires = roll_wires(p.rules, box.wires.length, ctx.rng);
        miss(s, '틀린 선이에요! 선이 새로 깔렸어요.', ctx);
    }
    return null;
}

/** 접속이 끊긴 사람의 장치는 정답대로 움직인다. 나간 친구 때문에 남은 사람이 갇히면 안 된다 */
function auto_act(s: wheel_state, id: string): any | null {
    const p = s.puzzle;
    if (p.kind === 'dial') {
        if (!p.owner.includes(id) || p.locked.includes(id)) return null;
        const i = p.owner.findIndex((o, n) => o === id && p.value[n] !== p.target[n]);
        return i >= 0 ? { type: 'set', needle: i, value: p.target[i] } : { type: 'lock' };
    }
    if (p.kind === 'glyph') {
        const b = p.buttons.find((x) => x.glyph === p.order[p.step]);
        return b?.owner === id ? { type: 'press', id: b.id } : null;
    }
    if (p.kind === 'crate') {
        if (!p.crates.some((c) => c.owner === id) || p.locked.includes(id)) return null;
        // 남이 이미 올린 짐에 맞춰 균형이 되는 배치를 찾고, 없으면 처음부터 맞는 배치를 쓴다
        const fits = (strict: boolean) => Array.from({ length: 2 ** CRATES }, (_, m) => p.crates.map((_, i) => (m >> i & 1 ? 'L' : 'R')))
            .find((v) => v.reduce((sum, side, i) => sum + (side === 'L' ? p.crates[i].weight : -p.crates[i].weight), 0) === 0
                && (!strict || p.crates.every((c, i) => c.owner === id || !c.side || c.side === v[i])));
        const plan = fits(true) ?? fits(false)!;
        const i = p.crates.findIndex((c, n) => c.owner === id && c.side !== plan[n]);
        return i >= 0 ? { type: 'place', crate: i, side: plan[i] } : { type: 'lock' };
    }
    const box = p.boxes[p.at];
    return box.operator === id ? { type: 'cut', index: wire_answer(p.rules, box.wires).index } : null;
}

export const wheel: game_def<wheel_state> = {
    id: 'wheel',
    min_seats: 2,
    bots_only_to_fill: true,

    create(players, ctx) {
        const all: puzzle_kind[] = ['dial', 'glyph', 'crate', 'wire'];
        const s: wheel_state = {
            phase: 'solve', deadline: 0, over: false, stage: 0, pins: PINS, log: [], note: '', misses: 0, outcome: null, prizes: {},
            seats: players.map((p) => ({ ...p, fame: 0 })), kinds: [...shuffle(all, ctx.rng), pick(all, ctx.rng)],
            puzzle: null as unknown as puzzle, shouted: [], ready: [], thanks: {},
        };
        open_stage(s, ctx);
        return s;
    },

    act(s, id, a, ctx) {
        const me = s.seats.find((p) => p.id === id);
        if (!me) return '구경 중에는 참여할 수 없어요.';
        if (s.phase === 'report') {
            if (a.type === 'thanks') {
                if (a.target === id || !s.seats.some((p) => p.id === a.target)) return '나 말고 다른 사람을 골라 주세요.';
                s.thanks[id] = a.target;
                return null;
            }
            if (a.type !== 'ready') return '잠깐 쉬는 시간이에요.';
            if (!s.ready.includes(id)) s.ready.push(id);
            if (humans_of(s).every((p) => s.ready.includes(p.id))) after_report(s, ctx);
            return null;
        }
        if (s.phase !== 'solve') return '이미 끝났어요.';
        if (a.type === 'shout') { if (!s.shouted.includes(id)) s.shouted.push(id); return null; }
        return solve_act(s, id, a, ctx);
    },

    timeout(s, ctx) {
        if (s.phase === 'report') return after_report(s, ctx);
        if (s.phase !== 'solve') return;
        miss(s, '시간이 다 됐어요.', ctx);
        if (!s.over) close_stage(s, false, ctx);
    },

    view(s, id) {
        const me = s.seats.find((p) => p.id === id);
        const solving = s.phase === 'solve';
        return {
            phase: s.phase, deadline: s.deadline, stage: s.stage, total: STAGES, pins: s.pins, max_pins: PINS, log: s.log, note: s.note, misses: s.misses,
            kind: s.puzzle.kind,
            seats: s.seats.map((p) => ({ id: p.id, name: p.name, bot: p.bot, color: p.color, fame: p.fame, done: solving ? 'locked' in s.puzzle && s.puzzle.locked.includes(p.id) : p.bot || s.ready.includes(p.id) })),
            board: solving ? board(s.puzzle, id) : null,
            know: solving && me ? know(s.puzzle, me.id) : [],
            shouts: solving ? s.shouted.filter((x) => x !== id).map((x) => ({ id: x, know: know(s.puzzle, x) })).filter((x) => x.know.length) : [],
            thanks: me ? s.thanks[me.id] ?? null : null,
        };
    },

    bot(s, id) {
        const p = s.seats.find((x) => x.id === id)!;
        if (s.phase === 'report') return p.bot || s.ready.includes(id) ? null : { type: 'ready' };
        if (s.phase !== 'solve') return null;
        if (!s.shouted.includes(id)) return { type: 'shout' };
        return p.bot ? null : auto_act(s, id);
    },

    results(s) {
        const team = team_score(s), rank = wheel_rank(s);
        const rows = s.seats.map((p) => ({ id: p.id, name: p.name, score: team + p.fame, items: s.prizes[p.id] ?? [], detail: `팀 점수 ${team} · 고마워요 ${p.fame / THANKS}표` })).sort((a, b) => b.score - a.score);
        const solved = s.log.filter((l) => l.ok).length;
        return { title: s.outcome === 'landed' ? `땅에 도착! ${STAGES}개 중 ${solved}개 해결, 팀 등급 ${rank}` : '안전핀이 다 빠졌다. 구조대를 기다리자', rows, stash: s.prizes };
    },
};
