import { make_band } from './lantern-band.ts';
import { read_setting, sound, sound_out, write_setting } from './local.ts';

const TURN_MS = 200;
const CALM_MS = 5000;

/** 파일 없이 그 자리에서 소리를 만든다. w 파형, f 시작 음높이, to 끝 음높이, t 길이(초), v 크기, at 늦게 시작(초) */
interface beep { w: OscillatorType | 'noise'; f: number; to?: number; t: number; v: number; at?: number }
const SFX: Record<string, beep[]> = {
    dig: [{ w: 'noise', f: 1400, to: 500, t: 0.06, v: 0.14 }, { w: 'square', f: 190, to: 120, t: 0.05, v: 0.05 }],
    break: [{ w: 'noise', f: 900, to: 180, t: 0.2, v: 0.24 }, { w: 'triangle', f: 130, to: 60, t: 0.14, v: 0.16 }],
    // 찰싹 하는 높은 소리 밑에 묵직한 낮은 소리를 깐다. 높은 소리만 있으면 종이를 치는 것 같다
    hit: [{ w: 'noise', f: 3400, to: 700, t: 0.07, v: 0.2 }, { w: 'triangle', f: 210, to: 62, t: 0.11, v: 0.3 }, { w: 'square', f: 420, to: 180, t: 0.05, v: 0.05 }],
    weak: [{ w: 'noise', f: 4600, to: 500, t: 0.12, v: 0.26 }, { w: 'triangle', f: 250, to: 48, t: 0.18, v: 0.38 }, { w: 'square', f: 880, to: 1320, t: 0.09, v: 0.06, at: 0.02 }],
    kill: [{ w: 'noise', f: 2600, to: 160, t: 0.2, v: 0.24 }, { w: 'triangle', f: 300, to: 50, t: 0.2, v: 0.3 }, { w: 'square', f: 520, to: 1040, t: 0.07, v: 0.05, at: 0.06 }],
    hurt: [{ w: 'triangle', f: 170, to: 45, t: 0.2, v: 0.4 }, { w: 'noise', f: 1500, to: 220, t: 0.13, v: 0.28 }, { w: 'sawtooth', f: 340, to: 130, t: 0.16, v: 0.11 }],
    build: [{ w: 'noise', f: 700, to: 90, t: 0.16, v: 0.34, at: 0.14 }, { w: 'triangle', f: 120, to: 48, t: 0.16, v: 0.36, at: 0.14 }, { w: 'noise', f: 2400, to: 900, t: 0.05, v: 0.08 }],
    spill: Array.from({ length: 9 }, (_, i) => ({ w: 'triangle' as const, f: 1200 * 2 ** ([0, 7, 4, 12, 9, 16, 14, 19, 24][i] / 12), t: 0.14, v: 0.07, at: i * 0.05 })),
    gem: [{ w: 'triangle', f: 1400, to: 1870, t: 0.07, v: 0.08 }],
    cart: [{ w: 'noise', f: 900, to: 300, t: 0.3, v: 0.18 }, { w: 'triangle', f: 1180, to: 1120, t: 0.2, v: 0.08 }], load: [{ w: 'triangle', f: 160, to: 90, t: 0.12, v: 0.26 }, { w: 'noise', f: 2000, to: 900, t: 0.05, v: 0.12 }],
    fuse: [{ w: 'noise', f: 6000, to: 3000, t: 0.9, v: 0.08 }, ...[0, 0.3, 0.55, 0.75].map((at) => ({ w: 'square' as const, f: 1040, t: 0.05, v: 0.05, at }))],
    thud: [{ w: 'triangle', f: 520, to: 260, t: 0.16, v: 0.16 }, { w: 'noise', f: 1000, to: 300, t: 0.08, v: 0.12 }],
    wave: [{ w: 'sawtooth', f: 147, t: 0.35, v: 0.14 }, { w: 'sawtooth', f: 220, t: 0.6, v: 0.14, at: 0.35 }, { w: 'noise', f: 300, to: 80, t: 0.8, v: 0.2 }],
    fort: [0, 7, 12, 16].map((n, i) => ({ w: 'triangle' as const, f: 330 * 2 ** (n / 12), t: 0.5, v: 0.14, at: i * 0.1 })),
    den: [{ w: 'noise', f: 900, to: 50, t: 1.1, v: 0.42 }, { w: 'triangle', f: 90, to: 28, t: 1, v: 0.4 }, { w: 'noise', f: 700, to: 50, t: 0.9, v: 0.36, at: 0.35 }],
    scene: [{ w: 'sine', f: 660, t: 0.25, v: 0.1 }, { w: 'sine', f: 880, t: 0.25, v: 0.1, at: 0.25 }, { w: 'sine', f: 1320, t: 0.6, v: 0.1, at: 0.5 }],
    costume: [0, 5, 9, 12, 17, 21, 24, 29].map((n, i) => ({ w: 'triangle' as const, f: 523 * 2 ** (n / 12), t: 0.3, v: 0.11, at: i * 0.06 })),
    lamp_on: [{ w: 'noise', f: 600, to: 3000, t: 0.25, v: 0.12 }, { w: 'triangle', f: 440, to: 660, t: 0.3, v: 0.12 }], lamp_out: [{ w: 'noise', f: 2400, to: 300, t: 0.4, v: 0.12 }, { w: 'triangle', f: 440, to: 165, t: 0.45, v: 0.14 }],
    say: [{ w: 'triangle', f: 700, to: 980, t: 0.08, v: 0.14 }, { w: 'triangle', f: 980, to: 880, t: 0.1, v: 0.12, at: 0.08 }],
    call: [0, 0.16, 0.32].map((at, i) => ({ w: 'square' as const, f: i === 2 ? 1175 : 880, t: 0.12, v: 0.09, at })),
    block: [{ w: 'triangle', f: 900, to: 620, t: 0.14, v: 0.14 }],
    drain: [{ w: 'sine', f: 240, to: 130, t: 0.34, v: 0.2 }, { w: 'noise', f: 420, to: 160, t: 0.3, v: 0.07 }],
    heart: [{ w: 'triangle', f: 85, to: 50, t: 0.12, v: 0.34 }, { w: 'triangle', f: 75, to: 45, t: 0.14, v: 0.28, at: 0.19 }],
    danger: [{ w: 'square', f: 880, t: 0.07, v: 0.06 }, { w: 'square', f: 660, t: 0.1, v: 0.06, at: 0.1 }],
    down: [{ w: 'sawtooth', f: 400, to: 60, t: 0.7, v: 0.13 }],
    dead: [{ w: 'triangle', f: 220, to: 55, t: 1.1, v: 0.2 }],
    revive: [{ w: 'square', f: 392, t: 0.1, v: 0.06 }, { w: 'square', f: 523, t: 0.1, v: 0.06, at: 0.1 }, { w: 'square', f: 784, t: 0.24, v: 0.06, at: 0.2 }],
    torch: [{ w: 'noise', f: 500, to: 2600, t: 0.3, v: 0.16 }, { w: 'triangle', f: 330, to: 494, t: 0.22, v: 0.1 }],
    gain: [{ w: 'square', f: 988, t: 0.05, v: 0.035 }, { w: 'square', f: 1319, t: 0.1, v: 0.035, at: 0.05 }],
    chest: [{ w: 'noise', f: 300, to: 900, t: 0.25, v: 0.14 }, { w: 'triangle', f: 196, to: 294, t: 0.25, v: 0.14 }],
    loot: [0, 4, 7, 12].map((n, i) => ({ w: 'square' as const, f: 523 * 2 ** (n / 12), t: 0.12, v: 0.05, at: i * 0.07 })),
    rare: [0, 4, 7, 12, 16, 19, 24].map((n, i) => ({ w: 'square' as const, f: 523 * 2 ** (n / 12), t: 0.2, v: 0.055, at: i * 0.07 })),
    memory: [0, 7, 12, 19].map((n, i) => ({ w: 'triangle' as const, f: 440 * 2 ** (n / 12), t: 0.5, v: 0.1, at: 0.35 + i * 0.12 })),
    forge: [{ w: 'triangle', f: 1480, to: 1400, t: 0.3, v: 0.14 }, { w: 'noise', f: 4000, t: 0.04, v: 0.16 }, { w: 'triangle', f: 1860, to: 1800, t: 0.4, v: 0.12, at: 0.18 }],
    drink: [{ w: 'sine', f: 300, to: 520, t: 0.1, v: 0.16 }, { w: 'sine', f: 360, to: 640, t: 0.1, v: 0.16, at: 0.13 }, { w: 'sine', f: 440, to: 820, t: 0.14, v: 0.16, at: 0.26 }],
    heal: [{ w: 'sine', f: 660, to: 880, t: 0.3, v: 0.1 }],
    swap: [{ w: 'noise', f: 1800, to: 3200, t: 0.1, v: 0.1 }, { w: 'square', f: 440, to: 660, t: 0.07, v: 0.04 }],
    ready: [{ w: 'square', f: 1175, t: 0.05, v: 0.03 }],
    nova: [{ w: 'noise', f: 1600, to: 120, t: 0.35, v: 0.28 }, { w: 'triangle', f: 160, to: 45, t: 0.35, v: 0.25 }],
    dash: [{ w: 'noise', f: 700, to: 4200, t: 0.18, v: 0.18 }],
    bolt: [{ w: 'sawtooth', f: 900, to: 240, t: 0.2, v: 0.07 }],
    frost: [{ w: 'triangle', f: 1900, to: 700, t: 0.4, v: 0.1 }, { w: 'noise', f: 6000, to: 2500, t: 0.35, v: 0.09 }],
    bomb: [{ w: 'noise', f: 5000, t: 0.25, v: 0.05 }], drill: [{ w: 'sawtooth', f: 90, to: 200, t: 0.4, v: 0.1 }, { w: 'noise', f: 900, t: 0.4, v: 0.16 }],
    flare: [{ w: 'noise', f: 400, to: 4000, t: 0.4, v: 0.16 }], turret: [{ w: 'square', f: 220, to: 440, t: 0.14, v: 0.06 }, { w: 'square', f: 660, t: 0.07, v: 0.05, at: 0.14 }],
    shield: [{ w: 'triangle', f: 262, to: 523, t: 0.35, v: 0.16 }], reveal: [{ w: 'sine', f: 1200, to: 1200, t: 0.5, v: 0.09 }, { w: 'sine', f: 1800, t: 0.5, v: 0.05, at: 0.15 }],
    boom: [{ w: 'noise', f: 900, to: 60, t: 0.6, v: 0.42 }, { w: 'triangle', f: 110, to: 30, t: 0.5, v: 0.4 }],
    shot: [{ w: 'noise', f: 3200, to: 1200, t: 0.06, v: 0.09 }], spark: [{ w: 'square', f: 1600, to: 2200, t: 0.05, v: 0.025 }], spit: [{ w: 'sawtooth', f: 500, to: 250, t: 0.14, v: 0.05 }],
    slam: [{ w: 'noise', f: 500, to: 70, t: 0.35, v: 0.3 }, { w: 'triangle', f: 90, to: 35, t: 0.3, v: 0.32 }],
    roar: [{ w: 'sawtooth', f: 110, to: 55, t: 0.7, v: 0.16 }, { w: 'noise', f: 300, to: 100, t: 0.6, v: 0.16 }],
    boss_wake: [{ w: 'sawtooth', f: 73, to: 49, t: 1.3, v: 0.22 }, { w: 'noise', f: 240, to: 80, t: 1.2, v: 0.24 }],
    boss_act: [{ w: 'sawtooth', f: 130, to: 80, t: 0.25, v: 0.09 }],
    shield_up: [{ w: 'triangle', f: 130, to: 520, t: 0.6, v: 0.2 }, { w: 'sawtooth', f: 65, to: 98, t: 0.8, v: 0.14 }],
    stun: [{ w: 'noise', f: 1400, to: 80, t: 0.5, v: 0.34 }, ...[12, 7, 12, 19].map((n, i) => ({ w: 'square' as const, f: 392 * 2 ** (n / 12), t: 0.16, v: 0.06, at: 0.2 + i * 0.09 }))],
    pillar: [{ w: 'noise', f: 2200, to: 160, t: 0.4, v: 0.3 }, { w: 'triangle', f: 1200, to: 300, t: 0.3, v: 0.14 }],
    hold: [{ w: 'sawtooth', f: 180, to: 70, t: 0.5, v: 0.17 }, { w: 'square', f: 880, t: 0.08, v: 0.07, at: 0.1 }, { w: 'square', f: 880, t: 0.08, v: 0.07, at: 0.25 }],
    freed: [{ w: 'square', f: 523, t: 0.09, v: 0.06 }, { w: 'square', f: 784, t: 0.2, v: 0.06, at: 0.09 }],
    combo: [{ w: 'noise', f: 4200, to: 300, t: 0.3, v: 0.3 }, { w: 'square', f: 659, t: 0.08, v: 0.07 }, { w: 'square', f: 988, t: 0.22, v: 0.07, at: 0.08 }],
    gloom: [0, 7, 14].map((n, i) => ({ w: 'sine' as const, f: 880 * 2 ** (n / 12), t: 0.35, v: 0.1, at: i * 0.08 })),
    fade: [{ w: 'sine', f: 700, to: 350, t: 0.3, v: 0.06 }],
    boss_down: [0, 5, 9, 12, 17, 21, 24].map((n, i) => ({ w: 'square' as const, f: 349 * 2 ** (n / 12), t: 0.34, v: 0.06, at: i * 0.11 })),
    clear: [0, 4, 7, 12].map((n, i) => ({ w: 'triangle' as const, f: 392 * 2 ** (n / 12), t: 0.5, v: 0.13, at: i * 0.12 })),
    pick: [{ w: 'noise', f: 2400, to: 900, t: 0.07, v: 0.1 }, { w: 'triangle', f: 587, to: 880, t: 0.12, v: 0.12, at: 0.03 }],
    smash: [{ w: 'noise', f: 2600, to: 500, t: 0.16, v: 0.2 }, { w: 'triangle', f: 300, to: 140, t: 0.1, v: 0.14 }, { w: 'noise', f: 3200, to: 1400, t: 0.07, v: 0.08, at: 0.1 }],
    rummage: [0, 0.09, 0.2].map((at, i) => ({ w: 'noise' as const, f: 1300 + i * 400, to: 500, t: 0.09, v: 0.12, at })),
    unlock: [{ w: 'noise', f: 3000, to: 1500, t: 0.04, v: 0.16 }, { w: 'triangle', f: 150, to: 90, t: 0.25, v: 0.24, at: 0.08 }, ...[0, 7, 12, 16].map((n, i) => ({ w: 'triangle' as const, f: 523 * 2 ** (n / 12), t: 0.28, v: 0.1, at: 0.25 + i * 0.08 }))],
    crank: [{ w: 'noise', f: 1800, to: 900, t: 0.05, v: 0.16 }, { w: 'triangle', f: 210, to: 170, t: 0.07, v: 0.16 }, { w: 'noise', f: 1500, to: 800, t: 0.05, v: 0.13, at: 0.12 }],
    ambush: [{ w: 'noise', f: 500, to: 2400, t: 0.16, v: 0.2 }, { w: 'sawtooth', f: 180, to: 420, t: 0.18, v: 0.09 }],
    dud: [{ w: 'triangle', f: 294, to: 277, t: 0.14, v: 0.13 }, { w: 'triangle', f: 220, to: 165, t: 0.3, v: 0.13, at: 0.15 }],
    charred: [{ w: 'noise', f: 1600, to: 200, t: 0.35, v: 0.16 }, { w: 'triangle', f: 196, to: 98, t: 0.3, v: 0.12 }],
    lucky: [0, 4, 9, 12].map((n, i) => ({ w: 'triangle' as const, f: 587 * 2 ** (n / 12), t: 0.24, v: 0.13, at: i * 0.07 })),
    cursed: [0, -1, -6].map((n, i) => ({ w: 'triangle' as const, f: 247 * 2 ** (n / 12), t: 0.28, v: 0.17, at: i * 0.11 })),
    spike: [{ w: 'noise', f: 4200, to: 1400, t: 0.08, v: 0.18 }, { w: 'triangle', f: 900, to: 420, t: 0.1, v: 0.12 }],
    snare: [{ w: 'noise', f: 2400, to: 300, t: 0.12, v: 0.26 }, { w: 'triangle', f: 160, to: 80, t: 0.25, v: 0.24 }, { w: 'triangle', f: 660, to: 620, t: 0.1, v: 0.12, at: 0.18 }, { w: 'triangle', f: 660, to: 620, t: 0.1, v: 0.12, at: 0.34 }],
    vault: [{ w: 'noise', f: 300, to: 90, t: 0.9, v: 0.26 }, { w: 'triangle', f: 70, to: 52, t: 0.8, v: 0.26 }, ...[0, 7, 12, 19].map((n, i) => ({ w: 'triangle' as const, f: 392 * 2 ** (n / 12), t: 0.5, v: 0.11, at: 0.5 + i * 0.11 }))],
    rumble: [{ w: 'noise', f: 160, to: 50, t: 1.1, v: 0.34 }, { w: 'triangle', f: 52, to: 34, t: 1, v: 0.3 }],
    unique: [...[0, 7, 12, 16, 19, 24, 28].map((n, i) => ({ w: 'triangle' as const, f: 392 * 2 ** (n / 12), t: 0.9, v: 0.12, at: i * 0.09 })), { w: 'noise', f: 3000, to: 7000, t: 1, v: 0.05 }],
    claim: [0, 4, 7, 12, 19].map((n, i) => ({ w: 'square' as const, f: 523 * 2 ** (n / 12), t: 0.3, v: 0.06, at: i * 0.06 })),
    power: [{ w: 'noise', f: 300, to: 5000, t: 0.35, v: 0.2 }, { w: 'triangle', f: 196, to: 784, t: 0.4, v: 0.2 }, { w: 'triangle', f: 988, t: 0.5, v: 0.1, at: 0.3 }],
    duo: [...[0, 4, 7, 11, 14].map((n, i) => ({ w: 'triangle' as const, f: 523 * 2 ** (n / 12), t: 0.8, v: 0.12, at: 0.1 + i * 0.05 })), { w: 'noise', f: 700, to: 60, t: 0.8, v: 0.3 }],
    star: [{ w: 'triangle', f: 1800, to: 500, t: 0.25, v: 0.12 }, { w: 'noise', f: 2400, to: 200, t: 0.2, v: 0.16, at: 0.15 }],
    fall: [{ w: 'triangle', f: 700, to: 90, t: 0.7, v: 0.18 }, { w: 'noise', f: 600, to: 70, t: 0.4, v: 0.34, at: 0.6 }],
    phase: [{ w: 'sawtooth', f: 60, to: 180, t: 1.1, v: 0.2 }, { w: 'noise', f: 200, to: 2600, t: 1, v: 0.22 }, { w: 'triangle', f: 90, to: 40, t: 0.6, v: 0.34, at: 1 }],
    nightfall: [{ w: 'noise', f: 1000, to: 40, t: 1, v: 0.36 }, { w: 'triangle', f: 80, to: 28, t: 1, v: 0.36 }],
    w_wand: [{ w: 'triangle', f: 1320, to: 1980, t: 0.12, v: 0.08 }], w_disc: [{ w: 'noise', f: 2200, to: 4200, t: 0.12, v: 0.1 }, { w: 'triangle', f: 880, to: 1100, t: 0.1, v: 0.05 }], w_lance: [{ w: 'noise', f: 1200, to: 300, t: 0.18, v: 0.18 }, { w: 'triangle', f: 160, to: 80, t: 0.12, v: 0.14 }],
    floor: [{ w: 'triangle', f: 196, to: 98, t: 0.6, v: 0.18 }, { w: 'noise', f: 600, to: 120, t: 0.5, v: 0.1 }],
};

