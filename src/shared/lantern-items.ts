import data from './lantern-items.json' with { type: 'json' };
import type { rng } from './types.ts';

export type stat = 'attack' | 'dig' | 'swing' | 'hp' | 'speed' | 'light' | 'armor' | 'cool' | 'fire' | 'ice' | 'poison' | 'luck' | 'mana' | 'stamina';
export type element = 'none' | 'fire' | 'ice' | 'poison';
export type slot = 'weapon' | 'tool' | 'relic' | 'hat' | 'suit' | 'shoes';
export type skill_kind = 'nova' | 'dash' | 'bolt' | 'frost' | 'bomb' | 'drill' | 'flare' | 'turret' | 'heal' | 'shield' | 'reveal' | 'seek' | 'burst' | 'bore';
export type stats = Record<stat, number>;
export interface item_def {
    id: string; name: string; line: string; slot: slot; element: element;
    stats: Partial<stats>; memory: { stat: stat; value: number };
    skill?: { kind: skill_kind; name: string; text: string; cooldown: number; power: number };
    /** 능력치로 적을 수 없는 그 장비만의 버릇. 실제로 하는 일은 lantern.ts 에 있다 */
    quirk?: string;
    /** F 로 쓰는 유니크의 힘. 시간이 아니라 charge 를 need 만큼 해야 다시 찬다 */
    /** 이 층부터 나온다 */
    from?: number;
    unique?: { name: string; text: string; charge: charge; need: number };
}
export type charge = 'kill' | 'treasure' | 'dig' | 'floor';
export const CHARGE_TEXT: Record<charge, string> = { kill: '몬스터 처치', treasure: '상자나 금고 열기', dig: '벽 캐기', floor: '새로운 층 밟기' };
/** deep 은 나온 층. 깊은 곳에서 나온 것일수록 세다 */
export interface gear { uid: string; id: string; rarity: number; level: number; deep: number }
/** 세트는 uid 만 적는다. 같은 장비를 여러 세트에 넣을 수 있다 */
export type gear_set = Partial<Record<slot, string>>;

export const SLOTS: slot[] = ['weapon', 'tool', 'relic', 'hat', 'suit', 'shoes'];
export const SLOT_NAMES: Record<slot, string> = { weapon: '무기', tool: '도구', relic: '유물', hat: '모자', suit: '옷', shoes: '신발' };
export const STAT_NAMES: Record<stat, string> = { attack: '공격력', dig: '채굴 속도', swing: '공격 속도', hp: '최대 HP', speed: '이동 속도', light: '불빛', armor: '피해 감소', cool: '쿨타임 감소', fire: '불 저항', ice: '얼음 저항', poison: '독 저항', luck: '행운', mana: '최대 마력', stamina: '최대 기력' };
export const RARITY = [{ name: '일반', power: 1 }, { name: '희귀', power: 1.25 }, { name: '영웅', power: 1.5 }, { name: '전설', power: 2 }];
/** 스킬 키 1, 2, 3 에 대응하는 칸 */
export const SKILL_SLOTS: slot[] = ['weapon', 'tool', 'relic'];
/** 퍼센트 능력치는 이 단계까지만 자란다. 그 뒤로는 위력만 올라 깊은 층을 따라간다 */
const LEVEL_MAX = 5;
const LEVEL_POWER = 0.12;
/** 강화 한 번이 몇 층 깊이 내려간 것과 맞먹는가 */
const LEVEL_DEEP = 2;
/** 위력은 가 본 가장 깊은 층보다 이만큼까지만 앞설 수 있다. 얕은 곳에서 끝없이 강해지면 내려갈 이유가 없다 */
export const POWER_LEAD = 6;
export const power_of = (g: { deep: number; level: number }) => g.deep + g.level * LEVEL_DEEP;
export const can_upgrade = (g: gear, deepest: number) => power_of(g) + LEVEL_DEEP <= deepest + POWER_LEAD;
/** 주는 피해는 무기가, 받는 피해는 모자·옷·신발의 평균이 정한다 */
export const might_of = (worn: gear[]) => { const g = worn.find((x) => x.id[0] === 'w'); return g ? power_of(g) : 0; };
export const guard_of = (worn: gear[]) => Math.round(worn.filter((x) => 'hsb'.includes(x.id[0])).reduce((n, g) => n + power_of(g), 0) / 3);
const CAPS: Partial<stats> = { armor: 60, cool: 50, fire: 90, ice: 90, poison: 90 };

