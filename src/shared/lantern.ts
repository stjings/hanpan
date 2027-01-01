import type { game_ctx, player, rng } from './types.ts';
import { DIG_HITS, FLOOR, MAP_H, MAP_W, ORE, UNKNOWN, WOOD, CRYSTAL, GLOOM, around, center, clear_line, gap, make_map, roomy_line, solid, tile_at, walk, type point } from './lantern-world.ts';
import { AUTO_ATTACK, AUTO_DIG, CRAFT_COST, HEAVY, KITS, LEVEL_MAX, POTION_GEL, RANGED, SKILL_SLOTS, SLOTS, TORCH_WOOD, def_of, roll_item, salvage_value, skill_power, total_stats, upgrade_cost, type element, type gear, type gear_set, type slot, type stats } from './lantern-items.ts';
import { BLOOM_LIGHT, OPEN_S, SMASH, place_finds, type find, type find_wish } from './lantern-finds.ts';
export * from './lantern-world.ts';
export * from './lantern-finds.ts';

export const TICK_HZ = 15;
export const LANTERN_SEATS = 4;
export const PLAYER_HP = 100;
export const PLAYER_SPEED = 4.2;
export const LIGHT_TORCH = 5;
export const LIGHT_CAMP = 6;
export const LIGHT_FLARE = 6;
/** 혼자 든 등불은 앞만 비출 뿐 몸을 지켜 주지 못한다. 둘이 모여야 안전한 빛이 된다 */
export const LIGHT_ALONE = 4.2;
export const LIGHT_MERGED = 6.5;
/** 불빛 밖이라도 벽과 바닥은 이만큼 어렴풋이 보인다. 몬스터와 물건은 불빛 안에서만 보여 어둠은 여전히 무섭다 */
const DIM_SIGHT = 9;
/** 물에 잠긴 굴에서는 횃불이 젖어 좁게 비춘다 */
const WET_TORCH = 4;
export const torch_light = (t: theme) => (t === 'water' ? WET_TORCH : LIGHT_TORCH);
export const MERGE_RANGE = 3.5;
export const HEARTH_S = 4;
export const REVIVE_S = 2.5;
export const BLEED_S = 25;
export const USE_RANGE = 1.6;
export const BAG_MAX = 18;
export const SETS = 3;
export const SET_SWAP_S = 1.5;
export const POTION_HEAL = 50;
export const BOSS_EVERY = 10;

const START_TORCHES = 3;
const DARK_GRACE_S = 2;
const DARK_DRAIN = 3;
const DARK_RAMP = 1;
const DARK_MAX = 12;
const LIGHT_HEAL = 3;
const SWING_S = 0.35;
const SWING_DAMAGE = 10;
const SWING_RANGE = 1.7;
const ORE_VEIN = 4;
const GLOOM_VEIN = 14;
const GLOOM_CRYSTAL_ODDS = 0.35;
/** 어둠 속 반짝임이 보이는 거리. 등불보다 멀어야 유혹이 된다 */
const GLINT_RANGE = 10;
const SHARE_EQUAL = 0.7;
/** 붙어 싸우면 더 세다. 어둠만으로는 봇이 각자 달리는 편이 나아서 뭉칠 이유를 하나 더 준다 */
const TOGETHER_DAMAGE = 1.2;
const REVIVE_HP = 40;
const WAKE_RANGE = 5.5;
const NOISE_RANGE = 5;
const BOMB_NOISE = 11;
const HEARTH_WAKE_RANGE = 14;
const PATH_REFRESH_S = 0.4;
const ELEMENT_BONUS = 1.5;
const GOLEM_ARMOR = 0.5;
const DROP_ODDS = 0.05;
const MARK_S = 3.5;
/** 서로 다른 사람이 이어 주면 더 세다. 혼자서도 세트를 바꿔 이을 수는 있다 */
const COMBO_TEAM = 1.3;
/** 사람 수별 보스 체력 배수. 혼자면 훨씬 약하다 */
const BOSS_HP = [0.33, 0.9, 2, 2.6];
const BOSS_SOLO_DAMAGE = 0.5;
/** 혼자면 몬스터를 나눠 맡을 사람이 없다 */
const SOLO_CROWD = 0.8;
const SHIELD_AT = [0.66, 0.33];
const SHIELD_RATE = 0.1;
const SHIELD_CHASE = 1.5;
const STUN_S = 5;
const STUN_RATE = 1.5;
const HOLD_S = 9;
/** 아무도 안 오면 거의 쓰러질 만큼이어야 구하러 간다 */
const HOLD_DRAIN = 7;
export const FREE_S = 1.2;
/** 끊긴 사람이 바로 사라지면 맞기 직전에 창을 닫는 것이 가장 좋은 회피가 된다 */
const LEAVE_S = 3;
/** 이만큼 비워야 정말 나간 사람으로 보고 난이도에서 뺀다 */
const GONE_S = 60;
/** 잠깐 들렀다 나간 사람이 기록의 인원을 바꾸지 못하게 한다 */
const PLAYED_S = 20;
const VOTE_WAIT_S = 60;
/** 이 층까지는 위험 없는 길을 꼭 하나 준다. 아직 저항 장비가 없다 */
const EASY_FLOOR = 3;
const BOSS_ODDS = 0.8;
const BOSS_ODDS_ELSE = 0.03;
/** 전멸해도 다음 탐험에 가져가는 광석 비율 */
const BANK_RATE = 0.2;
const FIRE_DRAIN = 0.8;
/** 붙어 다니면 한 층이 오래 걸려서 열기를 더 오래 맞는다. 뭉친 쪽이 손해 보지 않게 깎아 준다 */
const FIRE_TOGETHER = 0.4;
const ICE_SLOW = 0.25;
const POISON_HEAL_CUT = 0.6;
const HEX_S = 4;
/** 풀이 바스락거려 더 멀리서 깬다 */
const RUSTLE = 1.35;
const RUIN_CROWD = 1.15;
const PICK_RANGE = 0.75;
const SMASH_RANGE = 1.3;
const MUSH_HEAL = 8;
const JUNK_MOB_ODDS = 0.2;
const JUNK_ITEM_ODDS = 0.08;
const SAFE_NOISE_S = 3;
const SAFE_NOISE = 9;
const SAFE_ORE = 8;

export type theme = 'cave' | 'ice' | 'fire' | 'poison' | 'moss' | 'water' | 'ruin';
export const THEMES: Record<theme, { name: string; clue: string; rule: string; advice: string }> = {
    cave: { name: '메마른 동굴', clue: '흙냄새가 난다', rule: '특별한 위험이 없다', advice: '공격이나 채굴 장비' },
    ice: { name: '얼어붙은 갱도', clue: '찬 바람이 샌다', rule: '몸과 스킬이 느려진다', advice: '얼음 저항, 불 무기' },
    fire: { name: '용암 광맥', clue: '벽이 뜨겁다', rule: 'HP가 조금씩 계속 줄어든다. 붙어 있으면 덜하다', advice: '불 저항, 얼음 무기' },
    poison: { name: '독버섯 굴', clue: '매캐한 포자가 날린다', rule: '회복이 줄고 중독된다', advice: '독 저항' },
    moss: { name: '이끼 숲', clue: '풀 냄새가 난다', rule: '버섯과 빛꽃이 많다. 풀이 바스락거려 몬스터가 잘 깬다', advice: '넓게 베는 무기' },
    water: { name: '물에 잠긴 굴', clue: '물방울 소리가 난다', rule: '떠내려온 물건이 많다. 횃불이 젖어 좁게 비춘다', advice: '빛이 넓은 장비' },
    ruin: { name: '버려진 마을', clue: '낡은 오르골 소리가 난다', rule: '금고와 항아리가 많다. 몬스터도 많이 산다', advice: '방어 장비, 폭탄' },
};
export type perk = 'rich' | 'nest' | 'vault';
export const PERKS: Record<perk, { clue: string; rule: string }> = {
    rich: { clue: '반짝임이 비친다', rule: '광맥이 많다' },
    nest: { clue: '울음소리가 들린다', rule: '몬스터와 전리품이 많다' },
    vault: { clue: '쇠사슬 소리가 난다', rule: '숨은 상자가 하나 더 있다' },
};
export interface exit { theme: theme; perk: perk }

