import type { grade, relic_item } from '../shared/types.ts';
import { GRADE_ORDER } from '../shared/relics.ts';

const read = <T>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? '') ?? fallback; } catch { return fallback; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 시크릿 창에서는 저장이 막힐 수 있다 */ } };

/** 한 브라우저에서 여러 명인 척 시험할 때 주소에 ?p=2 를 붙인다 */
const slot = new URLSearchParams(location.search).get('p') ?? '';
let token = read<string>(`hanpan_token${slot}`, '');
if (!token) { token = crypto.randomUUID(); write(`hanpan_token${slot}`, token); }
export const my_token = token;
export const get_name = () => read<string>(`hanpan_name${slot}`, '');
export const set_name = (v: string) => write(`hanpan_name${slot}`, v);

export type dex = Record<string, { count: number; best: grade }>;
export const get_dex = () => read<dex>('hanpan_dex', {});
export function add_to_dex(key: string, items: relic_item[]) {
    const seen = read<string[]>('hanpan_seen', []);
    if (seen.includes(key)) return;
    write('hanpan_seen', [...seen, key].slice(-50));
    const d = get_dex();
    for (const it of items) {
        const old = d[it.relic];
        const better = !old || GRADE_ORDER.indexOf(it.grade) > GRADE_ORDER.indexOf(old.best);
        d[it.relic] = { count: (old?.count ?? 0) + 1, best: better ? it.grade : old.best };
    }
    write('hanpan_dex', d);
}

export { read as read_setting, write as write_setting };
export const sound = { on: read<boolean>('hanpan_sound', true) };
export const toggle_sound = () => { sound.on = !sound.on; write('hanpan_sound', sound.on); };
let audio: AudioContext | null = null;
/** 누르기 전에 만들어진 소리 장치는 막힌 채로 남고, 사파리는 저절로 풀어 주지 않는다. 누를 때마다 깨어 있는지 본다 */
function unlock() {
    if (!sound.on) return;
    try { audio ??= new AudioContext(); if (audio.state !== 'running') audio.resume().catch(() => {}); } catch { /* 소리를 못 쓰는 브라우저도 게임은 된다 */ }
}
/** 지금 소리를 내도 되면 소리 장치를, 아니면 null 을 준다 */
export const sound_out = () => (sound.on && audio?.state === 'running' ? audio : null);
for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { capture: true });
/** 효과음 파일 없이 오실레이터로 낸다. [주파수, 시작(초), 길이(초)] */
const TUNES: Record<string, [number, number, number][]> = {
    tap: [[520, 0, 0.05]], good: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.16]], great: [[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08], [1047, 0.24, 0.3]],
    bad: [[220, 0, 0.14], [165, 0.14, 0.24]], turn: [[392, 0, 0.07], [523, 0.07, 0.1]], tick: [[880, 0, 0.03]],
};
export function play(name: string) {
    if (!sound.on) return;
    try {
        audio ??= new AudioContext();
        for (const [freq, at, len] of TUNES[name]) {
            const osc = audio.createOscillator(), vol = audio.createGain(), t = audio.currentTime + at;
            osc.type = 'square'; osc.frequency.value = freq;
            vol.gain.setValueAtTime(0.05, t); vol.gain.exponentialRampToValueAtTime(0.0001, t + len);
            osc.connect(vol).connect(audio.destination); osc.start(t); osc.stop(t + len);
        }
    } catch { /* 사용자가 화면을 누르기 전에는 소리가 막힌다 */ }
}