const SKILLS: Record<string, skill_kind> = {
    w_pick: 'nova', w_sword: 'dash', w_hammer: 'nova', w_ember: 'bolt', w_frost: 'frost', w_bow: 'bolt',
    t_bomb: 'bomb', t_drill: 'drill', t_flare: 'flare', t_turret: 'turret', t_hook: 'dash',
    r_firefly: 'heal', r_heart: 'nova', r_horn: 'shield', r_moon: 'frost', r_compass: 'reveal',
    w_wand: 'bolt', w_disc: 'nova', w_lance: 'bolt', w_spear: 'bolt', w_axe: 'nova', t_lens: 'reveal', t_bell: 'frost', r_owl: 'flare', r_leech: 'heal', w_mole: 'nova', w_star: 'bolt', r_hour: 'frost', r_phoenix: 'heal',
    w_wide: 'nova', w_cross: 'nova', t_burst: 'burst', t_bore: 'bore', t_seek: 'seek',
};
const SLOT_OF: Record<string, slot> = { w: 'weapon', t: 'tool', r: 'relic', h: 'hat', s: 'suit', b: 'shoes' };
export const ITEMS: item_def[] = (data.items as any[]).map((d) => ({ ...d, slot: SLOT_OF[d.id[0]], skill: d.skill && { ...d.skill, kind: SKILLS[d.id] } }));
const BY_ID = new Map(ITEMS.map((d) => [d.id, d]));
export const def_of = (id: string) => BY_ID.get(id)!;

/** 걷다가 벽에 닿으면 누구나 저절로 캔다. 드릴은 그 속도가 빠르다 */
export const AUTO_DIG: Record<string, number> = { t_drill: 1.4 };
/** 들고만 있으면 저절로 공격하는 것 */
export const AUTO_ATTACK: Record<string, { every: number; range: number; power: number }> = { r_firefly: { every: 1.1, range: 4.5, power: 0.6 } };
export const RANGED: Record<string, number> = { w_bow: 6.5, w_spear: 2.8, w_wand: 6.5, w_disc: 5.5, w_lance: 4.5 };
export const HEAVY = ['w_hammer'];
/** 보스만 떨어뜨린다 */
const BOSS_ONLY = ['h_crown'];
const STARTER = ['w_pick'];
export const UNIQUES = ITEMS.filter((d) => d.unique).map((d) => d.id);

/** 시작할 때 고르는 꾸러미. 직업이 아니라 첫 장비일 뿐이라 내려가며 얼마든지 바꿔 입는다. 혼자면 맨 앞의 것을 받으므로 가장 안전한 수호를 앞에 둔다 */
export const KITS: { name: string; text: string; gear: string[] }[] = [
    { name: '수호', text: '나와 동료에게 보호막을 준다', gear: ['t_bomb', 'r_horn'] },
    { name: '서리', text: '적을 얼린다. 폭탄이나 불로 이으면 크게 터진다', gear: ['t_bomb', 'r_moon'] },
    { name: '돌격', text: '돌진한 뒤 용암을 터뜨리면 크게 들어간다', gear: ['t_hook', 'r_heart'] },
    { name: '치유', text: '나와 동료를 회복하고 반딧불이 저절로 싸운다', gear: ['t_bomb', 'r_firefly'] },
];