export type mob_kind = 'slime' | 'bat' | 'frost' | 'imp' | 'shroom' | 'golem' | 'pillar' | 'boss_slime' | 'boss_furnace';
interface mob_def { name: string; hp: number; speed: number; damage: number; cooldown: number; element: element; ore: number; gel: number; shoots?: number; weak?: element; tip?: string }
export const MOBS: Record<mob_kind, mob_def> = {
    slime: { name: '슬라임', hp: 40, speed: 2.1, damage: 11, cooldown: 1, element: 'none', ore: 6, gel: 1 },
    bat: { name: '박쥐', hp: 20, speed: 3.5, damage: 7, cooldown: 0.8, element: 'none', ore: 4, gel: 0 },
    frost: { name: '서리 슬라임', hp: 45, speed: 1.9, damage: 10, cooldown: 1.1, element: 'ice', ore: 7, gel: 1 },
    imp: { name: '불꽃 도깨비', hp: 28, speed: 2.4, damage: 8, cooldown: 1.8, element: 'fire', ore: 7, gel: 0, shoots: 5.5 },
    shroom: { name: '독버섯', hp: 38, speed: 1.8, damage: 7, cooldown: 1.2, element: 'poison', ore: 6, gel: 1 },
    golem: { name: '돌 골렘', hp: 90, speed: 1.3, damage: 20, cooldown: 1.6, element: 'none', ore: 14, gel: 0 },
    pillar: { name: '수호 기둥', hp: 70, speed: 0, damage: 0, cooldown: 9, element: 'none', ore: 0, gel: 0 },
    boss_slime: { name: '슬라임 대왕', hp: 620, speed: 1.5, damage: 18, cooldown: 1.2, element: 'poison', ore: 60, gel: 6, weak: 'fire', tip: '사방으로 독을 뿌린다. 독 저항을 챙기자' },
    boss_furnace: { name: '용광로 거인', hp: 680, speed: 1.2, damage: 22, cooldown: 1.4, element: 'fire', ore: 60, gel: 2, weak: 'ice', tip: '쫓는 사람 쪽으로 불길을 길게 내뿜는다. 불 저항을 챙기자' },
};
const CROWD: Record<theme, mob_kind[]> = { cave: ['slime', 'slime', 'slime', 'bat', 'bat', 'golem'], ice: ['frost', 'frost', 'bat', 'golem'], fire: ['imp', 'imp', 'slime', 'golem'], poison: ['shroom', 'shroom', 'slime', 'bat'], moss: ['slime', 'slime', 'shroom', 'bat'], water: ['slime', 'frost', 'bat', 'bat'], ruin: ['slime', 'bat', 'imp', 'golem'] };
/** 저항 장비 없이도 갈 만한 곳 */
const MILD: theme[] = ['cave', 'moss', 'water', 'ruin'];
const FINDS: Record<theme, find_wish> = {
    cave: { mush: 5, bloom: 1, pot: 3, barrel: 3, crate: 3, junk: 3, safe: 0.5 },
    ice: { mush: 2, bloom: 2, pot: 2, barrel: 3, crate: 4, junk: 2, safe: 0.5 },
    fire: { mush: 1, bloom: 1, pot: 5, barrel: 2, crate: 2, junk: 3, safe: 0.5 },
    poison: { mush: 8, bloom: 2, pot: 3, barrel: 2, crate: 2, junk: 4, safe: 0.5 },
    moss: { mush: 11, bloom: 5, pot: 2, barrel: 2, crate: 2, junk: 2, safe: 0.4 },
    water: { mush: 3, bloom: 3, pot: 3, barrel: 7, crate: 5, junk: 6, safe: 0.5 },
    ruin: { mush: 2, bloom: 1, pot: 9, barrel: 4, crate: 5, junk: 5, safe: 1.5 },
};
const MINIONS: Partial<Record<mob_kind, mob_kind>> = { boss_slime: 'slime', boss_furnace: 'imp' };
export type boss_kind = 'boss_slime' | 'boss_furnace';
/** 약점을 찌르는 무기. 보스 바로 앞 쉼터에서 없는 사람에게 하나씩 준다 */
const WEAK_WEAPON: Partial<Record<element, string>> = { fire: 'w_ember', ice: 'w_frost' };
export type combo = 'shatter' | 'steam' | 'crush';
export const COMBOS: Record<combo, { name: string; text: string; rate: number }> = {
    shatter: { name: '깨뜨리기', text: '얼린 적을 망치나 폭탄으로 때리면 큰 피해', rate: 2.5 },
    steam: { name: '증기 폭발', text: '얼린 적을 불로 때리면 둘레까지 폭발', rate: 1.6 },
    crush: { name: '몰아치기', text: '돌진에 맞아 휘청이는 적을 내리치면 큰 피해', rate: 2 },
};
export const is_boss = (k: mob_kind) => k.startsWith('boss_');

export interface miner extends player {
    x: number; y: number; dx: number; dy: number; face_x: number; face_y: number;
    hp: number; status: 'ok' | 'down' | 'dead'; away: boolean;
    attack: boolean; use: boolean; swing: number; fly: number; dark: number; safe: boolean;
    /** 보스에게 붙잡힌 남은 시간과, 동료가 풀어 준 시간 */
    held: number; free: number;
    /** 끊긴 뒤 몸이 남아 있는 시간, 비운 시간, 실제로 함께한 시간 */
    leaving: number; away_for: number; played: number;
    bleed: number; revive: number; chill: number; venom: number; shield: number; shield_left: number;
    ore: number; wood: number; gel: number; crystal: number; torches: number; potions: number;
    bag: gear[]; sets: gear_set[]; set: number; swap: number; cooldowns: Record<string, number>;
    found: string[]; stat: stats; vote: number | null;
    /** 가방이나 재료가 바뀔 때마다 오른다. 바뀐 때만 보내려는 것이다 */
    rev: number;
    stats: { damage: number; dug: number; rescued: number; kills: number };
}
export interface mob { id: number; kind: mob_kind; x: number; y: number; hp: number; max: number; damage: number; awake: boolean; cooldown: number; frozen: number; hurt: Record<string, number>; act: number; next: number; mark: { kind: 'ice' | 'dash'; by: string; left: number } | null; stun: number; shield: number; raised: number; chase: string | null }
export interface lantern_event { e: string; x: number; y: number; n?: number; id?: string; k?: string; x2?: number; y2?: number }
interface shot { x: number; y: number; vx: number; vy: number; left: number; damage: number; element: element; owner: string | null; hit: number[] }
interface zone { x: number; y: number; r: number; left: number; total: number; damage: number; element: element; hold?: boolean }
interface prop { kind: 'bomb' | 'flare' | 'turret'; x: number; y: number; left: number; power: number; tick: number; owner: string }

export interface lantern_state {
    phase: 'play' | 'camp' | 'dead'; floor: number; theme: theme; perk: perk; time: number; total: number;
    tiles: number[]; cracks: Record<number, number>;
    /** 파티가 마지막으로 본 모습. 안 보이는 곳에서 바뀐 것은 다시 가 봐야 안다 */
    known: number[]; miners: miner[]; mobs: mob[]; torches: point[]; camp: point;
    hearth: point & { progress: number; found: boolean; woke: boolean };
    chests: (point & { open: boolean; found: boolean })[]; finds: find[]; shots: shot[]; zones: zone[]; props: prop[];
    exits: exit[]; next_boss: boolean; boss: boolean;
    /** 몇 층에 어떤 보스가 있는지. 두 층 전 쉼터부터 알려 준다 */
    omen: { kind: boss_kind; floor: number } | null; first: number;
    /** 이 층의 난이도를 정한 사람 수와, 이번 판에서 가장 많았던 수 */
    crowd: number; crowd_max: number;
    /** 쉼터에서 절반이 고른 뒤 나머지를 기다려 주는 시간 */
    wait: number;
    path: number[]; path_at: number; seq: number;
    seen: boolean[]; changed: number[]; events: lantern_event[];
    /** 새로 도감에 새긴 것. 방 서버가 꺼내서 영구 저장한다 */
    learned: { player: string; item: string }[];
}

// ---- 장비 ----

export const worn = (m: miner): gear[] => SLOTS.map((s) => m.bag.find((g) => g.uid === m.sets[m.set][s])).filter((g): g is gear => !!g);
const wears = (m: miner, id: string) => worn(m).some((g) => g.id === id);
const weapon_of = (m: miner) => worn(m).find((g) => def_of(g.id).slot === 'weapon');

/** 장비가 바뀔 때만 다시 계산한다 */
function refit(m: miner) {
    const before = m.stat?.hp ?? 0;
    m.stat = total_stats(worn(m), m.found);
    // 갈아입어서 최대 HP 가 늘어도 그만큼 회복되지는 않는다. 번갈아 입으며 공짜로 회복하는 것을 막는다
    if (m.stat.hp < before) m.hp = Math.min(m.hp, max_hp(m));
    m.rev++;
}
export const max_hp = (m: miner) => Math.max(20, PLAYER_HP + m.stat.hp);

export function give_item(s: lantern_state, m: miner, item: Omit<gear, 'uid'>) {
    const g: gear = { ...item, uid: `g${s.seq++}` };
    if (!m.found.includes(g.id)) {
        m.found.push(g.id);
        s.learned.push({ player: m.id, item: g.id });
        s.events.push({ e: 'memory', x: m.x, y: m.y, id: m.id, k: g.id });
    }
    let fits = m.bag.length < BAG_MAX;
    if (!fits) {
        // 전투 중에는 가방을 정리할 틈이 없다. 안 입는 것 중 가장 낮은 등급을 대신 바꿔 좋은 것을 놓치지 않게 한다
        const spare = m.bag.filter((x) => !m.sets.some((set) => SLOTS.some((k) => set[k] === x.uid))).sort((a, b) => a.rarity - b.rarity || a.level - b.level)[0];
        const out = spare && spare.rarity < g.rarity ? spare : g;
        fits = out !== g;
        m.bag = m.bag.filter((x) => x !== out);
        m.ore += salvage_value(out);
        s.events.push({ e: 'full', x: m.x, y: m.y, id: m.id, n: salvage_value(out), k: out.id });
    }
    if (fits) {
        m.bag.push(g);
        // 빈칸이면 바로 입힌다. 가방을 열 줄 몰라도 강해지는 느낌은 받아야 한다
        for (const set of m.sets) if (!set[def_of(g.id).slot]) set[def_of(g.id).slot] = g.uid;
        s.events.push({ e: 'loot', x: m.x, y: m.y, id: m.id, n: g.rarity, k: g.id });
    }
    refit(m);
}

// ---- 만들기 ----

export interface seat extends player { found?: string[]; bank?: number; /** KITS 의 번호. 규칙만 보는 시험에서는 비워 기본 장비만 준다 */ kit?: number }

export function add_miner(s: lantern_state, p: seat) {
    const m: miner = {
        id: p.id, name: p.name, color: p.color, bot: p.bot, x: 0, y: 0, dx: 0, dy: 0, face_x: 1, face_y: 0,
        hp: PLAYER_HP, status: 'ok', away: false, attack: false, use: false, swing: 0, fly: 0, dark: 0, safe: true,
        held: 0, free: 0, leaving: 0, away_for: 0, played: 0, bleed: 0, revive: 0, chill: 0, venom: 0, shield: 0, shield_left: 0,
        ore: p.bank ?? 0, wood: 0, gel: 0, crystal: 0, torches: START_TORCHES, potions: 1,
        bag: [], sets: Array.from({ length: SETS }, () => ({})), set: 0, swap: 0, cooldowns: {},
        found: [...(p.found ?? [])], stat: total_stats([], []), vote: null, rev: 0, stats: { damage: 0, dug: 0, rescued: 0, kills: 0 },
    };
    s.miners.push(m);
    for (const id of ['w_pick', ...(KITS[p.kit ?? -1]?.gear ?? ['t_bomb'])]) give_item(s, m, { id, rarity: 0, level: 0 });
    m.hp = max_hp(m);
    place(s, m, s.miners.length - 1);
}
function place(s: lantern_state, m: miner, i: number) { m.x = s.camp.x + Math.cos(i * Math.PI / 2) * 1.3; m.y = s.camp.y + Math.sin(i * Math.PI / 2) * 1.3; }

