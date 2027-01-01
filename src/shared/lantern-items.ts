import data from './lantern-items.json' with { type: 'json' };
import type { rng } from './types.ts';

export type stat = 'attack' | 'dig' | 'swing' | 'hp' | 'speed' | 'light' | 'armor' | 'cool' | 'fire' | 'ice' | 'poison' | 'luck';
export type element = 'none' | 'fire' | 'ice' | 'poison';
export type slot = 'weapon' | 'tool' | 'relic' | 'hat' | 'suit' | 'shoes';
export type skill_kind = 'nova' | 'dash' | 'bolt' | 'frost' | 'bomb' | 'drill' | 'flare' | 'turret' | 'heal' | 'shield' | 'reveal';
export type stats = Record<stat, number>;
export interface item_def {
    id: string; name: string; line: string; slot: slot; element: element;
    stats: Partial<stats>; memory: { stat: stat; value: number };
    skill?: { kind: skill_kind; name: string; text: string; cooldown: number; power: number };
}
export interface gear { uid: string; id: string; rarity: number; level: number }
/** 세트는 uid 만 적는다. 같은 장비를 여러 세트에 넣을 수 있다 */
export type gear_set = Partial<Record<slot, string>>;

export const SLOTS: slot[] = ['weapon', 'tool', 'relic', 'hat', 'suit', 'shoes'];
export const SLOT_NAMES: Record<slot, string> = { weapon: '무기', tool: '도구', relic: '유물', hat: '모자', suit: '옷', shoes: '신발' };
export const STAT_NAMES: Record<stat, string> = { attack: '공격력', dig: '채굴 속도', swing: '공격 속도', hp: '최대 HP', speed: '이동 속도', light: '불빛', armor: '피해 감소', cool: '쿨타임 감소', fire: '불 저항', ice: '얼음 저항', poison: '독 저항', luck: '행운' };
export const RARITY = [{ name: '일반', power: 1 }, { name: '희귀', power: 1.25 }, { name: '영웅', power: 1.5 }, { name: '전설', power: 2 }];
/** 스킬 키 1, 2, 3 에 대응하는 칸 */
export const SKILL_SLOTS: slot[] = ['weapon', 'tool', 'relic'];
export const LEVEL_MAX = 5;
const LEVEL_POWER = 0.12;
const CAPS: Partial<stats> = { armor: 60, cool: 50, fire: 90, ice: 90, poison: 90 };

const SKILLS: Record<string, skill_kind> = {
    w_pick: 'nova', w_sword: 'dash', w_hammer: 'nova', w_ember: 'bolt', w_frost: 'frost', w_bow: 'bolt',
    t_bomb: 'bomb', t_drill: 'drill', t_flare: 'flare', t_turret: 'turret', t_hook: 'dash',
    r_firefly: 'heal', r_heart: 'nova', r_horn: 'shield', r_moon: 'frost', r_compass: 'reveal',
};
const SLOT_OF: Record<string, slot> = { w: 'weapon', t: 'tool', r: 'relic', h: 'hat', s: 'suit', b: 'shoes' };
export const ITEMS: item_def[] = (data.items as any[]).map((d) => ({ ...d, slot: SLOT_OF[d.id[0]], skill: d.skill && { ...d.skill, kind: SKILLS[d.id] } }));
const BY_ID = new Map(ITEMS.map((d) => [d.id, d]));
export const def_of = (id: string) => BY_ID.get(id)!;

/** 들고만 있으면 저절로 되는 것. 스페이스바를 쉬게 해 주는 대신 직접 누를 때보다 약하다 */
export const AUTO_DIG: Record<string, number> = { t_drill: 0.7 };
export const AUTO_ATTACK: Record<string, { every: number; range: number; power: number }> = { r_firefly: { every: 1.1, range: 4.5, power: 0.6 } };
export const RANGED: Record<string, number> = { w_bow: 6 };
export const HEAVY = ['w_hammer'];
/** 보스만 떨어뜨린다 */
const BOSS_ONLY = ['h_crown'];
const STARTER = ['w_pick'];

/** 시작할 때 고르는 꾸러미. 직업이 아니라 첫 장비일 뿐이라 내려가며 얼마든지 바꿔 입는다. 혼자면 맨 앞의 것을 받으므로 가장 안전한 수호를 앞에 둔다 */
export const KITS: { name: string; text: string; gear: string[] }[] = [
    { name: '수호', text: '나와 동료에게 보호막을 준다', gear: ['t_bomb', 'r_horn'] },
    { name: '서리', text: '적을 얼린다. 폭탄이나 불로 이으면 크게 터진다', gear: ['t_bomb', 'r_moon'] },
    { name: '돌격', text: '돌진한 뒤 용암을 터뜨리면 크게 들어간다', gear: ['t_hook', 'r_heart'] },
    { name: '치유', text: '나와 동료를 회복하고 반딧불이 저절로 싸운다', gear: ['t_bomb', 'r_firefly'] },
];

const grow = (v: number, g: gear) => (v > 0 ? v * RARITY[g.rarity].power * (1 + g.level * LEVEL_POWER) : v);
export const gear_stats = (g: gear) => Object.entries(def_of(g.id).stats).map(([k, v]) => [k as stat, Math.round(grow(v, g))] as [stat, number]);
export const skill_power = (g: gear) => { const s = def_of(g.id).skill; return s ? s.power * (1 + g.rarity * 0.1 + g.level * 0.06) : 0; };

/** 도감에 새긴 장비의 영구 보너스를 모두 더한다 */
export function memory_stats(found: string[]): Partial<stats> {
    const sum: Partial<stats> = {};
    for (const id of found) { const m = BY_ID.get(id)?.memory; if (m) sum[m.stat] = (sum[m.stat] ?? 0) + m.value; }
    return sum;
}
export function total_stats(worn: gear[], found: string[]): stats {
    const sum = Object.fromEntries(Object.keys(STAT_NAMES).map((k) => [k, 0])) as stats;
    for (const g of worn) for (const [k, v] of gear_stats(g)) sum[k] += v;
    for (const [k, v] of Object.entries(memory_stats(found))) sum[k as stat] += v;
    for (const [k, cap] of Object.entries(CAPS)) sum[k as stat] = Math.min(cap, sum[k as stat]);
    return sum;
}

export function roll_rarity(rng: rng, floor: number, luck: number, least = 0) {
    const r = rng() / (1 + luck / 100), deep = Math.min(1, floor / 30);
    const rarity = r < 0.01 + deep * 0.07 ? 3 : r < 0.06 + deep * 0.2 ? 2 : r < 0.3 + deep * 0.35 ? 1 : 0;
    return Math.max(least, rarity);
}
export function roll_item(rng: rng, floor: number, luck: number, o: { slot?: slot; least?: number; boss?: boolean } = {}): Omit<gear, 'uid'> {
    const pool = ITEMS.filter((d) => !STARTER.includes(d.id) && (o.boss || !BOSS_ONLY.includes(d.id)) && (!o.slot || d.slot === o.slot));
    return { id: pool[Math.floor(rng() * pool.length)].id, rarity: roll_rarity(rng, floor, luck, o.least), level: 0 };
}

export const upgrade_cost = (g: gear) => ({ ore: 8 * (g.level + 1) * (1 + g.rarity * 0.5), crystal: g.level >= 3 ? 1 : 0 });
export const salvage_value = (g: gear) => 5 + g.rarity * 6 + g.level * 6;
export const CRAFT_COST = { ore: 30, crystal: 1 };
export const TORCH_WOOD = 2;
export const POTION_GEL = 3;