const grow = (v: number, g: gear) => (v > 0 ? v * RARITY[g.rarity].power * (1 + Math.min(LEVEL_MAX, g.level) * LEVEL_POWER) : v);
export const gear_stats = (g: gear) => Object.entries(def_of(g.id).stats).map(([k, v]) => [k as stat, Math.round(grow(v, g))] as [stat, number]);
export const skill_power = (g: gear) => { const s = def_of(g.id).skill; return s ? s.power * (1 + g.rarity * 0.1 + Math.min(LEVEL_MAX, g.level) * 0.06) : 0; };

/** 도감에 새긴 장비의 영구 보너스를 모두 더한다 */
export function memory_stats(found: string[]): Partial<stats> {
    const sum: Partial<stats> = {};
    for (const id of found) { const m = BY_ID.get(id)?.memory; if (m) sum[m.stat] = (sum[m.stat] ?? 0) + m.value; }
    return sum;
}
/** 스킬은 쿨타임과 마력을 함께 쓴다. 쿨타임이 긴 것일수록 마력도 많이 든다 */
const SKILL_PACE = 0.75;
export const skill_wait = (g: gear, cool: number) => def_of(g.id).skill!.cooldown * SKILL_PACE * (1 - cool / 100);
export const skill_mana = (id: string) => Math.round(6 + def_of(id).skill!.cooldown * 0.9);

export function total_stats(worn: gear[], found: string[]): stats {
    const sum = Object.fromEntries(Object.keys(STAT_NAMES).map((k) => [k, 0])) as stats;
    for (const g of worn) for (const [k, v] of gear_stats(g)) sum[k] += v;
    for (const [k, v] of Object.entries(memory_stats(found))) sum[k as stat] += v;
    for (const [k, cap] of Object.entries(CAPS)) sum[k as stat] = Math.min(cap, sum[k as stat]);
    return sum;
}

export function roll_rarity(rng: rng, floor: number, luck: number, least = 0) {
    const r = rng() / (1 + luck / 100), deep = Math.min(1, floor / 60);
    const rarity = r < 0.01 + deep * 0.07 ? 3 : r < 0.06 + deep * 0.2 ? 2 : r < 0.3 + deep * 0.35 ? 1 : 0;
    return Math.max(least, rarity);
}
export function roll_item(rng: rng, floor: number, luck: number, o: { slot?: slot; least?: number; boss?: boolean } = {}): Omit<gear, 'uid'> {
    const pool = ITEMS.filter((d) => !STARTER.includes(d.id) && !d.unique && (d.from ?? 1) <= floor && (o.boss || !BOSS_ONLY.includes(d.id)) && (!o.slot || d.slot === o.slot));
    return { id: pool[Math.floor(rng() * pool.length)].id, rarity: roll_rarity(rng, floor, luck, o.least), level: 0, deep: floor };
}

export const upgrade_cost = (g: gear) => ({ ore: 14 * (g.level + 1) * (1 + g.rarity * 0.5), crystal: g.level >= 3 ? 1 + Math.floor((g.level - 3) / 4) : 0 });
export const salvage_value = (g: gear) => 5 + g.rarity * 6 + g.level * 6 + Math.floor(g.deep / 2);
export const CRAFT_COST = { ore: 30, crystal: 1 };
export const TORCH_WOOD = 2;
export const POTION_GEL = 3;
/** 횃불의 등급. T 로 고르고 Q 로 놓는다. 윗등급도 보통 횃불 하나에 재료를 더해 그 자리에서 만든다 */
export const TORCHES: { id: string; name: string; text: string; light: number; gel: number; crystal: number }[] = [
    { id: 'torch', name: '횃불', text: '안전한 불빛', light: 7.5, gel: 0, crystal: 0 },
    { id: 'torch_oil', name: '기름 횃불', text: '더 넓고 물에 젖지 않는다', light: 10, gel: 2, crystal: 0 },
    { id: 'torch_crystal', name: '수정 횃불', text: '아주 넓고, 빨리 회복되고, 적이 느려진다', light: 13, gel: 0, crystal: 1 },
];