export function create_lantern(players: seat[], ctx: game_ctx, floor = 1): lantern_state {
    const s = {
        phase: 'play', floor: 0, total: 0, miners: [], events: [], learned: [], seq: 1, exits: [], omen: null, first: floor, crowd_max: 0,
    } as unknown as lantern_state;
    build_floor(s, ctx.rng, floor, { theme: 'cave', perk: 'vault' }, players.length, floor % BOSS_EVERY === 0 ? 'boss_slime' : null);
    for (const p of players) add_miner(s, p);
    s.events = [];
    look(s);
    return s;
}

/** 깊을수록 수와 체력이 는다. 공격력은 조금만 올린다. 한 번 실수로 끝나면 억울하다 */
const hp_scale = (floor: number) => 1 + (floor - 1) * 0.13;
const damage_scale = (floor: number) => 1 + (floor - 1) * 0.055;

function build_floor(s: lantern_state, rng: rng, floor: number, way: exit, crowd: number, guard: boss_kind | null) {
    const boss = !!guard;
    const map = make_map(rng, { floor, rich: way.perk === 'rich', boss, chests: way.perk === 'vault' ? 2 : 1 });
    Object.assign(s, {
        phase: 'play', floor, theme: way.theme, perk: way.perk, time: 0, tiles: map.tiles, cracks: {}, known: map.tiles.map(() => UNKNOWN), mobs: [], torches: [], camp: map.camp,
        hearth: { ...map.hearth, progress: 0, found: false, woke: false }, chests: map.chests.map((c) => ({ ...c, open: false, found: false })),
        finds: place_finds(rng, map.tiles, map.camp, map.hearth, map.chests, boss ? 7 : 2.5, FINDS[way.theme]),
        shots: [], zones: [], props: [], exits: [], next_boss: false, boss, crowd, crowd_max: Math.max(s.crowd_max, crowd), wait: VOTE_WAIT_S, path: [], path_at: 0, seen: [], changed: [],
    });
    const spots = map.tiles.map((t, i) => ({ t, p: center(i) })).filter(({ t, p }) => t === FLOOR && gap(p, map.camp) > 9 && (!boss || gap(p, map.hearth) > 8)).map(({ p }) => p);
    const count = Math.round((Math.min(24, 13 + floor * 0.6) + (crowd - 1) * 5) * (crowd === 1 ? SOLO_CROWD : 1) * (way.perk === 'nest' ? 1.4 : 1) * (way.theme === 'ruin' ? RUIN_CROWD : 1) * (boss ? 0.5 : 1));
    for (let i = 0; i < count && spots.length; i++) {
        const kinds = CROWD[way.theme];
        // 첫 층에 단단한 골렘이 나오면 시작 곡괭이로는 답답하기만 하다
        const kind = kinds[Math.floor(rng() * (floor === 1 ? kinds.length - 1 : kinds.length))];
        add_mob(s, kind, spots.splice(Math.floor(rng() * spots.length), 1)[0], crowd);
    }
    if (guard) add_mob(s, guard, { x: map.hearth.x, y: map.hearth.y - 2 }, crowd);
}

function add_mob(s: lantern_state, kind: mob_kind, at: point, crowd: number, awake = false) {
    const boss = is_boss(kind), hp = Math.round(MOBS[kind].hp * hp_scale(s.floor) * (boss ? BOSS_HP[Math.min(crowd, 4) - 1] : 1 + (crowd - 1) * 0.35));
    s.mobs.push({ id: s.seq++, kind, x: at.x, y: at.y, hp, max: hp, damage: Math.round(MOBS[kind].damage * damage_scale(s.floor) * (boss && crowd === 1 ? BOSS_SOLO_DAMAGE : 1)), awake, cooldown: 0, frozen: 0, hurt: {}, act: 2.5, next: 0, mark: null, stun: 0, shield: 0, raised: 0, chase: null });
}

// ---- 드나드는 사람 ----

/** 잠깐 끊긴 사람은 난이도에 넣는다. 쉼터에서 창을 닫았다 들어오면 혼자용 보스가 나오던 틈을 막는다 */
const crowd_of = (s: lantern_state) => Math.max(1, s.miners.filter((m) => !m.away || (m.away_for < GONE_S && m.played >= PLAYED_S)).length);
export function leave_miner(s: lantern_state, m: miner) {
    if (m.away || m.leaving > 0) return;
    m.dx = m.dy = 0; m.attack = m.use = false;
    if (s.phase === 'play') m.leaving = LEAVE_S; else m.away = true;
}
export function return_miner(m: miner) { m.away = false; m.leaving = 0; m.away_for = 0; }
function run_presence(s: lantern_state, dt: number) {
    for (const m of s.miners) {
        if (m.leaving > 0 && ((m.leaving -= dt) <= 0 || s.phase !== 'play')) { m.leaving = 0; m.away = true; }
        if (m.away) m.away_for += dt; else { m.away_for = 0; m.played += dt; }
    }
    if (s.phase !== 'play') return;
    const now = crowd_of(s);
    if (now <= s.crowd) return;
    // 도중에 사람이 늘면 보스도 그만큼 세진다
    const grow = BOSS_HP[Math.min(now, 4) - 1] / BOSS_HP[Math.min(s.crowd, 4) - 1];
    for (const o of s.mobs) if (is_boss(o.kind)) { o.hp = Math.round(o.hp * grow); o.max = Math.round(o.max * grow); if (s.crowd === 1) o.damage = Math.round(o.damage / BOSS_SOLO_DAMAGE); }
    s.crowd = now; s.crowd_max = Math.max(s.crowd_max, now);
}

// ---- 빛과 시야 ----

const active = (s: lantern_state) => s.miners.filter((m) => m.status === 'ok' && !m.away);
const merged = (s: lantern_state, m: miner) => active(s).some((o) => o !== m && gap(o, m) <= MERGE_RANGE && clear_line(s.tiles, m, o));
export const light_of = (m: miner, together: boolean) => (together ? LIGHT_MERGED : LIGHT_ALONE) * (1 + m.stat.light / 100);
const fixed_lights = (s: lantern_state) => [{ ...s.camp, r: LIGHT_CAMP }, ...s.torches.map((t) => ({ ...t, r: torch_light(s.theme) })), ...s.props.filter((p) => p.kind === 'flare').map((p) => ({ x: p.x, y: p.y, r: LIGHT_FLARE }))];
/** 어둠광석을 바래게 하지는 않는다. 어디에 피었는지는 고를 수 없어서 억울해진다 */
const blooms = (s: lantern_state) => s.finds.filter((f) => f.kind === 'bloom').map((f) => ({ x: f.x, y: f.y, r: BLOOM_LIGHT }));
const is_lit = (s: lantern_state, p: point) => [...fixed_lights(s), ...blooms(s)].some((l) => gap(l, p) <= l.r && clear_line(s.tiles, l, p));
const sees = (s: lantern_state, p: point) => s.seen[tile_at(p.x, p.y)];

function learn_tile(s: lantern_state, i: number) { if (s.known[i] !== s.tiles[i]) { s.known[i] = s.tiles[i]; s.changed.push(i); } }

function look(s: lantern_state) {
    s.seen = s.tiles.map(() => s.phase === 'camp');
    const lights = [...fixed_lights(s), ...blooms(s).filter((b) => s.known[tile_at(b.x, b.y)] === FLOOR), ...active(s).map((m) => ({ x: m.x, y: m.y, r: light_of(m, merged(s, m)) }))];
    for (const l of lights) for (const i of around(l, l.r)) if (!s.seen[i] && clear_line(s.tiles, l, center(i))) s.seen[i] = true;
    if (s.phase === 'play') for (const l of fixed_lights(s)) for (const i of around(l, l.r)) {
        // 횃불로 비추면 안전한 대신 평범한 광석이 된다. 어둠을 무릅쓰거나 둘이 붙어 등불로만 캐야 제값을 한다
        if (s.tiles[i] === GLOOM && s.seen[i] && clear_line(s.tiles, l, center(i))) { s.tiles[i] = ORE; const at = center(i); s.events.push({ e: 'fade', x: at.x, y: at.y }); }
    }
    s.seen.forEach((v, i) => { if (v) learn_tile(s, i); });
    for (const m of active(s)) for (const i of around(m, DIM_SIGHT)) if (s.known[i] === UNKNOWN && clear_line(s.tiles, m, center(i))) learn_tile(s, i);
    for (const p of [s.hearth, ...s.chests, ...s.finds]) if (sees(s, p)) p.found = true;
}

// ---- 피해 ----

function share(s: lantern_state, what: 'ore' | 'wood' | 'gel', amount: number, effort: Record<string, number>, at: point) {
    if (!amount) return;
    const team = s.miners.filter((m) => m.status !== 'dead' && !m.away);
    const total = team.reduce((n, m) => n + (effort[m.id] ?? 0), 0);
    // 기여가 아무리 커도 70%는 똑같이 나눈다. 잘하는 사람만 강해져 격차가 벌어지는 것을 막는다
    for (const m of team) { m[what] += amount * (total ? SHARE_EQUAL / team.length + (1 - SHARE_EQUAL) * (effort[m.id] ?? 0) / total : 1 / team.length); m.rev++; }
    s.events.push({ e: 'gain', x: at.x, y: at.y, n: amount, k: what });
}

const foil = (hit: element, o: mob) => { const body = MOBS[o.kind]; return hit !== 'none' && (body.weak === hit || (hit === 'fire' && body.element === 'ice') || (hit === 'ice' && body.element === 'fire')) ? ELEMENT_BONUS : 1; };
type blow = 'heavy' | 'nova' | '';

/** 앞사람이 남긴 표식에 맞는 공격이 들어오면 터진다 */
function find_combo(o: mob, element: element, blow: blow): combo | null {
    if (o.mark?.kind === 'ice') return blow === 'heavy' ? 'shatter' : element === 'fire' ? 'steam' : null;
    return o.mark?.kind === 'dash' && blow ? 'crush' : null;
}
function mark_mob(o: mob, kind: 'ice' | 'dash', by: miner, left = MARK_S) { o.mark = { kind, by: by.id, left: Math.max(MARK_S, left) }; }