let hiss: AudioBuffer | null = null;
function noise(ctx: AudioContext) {
    if (hiss) return hiss;
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return hiss;
}
function voice(ctx: AudioContext, b: beep, start: number, out: AudioNode, bend: number) {
    const vol = ctx.createGain(), end = start + b.t;
    vol.gain.setValueAtTime(b.v, start); vol.gain.exponentialRampToValueAtTime(0.0001, end);
    vol.connect(out);
    if (b.w === 'noise') {
        const src = ctx.createBufferSource(), band = ctx.createBiquadFilter();
        src.buffer = noise(ctx); src.loop = true; band.type = 'lowpass';
        band.frequency.setValueAtTime(b.f * bend, start); if (b.to) band.frequency.exponentialRampToValueAtTime(b.to * bend, end);
        src.connect(band).connect(vol); src.start(start); src.stop(end);
    } else {
        const osc = ctx.createOscillator();
        osc.type = b.w; osc.frequency.setValueAtTime(b.f * bend, start); if (b.to) osc.frequency.exponentialRampToValueAtTime(b.to * bend, end);
        osc.connect(vol); osc.start(start); osc.stop(end);
    }
}
const last = new Map<string, number>();
/** 자주 나는 소리는 높이를 조금씩 흔든다. 똑같은 소리가 이어지면 기계음처럼 들린다 */
const LOOSE = ['hit', 'weak', 'dig', 'break', 'kill', 'hurt', 'gem', 'smash', 'thud', 'build'];
/** 같은 소리가 겹치면 찢어지게 들려서 아주 짧은 사이에는 한 번만 낸다 */
export function sfx(name: string, loud = 1) {
    const ctx = sound_out();
    if (!ctx || !SFX[name] || ctx.currentTime - (last.get(name) ?? -1) < 0.045) return;
    last.set(name, ctx.currentTime);
    const out = ctx.createGain(); out.gain.value = loud; out.connect(ctx.destination);
    const bend = LOOSE.includes(name) ? 0.88 + Math.random() * 0.24 : 1;
    for (const b of SFX[name]) voice(ctx, b, ctx.currentTime + (b.at ?? 0), out, bend);
    setTimeout(() => out.disconnect(), 2500);
}

