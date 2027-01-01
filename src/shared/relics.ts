import data from './data.json' with { type: 'json' };
import type { grade, relic_item, rng } from './types.ts';

export interface relic { id: string; name: string; kind: string; rarity: number; base: number; line: string; look: string }
export interface floor_event { id: string; name: string; text: string; min_floor: number; safe_risk: number; deep_risk: number; loot: number; wear: number }

export const RELICS = data.relics as relic[];
export const EVENTS = data.events as floor_event[];
export const BOT_NAMES = data.bot_names as string[];
export const BOT_LINES = data.bot_lines as Record<string, string[]>;

const BY_ID = new Map(RELICS.map((r) => [r.id, r]));
export const get_relic = (id: string): relic => BY_ID.get(id)!;

export const GRADES: Record<grade, { label: string; mult: number; odds: number }> = {
    fake: { label: '짝퉁', mult: 0.2, odds: 0.27 },
    normal: { label: '보통', mult: 1, odds: 0.43 },
    real: { label: '진품', mult: 1.8, odds: 0.22 },
    master: { label: '걸작', mult: 3, odds: 0.08 },
};
export const GRADE_ORDER: grade[] = ['fake', 'normal', 'real', 'master'];
export const KINDS: Record<string, string> = { toy: '추억의 장난감', royal: '왕실 보물', cursed: '저주받은 물건', machine: '수상한 기계' };

export const item_value = (it: relic_item) => Math.round(get_relic(it.relic).base * GRADES[it.grade].mult);
export const pick = <T>(list: T[], rng: rng): T => list[Math.floor(rng() * list.length)];

export function roll_grade(rng: rng): grade {
    let left = rng();
    for (const g of GRADE_ORDER) {
        left -= GRADES[g].odds;
        if (left < 0) return g;
    }
    return 'normal';
}

export function shuffle<T>(list: T[], rng: rng): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