function hurt_mob(s: lantern_state, rng: rng, o: mob, amount: number, by: miner, element: element, blow: blow = '') {
    if (o.hp <= 0) return;
    const team = merged(s, by) ? TOGETHER_DAMAGE : 1, chain = find_combo(o, element, blow);
    let rate = (1 + by.stat.attack / 100) * foil(element, o) * team * (o.kind === 'golem' && blow !== 'heavy' ? GOLEM_ARMOR : 1) * (o.shield ? SHIELD_RATE : 1) * (o.stun > 0 ? STUN_RATE : 1);
    if (chain) {
        const pair = o.mark!.by !== by.id;
        rate *= COMBOS[chain].rate * (pair ? COMBO_TEAM : 1);
        o.mark = null; o.frozen = 0;
        s.events.push({ e: 'combo', x: o.x, y: o.y, k: chain, n: pair ? 1 : 0 });
        if (chain === 'steam') for (const x of [...s.mobs]) if (x !== o && gap(x, o) <= 2.4) hurt_mob(s, rng, x, amount * 0.8, by, 'none');
    }
    const dealt = Math.min(o.hp, Math.max(1, Math.round(amount * rate)));
    o.hp -= dealt; o.awake = true;
    o.hurt[by.id] = (o.hurt[by.id] ?? 0) + dealt;
    by.stats.damage += dealt;
    s.events.push({ e: 'hit', x: o.x, y: o.y, n: dealt, k: o.shield ? 'shield' : foil(element, o) > 1 ? 'weak' : undefined });
    if (o.hp > 0) return;
    const d = MOBS[o.kind], boss = is_boss(o.kind);
    s.mobs = s.mobs.filter((x) => x !== o);
    if (o.kind === 'pillar') { s.events.push({ e: 'pillar', x: o.x, y: o.y }); drop_shield(s); return; }
    by.stats.kills++;
    s.events.push({ e: boss ? 'boss_down' : 'kill', x: o.x, y: o.y });
    share(s, 'ore', d.ore, o.hurt, o);
    share(s, 'gel', d.gel, o.hurt, o);
    // 전리품은 각자 따로 굴린다. 하나를 두고 다투면 협동이 깨진다
    for (const m of s.miners.filter((x) => x.status !== 'dead' && !x.away)) {
        if (boss) { m.crystal += 2; give_item(s, m, o.kind === 'boss_slime' && rng() < 0.35 ? { id: 'h_crown', rarity: 2, level: 0 } : roll_item(rng, s.floor, m.stat.luck, { least: 1 })); }
        else if (rng() < DROP_ODDS * (1 + m.stat.luck / 100)) give_item(s, m, roll_item(rng, s.floor, m.stat.luck));
    }
    if (boss) { s.mobs = []; s.shots = s.shots.filter((x) => x.owner); s.zones = []; for (const m of s.miners) m.held = 0; }
}

/** 기둥이 모두 부서지면 보스가 쓰러져 한참 무방비가 된다 */
function drop_shield(s: lantern_state, stun = STUN_S) {
    const boss = s.mobs.find((o) => is_boss(o.kind));
    if (!boss?.shield || s.mobs.some((o) => o.kind === 'pillar')) return;
    boss.shield = 0; boss.chase = null; boss.stun = stun;
    if (stun) s.events.push({ e: 'stun', x: boss.x, y: boss.y, id: 'all' });
}

function hurt_miner(s: lantern_state, m: miner, amount: number, element: element) {
    if (m.status !== 'ok' || m.away) return;
    const resist = element === 'none' ? 0 : m.stat[element];
    let hit = amount * (1 - m.stat.armor / 100) * (1 - resist / 200);
    const blocked = Math.min(m.shield, hit);
    m.shield -= blocked; hit -= blocked;
    m.hp -= hit;
    if (element === 'ice') m.chill = HEX_S;
    if (element === 'poison') m.venom = HEX_S;
    s.events.push({ e: hit > 0 ? 'hurt' : 'block', x: m.x, y: m.y, n: Math.round(hit), id: m.id });
}

// ---- 채굴 ----

function wake(s: lantern_state, at: point, range: number) { for (const o of s.mobs) if (!is_boss(o.kind) && gap(o, at) <= range) o.awake = true; }

function break_tile(s: lantern_state, rng: rng, i: number, by: miner) {
    const t = s.tiles[i], at = center(i);
    if (!DIG_HITS[t]) return;
    s.tiles[i] = FLOOR;
    delete s.cracks[i];
    by.stats.dug++;
    s.path_at = 0;
    s.events.push({ e: 'break', x: at.x, y: at.y });
    if (t === ORE) share(s, 'ore', ORE_VEIN, { [by.id]: 1 }, at);
    if (t === GLOOM) {
        share(s, 'ore', GLOOM_VEIN, { [by.id]: 1 }, at);
        s.events.push({ e: 'gloom', x: at.x, y: at.y });
        // 값진 만큼 위험해야 캘지 말지 고민한다
        wake(s, at, BOMB_NOISE);
        if (rng() < GLOOM_CRYSTAL_ODDS) gain_crystal(s, at);
    }
    if (t === WOOD) share(s, 'wood', 2, { [by.id]: 1 }, at);
    // 수정은 귀해서 쪼개지 않고 모두에게 하나씩 준다
    if (t === CRYSTAL) gain_crystal(s, at);
}
function gain_crystal(s: lantern_state, at: point) { for (const m of s.miners) if (m.status !== 'dead') { m.crystal++; m.rev++; } s.events.push({ e: 'gain', x: at.x, y: at.y, n: 1, k: 'crystal' }); }

// ---- 채집과 소품 ----

function take_find(s: lantern_state, rng: rng, f: find, by: miner, forced = false) {
    s.finds = s.finds.filter((x) => x !== f);
    const roll = rng();
    s.events.push({ e: f.kind === 'mush' || f.kind === 'bloom' ? 'pick' : f.kind === 'safe' ? 'unlock' : f.kind === 'junk' ? 'rummage' : 'smash', x: f.x, y: f.y, k: f.kind });
    const torch = () => { by.torches++; by.rev++; s.events.push({ e: 'gain', x: f.x, y: f.y, n: 1, k: 'torch' }); };
    switch (f.kind) {
        case 'mush': share(s, 'gel', 1, { [by.id]: 1 }, f); heal(s, by, MUSH_HEAL); break;
        case 'bloom': torch(); break;
        case 'pot': if (roll < 0.4) share(s, 'gel', 1, { [by.id]: 1 }, f); else share(s, 'ore', 3, { [by.id]: 1 }, f); break;
        case 'barrel': share(s, 'wood', 2, { [by.id]: 1 }, f); break;
        case 'crate': if (roll < 0.25) torch(); else share(s, roll < 0.6 ? 'wood' : 'ore', roll < 0.6 ? 1 : 3, { [by.id]: 1 }, f); break;
        case 'junk':
            // 쓰레기는 꽝도 있고 놀라는 일도 있어야 뒤지는 맛이 난다
            if (roll < JUNK_MOB_ODDS) { add_mob(s, CROWD[s.theme][0], f, 1, true); s.events.push({ e: 'ambush', x: f.x, y: f.y }); }
            else if (roll < JUNK_MOB_ODDS + JUNK_ITEM_ODDS) give_item(s, by, roll_item(rng, s.floor, by.stat.luck));
            else if (roll < 0.5) share(s, 'ore', 5, { [by.id]: 1 }, f);
            else if (roll < 0.7) share(s, 'wood', 2, { [by.id]: 1 }, f);
            else if (roll < 0.82) torch();
            else s.events.push({ e: 'dud', x: f.x, y: f.y });
            break;
        case 'safe': {
            const team = s.miners.filter((m) => m.status !== 'dead' && !m.away);
            share(s, 'ore', SAFE_ORE * team.length, {}, f);
            // 폭탄으로 따면 빠른 대신 안에 든 장비가 부서진다
            if (forced) { s.events.push({ e: 'charred', x: f.x, y: f.y }); break; }
            for (const m of team) give_item(s, m, roll_item(rng, s.floor, m.stat.luck, { least: 1 }));
        }
    }
}

/** 상자보다 뒤, 화로보다 먼저. 한 사람은 한 번에 하나만 만진다 */
function hold_finds(s: lantern_state, rng: rng, hands: miner[], dt: number) {
    const busy = new Map<find, miner[]>();
    for (const m of hands) {
        const f = s.finds.filter((x) => OPEN_S[x.kind] && gap(x, m) <= USE_RANGE && clear_line(s.tiles, m, x)).sort((a, b) => gap(a, m) - gap(b, m))[0];
        if (f) busy.set(f, [...(busy.get(f) ?? []), m]);
    }
    for (const f of [...s.finds]) {
        const need = OPEN_S[f.kind], crew = busy.get(f);
        if (!need || (!crew && !f.progress)) continue;
        if (!crew) { f.progress = Math.max(0, f.progress - dt * 0.5); continue; }
        f.progress += crew.length * dt;
        if (f.kind === 'safe' && (f.noisy -= dt) <= 0) { f.noisy = SAFE_NOISE_S; wake(s, f, SAFE_NOISE); s.events.push({ e: 'crank', x: f.x, y: f.y }); }
        if (f.progress >= need) take_find(s, rng, f, crew[0]);
    }
    return new Set([...busy.values()].flat());
}

function dig(s: lantern_state, rng: rng, m: miner): boolean {
    const sx = Math.abs(m.face_x) > 0.3 ? Math.sign(m.face_x) : 0, sy = Math.abs(m.face_y) > 0.3 ? Math.sign(m.face_y) : 0;
    // 대각선을 볼 때는 바로 옆 벽부터 캔다. 모서리만 뚫리면 몸이 지나가지 못한다
    const aim = [[sx, 0], [0, sy], [sx, sy]].filter(([x, y]) => x || y).map(([x, y]) => tile_at(m.x + x * 0.9, m.y + y * 0.9)).find((i) => DIG_HITS[s.tiles[i]]);
    if (aim === undefined) return false;
    const at = center(aim);
    s.cracks[aim] = (s.cracks[aim] ?? 0) + Math.max(0.3, 1 + m.stat.dig / 100);
    wake(s, at, NOISE_RANGE);
    s.events.push({ e: 'dig', x: at.x, y: at.y });
    if (s.cracks[aim] >= DIG_HITS[s.tiles[aim]] - 0.001) break_tile(s, rng, aim, m);
    return true;
}