// ---- 배경음악 ----

export const music_setting = { on: read_setting('hanpan_music', true) };
export const toggle_music = () => { music_setting.on = !music_setting.on; write_setting('hanpan_music', music_setting.on); };

/** 악단은 소리 장치가 있어야 만들 수 있는데, 소리 장치는 사용자가 화면을 눌러야 생긴다. 그래서 틀 곡만 적어 두고 준비되면 튼다 */
export class jukebox {
    want = ''; now = ''; heat = 0; calm_at = 0; stage: 1 | 2 | 3 = 1; weak = false; band: ReturnType<typeof make_band> | null = null;
    timer = setInterval(() => this.turn(), TURN_MS);
    /** 단계는 그 곡의 것이라 곡이 바뀌면 처음으로 돌린다. 그래서 phase 는 play 다음에 불러야 한다 */
    play(name: string) { if (name !== this.want) this.stage = 1; this.want = name; this.turn(); }
    phase(n: 1 | 2 | 3) { this.stage = n; }
    peril(on: boolean) { this.weak = on; }
    /** 몬스터가 잠깐 멀어질 때마다 북이 끊기면 어수선하다. 싸움이 끝나고도 조금 더 이어 간다 */
    fight(on: boolean) { if (on) this.calm_at = performance.now() + CALM_MS; }
    close() { clearInterval(this.timer); this.band?.close(); }
    turn() {
        const ctx = sound_out(), name = ctx && music_setting.on ? this.want : '';
        if (ctx) this.band ??= make_band(ctx, ctx.destination);
        if (!this.band) return;
        this.band.set_heat(performance.now() < this.calm_at ? 1 : 0);
        this.band.set_peril(this.weak ? 1 : 0);
        if (name === this.now) { this.band.set_phase(this.stage); return; }
        this.now = name;
        // 싸움 도중에 들어오거나 음악을 껐다 켜도 지금 단계의 빠르기로 바로 시작하게 한다
        if (name) this.band.play(name, undefined, 0, this.stage); else this.band.stop();
    }
}
