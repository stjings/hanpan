import raw from './lantern-music.json' with { type: 'json' };

export interface phrase { chords: string; tune: string; reply?: string }
export interface part { inst: string; pat: string; v: number; at?: number; pan?: number }
export interface section { name: string; play: string[]; lead: string; with: string[] }
export interface remix { swap?: Record<string, string>; ornament?: number; add?: string[] }
export interface song {
    title: string; key: string; bpm: number; bar: number; swing: number; wet: number; level: number; reply: string; strong?: number[];
    phrases: Record<string, phrase>; parts: Record<string, part>; form: section[]; heat: string[]; again: remix[];
    /** 1·2·3단계에서 더해지는 파트. 싸움 단계가 없는 곡은 적지 않는다 */
    phase?: string[][];
}
/** t 시작(초), d 길이(초), ch 는 좌우 자리와 잔향을 나눠 갖는 줄 이름. only 는 들리는 단계들(없으면 늘), peril 은 위급할 때만 들리는 심장박동 */
export interface note { t: number; d: number; inst: string; midi: number; v: number; ch: string; pan: number; hot: boolean; main: boolean; only?: number[]; peril?: boolean }
export interface chord { at: number; len: number; tones: number[]; bass: number; name: string }
export interface tone { at: number; len: number; midi: number }
export interface score { notes: note[]; length: number }

const { '읽는 법': _guide, ...rest } = raw;
export const SONGS = rest as unknown as Record<string, song>;

// ---- 악보 읽기 ----

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const CHORD: Record<string, number[]> = {
    '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10],
};
export const SCALE: Record<string, number[]> = {
    major: [0, 2, 4, 5, 7, 9, 11], aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
};
const pc = (name: string) => LETTER[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);
const cells = (text: string) => text.split('|').map(b => b.trim());