function nearest_mob(s: lantern_state, at: point, range: number) {
    return s.mobs.filter((o) => gap(o, at) <= range + (is_boss(o.kind) ? 0.7 : 0) && sees(s, o) && clear_line(s.tiles, at, o)).sort((a, b) => gap(a, at) - gap(b, at))[0];
}
function push_mob(s: lantern_state, o: mob, from: point, dist: number) { if (!is_boss(o.kind) && o.kind !== 'pillar') walk(s.tiles, o, o.x - from.x, o.y - from.y, dist); }

function swing(s: lantern_state, rng: rng, m: miner) {
    const gun = weapon_of(m), range = RANGED[gun?.id ?? ''] ?? SWING_RANGE;
    m.swing = SWING_S / Math.max(0.4, 1 + m.stat.swing / 100);
    const foe = nearest_mob(s, m, range);
    if (!foe) {
        const prop = s.finds.filter((f) => SMASH.includes(f.kind) && gap(f, m) <= SMASH_RANGE && clear_line(s.tiles, m, f)).sort((a, b) => gap(a, m) - gap(b, m))[0];
        if (prop) { m.face_x = prop.x - m.x || m.face_x; m.face_y = prop.y - m.y; wake(s, prop, NOISE_RANGE); take_find(s, rng, prop, m); } else dig(s, rng, m);
        return;
    }
    const d = gap(foe, m) || 1;
    m.face_x = (foe.x - m.x) / d; m.face_y = (foe.y - m.y) / d;
    if (range > SWING_RANGE) s.events.push({ e: 'shot', x: m.x, y: m.y, x2: foe.x, y2: foe.y });
    push_mob(s, foe, m, 0.45);
    hurt_mob(s, rng, foe, SWING_DAMAGE, m, gun ? def_of(gun.id).element : 'none', HEAVY.includes(gun?.id ?? '') ? 'heavy' : '');
}

// ---- 스킬. 장비는 종류와 세기만 정하고, 실제로 무슨 일이 일어나는지는 여기서 정한다 ----

function cast(s: lantern_state, rng: rng, m: miner, n: number) {
    const g = worn(m).find((x) => def_of(x.id).slot === SKILL_SLOTS[n]), d = g && def_of(g.id);
    if (!g || !d?.skill || m.status !== 'ok' || m.away || m.held > 0 || s.phase !== 'play' || m.cooldowns[g.uid] > 0) return;
    const power = skill_power(g), blow: blow = HEAVY.includes(g.id) ? 'heavy' : 'nova';
    const len = Math.hypot(m.face_x, m.face_y) || 1, fx = m.face_x / len, fy = m.face_y / len;
    const near = (r: number) => s.mobs.filter((o) => gap(o, m) <= r + (is_boss(o.kind) ? 0.7 : 0) && clear_line(s.tiles, m, o));
    const allies = (r: number) => active(s).filter((o) => gap(o, m) <= r);
    let radius = 0;
    switch (d.skill.kind) {
        case 'nova': radius = 2.8; for (const o of near(radius)) { push_mob(s, o, m, 1); hurt_mob(s, rng, o, SWING_DAMAGE * power, m, d.element, blow); } break;
        case 'frost': radius = 3.8; for (const o of near(radius)) { o.frozen = Math.max(o.frozen, is_boss(o.kind) ? power / 3 : power); hurt_mob(s, rng, o, SWING_DAMAGE * 0.8, m, 'ice'); mark_mob(o, 'ice', m, power); } break;
        case 'dash': {
            const struck = new Set<mob>();
            for (let i = 0; i < 18 && walk(s.tiles, m, fx, fy, 0.25); i++) for (const o of near(1.1)) struck.add(o);
            for (const o of struck) { hurt_mob(s, rng, o, SWING_DAMAGE * power, m, d.element); mark_mob(o, 'dash', m); }
            break;
        }
        case 'bolt': {
            const foe = nearest_mob(s, m, 8), a = foe ? Math.atan2(foe.y - m.y, foe.x - m.x) : Math.atan2(fy, fx);
            s.shots.push({ x: m.x, y: m.y, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11, left: 0.9, damage: SWING_DAMAGE * power, element: d.element, owner: m.id, hit: [] });
            break;
        }
        case 'bomb': s.props.push({ kind: 'bomb', x: m.x, y: m.y, left: 1.3, power, tick: 0, owner: m.id }); break;
        case 'drill': {
            const sx = Math.abs(fx) >= Math.abs(fy) ? Math.sign(fx) : 0, sy = sx ? 0 : Math.sign(fy);
            for (let i = 1; i <= Math.round(power); i++) { const x = m.x + sx * i, y = m.y + sy * i; if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) break; break_tile(s, rng, tile_at(x, y), m); }
            wake(s, m, NOISE_RANGE);
            break;
        }
        case 'flare': {
            const at = { x: m.x, y: m.y };
            for (let i = 0; i < 20; i++) { const x = at.x + fx * 0.25, y = at.y + fy * 0.25; if (solid(s.tiles, x, y)) break; at.x = x; at.y = y; }
            s.props.push({ kind: 'flare', ...at, left: power, power, tick: 0, owner: m.id });
            break;
        }
        case 'turret': s.props.push({ kind: 'turret', x: m.x, y: m.y, left: power, power, tick: 0, owner: m.id }); break;
        case 'heal': radius = 5; for (const o of allies(radius)) heal(s, o, power); break;
        case 'shield': radius = 4.5; for (const o of allies(radius)) { o.shield = Math.max(o.shield, power); o.shield_left = 10; } break;
        case 'reveal': {
            radius = power;
            for (const i of around(m, power)) learn_tile(s, i);
            for (const p of [s.hearth, ...s.chests]) if (gap(p, m) <= power) p.found = true;
        }
    }
    m.cooldowns[g.uid] = d.skill.cooldown * (1 - m.stat.cool / 100);
    s.events.push({ e: 'skill', x: m.x, y: m.y, n: radius, id: m.id, k: d.skill.kind });
}

function heal(s: lantern_state, m: miner, n: number) {
    if (m.status !== 'ok') return;
    const before = m.hp;
    m.hp = Math.max(m.hp, Math.min(max_hp(m), m.hp + n * (s.theme === 'poison' && s.phase === 'play' ? 1 - POISON_HEAL_CUT * (1 - m.stat.poison / 100) : 1)));
    if (m.hp - before >= 1) s.events.push({ e: 'heal', x: m.x, y: m.y, n: Math.round(m.hp - before), id: m.id });
}

function run_props(s: lantern_state, rng: rng, dt: number) {
    for (const p of s.props) {
        p.left -= dt;
        const owner = s.miners.find((m) => m.id === p.owner) ?? s.miners[0];
        if (p.kind === 'turret' && (p.tick -= dt) <= 0) {
            const foe = nearest_mob(s, p, 5.5);
            p.tick = foe ? 0.55 : 0.1;
            if (foe) { s.events.push({ e: 'shot', x: p.x, y: p.y, x2: foe.x, y2: foe.y }); hurt_mob(s, rng, foe, SWING_DAMAGE * 0.7, owner, 'none'); }
        }
        if (p.kind === 'bomb' && p.left <= 0) {
            s.events.push({ e: 'boom', x: p.x, y: p.y, n: 2.6 });
            for (const i of around(p, 2.6)) break_tile(s, rng, i, owner);
            for (const f of [...s.finds]) if (gap(f, p) <= 2.6 && (SMASH.includes(f.kind) || f.kind === 'safe')) take_find(s, rng, f, owner, true);
            for (const o of [...s.mobs]) if (gap(o, p) <= 3) hurt_mob(s, rng, o, SWING_DAMAGE * p.power, owner, 'none', 'heavy');
            wake(s, p, BOMB_NOISE);
        }
    }
    s.props = s.props.filter((p) => p.left > 0);
    for (const b of s.shots) {
        b.left -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (solid(s.tiles, b.x, b.y)) { b.left = 0; continue; }
        if (b.owner) {
            const by = s.miners.find((m) => m.id === b.owner);
            for (const o of [...s.mobs]) if (by && !b.hit.includes(o.id) && gap(o, b) < (is_boss(o.kind) ? 1.3 : 0.7)) { b.hit.push(o.id); hurt_mob(s, rng, o, b.damage, by, b.element); }
        } else {
            const m = active(s).find((x) => gap(x, b) < 0.5);
            if (m) { hurt_miner(s, m, b.damage, b.element); b.left = 0; }
        }
    }
    s.shots = s.shots.filter((b) => b.left > 0);
    for (const z of s.zones) { z.left -= dt; if (z.left <= 0) { s.events.push({ e: 'slam', x: z.x, y: z.y, n: z.r }); for (const m of active(s)) if (gap(m, z) <= z.r) { hurt_miner(s, m, z.damage, z.element); if (z.hold && m.hp > 0 && active(s).length > 1 && !active(s).some((x) => x.held > 0)) { m.held = HOLD_S; m.free = 0; s.events.push({ e: 'hold', x: m.x, y: m.y, id: m.id }); } } } }
    s.zones = s.zones.filter((z) => z.left > 0);
}

// ---- 몬스터 ----

/** 모든 몬스터가 같은 '사람까지의 거리 지도'를 본다. 몬스터마다 길을 찾으면 수가 늘 때 느려진다 */
function find_path(s: lantern_state) {
    const dist = s.tiles.map(() => Infinity);
    const queue = active(s).map((m) => tile_at(m.x, m.y));
    for (const i of queue) dist[i] = 0;
    for (let q = 0; q < queue.length; q++) {
        const i = queue[q];
        for (const n of [i - 1, i + 1, i - MAP_W, i + MAP_W]) if (s.tiles[n] === FLOOR && dist[n] === Infinity) { dist[n] = dist[i] + 1; queue.push(n); }
    }
    return dist;
}

