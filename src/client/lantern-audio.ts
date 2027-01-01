import music from './lantern-music.json';
import { read_setting, sound, sound_out, write_setting } from './local.ts';

/** 파일 없이 그 자리에서 소리를 만든다. w 파형, f 시작 음높이, to 끝 음높이, t 길이(초), v 크기, at 늦게 시작(초) */
interface beep { w: OscillatorType | 'noise'; f: number; to?: number; t: number; v: number; at?: number }
const SFX: Record<string, beep[]> = {
    dig: [{ w: 'noise', f: 1400, to: 500, t: 0.06, v: 0.14 }, { w: 'square', f: 190, to: 120, t: 0.05, v: 0.05 }],
    break: [{ w: 'noise', f: 900, to: 180, t: 0.2, v: 0.24 }, { w: 'triangle', f: 130, to: 60, t: 0.14, v: 0.16 }],
    hit: [{ w: 'noise', f: 2600, to: 900, t: 0.07, v: 0.15 }, { w: 'square', f: 420, to: 200, t: 0.07, v: 0.06 }],
    weak: [{ w: 'square', f: 700, to: 1100, t: 0.09, v: 0.07 }, { w: 'noise', f: 3000, to: 1200, t: 0.08, v: 0.14 }],
    kill: [{ w: 'square', f: 360, to: 90, t: 0.18, v: 0.07 }, { w: 'noise', f: 1200, to: 200, t: 0.16, v: 0.12 }],
    hurt: [{ w: 'sawtooth', f: 320, to: 110, t: 0.2, v: 0.15 }, { w: 'noise', f: 800, to: 250, t: 0.14, v: 0.22 }],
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
function voice(ctx: AudioContext, b: beep, start: number, out: AudioNode) {
    const vol = ctx.createGain(), end = start + b.t;
    vol.gain.setValueAtTime(b.v, start); vol.gain.exponentialRampToValueAtTime(0.0001, end);
    vol.connect(out);
    if (b.w === 'noise') {
        const src = ctx.createBufferSource(), band = ctx.createBiquadFilter();
        src.buffer = noise(ctx); src.loop = true; band.type = 'lowpass';
        band.frequency.setValueAtTime(b.f, start); if (b.to) band.frequency.exponentialRampToValueAtTime(b.to, end);
        src.connect(band).connect(vol); src.start(start); src.stop(end);
    } else {
        const osc = ctx.createOscillator();
        osc.type = b.w; osc.frequency.setValueAtTime(b.f, start); if (b.to) osc.frequency.exponentialRampToValueAtTime(b.to, end);
        osc.connect(vol); osc.start(start); osc.stop(end);
    }
}
const last = new Map<string, number>();
/** 같은 소리가 겹치면 찢어지게 들려서 아주 짧은 사이에는 한 번만 낸다 */
export function sfx(name: string, loud = 1) {
    const ctx = sound_out();
    if (!ctx || !SFX[name] || ctx.currentTime - (last.get(name) ?? -1) < 0.045) return;
    last.set(name, ctx.currentTime);
    const out = ctx.createGain(); out.gain.value = loud; out.connect(ctx.destination);
    for (const b of SFX[name]) voice(ctx, b, ctx.currentTime + (b.at ?? 0), out);
    setTimeout(() => out.disconnect(), 2500);
}

// ---- 배경음악 ----

type note = [number, number, number];
interface song { bpm: number; steps: number; lead: note[]; pad: note[]; bass: note[]; kick: number[]; snare: number[]; hat: number[] }
const SONGS = music as unknown as Record<string, song>;
const MUSIC_VOLUME = 0.5;
const AHEAD_S = 0.25;
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const music_setting = { on: read_setting('hanpan_music', true) };
export const toggle_music = () => { music_setting.on = !music_setting.on; write_setting('hanpan_music', music_setting.on); };

/** 타이머는 자주 늦는다. 그래서 타이머로는 조금 앞의 음표를 예약만 하고, 박자는 소리 장치의 시계에 맡긴다 */
export class jukebox {
    want = ''; now = ''; step = 0; at = 0; bus: GainNode | null = null;
    timer = setInterval(() => this.pump(), 60);
    play(name: string) { this.want = name; }
    close() { clearInterval(this.timer); this.hush(0.3); }
    hush(t: number) {
        const ctx = this.bus?.context, old = this.bus;
        if (!ctx || !old) return;
        old.gain.cancelScheduledValues(ctx.currentTime); old.gain.setTargetAtTime(0, ctx.currentTime, t);
        setTimeout(() => old.disconnect(), 3000);
        this.bus = null; this.now = '';
    }
    pump() {
        const ctx = sound_out(), name = sound.on && music_setting.on ? this.want : '';
        if (name !== this.now) this.hush(0.4);
        const song = SONGS[name];
        if (!ctx || !song) return;
        if (!this.bus) {
            this.bus = ctx.createGain(); this.bus.gain.setValueAtTime(0.0001, ctx.currentTime); this.bus.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 1.5);
            this.bus.connect(ctx.destination);
            this.now = name; this.step = 0; this.at = ctx.currentTime + 0.1;
        }
        const beat = 60 / song.bpm / 4;
        // 탭을 숨겨 두면 타이머가 거의 멈춘다. 밀린 음표를 한꺼번에 쏟지 않고 지금부터 이어 간다
        if (this.at < ctx.currentTime - 0.2) this.at = ctx.currentTime + 0.05;
        while (this.at < ctx.currentTime + AHEAD_S) {
            for (const [s, m, l] of song.lead) if (s === this.step) this.tone(ctx, 'square', m, l * beat, 0.05, 2200);
            for (const [s, m, l] of song.pad) if (s === this.step) this.tone(ctx, 'triangle', m, l * beat, 0.055, 1400);
            for (const [s, m, l] of song.bass) if (s === this.step) this.tone(ctx, 'triangle', m, l * beat, 0.2, 900);
            if (song.kick.includes(this.step)) voice(ctx, { w: 'sine', f: 130, to: 42, t: 0.16, v: 0.4 }, this.at, this.bus);
            if (song.snare.includes(this.step)) voice(ctx, { w: 'noise', f: 2400, to: 900, t: 0.13, v: 0.14 }, this.at, this.bus);
            if (song.hat.includes(this.step)) voice(ctx, { w: 'noise', f: 9000, t: 0.035, v: 0.045 }, this.at, this.bus);
            this.step = (this.step + 1) % song.steps; this.at += beat;
        }
    }
    tone(ctx: AudioContext, w: OscillatorType, midi: number, len: number, v: number, cut: number) {
        const osc = ctx.createOscillator(), vol = ctx.createGain(), low = ctx.createBiquadFilter(), t = this.at;
        osc.type = w; osc.frequency.value = pitch(midi); low.type = 'lowpass'; low.frequency.value = cut;
        vol.gain.setValueAtTime(0.0001, t); vol.gain.linearRampToValueAtTime(v, t + 0.015); vol.gain.setValueAtTime(v, t + Math.max(0.02, len * 0.6)); vol.gain.linearRampToValueAtTime(0.0001, t + len);
        osc.connect(low).connect(vol).connect(this.bus!); osc.start(t); osc.stop(t + len + 0.02);
    }
}