export function read_key(key: string) {
    const [root, mode] = key.split(' ');
    return { root: (pc(root) + 12) % 12, steps: SCALE[mode] };
}
export function read_tune(text: string): tone[][] {
    return cells(text).map(bar => {
        let at = 0;
        const out: tone[] = [];
        for (const word of bar.split(/\s+/)) {
            const [name, size] = word.split('/'), len = size ? Number(size) : 1;
            // 쉼표도 midi 0 으로 남긴다. 그래야 마디 길이가 맞는지 바깥에서 셀 수 있다
            out.push({ at, len, midi: name === 'r' ? 0 : 12 * (Number(name.at(-1)) + 1) + pc(name) });
            at += len;
        }
        return out;
    });
}
export function read_chords(text: string, bar: number): chord[][] {
    return cells(text).map(cell => {
        let at = 0;
        const words = cell.split(/\s+/);
        return words.map(word => {
            const [full, size] = word.split('*'), [name, low] = full.split('/'), head = /^[A-G][#b]?/.exec(name)![0];
            const len = size ? Number(size) : bar / words.length, root = (pc(head) + 12) % 12, shape = CHORD[name.slice(head.length)];
            if (!shape) throw new Error(`모르는 화음 ${word}`);
            const c = { at, len, name: full, tones: shape.map(n => root + n), bass: low ? (pc(low) + 12) % 12 : root };
            at += len;
            return c;
        });
    });
}
export function read_lead(text: string) {
    return text.split(/\s+/).map(word => {
        const m = /^([a-z]+)([+-]\d+)?(?:\*([\d.]+))?$/.exec(word);
        if (!m) throw new Error(`모르는 악기 표기 ${word}`);
        return { inst: m[1], shift: Number(m[2] ?? 0), v: Number(m[3] ?? 1) };
    });
}

/** 흔들림도 늘 같은 값이 나와야 통째로 뽑은 결과와 실제 연주를 견줄 수 있다. 그래서 난수 대신 자리로 값을 정한다 */
function wobble(seed: string, n: number) {
    let h = 2166136261 ^ Math.round(n * 64);
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const lift = (pitch_class: number, low: number) => low + (((pitch_class - low) % 12) + 12) % 12;

function expand(p: part, bar_no: number, bar: number, chords: chord[]) {
    const bars = cells(p.pat), pat = bars[bar_no % bars.length], step = bar / pat.length, drum = p.at === undefined;
    const out: { at: number; len: number; midi: number[]; v: number }[] = [];
    let held = '', now: chord | undefined;
    for (let i = 0; i < pat.length; i++) {
        const at = i * step, c = chords.findLast(x => x.at <= at + 1e-6)!, sign = pat[i], last = out.at(-1);
        if (sign === '.') { held = ''; continue; }
        // 끌던 중에 화음이 바뀌면 새 화음으로 다시 친다. 그대로 두면 앞 화음이 남아 부딪힌다
        if (sign === '-' && held && c === now) { last!.len += step; continue; }
        const key = sign === '-' ? held : sign;
        if (!key) continue;
        held = key; now = c;
        if (drum) { out.push({ at, len: step, midi: [0], v: key === 'X' ? 1 : key === 'o' ? 0.45 : 0.75 }); continue; }
        const third = c.tones[1] - c.tones[0], fifth = c.tones[2] - c.tones[0], seven = (c.tones[3] ?? c.tones[0] + 12) - c.tones[0];
        const root = lift(c.tones[0], p.at!), up: Record<string, number> = { 3: third, 5: fifth, 7: seven, 8: 12, 9: 12 + third, 0: 12 + fifth };
        const midi = key === 'c' ? c.tones.map(n => lift(n, p.at!)) : [key === '1' ? lift(p.inst === 'bass' ? c.bass : c.tones[0], p.at!) : root + up[key]];
        out.push({ at, len: step, midi, v: 1 });
    }
    return out;
}

/** 곡 한 바퀴를 초 단위 음표로 편다. pass 는 몇 바퀴째인지이고, 바퀴마다 again 을 차례로 덮어쓴다 */
export function compile(id: string, pass = 0): score {
    const s = SONGS[id], unit = 30 / s.bpm, turn = pass % (s.again.length + 1), mix: remix = turn ? s.again[turn - 1] : {}, key = read_key(s.key);
    const notes: note[] = [];
    let bar0 = 0;
    const swung = (u: number) => {
        const pair = Math.floor(u / 2) * 2, x = u - pair;
        return (pair + (x < 1 ? x * (1 + s.swing) : 1 + s.swing + (x - 1) * (1 - s.swing))) * unit;
    };
    const put = (u: number, len: number, n: Omit<note, 't' | 'd'>, loose: number) => {
        const t = swung(u), sway = (wobble(n.ch + 't', u) - 0.5) * 2 * loose;
        notes.push({ ...n, t: Math.max(0, t + sway), d: swung(u + len) - t, v: n.v * (0.9 + wobble(n.ch + 'v', u) * 0.2) });
    };
    const near = (midi: number) => { let m = midi + 1; while (!key.steps.includes((((m - key.root) % 12) + 12) % 12)) m++; return m; };
    const sing = (bars: tone[][], lead: string, name: string, v: number, pan: number, fancy: number) => {
        read_lead(lead).forEach((l, k) => {
            const [other] = read_lead(mix.swap?.[l.inst] ?? l.inst), ch = name + k;
            const base = { inst: other.inst, ch, pan: pan + (k ? 0.25 : 0), hot: false, main: k === 0 };
            bars.forEach((bar, b) => bar.forEach(t => {
                if (!t.midi) return;
                const u = (bar0 + b) * s.bar + t.at, midi = t.midi + l.shift;
                // 마디 첫 박은 또렷하게, 네 마디의 가운데로 갈수록 조금 부풀린다. 세기가 고르면 기계처럼 들린다
                const power = v * l.v * other.v * (t.at === 0 ? 1.08 : t.at % 2 ? 0.9 : 1) * (0.92 + 0.12 * Math.sin(((b % 4) + t.at / s.bar) / 4 * Math.PI));
                const roll = wobble(name + pass, u);
                if (k === 0 && t.len >= 3 && roll < fancy * 0.7) {
                    put(u, t.len - 1, { ...base, midi, v: power }, 0.005);
                    put(u + t.len - 1, 0.5, { ...base, midi: near(midi), v: power * 0.6 }, 0.004);
                    put(u + t.len - 0.5, 0.5, { ...base, midi, v: power * 0.7 }, 0.004);
                    return;
                }
                if (k === 0 && t.len >= 1.5 && roll < fancy) notes.push({ ...base, midi: near(midi), v: power * 0.45, t: Math.max(0, swung(u) - 0.06), d: 0.06 });
                put(u, t.len * 0.94, { ...base, midi, v: power }, 0.006);
            }));
        });
    };
    for (const sec of s.form) {
        const names = [...new Set([...sec.with, ...(pass && turn ? mix.add ?? [] : []), ...s.heat, ...(s.phase ?? []).flat()])];
        let row = 0;
        for (const which of sec.play) {
            const ph = s.phrases[which], chords = read_chords(ph.chords, s.bar);
            sing(read_tune(ph.tune), sec.lead, 'lead', 0.82, -0.06, mix.ornament ?? 0);
            if (ph.reply) sing(read_tune(ph.reply), s.reply, 'reply', 0.56, 0.3, 0);
            for (const name of names) {
                const p = s.parts[name], hot = s.heat.includes(name), only = [1, 2, 3].filter(n => s.phase?.[n - 1]?.includes(name));
                chords.forEach((list, b) => {
                    for (const hit of expand(p, row + b, s.bar, list)) for (const midi of hit.midi) {
                        put((bar0 + b) * s.bar + hit.at, hit.len, { inst: p.inst, midi, v: p.v * hit.v, ch: name, pan: p.pan ?? 0, hot, main: false, ...(only.length && { only }) }, 0.007);
                    }
                });
            }
            row += chords.length; bar0 += chords.length;
        }
    }
    notes.sort((a, b) => a.t - b.t);
    return { notes, length: bar0 * s.bar * unit };
}

/** 곡 길이만큼의 심장박동. 쿵(큰 박)-쿵(작은 박) 사이는 곡이 빠르든 느리든 0.2~0.3초쯤이어야 북이 아니라 심장으로 들린다 */
export function heartbeat(id: string, length: number): note[] {
    const s = SONGS[id], unit = 30 / s.bpm, long = s.bar * unit, gap = (unit < 0.18 ? 2 : unit > 0.3 ? 0.5 : 1) * (1 + s.swing) * unit;
    // 느린 곡에서 반 마디마다 치면 느긋하게 들려 위급함이 사라진다. 그때는 네 번으로 나눈다
    const beats = s.strong ?? (long > 2.4 ? [0, 1, 2, 3].map(n => n * s.bar / 4) : [0, s.bar / 2]), base = { d: 0.3, inst: 'heart', midi: 0, ch: 'heart', pan: 0, hot: false, main: false, peril: true };
    return Array.from({ length: Math.round(length / long) }, (_, b) => beats.flatMap(u => {
        const t = b * long + u * unit;
        return [{ ...base, t, v: HEART }, { ...base, t: t + gap, v: HEART * 0.6 }];
    })).flat();
}

// ---- 악기 ----

/** 배음 하나: [몇 배 음높이, 크기, 사그라드는 시간(초)]. 시간이 0 이면 사그라들지 않는다 */
type partial = [number, number, number];
interface voice {
    long: number; rise: number; ring: number; gain: number; parts: (f: number) => partial[];
    breath?: [number, number, number]; wave?: [number, number]; throb?: [number, number]; detune?: number[];
}
const RATE = 24000;
const comb = (count: number, size: (n: number, f: number) => number, fade: (n: number) => number) => (f: number): partial[] =>
    Array.from({ length: count }, (_, i) => [i + 1, size(i + 1, f * (i + 1)), fade(i + 1)]);
const hump = (f: number, mid: number, wide: number) => Math.exp(-(((f - mid) / wide) ** 2));
/** 높은 배음을 일찍 눌러 둔다. 3~5kHz 가 튀면 오래 들을 때 먼저 피로해지는 자리다 */
const soft = (f: number, edge: number) => 1 / (1 + (f / edge) ** 3);

export const VOICES: Record<string, voice> = {
    marimba: { long: 1.3, rise: 0.003, ring: 0.5, gain: 1, parts: () => [[1, 1, 0.32], [2, 0.05, 0.1], [3.95, 0.3, 0.07], [9.2, 0.05, 0.025]], breath: [0.1, 900, 0.012] },
    kalimba: { long: 1.8, rise: 0.002, ring: 0.8, gain: 0.95, parts: () => [[1, 1, 0.5], [2, 0.14, 0.3], [3.01, 0.05, 0.2], [5.4, 0.16, 0.06]], breath: [0.08, 1300, 0.01] },
    glock: { long: 2.2, rise: 0.002, ring: 1.2, gain: 0.8, parts: () => [[1, 1, 0.7], [2.01, 0.1, 0.4], [2.76, 0.24, 0.25], [5.4, 0.03, 0.06]] },
    celesta: { long: 1.8, rise: 0.003, ring: 0.9, gain: 0.85, parts: () => [[1, 1, 0.55], [2, 0.22, 0.35], [3, 0.06, 0.2], [4.02, 0.12, 0.12]], breath: [0.05, 700, 0.02] },
    vibes: { long: 3, rise: 0.004, ring: 1, gain: 0.95, parts: () => [[1, 1, 1.1], [4, 0.13, 0.35], [10, 0.02, 0.05]], throb: [4.6, 0.22] },
    pizz: { long: 0.9, rise: 0.003, ring: 0.3, gain: 1, parts: comb(8, (n, f) => n ** -1.25 * soft(f, 2200), n => 0.2 / n ** 0.6), breath: [0.12, 800, 0.012] },
    guitar: { long: 2, rise: 0.003, ring: 0.5, gain: 1, parts: comb(9, (n, f) => Math.abs(Math.sin(n * 0.9)) * n ** -1.1 * soft(f, 2400), n => 0.6 / n ** 0.7), breath: [0.08, 1000, 0.01] },
    harp: { long: 2.4, rise: 0.003, ring: 1, gain: 0.95, parts: comb(6, (n, f) => n ** -1.6 * soft(f, 2400), n => 0.75 / n ** 0.6) },
    flute: { long: 3.6, rise: 0.06, ring: 0.1, gain: 0.85, parts: () => [[1, 1, 0], [2, 0.22, 0], [3, 0.07, 0], [4, 0.02, 0]], breath: [0.03, 1800, 0], wave: [5, 11] },
    ocarina: { long: 3.6, rise: 0.045, ring: 0.09, gain: 0.85, parts: () => [[1, 1, 0], [2, 0.05, 0], [3, 0.06, 0]], breath: [0.018, 1300, 0], wave: [5.4, 14] },
    clarinet: { long: 3.6, rise: 0.045, ring: 0.09, gain: 0.85, parts: f => [[1, 1, 0], [2, 0.04, 0], [3, 0.34 * soft(3 * f, 2400), 0], [4, 0.03, 0], [5, 0.16 * soft(5 * f, 2400), 0], [7, 0.06 * soft(7 * f, 2400), 0]], breath: [0.01, 1200, 0], wave: [4.8, 6] },
    bassoon: { long: 3.6, rise: 0.04, ring: 0.08, gain: 0.9, parts: comb(10, (n, f) => (0.25 + hump(f, 480, 260) + 0.3 * hump(f, 1150, 300)) / n ** 0.5 * soft(f, 2000), () => 0), breath: [0.012, 900, 0], wave: [5, 7] },
    horn: { long: 3.6, rise: 0.07, ring: 0.14, gain: 0.95, parts: comb(7, (n, f) => n ** -1.1 * soft(f, 1300), () => 0), wave: [4.6, 5] },
    accordion: { long: 3.6, rise: 0.05, ring: 0.08, gain: 0.8, parts: comb(8, (n, f) => n ** -1.15 * (n % 2 ? 1 : 0.7) * soft(f, 1900), () => 0), detune: [-5, 6] },
    pad: { long: 4.2, rise: 0.35, ring: 0.45, gain: 0.8, parts: () => [[1, 1, 0], [2, 0.3, 0], [3, 0.1, 0], [4, 0.04, 0]], detune: [-7, 0, 6] },
    bass: { long: 1.6, rise: 0.006, ring: 0.14, gain: 1.1, parts: () => [[1, 0.8, 0.5], [2, 0.7, 0.35], [3, 0.34, 0.22], [4, 0.14, 0.12]] },
};
/** 타악: 내려가는 몸통 소리 [시작Hz, 끝Hz, 사그라듦, 크기] 와 거른 잡음 [낮은 쪽Hz, 높은 쪽Hz, 사그라듦, 크기] 의 합 */
const DRUMS: Record<string, { long: number; body?: number[][]; air?: number[]; gain: number; again?: number[] }> = {
    kick: { long: 0.35, body: [[105, 48, 0.09, 1]], air: [0, 500, 0.008, 0.3], gain: 0.68 },
    // 작은 노트북 스피커는 60Hz 아래를 거의 못 낸다. 그래서 낮은 몸통 위에 120Hz 쯤을 조금 섞는다
    heart: { long: 0.4, body: [[88, 54, 0.1, 1], [165, 118, 0.05, 0.3]], air: [0, 260, 0.02, 0.2], gain: 0.7 },
    tom: { long: 0.45, body: [[150, 92, 0.11, 1], [245, 170, 0.05, 0.3]], air: [0, 700, 0.015, 0.25], gain: 0.75 },
    wood: { long: 0.14, body: [[820, 800, 0.022, 1], [1310, 1290, 0.012, 0.4]], gain: 0.5 },
    cast: { long: 0.1, body: [[1250, 1210, 0.011, 1], [1900, 1850, 0.007, 0.4]], air: [700, 2500, 0.006, 0.3], gain: 0.5 },
    brush: { long: 0.28, air: [500, 2600, 0.06, 1], gain: 0.5 },
    shaker: { long: 0.12, air: [2200, 6500, 0.022, 1], gain: 0.4 },
    clap: { long: 0.25, air: [600, 2200, 0.035, 1], gain: 0.5, again: [0.011, 0.023] },
    tri: { long: 1.2, body: [[2100, 2100, 0.3, 0.6], [3270, 3270, 0.2, 0.25]], gain: 0.4 },
};

const hiss = (() => {
    let seed = 20270101;
    return () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return seed / 2147483648; };
})();

function draw_drum(name: string) {
    const d = DRUMS[name], out = new Float32Array(Math.ceil(d.long * RATE));
    for (const [from, to, fade, size] of d.body ?? []) {
        let phase = 0;
        for (let i = 0; i < out.length; i++) {
            const t = i / RATE;
            phase += 2 * Math.PI * (to + (from - to) * Math.exp(-t / 0.03)) / RATE;
            out[i] += Math.sin(phase) * size * Math.exp(-t / fade);
        }
    }
    if (d.air) {
        const [low, high, fade, size] = d.air, a = 1 - Math.exp(-2 * Math.PI * high / RATE), b = 1 - Math.exp(-2 * Math.PI * low / RATE);
        let y = 0, z = 0, w = 0;
        for (let i = 0; i < out.length; i++) {
            const t = i / RATE;
            let env = Math.exp(-t / fade);
            for (const late of d.again ?? []) if (t >= late) env += Math.exp(-(t - late) / fade);
            y += a * (hiss() - y); z += a * (y - z); w += b * (z - w);
            out[i] += (z - w) * 2 * size * env * Math.min(1, t / 0.002);
        }
    }
    let top = 0;
    for (const x of out) top = Math.max(top, Math.abs(x));
    for (let i = 0; i < out.length; i++) out[i] *= d.gain / top * Math.min(1, (out.length - i) / 200);
    return out;
}

export function draw_voice(name: string, midi: number) {
    const v = VOICES[name], f = 440 * 2 ** ((midi - 69) / 12), out = new Float32Array(Math.ceil(v.long * RATE)), slow = (440 / f) ** 0.4;
    if (v.wave) {
        // 떨림이 있는 악기는 배음이 모두 정수배라, 기음의 사인과 코사인만 구하면 나머지는 곱셈으로 나온다. 표본 하나에 30ms 걸리던 것을 줄이려는 것이다
        const [speed, depth] = v.wave, size: number[] = [];
        for (const [ratio, amount] of v.parts(f)) if (f * ratio < 7000) size[ratio] = amount;
        let phase = 0, turn = 0;
        for (let i = 0; i < out.length; i++) {
            if (i % 32 === 0) { const t = i / RATE; turn = 2 * Math.PI * f / RATE * (1 + (2 ** (depth / 1200) - 1) * Math.min(1, Math.max(0, t - 0.18) / 0.35) * Math.sin(2 * Math.PI * speed * t)); }
            phase += turn;
            const k = 2 * Math.cos(phase);
            let a = 0, b = Math.sin(phase), sum = 0;
            for (let n = 1; n < size.length; n++) { sum += b * (size[n] ?? 0); const c = k * b - a; a = b; b = c; }
            out[i] = sum;
        }
    } else for (const cents of v.detune ?? [0]) for (const [ratio, size, fade] of v.parts(f)) {
        const hz = f * ratio * 2 ** (cents / 1200);
        if (hz > 7000 || size < 0.002) continue;
        const w = 2 * Math.PI * hz / RATE, start = ratio * 1.7 + cents;
        // 사인을 매번 부르지 않고 점화식으로 잇는다. 연주 도중에 표본을 만들어도 화면이 끊기지 않게 하려는 것이다
        const k = 2 * Math.cos(w), drop = fade ? Math.exp(-1 / (fade * slow * RATE)) : 1;
        let a = Math.sin(start - w), b = Math.sin(start), env = size;
        for (let i = 0; i < out.length; i++) { out[i] += b * env; const c = k * b - a; a = b; b = c; env *= drop; }
    }
    if (v.breath) {
        const [size, cut, fade] = v.breath, a = 1 - Math.exp(-2 * Math.PI * cut / RATE);
        let y = 0, z = 0;
        for (let i = 0; i < out.length; i++) { y += a * (hiss() - y); z += a * (y - z); out[i] += z * size * 4 * (fade ? Math.exp(-i / RATE / fade) : 1); }
    }
    let sum = 0;
    const from = Math.floor(v.rise * RATE), span = Math.floor(0.25 * RATE), tail = Math.floor(0.05 * RATE);
    for (let i = 0; i < out.length; i++) {
        const t = i / RATE;
        out[i] *= Math.min(1, t / v.rise) * (v.throb ? 1 - v.throb[1] * (0.5 - 0.5 * Math.cos(2 * Math.PI * v.throb[0] * t)) : 1) * Math.min(1, (out.length - i) / tail);
        if (i >= from && i < from + span) sum += out[i] ** 2;
    }
    // 악기마다 처음 0.25초의 세기를 맞춰 둔다. 그래야 songs.json 의 세기 값이 악기를 바꿔도 같은 뜻이 된다
    const scale = v.gain * 0.16 / Math.sqrt(sum / span);
    for (let i = 0; i < out.length; i++) out[i] *= scale;
    return out;
}

// ---- 연주 ----

const FADE_S = 1.5;
/** 동시에 나는 음은 24개를 넘기지 않는다. 주선율이 들어올 두 자리는 늘 비워 둔다 */
const MAX_VOICES = 22;
const LOUD = 0.262;
const LOOK_S = 0.3;
/** 숨은 탭에서는 타이머가 1초에 한 번쯤만 돈다. 그보다 길게 예약해 두어야 끊기지 않는다 */
const LOOK_HIDDEN_S = 2.2;
const LATE_S = 0.15;
/** 싸움 단계마다 곡이 빨라지는 배수. 음높이는 그대로 두고 박자만 당긴다 */
const PHASE_RATE = [1, 1.06, 1.13];
/** 사람 손처럼 흔든 음은 마디 선보다 몇 ms 먼저 나온다. 그 음까지 새 단계에 넣으려고 마디 선 바로 앞에서 바꾼다 */
const PHASE_EARLY_S = 0.02;
const HEART = 0.42;
/** 이 값의 세 배, 곧 0.5초쯤이면 거의 다 바뀐다 */
const PERIL_EASE_S = 0.17;
/** 위급할 때와 평소의 높은 소리. [선반 dB, 자르는 Hz] */
const AIR_CALM = [-1, 9000], AIR_PERIL = [-5, 4200];

interface strip { gain: GainNode; pan: StereoPannerNode; send: GainNode }
/** start 는 악보 0초가 놓이는 시각, seen 은 이미 예약을 마친 시각, turn 은 악보의 어느 자리에서 어느 단계로 바꿀지 */
interface player {
    id: string; pass: number; start: number; at: number; sheet: score; bus: GainNode; wet: GainNode; strips: Map<string, strip>; until: number;
    phase: number; rate: number; seen: number; turn: { at: number; phase: number } | null;
}
const time_of = (p: player, at: number) => p.start + at / p.rate;
function sheet_of(id: string, pass: number): score {
    const { notes, length } = compile(id, pass);
    return { notes: [...notes, ...heartbeat(id, length)].sort((a, b) => a.t - b.t), length };
}

function room(ctx: BaseAudioContext) {
    const long = 2.1, size = Math.floor(long * ctx.sampleRate), buf = ctx.createBuffer(2, size, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        let y = 0;
        for (let i = 0; i < size; i++) {
            const t = i / ctx.sampleRate;
            // 돌벽처럼 높은 소리가 먼저 사라지게 시간이 갈수록 더 세게 거른다
            y += (1 - Math.exp(-2 * Math.PI * (700 + 3300 * Math.exp(-t * 3)) / ctx.sampleRate)) * (hiss() - y);
            d[i] = y * Math.exp(-t * 3.1) * Math.min(1, t / 0.012);
        }
    }
    return buf;
}

export function make_band(ctx: BaseAudioContext, out: AudioNode) {
    const offline = 'startRendering' in ctx;
    const mixer = ctx.createGain(), shelf = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), press = ctx.createDynamicsCompressor(), loud = ctx.createGain(), echo = ctx.createConvolver();
    shelf.type = 'highshelf'; shelf.frequency.value = 2600; shelf.gain.value = AIR_CALM[0];
    low.type = 'lowpass'; low.frequency.value = AIR_CALM[1]; low.Q.value = 0.5;
    press.threshold.value = -18; press.knee.value = 12; press.ratio.value = 2.5; press.attack.value = 0.008; press.release.value = 0.22;
    mixer.gain.value = 0.6; loud.gain.value = LOUD;
    echo.buffer = room(ctx);
    echo.connect(mixer); mixer.connect(shelf).connect(low).connect(press).connect(loud).connect(out);

    const bank = new Map<string, AudioBuffer>();
    const names = (n: note) => (DRUMS[n.inst] ? n.inst : `${n.inst}:${Math.round(n.midi / 3) * 3}`);
    const fetch_tone = (n: note) => {
        const name = names(n);
        let buf = bank.get(name);
        if (!buf) {
            const data = DRUMS[n.inst] ? draw_drum(n.inst) : draw_voice(n.inst, Math.round(n.midi / 3) * 3);
            buf = ctx.createBuffer(1, data.length, RATE); buf.getChannelData(0).set(data); bank.set(name, buf);
        }
        return buf;
    };

    let players: player[] = [], heat = 0, peril = 0, ends: number[] = [];

    function strip_of(p: player, n: note) {
        let s = p.strips.get(n.ch);
        if (!s) {
            s = { gain: ctx.createGain(), pan: ctx.createStereoPanner(), send: ctx.createGain() };
            s.gain.gain.value = n.hot ? heat : n.peril ? peril : 1; s.pan.pan.value = n.pan;
            // 저음과 큰북은 잔향에 덜 보낸다. 울리면 웅웅거려서 금세 피곤해진다
            s.send.gain.value = ['bass', 'kick', 'tom', 'heart'].includes(n.inst) ? 0.2 : n.inst === 'pad' ? 0.6 : 1;
            s.gain.connect(s.pan); s.pan.connect(p.bus); s.pan.connect(s.send).connect(p.wet);
            p.strips.set(n.ch, s);
        }
        return s;
    }
    function sound_note(p: player, n: note, t: number) {
        const buf = fetch_tone(n), v = VOICES[n.inst], root = Math.round(n.midi / 3) * 3, rate = v ? 2 ** ((n.midi - root) / 12) : 1;
        const ring = v ? v.ring : buf.duration, hold = v ? Math.min(n.d / p.rate, buf.duration / rate) : 0, end = t + Math.min(v ? hold + ring : ring, buf.duration / rate);
        ends = ends.filter(x => x > t);
        // 심장박동은 한 번만 빠져도 멎은 것처럼 들려서 주선율과 함께 늘 낸다
        if (ends.length >= MAX_VOICES && !n.main && !n.peril) return;
        ends.push(end);
        const src = ctx.createBufferSource(), vol = ctx.createGain();
        src.buffer = buf; src.playbackRate.value = rate;
        vol.gain.setValueAtTime(n.v, t);
        if (v) { vol.gain.setValueAtTime(n.v, t + hold); vol.gain.setTargetAtTime(0, t + hold, ring / 4.5); }
        src.connect(vol).connect(strip_of(p, n).gain);
        src.onended = () => { src.disconnect(); vol.disconnect(); };
        src.start(t); src.stop(end);
    }
    /** from~to(ctx 시각) 사이의 음을 배치한다. 실시간 연주와 통째로 그리기가 같은 길을 쓴다 */
    function schedule_range(from: number, to: number) {
        for (const p of players) {
            for (;;) {
                const n = p.sheet.notes[p.at];
                if (p.turn && (n ? n.t : p.sheet.length) >= p.turn.at) {
                    const t = time_of(p, p.turn.at);
                    if (t >= to) break;
                    // 바뀌는 자리의 시각을 붙들고 빠르기만 바꾼다. 그래야 앞뒤 음이 겹치거나 비지 않는다
                    p.phase = p.turn.phase; p.rate = PHASE_RATE[p.phase - 1]; p.start = t - p.turn.at / p.rate; p.turn = null;
                    continue;
                }
                if (!n) {
                    const t = time_of(p, p.sheet.length);
                    if (t >= to) break;
                    if (p.turn) p.turn.at -= p.sheet.length;
                    p.start = t; p.pass++; p.at = 0; p.sheet = sheet_of(p.id, p.pass);
                    continue;
                }
                const t = time_of(p, n.t);
                if (t >= to || t >= p.until) break;
                p.at++;
                if ((n.only && !n.only.includes(p.phase)) || (n.peril && !peril)) continue;
                if (t >= from - LATE_S && !(n.hot && heat < 0.02)) sound_note(p, n, Math.max(t, from));
            }
            p.seen = Math.max(p.seen, to);
        }
    }
    function pump() {
        const now = ctx.currentTime;
        for (const p of players) if (p.until < now) { p.bus.disconnect(); p.wet.disconnect(); for (const s of p.strips.values()) { s.gain.disconnect(); s.pan.disconnect(); s.send.disconnect(); } }
        const alive = players.filter(p => p.until >= now);
        if (alive.length !== players.length) {
            players = alive;
            // 곡마다 쓰는 표본이 달라 그대로 두면 계속 쌓인다
            const keep = new Set(players.flatMap(p => p.sheet.notes.map(names)));
            for (const name of bank.keys()) if (!keep.has(name)) bank.delete(name);
        }
        for (const p of players) {
            const n = p.sheet.notes[p.at], lag = n ? now + 0.05 - time_of(p, n.t) : 0;
            // 오래 멈췄다 깨면 밀린 만큼 곡 전체를 뒤로 민다. 밀린 음을 쏟지도, 건너뛰지도 않고 멈춘 데서 잇는다
            if (lag > LATE_S) p.start += lag;
        }
        const hidden = typeof document !== 'undefined' && document.hidden;
        schedule_range(now, now + (hidden ? LOOK_HIDDEN_S : LOOK_S));
        // 곧 쓸 표본을 한 번에 하나씩만 미리 만든다. 필요한 순간에 몰아서 만들면 화면이 멈칫한다
        for (const p of players) for (let i = p.at; i < p.sheet.notes.length; i++) {
            const n = p.sheet.notes[i];
            if ((!n.hot || heat > 0) && (!n.peril || peril) && !bank.has(names(n))) { fetch_tone(n); return; }
        }
    }
    function leave(p: player, t: number) {
        p.bus.gain.cancelScheduledValues(t); p.wet.gain.cancelScheduledValues(t);
        p.bus.gain.setTargetAtTime(0, t, FADE_S / 3); p.wet.gain.setTargetAtTime(0, t, FADE_S / 3);
        p.until = t + FADE_S * 1.3;
    }
    /** 단계는 곡에 딸린 것이라 새 곡은 늘 넘겨받은 단계에서 시작한다. 앞 곡의 빠르기가 묻어오지 않는다 */
    function play(id: string, at = ctx.currentTime + 0.1, pass = 0, phase: 1 | 2 | 3 = 1) {
        if (!SONGS[id]) return stop();
        const now = players.find(p => p.until === Infinity);
        if (now?.id === id) return;
        if (now) leave(now, at);
        const s = SONGS[id], bus = ctx.createGain(), wet = ctx.createGain();
        for (const [g, v] of [[bus, s.level], [wet, s.level * s.wet]] as const) {
            g.gain.setValueAtTime(now ? 0 : v, at);
            if (now) g.gain.linearRampToValueAtTime(v, at + FADE_S * 0.6);
        }
        bus.connect(mixer); wet.connect(echo);
        players.push({ id, pass, start: at, at: 0, sheet: sheet_of(id, pass), bus, wet, strips: new Map(), until: Infinity, phase, rate: PHASE_RATE[phase - 1], seen: at, turn: null });
        if (!offline) pump();
    }
    function stop() { for (const p of players) if (p.until === Infinity) leave(p, ctx.currentTime); }
    function set_heat(x: number) {
        const next = Math.min(1, Math.max(0, x));
        if (next === heat) return;
        heat = next;
        for (const p of players) for (const [name, s] of p.strips) if (SONGS[p.id].heat.includes(name)) s.gain.gain.setTargetAtTime(heat, ctx.currentTime, 0.5);
    }
    /** 지금 나오는 곡만 바꾼다. 이미 예약한 음은 건드리지 않고, 그 뒤에 오는 첫 마디 선에서 바뀐다 */
    function set_phase(n: 1 | 2 | 3) {
        const p = players.find(x => x.until === Infinity);
        if (!p || n === (p.turn?.phase ?? p.phase)) return;
        if (n === p.phase) { p.turn = null; return; }
        const s = SONGS[p.id], long = s.bar * 30 / s.bpm, done = (Math.max(p.seen, ctx.currentTime) - p.start) * p.rate;
        p.turn = { phase: n, at: Math.ceil((done + PHASE_EARLY_S) / long) * long - PHASE_EARLY_S };
    }
    function set_peril(on: 0 | 1) {
        if (on === peril) return;
        peril = on;
        const t = ctx.currentTime, [dark, cut] = on ? AIR_PERIL : AIR_CALM;
        shelf.gain.setTargetAtTime(dark, t, PERIL_EASE_S); low.frequency.setTargetAtTime(cut, t, PERIL_EASE_S);
        for (const p of players) p.strips.get('heart')?.gain.gain.setTargetAtTime(peril, t, PERIL_EASE_S);
    }
    const timer = offline ? 0 : setInterval(pump, 60);
    const wake = () => pump();
    if (!offline && typeof document !== 'undefined') document.addEventListener('visibilitychange', wake);
    function close() {
        clearInterval(timer);
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wake);
        stop();
        setTimeout(() => loud.disconnect(), FADE_S * 2000);
    }
    return { play, stop, set_heat, set_phase, set_peril, schedule_range, close, voices: () => ends.filter(x => x > ctx.currentTime).length, state: () => players.map(p => ({ id: p.id, pass: p.pass, at: p.at, start: p.start, phase: p.phase })) };
}