/** 방패 기믹: 한 명은 쫓기며 시간을 끌고, 나머지는 기둥을 부순다. 혼자면 나눌 일이 없어 쓰지 않는다 */
function raise_shield(s: lantern_state, rng: rng, o: mob) {
    const team = active(s), bait = team[Math.floor(rng() * team.length)];
    o.shield = 1; o.chase = bait.id;
    // 쫓기는 사람이 묶여 있으면 달아날 수 없다. 기믹은 하나씩만 건다
    for (const m of s.miners) m.held = 0;
    s.zones = s.zones.filter((z) => !z.hold);
    const turn = rng() * Math.PI * 2, count = team.length - 1;
    for (let i = 0; i < count; i++) {
        const at = { x: s.hearth.x, y: s.hearth.y }, a = turn + i * Math.PI * 2 / count;
        for (let k = 0; k < 20 && gap(at, s.hearth) < 5; k++) walk(s.tiles, at, Math.cos(a), Math.sin(a), 0.28);
        add_mob(s, 'pillar', at, 1, true);
    }
    s.events.push({ e: 'shield_up', x: o.x, y: o.y, id: 'all' });
}

/** 모든 공격은 바닥에 먼저 표시하거나 날아오는 것이 보인다. 보스에게 지면 내 탓이어야 한다 */
function boss_act(s: lantern_state, rng: rng, o: mob, prey: miner) {
    const angry = o.hp < o.max / 2, kind = MOBS[o.kind], minion = MINIONS[o.kind]!, team = active(s), alone = team.length === 1;
    const spray = (n: number) => { const turn = rng() * Math.PI; for (let i = 0; i < n; i++) { const a = turn + i * Math.PI * 2 / n; s.shots.push({ x: o.x, y: o.y, vx: Math.cos(a) * 4.5, vy: Math.sin(a) * 4.5, left: 2.4, damage: o.damage * 0.6, element: kind.element, owner: null, hit: [] }); } };
    const warn = (x: number, y: number, r: number, left: number, hold = false) => s.zones.push({ x, y, r, left, total: left, damage: o.damage * (hold ? 0.5 : 1.3), element: kind.element, hold });
    const moves = alone ? ['slam', 'own', 'call'] : ['slam', 'hold', 'own', 'call'];
    const move = o.shield ? 'slam' : moves[o.next++ % moves.length];
    if (move === 'slam') for (const m of team) warn(m.x, m.y, 1.9, alone ? 1.4 : 1.15);
    else if (move === 'hold') { const m = team[Math.floor(rng() * team.length)]; if (!team.some((x) => x.held > 0)) warn(m.x, m.y, 1.5, 1.1, true); }
    else if (move === 'own' && o.kind === 'boss_slime') spray(alone ? 7 : angry ? 14 : 9);
    else if (move === 'own') { const d = gap(prey, o) || 1; for (let i = 1; i <= 7; i++) warn(o.x + (prey.x - o.x) / d * i * 1.4, o.y + (prey.y - o.y) / d * i * 1.4, 1.1, 0.8 + i * 0.1); }
    else {
        const room = 8 - s.mobs.length;
        for (let i = 0; i < Math.min(room, alone ? 1 : 1 + team.length); i++) { const at = { x: o.x, y: o.y }; walk(s.tiles, at, rng() - 0.5, rng() - 0.5, 0.9); add_mob(s, minion, at, 1, true); }
        if (angry && !alone) spray(8);
    }
    o.act = alone ? (angry ? 3.2 : 4) : angry ? 2.1 : 3;
    s.events.push({ e: 'boss_act', x: o.x, y: o.y });
}

function move_mob(s: lantern_state, rng: rng, o: mob, dt: number) {
    if (o.mark && (o.mark.left -= dt) <= 0) o.mark = null;
    if (o.kind === 'pillar') return;
    const boss = is_boss(o.kind), team = active(s).sort((a, b) => gap(a, o) - gap(b, o));
    // 기믹 도중에 혼자 남으면 풀 수 없으니 끝내되, 상은 주지 않는다. 일부러 창을 닫는 것이 이득이면 안 된다
    if (boss && o.shield && team.length < 2) { s.mobs = s.mobs.filter((x) => x.kind !== 'pillar'); drop_shield(s, 0); }
    if (o.chase && !team.some((m) => m.id === o.chase)) o.chase = team[0]?.id ?? null;
    const prey = team.find((m) => m.id === o.chase) ?? team[0];
    if (o.stun > 0) { o.stun -= dt; return; }
    o.cooldown = Math.max(0, o.cooldown - dt);
    if (o.frozen > 0) { o.frozen -= dt; return; }
    if (!prey) return;
    const near = gap(prey, o);
    if (!o.awake) {
        if (near <= (boss ? 7 : WAKE_RANGE * (s.theme === 'moss' ? RUSTLE : 1)) && clear_line(s.tiles, o, prey)) { o.awake = true; if (boss) s.events.push({ e: 'boss_wake', x: o.x, y: o.y, id: 'all' }); }
        return;
    }
    if (boss && !o.shield && team.length > 1 && o.hp > 0 && SHIELD_AT.filter((k) => o.hp < o.max * k).length > o.raised) { o.raised++; raise_shield(s, rng, o); }
    if (boss && (o.act -= dt) <= 0) boss_act(s, rng, o, prey);
    const kind = MOBS[o.kind];
    if (kind.shoots && near <= kind.shoots && clear_line(s.tiles, o, prey)) {
        if (!o.cooldown) { o.cooldown = kind.cooldown; s.shots.push({ x: o.x, y: o.y, vx: (prey.x - o.x) / near * 5, vy: (prey.y - o.y) / near * 5, left: 1.6, damage: o.damage, element: kind.element, owner: null, hit: [] }); s.events.push({ e: 'spit', x: o.x, y: o.y }); }
        if (near < 3) walk(s.tiles, o, o.x - prey.x, o.y - prey.y, kind.speed * 0.6 * dt);
        return;
    }
    if (near <= (boss ? 1.5 : 0.9)) {
        if (o.cooldown) return;
        o.cooldown = kind.cooldown;
        hurt_miner(s, prey, o.damage, kind.element);
        return;
    }
    let to: point = prey;
    if (!roomy_line(s.tiles, o, prey)) {
        const i = tile_at(o.x, o.y);
        const best = [i - 1, i + 1, i - MAP_W, i + MAP_W].sort((a, b) => (s.path[a] ?? Infinity) - (s.path[b] ?? Infinity))[0];
        if (!Number.isFinite(s.path[best] ?? Infinity)) return;
        to = center(best);
    }
    walk(s.tiles, o, to.x - o.x, to.y - o.y, Math.min(kind.speed * (o.shield ? SHIELD_CHASE : 1) * dt, gap(to, o)));
    // 한 점에 겹치면 몇 마리인지 알 수 없어서 서로 조금 밀어낸다
    for (const other of s.mobs) if (other !== o && gap(other, o) < 0.6) walk(s.tiles, o, o.x - other.x || 0.1, o.y - other.y || 0.1, dt);
}

// ---- 시간 ----

export const guarded = (s: lantern_state) => s.mobs.some((o) => is_boss(o.kind));

function hold_use(s: lantern_state, rng: rng, dt: number) {
    const hands = active(s).filter((m) => m.use && !m.dx && !m.dy && m.held <= 0);
    for (const d of s.miners) {
        if (d.status !== 'down') continue;
        const medic = hands.find((m) => gap(m, d) <= USE_RANGE);
        d.revive = medic ? d.revive + dt : 0;
        if (!medic || d.revive < REVIVE_S) continue;
        d.status = 'ok'; d.hp = REVIVE_HP; d.dark = 0; d.revive = 0;
        medic.stats.rescued++;
        s.events.push({ e: 'revive', x: d.x, y: d.y, id: d.id });
    }
    for (const d of active(s)) {
        if (d.held <= 0) continue;
        d.held -= dt;
        d.hp -= HOLD_DRAIN * dt;
        const friend = hands.find((m) => m !== d && m.held <= 0 && gap(m, d) <= USE_RANGE);
        d.free = friend ? d.free + dt : 0;
        if (d.free < FREE_S && active(s).length > 1) continue;
        d.held = 0;
        if (friend) friend.stats.rescued++;
        s.events.push({ e: 'freed', x: d.x, y: d.y, id: d.id });
    }
    for (const c of s.chests) {
        if (c.open || !hands.some((m) => gap(m, c) <= USE_RANGE)) continue;
        c.open = true;
        s.events.push({ e: 'chest', x: c.x, y: c.y });
        for (const m of s.miners) if (m.status !== 'dead' && !m.away) give_item(s, m, roll_item(rng, s.floor, m.stat.luck));
    }
    const medics = hands.filter((m) => s.miners.some((d) => (d.status === 'down' || d.held > 0) && gap(d, m) <= USE_RANGE));
    const busy = hold_finds(s, rng, hands.filter((m) => !medics.includes(m)), dt);
    if (guarded(s)) return;
    // 여럿이 함께 붙으면 그만큼 빨리 켜진다
    const fire = hands.filter((m) => gap(m, s.hearth) <= USE_RANGE && !busy.has(m) && !s.miners.some((d) => d.status === 'down' && gap(d, m) <= USE_RANGE)).length;
    s.hearth.progress = Math.max(0, s.hearth.progress + (fire ? fire * dt : -dt * 0.5));
    if (fire && !s.hearth.woke) { s.hearth.woke = true; wake(s, s.hearth, HEARTH_WAKE_RANGE); s.events.push({ e: 'roar', x: s.hearth.x, y: s.hearth.y }); }
    if (s.hearth.progress >= HEARTH_S) make_camp(s, rng);
}

function make_camp(s: lantern_state, rng: rng) {
    Object.assign(s, { phase: 'camp', mobs: [], shots: [], zones: [], props: [] });
    s.hearth.progress = HEARTH_S;
    s.events.push({ e: 'clear', x: s.hearth.x, y: s.hearth.y });
    for (const m of s.miners) {
        m.dx = m.dy = 0; m.held = 0; m.attack = m.use = false; m.vote = null; m.chill = m.venom = m.dark = 0; m.safe = true;
        // 죽은 사람도 쉼터에서는 돌아온다. 친구들이 깨는 것을 오래 구경만 하면 나가 버린다
        if (m.status !== 'ok') { m.status = 'ok'; m.hp = max_hp(m) / 2; m.x = s.hearth.x + 0.8; m.y = s.hearth.y + 0.8; }
        m.hp = Math.max(m.hp, max_hp(m) * 0.7);
        m.rev++;
    }
    const next = s.floor + 1, pick = (): boss_kind => (rng() < 0.5 ? 'boss_slime' : 'boss_furnace');
    if (s.omen && s.omen.floor <= s.floor) s.omen = null;
    // 정해진 보스는 두 층 전부터 알려서 장비를 준비할 시간을 준다
    if (!s.omen && (next + 1) % BOSS_EVERY === 0 && rng() < BOSS_ODDS) s.omen = { kind: pick(), floor: next + 1 };
    else if (!s.omen && next % BOSS_EVERY !== 0 && rng() < BOSS_ODDS_ELSE) s.omen = { kind: pick(), floor: next };
    s.next_boss = s.omen?.floor === next;
    if (s.next_boss) {
        const gift = WEAK_WEAPON[MOBS[s.omen!.kind].weak!]!;
        for (const m of s.miners) if (!m.bag.some((g) => g.id === gift)) give_item(s, m, { id: gift, rarity: 0, level: 0 });
    }
    const shuffle = <T>(list: T[]) => list.map((v) => ({ v, r: rng() })).sort((a, b) => a.r - b.r).map(({ v }) => v);
    const themes = shuffle(Object.keys(THEMES) as theme[]), perks = shuffle(Object.keys(PERKS) as perk[]);
    if (next <= EASY_FLOOR && !themes.slice(0, 3).some((t) => MILD.includes(t))) themes[2] = MILD[Math.floor(rng() * MILD.length)];
    s.exits = [0, 1, 2].map((i) => ({ theme: themes[i], perk: perks[i] }));
}

/** 모두 고르면 표가 많은 길로 간다. 같으면 그중에서 아무 데나 */
function depart(s: lantern_state, rng: rng, dt: number) {
    const here = s.miners.filter((m) => !m.away), voted = here.filter((m) => m.vote !== null).length;
    // 자리를 뜬 한 사람 때문에 모두가 끝없이 기다리지는 않게 한다
    s.wait = voted && voted * 2 >= here.length ? s.wait - dt : VOTE_WAIT_S;
    if (!here.length || !voted || (voted < here.length && s.wait > 0)) return;
    const count = s.exits.map((_, i) => here.filter((m) => m.vote === i).length), top = Math.max(...count);
    const ways = s.exits.filter((_, i) => count[i] === top), way = ways[Math.floor(rng() * ways.length)];
    build_floor(s, rng, s.floor + 1, way, crowd_of(s), s.next_boss ? s.omen!.kind : null);
    s.miners.forEach((m, i) => { place(s, m, i); m.vote = null; m.cooldowns = {}; m.torches = Math.max(m.torches, 2); m.rev++; });
    s.events.push({ e: 'floor', x: s.camp.x, y: s.camp.y, n: s.floor });
    look(s);
}

export const speed_of = (s: { theme: theme }, m: { stat: stats; chill: number }) =>
    PLAYER_SPEED * (1 + m.stat.speed / 100) * (1 - (s.theme === 'ice' ? ICE_SLOW : 0) * (1 - m.stat.ice / 100)) * (m.chill > 0 ? 0.65 : 1);

function run_miner(s: lantern_state, rng: rng, m: miner, dt: number) {
    const tied = m.held > 0;
    if ((m.dx || m.dy) && !tied) { m.face_x = m.dx; m.face_y = m.dy; }
    const before = { x: m.x, y: m.y };
    if ((m.dx || m.dy) && !tied) walk(s.tiles, m, m.dx, m.dy, speed_of(s, m) * dt);
    m.swap = Math.max(0, m.swap - dt);
    const tempo = s.theme === 'ice' ? 1 - ICE_SLOW * (1 - m.stat.ice / 100) : 1;
    for (const k of Object.keys(m.cooldowns)) if ((m.cooldowns[k] -= dt * tempo) <= 0) delete m.cooldowns[k];
    m.swing = Math.max(0, m.swing - dt);
    if (tied) m.swing = Math.max(m.swing, 0.1);
    else if (m.attack && !m.swing) swing(s, rng, m);
    else if ((m.dx || m.dy) && !m.swing && gap(before, m) < 0.02) {
        // 벽에 대고 걷기만 해도 파 나간다
        const auto = worn(m).map((g) => AUTO_DIG[g.id]).find(Boolean);
        if (auto && dig(s, rng, m)) m.swing = SWING_S / auto;
    }
    const pet = tied ? undefined : Object.entries(AUTO_ATTACK).find(([id]) => wears(m, id))?.[1];
    if (pet && (m.fly -= dt) <= 0) {
        const foe = nearest_mob(s, m, pet.range);
        m.fly = foe ? pet.every : 0.2;
        if (foe) { s.events.push({ e: 'spark', x: m.x, y: m.y, x2: foe.x, y2: foe.y }); hurt_mob(s, rng, foe, SWING_DAMAGE * pet.power, m, 'none'); }
    }
    m.chill = Math.max(0, m.chill - dt);
    if (m.venom > 0) { m.venom -= dt; m.hp -= 2.5 * (1 - m.stat.poison / 100) * dt; }
    if (s.theme === 'fire') m.hp -= FIRE_DRAIN * (1 - m.stat.fire / 100) * (merged(s, m) ? FIRE_TOGETHER : 1) * dt;
    m.shield_left -= dt;
    if (m.shield_left <= 0) m.shield = 0;
    const lit = is_lit(s, m);
    m.safe = lit || merged(s, m);
    if (m.safe) {
        m.dark = 0;
        if (lit && m.hp > 0) m.hp = Math.max(m.hp, Math.min(max_hp(m), m.hp + LIGHT_HEAL * (s.theme === 'poison' ? 1 - POISON_HEAL_CUT * (1 - m.stat.poison / 100) : 1) * dt));
    } else { m.dark += dt; if (m.dark > DARK_GRACE_S) m.hp -= Math.min(DARK_MAX, DARK_DRAIN + (m.dark - DARK_GRACE_S) * DARK_RAMP) * dt; }
}

export function tick_lantern(s: lantern_state, dt: number, ctx: game_ctx) {
    run_presence(s, dt);
    if (s.phase === 'camp') {
        for (const m of active(s)) if (m.dx || m.dy) { m.face_x = m.dx; m.face_y = m.dy; walk(s.tiles, m, m.dx, m.dy, speed_of({ theme: 'cave' }, m) * dt); }
        for (const m of s.miners) m.swap = Math.max(0, m.swap - dt);
        depart(s, ctx.rng, dt);
        look(s);
        return;
    }
    if (s.phase !== 'play') return;
    s.time += dt; s.total += dt;
    for (const m of active(s)) run_miner(s, ctx.rng, m, dt);
    if (s.time >= s.path_at) { s.path = find_path(s); s.path_at = s.time + PATH_REFRESH_S; }
    for (const o of [...s.mobs]) move_mob(s, ctx.rng, o, dt);
    run_props(s, ctx.rng, dt);
    for (const m of s.miners) {
        if (m.status === 'down') { m.bleed -= dt; if (m.bleed <= 0) { m.status = 'dead'; s.events.push({ e: 'dead', x: m.x, y: m.y, id: m.id }); } }
        else if (m.status === 'ok' && m.hp <= 0) { m.hp = 0; m.status = 'down'; m.held = 0; m.bleed = BLEED_S; m.revive = 0; m.chill = m.venom = m.shield = 0; s.events.push({ e: 'down', x: m.x, y: m.y, id: m.id }); }
    }
    for (const f of [...s.finds]) if (f.kind === 'mush') { const m = active(s).find((x) => gap(x, f) <= PICK_RANGE); if (m) take_find(s, ctx.rng, f, m); }
    hold_use(s, ctx.rng, dt);
    // 멀쩡한 사람이 새로고침하느라 잠깐 끊긴 것일 수 있다. 그때는 쓰러진 사람의 남은 시간만큼 기다려 준다
    const here = s.miners.filter((m) => !m.away);
    const hopeless = s.miners.every((m) => m.status !== 'ok') || (here.every((m) => m.status === 'dead') && !s.miners.some((m) => m.away && m.status === 'ok' && m.away_for < BLEED_S));
    if (s.phase === 'play' && here.length && hopeless) s.phase = 'dead';
    look(s);
}
export const bank_of = (m: miner) => Math.floor(m.ore * BANK_RATE);

// ---- 명예의 전당 ----

/** 1인, 2인, 3~4인. 사람 수가 다르면 난이도도 달라 한 줄로 세울 수 없다 */
export type hall_size = 1 | 2 | 3;
export const HALL_NAMES: Record<hall_size, string> = { 1: '1인', 2: '2인', 3: '3~4인' };
export interface hall_row { floor: number; seconds: number; names: string[] }
export interface hall_rank { size: hall_size; rank: number; floor: number }
const teammates = (s: lantern_state) => s.miners.filter((m) => m.played >= PLAYED_S || !m.away);
export const hall_names_of = (s: lantern_state) => teammates(s).map((m) => m.name);
/** 도중에 나간 사람도 센다. 넷이 깨고 혼자 남아 1인 기록으로 올리는 것을 막는다 */
export const hall_size_of = (s: lantern_state) => Math.min(3, Math.max(s.crowd_max, teammates(s).length)) as hall_size;

// ---- 입력 ----

/** 브라우저가 보낸 값은 믿지 않는다. 안 되는 일이면 사용자에게 보여 줄 문장을 돌려준다 */
export function input_lantern(s: lantern_state, id: string, a: any, ctx: game_ctx): string | null {
    const m = s.miners.find((p) => p.id === id);
    if (!m || !a || typeof a !== 'object' || s.phase === 'dead') return null;
    const item = m.bag.find((g) => g.uid === a.uid), camp = s.phase === 'camp';
    switch (a.type) {
        case 'keys':
            m.dx = Math.sign(Number(a.dx)) || 0; m.dy = Math.sign(Number(a.dy)) || 0;
            m.attack = a.attack === true; m.use = a.use === true;
            return null;
        case 'skill': if ([0, 1, 2].includes(a.n)) cast(s, ctx.rng, m, a.n); return null;
        case 'torch': {
            if (camp || m.status !== 'ok' || m.away || s.torches.some((t) => gap(t, m) < 1)) return null;
            if (m.torches > 0) m.torches--;
            else if (m.wood >= TORCH_WOOD) m.wood -= TORCH_WOOD;
            else return `횃불이 없어요. 갱목에서 나무 ${TORCH_WOOD}개를 모으면 만들 수 있어요.`;
            m.rev++;
            s.torches.push({ x: m.x, y: m.y });
            s.events.push({ e: 'torch', x: m.x, y: m.y });
            return null;
        }
        case 'potion': {
            if (m.status !== 'ok' || m.away) return null;
            if (m.hp >= max_hp(m) - 1) return 'HP가 이미 가득해요.';
            if (m.potions > 0) m.potions--;
            else if (m.gel >= POTION_GEL) m.gel -= POTION_GEL;
            else return `물약이 없어요. 점액 ${POTION_GEL}개를 모으면 만들 수 있어요.`;
            m.rev++;
            heal(s, m, POTION_HEAL);
            s.events.push({ e: 'drink', x: m.x, y: m.y });
            return null;
        }
        case 'set':
            if (![0, 1, 2].includes(a.n) || a.n === m.set || m.swap > 0 || m.status !== 'ok') return null;
            m.set = a.n; m.swap = SET_SWAP_S;
            refit(m);
            s.events.push({ e: 'swap', x: m.x, y: m.y, id: m.id });
            return null;
        case 'equip': {
            if (!item) return null;
            const slot = def_of(item.id).slot;
            // 스킬이 딸린 장비를 바로바로 갈아 끼우면 세트 교체에 둔 대기가 쓸모없어진다
            if (s.phase === 'play' && SKILL_SLOTS.includes(slot)) { if (m.swap > 0) return '방금 갈아입었어요. 잠깐만 기다려 주세요.'; m.swap = SET_SWAP_S; }
            m.sets[m.set][slot] = item.uid;
            refit(m);
            return null;
        }
        case 'strip':
            if (!SLOTS.includes(a.slot)) return null;
            delete m.sets[m.set][a.slot as slot];
            refit(m);
            return null;
        case 'copy':
            // 세트를 빈손으로 처음부터 채우는 것은 귀찮다. 지금 입은 것을 옮겨 놓고 바꿀 것만 바꾼다
            if (![0, 1, 2].includes(a.n) || a.n === m.set) return null;
            m.sets[a.n] = { ...m.sets[m.set] }; m.rev++;
            return null;
        case 'salvage':
            if (!item) return null;
            if (m.bag.filter((g) => def_of(g.id).slot === 'weapon').length === 1 && def_of(item.id).slot === 'weapon') return '마지막 무기는 분해할 수 없어요.';
            m.bag = m.bag.filter((g) => g !== item);
            for (const set of m.sets) for (const k of SLOTS) if (set[k] === item.uid) delete set[k];
            m.ore += salvage_value(item);
            refit(m);
            return null;
        case 'upgrade': {
            if (!item) return null;
            if (!camp) return '강화는 화로를 켠 쉼터에서 할 수 있어요.';
            if (item.level >= LEVEL_MAX) return '더 강화할 수 없어요.';
            const cost = upgrade_cost(item);
            if (m.ore < cost.ore || m.crystal < cost.crystal) return '재료가 모자라요.';
            m.ore -= cost.ore; m.crystal -= cost.crystal; item.level++;
            s.events.push({ e: 'forge', x: m.x, y: m.y, id: m.id, k: item.id, n: item.level });
            refit(m);
            return null;
        }
        case 'craft':
            if (!SLOTS.includes(a.slot)) return null;
            if (!camp) return '제작은 화로를 켠 쉼터에서 할 수 있어요.';
            if (m.bag.length >= BAG_MAX) return '가방이 가득 찼어요.';
            if (m.ore < CRAFT_COST.ore || m.crystal < CRAFT_COST.crystal) return '재료가 모자라요.';
            m.ore -= CRAFT_COST.ore; m.crystal -= CRAFT_COST.crystal;
            give_item(s, m, roll_item(ctx.rng, s.floor, m.stat.luck, { slot: a.slot, least: 1 }));
            return null;
        case 'vote': if (camp && (a.n === null || [0, 1, 2].includes(a.n))) m.vote = a.n; return null;
        default: return null;
    }
}

// ---- 보기 ----

/** 남이 무엇을 얻었는지는 본인 화면에만 알린다 */
const PRIVATE = ['loot', 'memory', 'full'];
const DIRS = ['동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽', '북쪽', '북동쪽'];
const short = (n: number) => Math.round(n * 100) / 100;
const spot = (p: point) => ({ x: short(p.x), y: short(p.y) });

/** 어둠 속 몬스터, 화로, 상자는 아예 담지 않는다. 화면에서만 가리면 개발자 도구로 다 보인다 */
export function view_lantern(s: lantern_state, id: string) {
    const me = s.miners.find((m) => m.id === id);
    const angle = me ? Math.atan2(s.hearth.y - me.y, s.hearth.x - me.x) : 0;
    const boss = s.mobs.find((o) => is_boss(o.kind) && o.awake);
    return {
        phase: s.phase, floor: s.floor, theme: s.theme, perk: s.perk, time: short(s.time), total: short(s.total), camp: s.camp, torches: s.torches.map(spot),
        hearth: s.hearth.found ? { x: s.hearth.x, y: s.hearth.y, progress: short(s.hearth.progress) } : null,
        hint: DIRS[(Math.round(angle / (Math.PI / 4)) + 8) % 8],
        boss_floor: s.boss, guarded: guarded(s), boss: boss ? { id: boss.id, name: MOBS[boss.kind].name, hp: boss.hp, max: boss.max, shield: boss.shield > 0, stun: boss.stun > 0, chase: boss.chase } : null,
        wait: s.phase === 'camp' && s.wait < VOTE_WAIT_S ? Math.ceil(s.wait) : null, exits: s.exits, next_boss: s.next_boss, omen: s.omen && { ...s.omen, name: MOBS[s.omen.kind].name, weak: MOBS[s.omen.kind].weak!, tip: MOBS[s.omen.kind].tip! },
        glints: s.phase === 'play' ? s.tiles.flatMap((t, i) => (t === GLOOM && active(s).some((m) => gap(m, center(i)) <= GLINT_RANGE) ? [i] : [])) : [],
        miners: s.miners.map((m) => ({
            id: m.id, name: m.name, color: m.color, ...spot(m), fx: short(m.face_x), fy: short(m.face_y), moving: !!(m.dx || m.dy),
            hp: Math.ceil(m.hp), max: max_hp(m), shield: Math.ceil(m.shield), status: m.status, away: m.away, swing: short(m.swing), safe: m.safe, merged: m.status === 'ok' && !m.away && merged(s, m),
            light: short(light_of(m, merged(s, m))), bleed: Math.ceil(m.bleed), revive: short(m.revive), held: m.held > 0, free: short(m.free), chill: m.chill > 0, venom: m.venom > 0, vote: m.vote, stats: m.stats,
            look: worn(m).map((g) => g.id),
        })),
        mobs: s.mobs.filter((o) => sees(s, o) || o.kind === 'pillar').map((o) => ({ id: o.id, kind: o.kind, ...spot(o), hp: o.hp, max: o.max, awake: o.awake, frozen: o.frozen > 0, mark: o.mark?.kind ?? null, stun: o.stun > 0, shield: o.shield > 0 })),
        chests: s.chests.filter((c) => c.found).map((c) => ({ x: c.x, y: c.y, open: c.open })),
        finds: s.finds.filter((f) => f.found).map((f) => ({ kind: f.kind, x: f.x, y: f.y, rate: short(f.progress / (OPEN_S[f.kind] ?? 1)) })),
        shots: s.shots.filter((b) => sees(s, b)).map((b) => ({ ...spot(b), element: b.element, mine: !!b.owner })),
        // 맞기 전에 피할 수 있어야 하므로 내 발밑의 경고는 어두워도 보낸다
        zones: s.zones.map((z) => ({ ...spot(z), r: z.r, rate: short(1 - z.left / z.total), hold: !!z.hold })),
        props: s.props.map((p) => ({ kind: p.kind, ...spot(p), left: short(p.left) })),
        cracks: Object.entries(s.cracks).filter(([i]) => s.seen[+i]).map(([i, n]) => [+i, short(n)]),
        events: s.events.filter((e) => (PRIVATE.includes(e.e) ? e.id === id : e.id || sees(s, e))).map((e) => ({ ...e, ...spot(e) })),
    };
}
export type lantern_view = ReturnType<typeof view_lantern>;

/** 내 가방. 자주 바뀌지 않아 따로 보낸다 */
export function view_gear(s: lantern_state, id: string) {
    const m = s.miners.find((p) => p.id === id);
    if (!m) return null;
    const { ore, wood, gel, crystal } = m;
    return { ore: Math.floor(ore), wood: Math.floor(wood), gel: Math.floor(gel), crystal, torches: m.torches, potions: m.potions, bag: m.bag, sets: m.sets, set: m.set, stat: m.stat, speed: short(speed_of(s.phase === 'camp' ? { theme: 'cave' } : s, { ...m, chill: 0 })), found: m.found };
}
export type gear_view = NonNullable<ReturnType<typeof view_gear>>;
/** 쿨타임은 매번 줄어드니 가방이 아니라 매 틱에 싣는다 */
export const view_cooldowns = (s: lantern_state, id: string) => { const m = s.miners.find((p) => p.id === id); return m ? SKILL_SLOTS.map((k) => short(m.cooldowns[m.sets[m.set][k] ?? ''] ?? 0)) : [0, 0, 0]; };
