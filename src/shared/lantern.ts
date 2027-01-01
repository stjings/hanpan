import type { game_ctx, player, rng } from './types.ts';
import { BAND_H, CRYSTAL, DIG_HITS, FLOOR, FOSSIL, GLOOM, HALF, LAMP, MAP_W, NEST, NONE, ODD, ORE, ROOM, ROOT, UNKNOWN, WOOD, around, center, clear_line, gap, grid, inside, room_at, room_of, room_spot, roomy_line, solid, tile_at, walk, type point } from './lantern-world.ts';
import { AUTO_ATTACK, power_of, AUTO_DIG, CRAFT_COST, HEAVY, KITS, POTION_GEL, RANGED, SKILL_SLOTS, SLOTS, TORCHES, TORCH_WOOD, UNIQUES, can_upgrade, def_of, guard_of, might_of, roll_item, salvage_value, skill_mana, skill_power, skill_wait, total_stats, upgrade_cost, type charge, type element, type gear, type gear_set, type slot, type stats } from './lantern-items.ts';
import { BLOOM_LIGHT, OPEN_S, SMASH, make_find, type find, type trap } from './lantern-finds.ts';
import { breaks, build, burn_lamp, drop_costume, gear_found, hold_works, light_lamp, make_cart, make_fort, costumes_of, raid_target, gnaw, run_works, say, seek, blast_den, spill, wall_level, BUILDS, FORT_LIGHT, LAMP_LIGHT, LAMP_S, type cart, type fort, type gem, type tower } from './lantern-works.ts';
import { KINDS, carve_room, type room_kind, type sign, type theme } from './lantern-rooms.ts';
export * from './lantern-world.ts';
export * from './lantern-finds.ts';
export * from './lantern-works.ts';
export { KIND_NAMES, type room_kind, type sign, type theme } from './lantern-rooms.ts';

export const TICK_HZ = 15;
export const LANTERN_SEATS = 4;
export const PLAYER_HP = 100;
export const PLAYER_SPEED = 4.2;
export const LIGHT_CAMP = 9;
export const LIGHT_FLARE = 9;
/** 혼자 든 등불은 앞만 비출 뿐 몸을 지켜 주지 못한다. 둘이 모여야 안전한 빛이 된다 */
export const LIGHT_ALONE = 6.5;
export const LIGHT_MERGED = 8.5;
/** 날아가는 빛 구슬이 둘레를 비추는 거리 */
export const LIGHT_SHOT = 2.5;
const LIGHT_SUN = 11;
/** 불빛 밖이라도 벽과 바닥은 이만큼 어렴풋이 보인다. 몬스터와 물건은 불빛 안에서만 보여 어둠은 여전히 무섭다 */
const DIM_SIGHT = 11;
/** 물에 잠긴 굴에서는 보통 횃불이 젖어 좁게 비춘다 */
const WET = 0.72;
/** 불 켜진 화로 둘레. 몬스터가 들어오지 못하고, 여기서 강화와 제작을 한다 */
export const HOME_RANGE = 6;
export const MERGE_RANGE = 3.5;
export const HEARTH_S = 4;
export const REVIVE_S = 2.5;
export const BLEED_S = 60;
/** 구해 줄 사람이 아무도 없으면 기다려 봐야 지루할 뿐이다 */
const ALONE_BLEED_S = 4;
/** 묘비가 선 뒤 쉼터에서 일어나기까지 */
const TOMB_S = 3;
const TOMB_MAX = 12;
export const USE_RANGE = 1.6;
export const BAG_MAX = 24;
export const SETS = 3;
export const SET_SWAP_S = 1.5;
export const POTION_HEAL = 50;
export const BOSS_EVERY = 10;

const START_TORCHES = 3;
const DARK_GRACE_S = 4;
const DARK_DRAIN = 3;
const DARK_RAMP = 0.6;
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
/** 기력은 달릴 때, 마력은 스킬을 쓸 때 든다 */
export const STAMINA = 100;
export const MANA = 100;
const RUN_RATE = 1.45;
const RUN_COST = 17;
const REST_GAIN = 22;
/** 바닥나면 이만큼 찰 때까지 못 달린다. 안 그러면 한 틱마다 뛰다 걷다 한다 */
const TIRED_UNTIL = 30;
const MANA_GAIN = 4;
const MANA_KILL = 3;
const POTION_MANA = 50;
const WAKE_RANGE = 5.5;
const NOISE_RANGE = 5;
const BOMB_NOISE = 11;
const HEARTH_WAKE_RANGE = 14;
const PATH_REFRESH_S = 0.4;
const ELEMENT_BONUS = 1.5;
const GOLEM_ARMOR = 0.5;
const DROP_ODDS = 0.06;
const GEAR_STEP = 0;
const MARK_S = 3.5;
/** 서로 다른 사람이 이어 주면 더 세다. 혼자서도 세트를 바꿔 이을 수는 있다 */
const COMBO_TEAM = 1.3;
/** 사람 수별 보스 체력 배수. 혼자면 훨씬 약하다 */
const BOSS_HP = [1, 1.9, 2.9, 3.9];
/** 혼자나 둘이면 쓰러진 사람을 일으켜 줄 손이 모자란다. 그만큼 덜 아프게 한다 */
const BOSS_DAMAGE = [0.28, 0.8, 1, 1];
const boss_damage = (crowd: number) => BOSS_DAMAGE[Math.min(crowd, 4) - 1];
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
/** 이 층까지는 저항 장비가 없어도 되는 테마만 나온다 */
const EASY_FLOOR = 3;
/** 탐험을 마치면 다음 탐험에 가져가는 광석 비율 */
const BANK_RATE = 0.2;
const FIRE_DRAIN = 0.8;
/** 붙어 다니면 한 층이 오래 걸려서 열기를 더 오래 맞는다. 뭉친 쪽이 손해 보지 않게 깎아 준다 */
const FIRE_TOGETHER = 0.4;
const ICE_SLOW = 0.25;
const POISON_HEAL_CUT = 0.6;
const HEX_S = 4;
/** 이보다 먼 것은 움직이지도 보내지도 않는다. 지도가 끝없이 길어져도 하는 일은 늘지 않는다 */
const NEAR = 28;
const PATH_STEPS = 34;
/** 저장 한 번에 담을 수 있는 크기가 정해져 있다. 사람에게서 먼 방부터 버리고, 다시 가면 새로 생긴다 */
const ROOMS_MAX = 480, ROOMS_KEEP = 400;
/** 어렴풋한 지형은 조금 늦게 알아도 티가 나지 않는다. 매번 살피면 여럿일 때 서버가 바쁘다 */
const DIM_REFRESH_S = 0.2;
/** 큰 화로를 건너뛰고 내려갈 때마다 어둠이 이만큼 빨리 스며든다. 막지는 않되 공짜도 아니다 */
const SKIP_DARK = 1, SKIP_MAX = 5;
const BOSS_LEASH = 13;
/** 큰 화로의 보스를 몇 층 전부터 알려 주는가. 준비할 시간을 줘야 지는 것이 내 탓이 된다 */
const BOSS_WARN = 3;
/** 모두 물러나면 보스가 회복한다. 죽고 돌아와 조금씩 깎기만 하면 공략할 이유가 없다 */
const BOSS_RESET_S = 6;
const PHASE_S = 2.5;
const NIGHT_LIGHT = 2;
/** 같은 층에서 큰 화로는 이 방 수 안에 하나만 나온다 */
const GREAT_APART = 5;
const THEME_STAY = 0.66;
const CURSE_FLOOR = 4;
const CURSE_ODDS = 0.13;
const CURSES_MAX = 6;
/** 이만큼 다가가면 벽 너머의 낌새가 새어 나온다 */
const BORDER_RANGE = 7;
const LENS_RANGE = 15, OWL_RANGE = 13;
const LOCAL = 26;
const UNIQUE_ODDS = { boss: 0.16, chest: 0.02, safe: 0.05, mob: 0.0015 };
/** 두 사람이 이 시간 안에 이어 쓰면 협동 스킬이 된다 */
const DUO_S = 6;
const DUO_RANGE = 9;
const PLATE_RANGE = 0.8;
const TRAP_RANGE = 0.5;
const SPIKE_DAMAGE = 14;
const SPIKE_REST_S = 1.5;
/** 덫은 동료가 오기 전에는 풀리지 않는다. 대신 피는 천천히 닳는다 */
const SNARE_DRAIN = 2;
const KEG_FUSE_S = 1.1;
const ODD_GOOD = 0.55;
const ODD_ORE = 20;
const ODD_BLAST = 18;
/** 풀이 바스락거려 더 멀리서 깬다 */
const RUSTLE = 1.35;
const RUIN_CROWD = 1.15;
const PICK_RANGE = 0.75;
const MAGNET_RANGE = 3.5;
const AUTO_SMASH_RANGE = 1.05;
const SMASH_RANGE = 1.3;
const MUSH_HEAL = 8;
const JUNK_MOB_ODDS = 0.2;
const JUNK_ITEM_ODDS = 0.08;
const SAFE_NOISE_S = 3;
const SAFE_NOISE = 9;
const SAFE_ORE = 8;
/** 한 걸음 옆이 밝으면 모서리에 걸쳤다고 피가 닳지 않는다. 빛이 모퉁이를 돌아 닿는 거리의 비율 */
const BEND = 0.6;
/** 이만큼 가만히 있으면 자리를 비운 사람으로 보고 기다리지 않는다 */
const IDLE_S = 25;
const RAIL_RATE = 1.3;
const WEB_SLOW = 0.5;
/** 거대 광맥은 둘이면 두 배보다 더 빠르다. 모일 이유가 된다 */
const GIANT_CREW = 1.6;
const DANGER = 0.3, RELIEF = 0.55;
const COSTUME_ODDS = { chest: 0.05, safe: 0.07, boss: 0.25, great: 0.5 };

export const THEMES: Record<theme, { name: string; clue: string; rule: string; advice: string }> = {
    cave: { name: '메마른 동굴', clue: '흙냄새가 난다', rule: '특별한 위험이 없다', advice: '공격이나 채굴 장비' },
    ice: { name: '얼어붙은 갱도', clue: '찬 바람이 샌다', rule: '몸과 스킬이 느려진다', advice: '얼음 저항, 불 무기' },
    fire: { name: '용암 광맥', clue: '벽이 뜨겁다', rule: 'HP가 조금씩 계속 줄어든다. 붙어 있으면 덜하다', advice: '불 저항, 얼음 무기' },
    poison: { name: '독버섯 굴', clue: '매캐한 포자가 날린다', rule: '회복이 줄고 중독된다', advice: '독 저항' },
    moss: { name: '이끼 숲', clue: '풀 냄새가 난다', rule: '버섯과 빛꽃이 많다. 풀이 바스락거려 몬스터가 잘 깬다', advice: '넓게 베는 무기' },
    water: { name: '물에 잠긴 굴', clue: '물방울 소리가 난다', rule: '떠내려온 물건이 많다. 횃불이 젖어 좁게 비춘다', advice: '빛이 넓은 장비' },
    ruin: { name: '버려진 마을', clue: '낡은 오르골 소리가 난다', rule: '금고와 항아리가 많다. 몬스터도 많이 산다', advice: '방어 장비, 폭탄' },
};
/** 깊이 내려갈수록 연 사람을 따라다니며 쌓이는 변이. 늘 나쁜 일과 좋은 일이 짝이다 */
export type curse = 'dim' | 'swift' | 'thick' | 'split' | 'ember' | 'thorn' | 'hungry' | 'crowd';
export const CURSES: Record<curse, { name: string; bad: string; good: string }> = {
    dim: { name: '희미한 불', bad: '불빛이 좁다', good: '광석이 많이 나온다' },
    swift: { name: '재빠른 발', bad: '몬스터가 빠르다', good: '장비가 잘 나온다' },
    thick: { name: '두꺼운 가죽', bad: '몬스터가 튼튼하다', good: '몬스터가 광석을 많이 준다' },
    split: { name: '갈라지는 몸', bad: '몬스터가 죽으며 갈라진다', good: '점액이 두 배' },
    ember: { name: '불씨', bad: '몬스터가 죽으며 터진다', good: '가끔 수정을 떨어뜨린다' },
    thorn: { name: '가시밭', bad: '함정이 많다', good: '보물이 많다' },
    hungry: { name: '굶주린 어둠', bad: '어둠이 더 빨리 스며든다', good: '벽에서 횃불이 나온다' },
    crowd: { name: '북적임', bad: '몬스터가 많다', good: '처치하면 마력이 크게 찬다' },
};
/** 이미 열린 방 */
export interface room { theme: theme; kind: room_kind; floor: number; curses: curse[] }
/** 벽 너머에 정해진 방. 종류까지만 정해 낌새를 내고, 내용물은 열 때 정한다 */
interface promise { theme: theme; kind: room_kind }
/** 사람마다 따로 가는 운. 같은 층이라도 누가 여느냐에 따라 다른 방이 나온다 */
interface fate { kinds: room_kind[]; themes: theme[]; rest: number; curses: curse[] }
export interface hearth extends point { floor: number; progress: number; lit: boolean; found: boolean; woke: boolean; /** 10층마다 있는 큰 화로. 보스가 지킨다 */ big: boolean; guard: number | null }
export interface vault { seals: number[]; plates: point[]; floor: number }

export type mob_kind = 'slime' | 'bat' | 'frost' | 'imp' | 'shroom' | 'golem' | 'pillar' | 'mole' | 'spider' | 'yeti' | 'snowcap' | 'hound' | 'toad' | 'beetle' | 'wisp' | 'crab' | 'jelly' | 'skeleton' | 'archer' | 'ogre' | 'boss_slime' | 'boss_furnace' | 'boss_warden';
interface mob_def { name: string; hp: number; speed: number; damage: number; cooldown: number; element: element; ore: number; gel: number; shoots?: number; /** 무거운 무기가 아니면 반만 들어간다 */ armor?: boolean; /** 맞으면 느려지는 거미줄 */ web?: boolean; weak?: element; tip?: string }
export const MOBS: Record<mob_kind, mob_def> = {
    slime: { name: '슬라임', hp: 40, speed: 2.1, damage: 11, cooldown: 1, element: 'none', ore: 6, gel: 1 },
    bat: { name: '박쥐', hp: 20, speed: 3.5, damage: 7, cooldown: 0.8, element: 'none', ore: 4, gel: 0 },
    frost: { name: '서리 슬라임', hp: 45, speed: 1.9, damage: 10, cooldown: 1.1, element: 'ice', ore: 7, gel: 1 },
    imp: { name: '불꽃 도깨비', hp: 28, speed: 2.4, damage: 8, cooldown: 1.8, element: 'fire', ore: 7, gel: 0, shoots: 5.5 },
    shroom: { name: '독버섯', hp: 38, speed: 1.8, damage: 7, cooldown: 1.2, element: 'poison', ore: 6, gel: 1 },
    golem: { name: '돌 골렘', hp: 90, speed: 1.3, damage: 20, cooldown: 1.6, element: 'none', ore: 14, gel: 0, armor: true },
    pillar: { name: '수호 기둥', hp: 70, speed: 0, damage: 0, cooldown: 9, element: 'none', ore: 0, gel: 0 },
    mole: { name: '땅파기 두더지', hp: 45, speed: 1.9, damage: 12, cooldown: 1, element: 'none', ore: 11, gel: 0 },
    spider: { name: '굴 거미', hp: 30, speed: 2.3, damage: 6, cooldown: 2, element: 'none', ore: 7, gel: 1, shoots: 5, web: true },
    yeti: { name: '설인', hp: 95, speed: 1.5, damage: 18, cooldown: 1.5, element: 'ice', ore: 14, gel: 0 },
    snowcap: { name: '눈뭉치 도깨비', hp: 30, speed: 2, damage: 7, cooldown: 2, element: 'ice', ore: 7, gel: 0, shoots: 5.5 },
    hound: { name: '불개', hp: 34, speed: 3.3, damage: 9, cooldown: 0.9, element: 'fire', ore: 8, gel: 0 },
    toad: { name: '독 두꺼비', hp: 42, speed: 1.4, damage: 7, cooldown: 2.2, element: 'poison', ore: 7, gel: 2, shoots: 4.5 },
    beetle: { name: '갑옷 딱정벌레', hp: 46, speed: 1.7, damage: 12, cooldown: 1.2, element: 'none', ore: 10, gel: 1, armor: true },
    wisp: { name: '도깨비불', hp: 22, speed: 2.5, damage: 7, cooldown: 1.9, element: 'none', ore: 7, gel: 0, shoots: 5 },
    crab: { name: '바위 집게', hp: 50, speed: 1.5, damage: 14, cooldown: 1.3, element: 'none', ore: 11, gel: 0, armor: true },
    jelly: { name: '떠다니는 해파리', hp: 28, speed: 1.6, damage: 7, cooldown: 2, element: 'ice', ore: 7, gel: 1, shoots: 4.5 },
    skeleton: { name: '해골 광부', hp: 42, speed: 2.1, damage: 11, cooldown: 1, element: 'none', ore: 8, gel: 0 },
    archer: { name: '해골 궁수', hp: 28, speed: 1.8, damage: 8, cooldown: 2, element: 'none', ore: 8, gel: 0, shoots: 6.2 },
    ogre: { name: '광산 오우거', hp: 260, speed: 1.4, damage: 22, cooldown: 1.6, element: 'none', ore: 40, gel: 3 },
    boss_slime: { name: '슬라임 대왕', hp: 620, speed: 1.5, damage: 18, cooldown: 1.2, element: 'poison', ore: 60, gel: 6, weak: 'fire', tip: '사방으로 독을 뿌린다. 독 저항을 챙기자' },
    boss_furnace: { name: '용광로 거인', hp: 680, speed: 1.2, damage: 22, cooldown: 1.4, element: 'fire', ore: 60, gel: 2, weak: 'ice', tip: '쫓는 사람 쪽으로 불길을 길게 내뿜는다. 불 저항을 챙기자' },
    boss_warden: { name: '등불을 삼킨 자', hp: 2600, speed: 1.4, damage: 24, cooldown: 1.3, element: 'none', ore: 140, gel: 8, weak: 'fire', tip: '세 번 모습을 바꾼다. 칠흑이 오면 바닥의 빛 안으로 들어가고, 끝난 뒤에 몰아쳐라' },
};
/** 보스가 지금 준비하는 공격의 이름. 머리 위에 먼저 뜬다 */
export const TELLS: Record<string, string> = { slam: '내려찍기', hold: '붙잡기', own: '독 뿌리기', flame: '불길', call: '부하 부르기', sweep: '갈퀴 베기', ring: '어둠 고리! 가까이', night: '칠흑! 빛 안으로', cross: '열십자 베기', rain: '돌비', phase: '모습이 바뀐다' };
const CROWD: Record<theme, mob_kind[]> = { cave: ['slime', 'slime', 'slime', 'bat', 'bat', 'mole', 'mole', 'spider', 'golem'], ice: ['frost', 'frost', 'snowcap', 'bat', 'yeti'], fire: ['imp', 'imp', 'hound', 'hound', 'golem'], poison: ['shroom', 'shroom', 'toad', 'bat', 'spider'], moss: ['slime', 'beetle', 'wisp', 'shroom', 'mole'], water: ['slime', 'crab', 'jelly', 'bat'], ruin: ['skeleton', 'skeleton', 'archer', 'bat', 'golem'] };
/** 첫 두 층에는 단단하거나 멀리서 쏘는 것을 내지 않는다. 시작 곡괭이로는 답답하기만 하다 */
const GENTLE: mob_kind[] = ['slime', 'bat', 'mole', 'frost', 'shroom', 'skeleton'];
/** 저항 장비 없이도 갈 만한 곳 */
const MILD: theme[] = ['cave', 'moss', 'water', 'ruin'];
const MINIONS: Partial<Record<mob_kind, mob_kind>> = { boss_slime: 'slime', boss_furnace: 'imp', boss_warden: 'bat' };
export type boss_kind = 'boss_slime' | 'boss_furnace' | 'boss_warden';
const PHASE_AT = [0.66, 0.33];
export type duo = 'express' | 'sky' | 'eclipse' | 'abyss' | 'egg';
/** 서로 다른 사람이 이어 쓴 두 유니크 */
export const DUOS: Record<duo, { name: string; pair: [string, string]; text: string }> = {
    express: { name: '지하 급행', pair: ['w_mole', 'b_wing'], text: '훨씬 긴 굴을 뚫고 모두 질주한다' },
    sky: { name: '멈춘 하늘', pair: ['w_star', 'r_hour'], text: '멈춘 적에게 별똥별이 세 번 쏟아진다' },
    eclipse: { name: '일식', pair: ['h_sun', 's_shroud'], text: '적이 모두 쓰러져 멍해지고, 우리는 들키지 않는다' },
    abyss: { name: '심연의 문', pair: ['h_eye', 'b_door'], text: '다치지 않고 여러 층을 내려간다' },
    egg: { name: '불멸의 알', pair: ['s_shell', 'r_phoenix'], text: '모두 완전히 회복하고 10초 동안 다치지 않는다' },
};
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
    held: number; free: number; snared: boolean; home: boolean;
    /** 끊긴 뒤 몸이 남아 있는 시간, 비운 시간, 실제로 함께한 시간 */
    leaving: number; away_for: number; played: number;
    bleed: number; revive: number; chill: number; venom: number; shield: number; shield_left: number;
    ore: number; wood: number; gel: number; crystal: number; torches: number; potions: number;
    bag: gear[]; sets: gear_set[]; set: number; swap: number; cooldowns: Record<string, number>;
    found: string[]; stat: stats; /** 무기의 위력과 모자·옷·신발의 평균 위력 */ might: number; guard: number;
    run: boolean; stamina: number; tired: boolean; mana: number; tier: number;
    /** 저절로 하는 일. 계속 누르고 있으면 손이 아프다 */
    auto: { fight: boolean; use: boolean };
    /** 지금 저절로 하고 있는 일과 진행, 누르면 할 수 있는 일. 머리 위에 띄운다 */
    doing: { kind: string; rate: number } | null; near: string;
    still: number; moved: number; digs: number;
    /** 유니크가 준 남은 시간 */
    immune: number; veil: number; haste: number; sun: number; charge: Record<string, number>; fate: fate;
    /** 지금 고른 지을 것, 등에 멘 등불의 남은 시간과 여분, 지금 짓는 표정, 입은 코스튬, 위험하다고 알렸는가 */
    build: number; build_wait: number; lamp: number; lamps: number; mood: string; mood_left: number; say_wait: number; dress: string; alarm: boolean;
    /** 가방이나 재료가 바뀔 때마다 오른다. 바뀐 때만 보내려는 것이다 */
    rev: number;
    stats: { damage: number; dug: number; rescued: number; kills: number };
}
export interface mob { id: number; kind: mob_kind; x: number; y: number; hp: number; max: number; damage: number; awake: boolean; cooldown: number; frozen: number; hurt: Record<string, number>; act: number; next: number; mark: { kind: 'ice' | 'dash'; by: string; left: number } | null; stun: number; shield: number; raised: number; chase: string | null; /** 체력을 정할 때의 사람 수 */ crowd: number; home: point; floor: number; /** 페이즈가 있는 보스의 지금 단계 */ phase: number; tell: { k: string; left: number } | null; idle: number; slow: number; /** 접수방을 노리고 온 것이면 그 방 */ raid?: number; /** 수레에 다시 치일 수 있는 때 */ rest?: number }
export interface lantern_event { e: string; x: number; y: number; n?: number; id?: string; k?: string; x2?: number; y2?: number; /** 맞은 몬스터 */ m?: number; /** 기록에 적을 이름이나 번호 */ w?: string }
interface shot { x: number; y: number; vx: number; vy: number; left: number; damage: number; element: element; owner: string | null; hit: number[]; /** 몇 마리까지 꿰뚫는가 */ pierce?: number; web?: boolean }
/** line 은 (x,y)에서 (x2,y2)까지 폭 r 의 띠, ring 은 r0 안쪽이 안전한 고리, night 는 safe 둘레만 안전한 방 전체 */
interface zone { x: number; y: number; r: number; left: number; total: number; damage: number; element: element; hold?: boolean; shape?: 'line' | 'ring' | 'night'; x2?: number; y2?: number; r0?: number; safe?: point[] }
interface prop { kind: 'bomb' | 'flare' | 'turret'; x: number; y: number; left: number; power: number; tick: number; owner: string }

export interface lantern_state {
    phase: 'play' | 'dead';
    /** 가장 깊이 켠 화로의 층, 누군가 발을 디딘 가장 깊은 층 */
    cleared: number; deepest: number;
    /** 마지막 화로를 켠 뒤 흐른 시간과 모두 합친 시간 */
    time: number; total: number;
    tiles: grid; /** 벽이 바뀔 때마다 오른다 */ ver: number; cracks: Record<number, number>;
    /** 파티가 마지막으로 본 모습. 안 보이는 곳에서 바뀐 것은 다시 가 봐야 안다 */
    known: grid; miners: miner[]; mobs: mob[]; torches: (point & { tier: number })[]; camp: point;
    rooms: Map<number, room>; promises: Map<number, promise>;
    /** 마지막으로 켠 화로. 죽으면 여기서 일어난다 */
    last: point; /** 가장 깊이 켠 큰 화로의 층 */ big: number; tombs: (point & { name: string; color: number })[];
    /** 방금 쓴 유니크. 이어 쓰면 협동이 된다 */
    echoes: { id: string; by: string; at: number; x: number; y: number }[];
    hearths: hearth[]; vaults: vault[];
    chests: (point & { open: boolean; found: boolean })[]; finds: find[]; traps: trap[]; shots: shot[]; zones: zone[]; props: prop[];
    towers: tower[]; carts: cart[]; forts: fort[]; gems: gem[]; /** 0 가로, 1 세로 */ rails: Map<number, 0 | 1>;
    /** 잠깐 비춰 주는 방과 그 뒤에 남는 목표 */
    scene: { key: number; until: number; who: string[] } | null; goal: (point & { key: number; name: string }) | null;
    /** 큰 화로를 지키는 보스 */
    plan: Record<number, boss_kind>; first: number;
    /** 지금 난이도를 정하는 사람 수와, 이번 판에서 가장 많았던 수 */
    crowd: number; crowd_max: number;
    path: Map<number, number>; path_at: number; dim_at: number; /** 지금 반짝임이 보이는 어둠광석 */ glints: number[]; seq: number;
    /** 지금 보이는 칸과 그중 안전한 불빛이 닿는 칸 */
    seen: Set<number>; lit: Set<number>; changed: number[]; events: lantern_event[];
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
    const on = worn(m);
    m.stat = total_stats(on, m.found); m.might = might_of(on); m.guard = guard_of(on);
    // 갈아입어서 최대 HP 가 늘어도 그만큼 회복되지는 않는다. 번갈아 입으며 공짜로 회복하는 것을 막는다
    if (m.stat.hp < before) m.hp = Math.min(m.hp, max_hp(m));
    m.rev++;
}
export const max_hp = (m: miner) => Math.max(20, PLAYER_HP + m.stat.hp);
export const max_mana = (m: miner) => MANA + m.stat.mana;
export const max_stamina = (m: miner) => STAMINA + m.stat.stamina;

/** 입은 장비의 평균 위력. 빈칸은 0으로 친다 */
export const fit_of = (m: miner) => Math.round(worn(m).reduce((n, g) => n + power_of(g), 0) / SLOTS.length);
export function give_item(s: lantern_state, m: miner, item: Omit<gear, 'uid' | 'deep'> & { deep?: number }) {
    const g: gear = { deep: 1, ...item, uid: `g${s.seq++}` };
    // 깊이만 내려가서 좋은 장비를 줍게 두면 옆으로 돌아볼 이유가 없다. 지금 입은 것보다 조금씩만 앞선다
    g.deep = Math.max(1, Math.min(g.deep, fit_of(m) + GEAR_STEP + g.rarity * (def_of(g.id).unique ? 2 : 1)));
    if (!m.found.includes(g.id)) {
        m.found.push(g.id);
        s.learned.push({ player: m.id, item: g.id });
        s.events.push({ e: 'memory', x: m.x, y: m.y, id: m.id, k: g.id });
    }
    let fits = m.bag.length < BAG_MAX;
    if (!fits) {
        // 전투 중에는 가방을 정리할 틈이 없다. 안 입는 것 중 가장 낮은 등급을 대신 바꿔 좋은 것을 놓치지 않게 한다
        const spare = m.bag.filter((x) => !m.sets.some((set) => SLOTS.some((k) => set[k] === x.uid))).sort((a, b) => +!!def_of(a.id).unique - +!!def_of(b.id).unique || a.rarity - b.rarity || power_of(a) - power_of(b))[0];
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
        if (def_of(g.id).unique) m.charge[g.id] ??= def_of(g.id).unique!.need;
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
        held: 0, free: 0, snared: false, home: true, leaving: 0, away_for: 0, played: 0, bleed: 0, revive: 0, chill: 0, venom: 0, shield: 0, shield_left: 0,
        ore: p.bank ?? 0, wood: 0, gel: 0, crystal: 0, torches: START_TORCHES, potions: 1,
        bag: [], sets: Array.from({ length: SETS }, () => ({})), set: 0, swap: 0, cooldowns: {},
        found: [...(p.found ?? [])], stat: total_stats([], []), might: 1, guard: 1, rev: 0,
        run: false, stamina: STAMINA, tired: false, mana: MANA, tier: 0, auto: { fight: true, use: true }, doing: null, near: '', still: 0, moved: 0, digs: 0,
        immune: 0, veil: 0, haste: 0, sun: 0, charge: {}, fate: { kinds: [], themes: ['cave'], rest: 0, curses: [] }, stats: { damage: 0, dug: 0, rescued: 0, kills: 0 },
        build: 0, build_wait: 0, lamp: 0, lamps: 1, mood: '', mood_left: 0, say_wait: 0, dress: '', alarm: false,
    };
    s.miners.push(m);
    for (const id of ['w_pick', ...(KITS[p.kit ?? -1]?.gear ?? ['t_bomb'])]) give_item(s, m, { id, rarity: 0, level: 0, deep: s.first });
    m.hp = max_hp(m);
    place(s, m, s.miners.length - 1, s.last);
}
/** 기둥이나 벽에 끼지 않게 불 곁의 빈칸에 세운다 */
function place(s: lantern_state, m: miner, i: number, at: point) {
    m.x = at.x; m.y = at.y;
    walk(s.tiles, m, Math.cos(i * Math.PI / 2), Math.sin(i * Math.PI / 2), 1.3);
}

export function create_lantern(players: seat[], ctx: game_ctx, first = 1): lantern_state {
    const camp = { x: HALF + 7.5, y: 7.5 };
    const s: lantern_state = {
        phase: 'play', cleared: first - 1, deepest: first, time: 0, total: 0, tiles: new grid(NONE), ver: 0, cracks: {}, known: new grid(UNKNOWN), miners: [], mobs: [], torches: [], camp, last: camp, big: first - 1, tombs: [], echoes: [],
        rooms: new Map(), promises: new Map(), hearths: [], vaults: [], chests: [], finds: [], traps: [], shots: [], zones: [], props: [], towers: [], carts: [], forts: [], gems: [], rails: new Map(), scene: null, goal: null, plan: {}, first,
        crowd: players.length, crowd_max: players.length, path: new Map(), path_at: 0, dim_at: 0, glints: [], seq: 1, seen: new Set(), lit: new Set(), changed: [], events: [], learned: [],
    };
    const key = room_at(camp), at = room_spot(key);
    carve_room(ctx.rng, s.tiles, { kind: 'camp', theme: 'cave', floor: first, bounty: 1, ...at });
    s.rooms.set(key, { kind: 'camp', theme: 'cave', floor: first, curses: [] });
    for (const p of players) add_miner(s, p);
    s.events = [];
    look(s, ctx.rng);
    return s;
}

// ---- 그때그때 생기는 방 ----

export const floor_at = (s: { first: number }, p: point) => s.first + Math.floor(p.y / BAND_H);
export const theme_at = (s: lantern_state, p: point): theme => s.rooms.get(room_at(p))?.theme ?? 'cave';
const cursed = (s: lantern_state, p: point, c: curse) => !!s.rooms.get(room_at(p))?.curses.includes(c);
const pick = <T>(rng: rng, list: T[]) => list[Math.floor(rng() * list.length)];
export function set_tile(s: lantern_state, i: number, t: number) { s.tiles.set(i, t); s.ver++; }

/** 큰 화로의 보스. 20층마다 페이즈가 있는 상위 보스가 나온다 */
export function plan_boss(s: lantern_state, rng: rng, floor: number) { return s.plan[floor] ??= floor % (BOSS_EVERY * 2) === 0 ? 'boss_warden' : rng() < 0.5 ? 'boss_slime' : 'boss_furnace'; }

/** 벽 너머에 무엇이 있을지 정한다. 벽 앞에 선 사람의 운과 파는 방향이 가중치를 바꾼다 */
function foresee(s: lantern_state, rng: rng, key: number, by: miner): promise {
    const known = s.promises.get(key);
    if (known) return known;
    const row = Math.floor(key / 1024), floor = s.first + row, here = room_at(by), down = row > Math.floor(here / 1024), f = by.fate;
    const taken = (k: number) => [s.rooms.get(k)?.kind, s.promises.get(k)?.kind].includes('great');
    let kind: room_kind = 'great';
    if (floor % BOSS_EVERY || Array.from({ length: GREAT_APART * 2 + 1 }, (_, i) => key + i - GREAT_APART).some(taken)) {
        const odds = (Object.keys(KINDS) as room_kind[]).map((k) => {
            const d = KINDS[k];
            // 첫 두 층은 배우는 곳이다. 둥지나 보스가 바로 나오면 아무것도 모르고 죽는다
            if ((floor <= 2 && ['nest', 'gauntlet', 'vault', 'shaft', 'fort'].includes(k)) || (floor < 5 && k === 'lair') || (k === 'shaft' && drop_limit(s, floor) <= floor)) return 0;
            // 쉴 곳이 오래 안 나오면 점점 잘 나온다
            return d.weight * (down ? d.down : d.side) * (f.kinds.includes(k) ? 0.3 : 1) * (k === 'shelter' ? 1 + Math.max(0, f.rest - 3) * 0.6 : 1) * (['nest', 'lair', 'gauntlet'].includes(k) ? 1 + floor / 60 : 1);
        });
        let roll = rng() * odds.reduce((a, b) => a + b, 0);
        kind = (Object.keys(KINDS) as room_kind[])[Math.max(0, odds.findIndex((o) => (roll -= o) < 0))];
    }
    const now = s.rooms.get(here)?.theme ?? 'cave', fresh = (Object.keys(THEMES) as theme[]).filter((t) => t !== now && !f.themes.slice(-3).includes(t) && (floor > EASY_FLOOR || MILD.includes(t)));
    const p: promise = { kind, theme: rng() < THEME_STAY || !fresh.length ? now : pick(rng, fresh) };
    s.promises.set(key, p);
    return p;
}

/** 벽을 부수거나 눈길이 닿은 순간 방이 생긴다. 내용물은 그때 연 사람의 운으로 정해진다 */
export function open_room(s: lantern_state, rng: rng, key: number, by: miner, loud = false, kind?: room_kind) {
    const p = foresee(s, rng, key, by), at = room_spot(key), floor = s.first + Math.floor(key / 1024), f = by.fate;
    if (kind) p.kind = kind;
    s.promises.delete(key);
    if (floor >= CURSE_FLOOR && rng() < CURSE_ODDS) {
        const fresh = (Object.keys(CURSES) as curse[]).filter((c) => !f.curses.includes(c)), c = pick(rng, fresh);
        f.curses = [...f.curses, c].slice(-Math.min(CURSES_MAX, 1 + Math.floor(floor / 40)));
        s.events.push({ e: 'curse', x: by.x, y: by.y, id: by.id, k: c });
    }
    const has = (c: curse) => f.curses.includes(c), crowd = near_crowd(s, by);
    const made = carve_room(rng, s.tiles, { kind: p.kind, theme: p.theme, floor, bounty: 1 + f.curses.length * 0.12 + (has('thorn') ? 0.6 : 0), ...at });
    s.rooms.set(key, { kind: p.kind, theme: p.theme, floor, curses: [...f.curses] });
    s.ver++; s.path_at = 0;
    f.kinds = [...f.kinds, p.kind].slice(-4); f.themes = [...f.themes, p.theme].slice(-6); f.rest = p.kind === 'shelter' || p.kind === 'great' ? 0 : f.rest + 1;
    s.chests.push(...made.chests.map((c) => ({ ...c, open: false, found: false })));
    s.finds.push(...made.finds); s.traps.push(...made.traps);
    if (has('thorn') && p.kind !== 'great' && p.kind !== 'lair') for (let i = 0; i < 3 && made.free.length; i++) s.traps.push({ kind: 'spike', ...made.free.splice(Math.floor(rng() * made.free.length), 1)[0], found: false, rest: 0 });
    if (made.vault) s.vaults.push({ ...made.vault, floor });
    if (made.cart) make_cart(s, rng, made.cart);
    for (const i of made.rails) s.rails.set(i, 0);
    if (made.fort) make_fort(s, made.fort);
    if (made.hearth) {
        const big = p.kind === 'great', guard = big ? add_mob(s, plan_boss(s, rng, floor), { x: made.hearth.x, y: made.hearth.y - 2.5 }, crowd).id : null;
        s.hearths.push({ ...made.hearth, floor, progress: 0, lit: false, found: false, woke: false, big, guard });
    }
    if (p.kind === 'den') add_mob(s, 'ogre', made.middle, crowd);
    if (p.kind === 'lair') add_mob(s, rng() < 0.5 ? 'boss_slime' : 'boss_furnace', made.middle, crowd);
    // 폭탄으로 터뜨려 열면 안에 있던 것들이 깨어 있다
    const spots = made.free.filter((q) => gap(q, by) > 5 && (!made.hearth || gap(q, made.hearth) > 4));
    // 혼자면 보스 방에 졸개를 두지 않는다. 지는 까닭이 보스가 아니라 등 뒤의 슬라임이 되어 버린다
    const count = p.kind === 'great' && crowd === 1 ? 0 : Math.round((2 + Math.min(5, floor * 0.08) + rng() * 2.6) * KINDS[p.kind].mobs * (1 + (crowd - 1) * 0.35) * (crowd === 1 ? SOLO_CROWD : 1) * (has('crowd') ? 1.5 : 1) * (p.theme === 'ruin' ? RUIN_CROWD : 1));
    for (let i = 0; i < count && spots.length; i++) {
        const kinds = CROWD[p.theme].filter((k) => floor > 2 || GENTLE.includes(k));
        add_mob(s, pick(rng, kinds), spots.splice(Math.floor(rng() * spots.length), 1)[0], crowd, loud && rng() < 0.7);
    }
    s.events.push({ e: 'room', x: by.x, y: by.y, id: by.id, k: p.kind });
    return made;
}
function reach(s: lantern_state, rng: rng, i: number, by: miner, loud = false) { if (i >= 0 && s.tiles.get(i) === NONE) open_room(s, rng, room_of(i), by, loud); }

/** 옆방과 맞닿은 벽에 다가가면 너머가 정해지고, 그때부터 낌새가 새어 나온다 */
function borders(m: point) {
    const at = room_spot(room_at(m)), key = room_at(m), x = m.x - at.x, y = m.y - at.y;
    return ([[x, key - 1], [ROOM - x, key + 1], [y, key - 1024], [ROOM - y, key + 1024]] as const).filter(([far, k]) => far <= BORDER_RANGE && k >= 0).map(([, k]) => k);
}
/** 안 켠 큰 화로는 떨어져서 지나칠 수 없다 */
const drop_limit = (s: lantern_state, floor: number) => { const gate = Math.ceil(floor / BOSS_EVERY) * BOSS_EVERY; return gate > s.big ? gate : gate + BOSS_EVERY; };

function prune(s: lantern_state) {
    if (s.rooms.size <= ROOMS_MAX) return;
    const keep = new Set([...s.miners, s.camp, s.last, ...s.hearths.filter((h) => h.lit), ...s.finds.filter((f) => f.kind === 'unique')].map(room_at));
    const far = (key: number) => { const c = room_spot(key), p = { x: c.x + 8, y: c.y + 8 }; return Math.min(...s.miners.map((m) => gap(m, p))); };
    const gone = new Set([...s.rooms.keys()].filter((k) => !keep.has(k)).sort((a, b) => far(b) - far(a)).slice(0, s.rooms.size - ROOMS_KEEP)), stay = (p: point) => !gone.has(room_at(p));
    for (const k of gone) { s.rooms.delete(k); s.tiles.rooms.delete(k); s.known.rooms.delete(k); }
    s.finds = s.finds.filter(stay); s.traps = s.traps.filter(stay); s.chests = s.chests.filter(stay); s.mobs = s.mobs.filter((o) => stay(o) && stay(o.home)); s.hearths = s.hearths.filter(stay); s.torches = s.torches.filter(stay); s.tombs = s.tombs.filter(stay); s.vaults = s.vaults.filter((v) => stay(v.plates[0]));
    s.towers = s.towers.filter(stay); s.carts = s.carts.filter(stay); s.forts = s.forts.filter(stay); s.gems = s.gems.filter(stay);
    for (const i of s.rails.keys()) if (gone.has(room_of(i))) s.rails.delete(i);
    for (const i of Object.keys(s.cracks)) if (gone.has(room_of(+i))) delete s.cracks[+i];
    s.promises.clear(); s.ver++;
}

/**
 * 세기는 '장비 위력 - 그 층'의 차이로만 정한다. 층에 비례해 키우면 깊을수록 차이가 묻혀서, 장비 없이 내려가도 어느새 견딜 만해진다.
 * 이렇게 하면 1층이든 1000층이든 모자란 만큼 똑같이 버겁고 숫자도 끝없이 커지지 않는다
 */
const DEAL_STEP = 1.1, TAKE_STEP = 1.09, BEHIND = 30, AHEAD = 6;
const lead = (power: number, floor: number) => Math.max(-BEHIND, Math.min(AHEAD, power - floor));
export const deal_rate = (power: number, floor: number) => DEAL_STEP ** lead(power, floor);
export const take_rate = (power: number, floor: number) => TAKE_STEP ** -lead(power, floor);
export const hp_scale = (floor: number) => 1 + Math.min(1.5, (floor - 1) * 0.02);
export const damage_scale = (floor: number) => 1 + Math.min(1, (floor - 1) * 0.01);
/** 장비 값도 깊이 따라 오르므로 광석도 그만큼 많이 나온다 */
const wealth = (floor: number) => 1 + (floor - 1) * 0.02;

export function add_mob(s: lantern_state, kind: mob_kind, at: point, crowd: number, awake = false) {
    const boss = is_boss(kind), floor = floor_at(s, at), hp = Math.round(MOBS[kind].hp * hp_scale(floor) * (boss ? BOSS_HP[Math.min(crowd, 4) - 1] : (1 + (crowd - 1) * 0.45) * (cursed(s, at, 'thick') ? 1.4 : 1)));
    const o: mob = { id: s.seq++, kind, x: at.x, y: at.y, hp, max: hp, damage: Math.round(MOBS[kind].damage * damage_scale(floor) * (boss ? boss_damage(crowd) : 1)), awake, cooldown: 0, frozen: 0, hurt: {}, act: 2.5, next: 0, mark: null, stun: 0, shield: 0, raised: 0, chase: null, crowd, home: { x: at.x, y: at.y }, floor, phase: 1, tell: null, idle: 0, slow: 0 };
    s.mobs.push(o);
    return o;
}

// ---- 드나드는 사람 ----

/** 잠깐 끊긴 사람은 난이도에 넣는다. 보스 앞에서 창을 닫았다 들어오면 혼자용 보스가 나오던 틈을 막는다 */
const counted = (m: miner) => !m.away || (m.away_for < GONE_S && m.played >= PLAYED_S);
const crowd_of = (s: lantern_state) => Math.max(1, s.miners.filter(counted).length);
/** 난이도는 둘레에 있는 사람 수만 본다. 반대쪽으로 파 들어간 사람은 혼자 몫의 위험을 만난다 */
const near_crowd = (s: lantern_state, at: point) => Math.max(1, s.miners.filter((m) => counted(m) && gap(m, at) <= LOCAL).length);
export function leave_miner(s: lantern_state, m: miner) {
    if (m.away || m.leaving > 0) return;
    m.dx = m.dy = 0; m.attack = m.use = false;
    m.leaving = LEAVE_S;
}
export function return_miner(m: miner) { m.away = false; m.leaving = 0; m.away_for = 0; }
function run_presence(s: lantern_state, dt: number) {
    for (const m of s.miners) {
        if (m.leaving > 0 && (m.leaving -= dt) <= 0) { m.leaving = 0; m.away = true; }
        if (m.away) m.away_for += dt; else { m.away_for = 0; m.played += dt; }
    }
    s.crowd = crowd_of(s); s.crowd_max = Math.max(s.crowd_max, s.crowd);
    // 도중에 사람이 늘면 깨어 있는 보스도 그만큼 세진다. 줄 때는 깎아 주지 않는다. 잠든 보스는 깰 때 정한다
    for (const o of s.mobs) if (is_boss(o.kind) && o.awake) {
        const now = near_crowd(s, o.home);
        if (now <= o.crowd) continue;
        const rate = BOSS_HP[Math.min(now, 4) - 1] / BOSS_HP[Math.min(o.crowd, 4) - 1];
        o.hp = Math.round(o.hp * rate); o.max = Math.round(o.max * rate);
        o.damage = Math.round(o.damage * boss_damage(now) / boss_damage(o.crowd));
        o.crowd = now;
    }
}
function wake_boss(s: lantern_state, o: mob) {
    o.awake = true;
    // 만들 때가 아니라 마주친 지금의 사람 수로 체력을 정한다
    if (o.hp === o.max) { const now = near_crowd(s, o.home), hp = Math.round(MOBS[o.kind].hp * hp_scale(o.floor) * BOSS_HP[Math.min(now, 4) - 1]); o.hp = o.max = hp; o.damage = Math.round(MOBS[o.kind].damage * damage_scale(o.floor) * boss_damage(now)); o.crowd = now; }
    s.events.push({ e: 'boss_wake', x: o.x, y: o.y, id: 'all' });
    log(s, 'boss', o, null, o.floor, o.kind);
}

// ---- 빛과 시야 ----

/** 화면 옆 기록 창에 한 줄 남긴다. 멀리 있는 동료도 무슨 일이 있었는지 알 수 있게 모두에게 보낸다 */
export const log = (s: lantern_state, k: string, at: point, who: miner | null, n = 0, w = '') => { s.events.push({ e: 'log', x: at.x, y: at.y, id: who?.id ?? 'all', k, n, w }); };

export const active = (s: lantern_state) => s.miners.filter((m) => m.status === 'ok' && !m.away);
const merged = (s: lantern_state, m: miner) => active(s).some((o) => o !== m && gap(o, m) <= MERGE_RANGE && clear_line(s.tiles, m, o));
export const light_of = (m: miner, together: boolean) => Math.max(together ? LIGHT_MERGED : LIGHT_ALONE, m.lamp > 0 ? LAMP_LIGHT : 0) * (1 + m.stat.light / 100);
/** 밝힌 화로는 처음의 모닥불과 똑같은 쉼터가 된다 */
export const homes = (s: lantern_state): point[] => [s.camp, ...s.hearths.filter((h) => h.lit)];
export const is_home = (s: lantern_state, p: point) => homes(s).some((h) => gap(h, p) <= HOME_RANGE);
export const close_by = (s: lantern_state, p: point, far = NEAR) => s.miners.some((m) => !m.away && gap(m, p) <= far);
export const torch_light = (s: lantern_state, t: point & { tier: number }) => TORCHES[t.tier].light * (t.tier === 0 && theme_at(s, t) === 'water' ? WET : 1);
const dimmed = (s: lantern_state, p: point) => (cursed(s, p, 'dim') ? 0.8 : 1);
type lamp = point & { r: number; of: object };
const fixed_lights = (s: lantern_state): lamp[] => [...homes(s).map((h) => ({ x: h.x, y: h.y, r: LIGHT_CAMP, of: h })), ...s.torches.map((t) => ({ x: t.x, y: t.y, r: torch_light(s, t) * dimmed(s, t), of: t })), ...s.props.filter((p) => p.kind === 'flare').map((p) => ({ x: p.x, y: p.y, r: LIGHT_FLARE, of: p })), ...active(s).filter((m) => m.sun > 0).map((m) => ({ x: m.x, y: m.y, r: LIGHT_SUN, of: {} })), ...s.forts.filter((f) => f.state === 'fight').map((f) => ({ x: f.x, y: f.y, r: FORT_LIGHT, of: f }))];
/** 등에 멘 등불은 곁의 동료까지 지켜 준다. 놓인 불빛이 아니라서 어둠광석을 바래게 하지 않는다 */
const lamp_near = (s: lantern_state, m: miner) => active(s).some((o) => o.lamp > 0 && (o === m || (gap(o, m) <= LAMP_LIGHT / 2 && clear_line(s.tiles, o, m))));
/** 어둠광석을 바래게 하지는 않는다. 어디에 피었는지는 고를 수 없어서 억울해진다 */
const blooms = (s: lantern_state) => s.finds.filter((f) => f.kind === 'bloom').map((f): lamp => ({ x: f.x, y: f.y, r: BLOOM_LIGHT, of: f }));
const sees = (s: lantern_state, p: point) => s.seen.has(tile_at(p.x, p.y));

function learn_tile(s: lantern_state, i: number) { const t = s.tiles.get(i); if (t !== NONE && s.known.get(i) !== t) { s.known.set(i, t); s.changed.push(i); } }

/** 놓인 불빛은 벽이 바뀔 때만 다시 살핀다. 불빛이 넓어져서 매번 살피면 횃불이 늘수록 서버가 바쁘다 */
const shone = new WeakMap<object, { ver: number; r: number; tiles: number[] }>();
function shine(s: lantern_state, l: lamp) {
    const old = shone.get(l.of);
    if (old && old.ver === s.ver && old.r === l.r) return old.tiles;
    const bright = new Set(around(l, l.r).filter((i) => clear_line(s.tiles, l, center(i))));
    // 빛은 모퉁이를 조금 돌아 들어간다. 곧은 선만 보면 횃불 바로 옆 모서리에서도 피가 닳아 억울하다
    const far = new Map([[tile_at(l.x, l.y), 0]]), reach_to = l.r * BEND;
    for (const [i, d] of far) {
        bright.add(i);
        if (d + 1 > reach_to) continue;
        for (const n of [i - 1, i + 1, i - MAP_W, i + MAP_W]) { if (s.tiles.get(n) === FLOOR) { if (!far.has(n)) far.set(n, d + 1); } else if (n >= 0 && s.tiles.get(n) !== NONE) bright.add(n); }
    }
    const tiles = [...bright];
    shone.set(l.of, { ver: s.ver, r: l.r, tiles });
    return tiles;
}

function look(s: lantern_state, rng: rng) {
    s.seen.clear(); s.lit.clear();
    const team = active(s), still = fixed_lights(s).filter((l) => close_by(s, l));
    for (const l of still) for (const i of shine(s, l)) {
        s.seen.add(i); s.lit.add(i);
        // 횃불로 비추면 안전한 대신 평범한 광석이 된다. 어둠을 무릅쓰거나 둘이 붙어 등불로만 캐야 제값을 한다
        if (s.tiles.get(i) === GLOOM) { set_tile(s, i, ORE); s.events.push({ e: 'fade', ...center(i) }); }
    }
    for (const b of blooms(s)) if (close_by(s, b) && s.known.get(tile_at(b.x, b.y)) === FLOOR) for (const i of shine(s, b)) { s.seen.add(i); s.lit.add(i); }
    for (const l of [...team.map((m) => ({ x: m.x, y: m.y, r: light_of(m, merged(s, m)) * dimmed(s, m) })), ...s.shots.filter((b) => b.owner).map((b) => ({ x: b.x, y: b.y, r: LIGHT_SHOT }))]) for (const i of around(l, l.r)) if (!s.seen.has(i) && clear_line(s.tiles, l, center(i))) s.seen.add(i);
    // 눈길이 닿은 곳이 아직 없는 방이면 지금 만든다. 가까운 사람이 연 것으로 친다
    for (const i of s.seen) if (s.tiles.get(i) === NONE && team.length) { const c = center(i); reach(s, rng, i, team.reduce((a, b) => (gap(b, c) < gap(a, c) ? b : a))); }
    for (const i of s.seen) learn_tile(s, i);
    s.glints = s.glints.filter((i) => s.tiles.get(i) === GLOOM);
    if (s.total >= s.dim_at) { s.dim_at = s.total + DIM_REFRESH_S; look_far(s, rng); }
    for (const p of [...s.hearths, ...s.chests, ...s.finds, ...s.traps]) if (!p.found && sees(s, p)) {
        p.found = true;
        // 큰 발견만 적는다. 버섯까지 적으면 정작 중요한 줄이 묻힌다
        const what = 'big' in p ? 'hearth' : 'open' in p ? 'chest' : 'kind' in p && ['safe', 'giant', 'switch', 'shaft'].includes(p.kind) ? p.kind : '', by = team.length ? team.reduce((a, b) => (gap(b, p) < gap(a, p) ? b : a)) : null;
        if (what && by) log(s, 'spot', p, by, 0, what);
    }
}

function look_far(s: lantern_state, rng: rng) {
    s.glints = [...new Set(active(s).flatMap((m) => around(m, GLINT_RANGE).filter((i) => s.tiles.get(i) === GLOOM)))];
    for (const m of active(s)) {
        for (const i of around(m, DIM_SIGHT + (wears(m, 'h_goggles') ? 6 : 0))) if (s.known.get(i) === UNKNOWN && clear_line(s.tiles, m, center(i))) { reach(s, rng, i, m); learn_tile(s, i); }
        for (const k of borders(m)) if (!s.rooms.has(k)) foresee(s, rng, k, m);
    }
}

// ---- 피해 ----

export function share(s: lantern_state, what: 'ore' | 'wood' | 'gel', amount: number, effort: Record<string, number>, at: point) {
    if (!amount) return;
    if (what === 'ore') amount *= wealth(floor_at(s, at)) * (cursed(s, at, 'dim') ? 1.6 : 1);
    if (what === 'gel' && cursed(s, at, 'split')) amount *= 2;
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

export function hurt_mob(s: lantern_state, rng: rng, o: mob, amount: number, by: miner, element: element, blow: blow = '') {
    if (o.hp <= 0) return;
    const team = merged(s, by) ? TOGETHER_DAMAGE : 1, chain = find_combo(o, element, blow);
    let rate = deal_rate(by.might, o.floor) * (1 + by.stat.attack / 100) * foil(element, o) * team * (MOBS[o.kind].armor && blow !== 'heavy' ? GOLEM_ARMOR : 1) * (o.shield || o.tell?.k === 'phase' ? SHIELD_RATE : 1) * (o.stun > 0 ? STUN_RATE : 1);
    if (chain) {
        const pair = o.mark!.by !== by.id;
        rate *= COMBOS[chain].rate * (pair ? COMBO_TEAM : 1);
        o.mark = null; o.frozen = 0;
        s.events.push({ e: 'combo', x: o.x, y: o.y, k: chain, n: pair ? 1 : 0 });
        if (chain === 'steam') for (const x of [...s.mobs]) if (x !== o && gap(x, o) <= 2.4) hurt_mob(s, rng, x, amount * 0.8, by, 'none');
    }
    const dealt = Math.min(o.hp, Math.max(1, Math.round(amount * rate)));
    o.hp -= dealt;
    if (is_boss(o.kind) && !o.awake) wake_boss(s, o);
    o.awake = true;
    o.hurt[by.id] = (o.hurt[by.id] ?? 0) + dealt;
    by.stats.damage += dealt;
    s.events.push({ e: 'hit', x: o.x, y: o.y, n: dealt, k: o.shield ? 'shield' : foil(element, o) > 1 ? 'weak' : undefined, m: o.id });
    if (o.hp > 0) return;
    const d = MOBS[o.kind], boss = is_boss(o.kind), luck = (m: miner) => (1 + m.stat.luck / 100) * (cursed(s, o, 'swift') ? 1.8 : 1);
    s.mobs = s.mobs.filter((x) => x !== o);
    if (o.kind === 'pillar') { s.events.push({ e: 'pillar', x: o.x, y: o.y }); drop_shield(s, o); return; }
    by.stats.kills++;
    s.events.push({ e: boss ? 'boss_down' : 'kill', x: o.x, y: o.y, k: o.kind });
    if (boss || o.kind === 'ogre') log(s, 'slain', o, by, 0, o.kind);
    for (const m of s.miners) if (o.hurt[m.id]) { gain_charge(s, m, 'kill', boss ? 10 : 1); m.mana = Math.min(max_mana(m), m.mana + MANA_KILL * (cursed(s, o, 'crowd') ? 3 : 1)); if (wears(m, 'r_leech')) heal(s, m, 4); }
    share(s, 'ore', d.ore * (!boss && cursed(s, o, 'thick') ? 2 : 1), o.hurt, o);
    share(s, 'gel', d.gel, o.hurt, o);
    // 전리품은 각자 따로 굴린다. 하나를 두고 다투면 협동이 깨진다
    for (const m of s.miners.filter((x) => x.status !== 'dead' && !x.away && gap(x, o) <= LOCAL * 1.5)) {
        drop_unique(s, rng, m, o, UNIQUE_ODDS[boss ? 'boss' : 'mob'] * luck(m) * (o.kind === 'boss_warden' ? 3 : 1));
        if (boss) drop_costume(s, rng, m, COSTUME_ODDS.boss);
        if (o.kind === 'ogre') give_item(s, m, roll_item(rng, floor_at(s, o), m.stat.luck, { least: 1 }));
        if (boss) { m.crystal += 2; give_item(s, m, o.kind === 'boss_slime' && rng() < 0.35 ? { id: 'h_crown', rarity: 2, level: 0, deep: floor_at(s, o) } : roll_item(rng, floor_at(s, o), m.stat.luck, { least: o.kind === 'boss_warden' ? 2 : 1 })); }
        else if (rng() < DROP_ODDS * luck(m)) give_item(s, m, roll_item(rng, floor_at(s, o), m.stat.luck));
    }
    if (boss) { s.mobs = s.mobs.filter((x) => gap(x, o) > BOSS_LEASH); s.shots = s.shots.filter((x) => x.owner); s.zones = []; for (const m of s.miners) let_go(m); }
    else {
        if (cursed(s, o, 'ember')) { s.zones.push({ x: o.x, y: o.y, r: 1.7, left: 0.9, total: 0.9, damage: 8 * damage_scale(o.floor), element: 'fire' }); if (rng() < 0.05) gain_crystal(s, o); }
        // 갈라진 작은 것은 다시 갈라지지 않는다
        if (cursed(s, o, 'split') && o.max >= MOBS[o.kind].hp) for (let i = 0; i < 2; i++) { const c = add_mob(s, 'slime', { x: o.x, y: o.y }, 1, true); c.hp = c.max = Math.max(1, Math.round(MOBS.slime.hp * 0.3 * (1 + o.floor * 0.02))); c.cooldown = 0.6; }
    }
}
function let_go(m: miner) { m.held = 0; m.snared = false; m.free = 0; }

/** 기둥이 모두 부서지면 보스가 쓰러져 한참 무방비가 된다 */
function drop_shield(s: lantern_state, near: point, stun = STUN_S) {
    const boss = s.mobs.filter((o) => o.shield).sort((a, b) => gap(a, near) - gap(b, near))[0];
    if (!boss || s.mobs.some((o) => o.kind === 'pillar' && gap(o, boss) <= BOSS_LEASH * 2)) return;
    boss.shield = 0; boss.chase = null; boss.stun = stun;
    if (stun) s.events.push({ e: 'stun', x: boss.x, y: boss.y, id: 'all' });
}

/** 유니크는 시간이 아니라 한 일로 다시 찬다. 입고 있어야 찬다 */
function gain_charge(s: lantern_state, m: miner, what: charge, n = 1) {
    for (const g of worn(m)) {
        const u = def_of(g.id).unique;
        if (!u || u.charge !== what || m.charge[g.id] >= u.need) continue;
        m.charge[g.id] = Math.min(u.need, (m.charge[g.id] ?? 0) + n);
        if (m.charge[g.id] >= u.need) s.events.push({ e: 'charged', x: m.x, y: m.y, id: m.id, k: g.id });
    }
}
/** 유니크는 가방에 바로 넣지 않고 빛기둥과 함께 떨어뜨린다. 주인만 주울 수 있어 다투지 않는다 */
export function drop_unique(s: lantern_state, rng: rng, m: miner, at: point, odds: number) {
    if (rng() >= odds) return;
    const left = UNIQUES.filter((id) => !m.bag.some((g) => g.id === id) && !s.finds.some((f) => f.item === id && f.owner === m.id));
    if (!left.length) return;
    const p = { x: at.x, y: at.y };
    walk(s.tiles, p, rng() - 0.5, rng() - 0.5, 0.7);
    s.finds.push({ ...make_find('unique', p), found: true, item: pick(rng, left), owner: m.id });
    s.events.push({ e: 'unique', ...p, id: 'all', k: s.finds.at(-1)!.item });
    log(s, 'unique', p, m, 0, s.finds.at(-1)!.item);
}

function hurt_miner(s: lantern_state, m: miner, amount: number, element: element, from?: mob, rng?: rng) {
    if (m.status !== 'ok' || m.away) return;
    if (m.immune > 0) { s.events.push({ e: 'block', x: m.x, y: m.y, n: 0, id: m.id }); return; }
    if (from && rng && wears(m, 's_thorn')) hurt_mob(s, rng, from, amount * 1.5, m, 'none');
    const resist = element === 'none' ? 0 : m.stat[element];
    let hit = amount * take_rate(m.guard, floor_at(s, m)) * (1 - m.stat.armor / 100) * (1 - resist / 200) * (wears(m, 's_stone') ? 1 - Math.min(0.32, m.still * 0.08) : 1);
    const blocked = Math.min(m.shield, hit);
    m.shield -= blocked; hit -= blocked;
    m.hp -= hit;
    // 맞으면 살짝 밀려난다. 맞은 방향이 몸으로 느껴진다. 보스는 빼 둔다. 피하던 길에서 밀려나 장판을 밟는 것은 억울하다
    if (from && hit > 0 && !is_boss(from.kind)) walk(s.tiles, m, m.x - from.x, m.y - from.y, 0.22);
    if (element === 'ice') m.chill = HEX_S;
    if (element === 'poison') m.venom = HEX_S;
    s.events.push({ e: hit > 0 ? 'hurt' : 'block', x: m.x, y: m.y, n: Math.round(hit), id: m.id });
}

// ---- 채굴 ----

export function wake(s: lantern_state, at: point, range: number) { for (const o of s.mobs) if (!is_boss(o.kind) && gap(o, at) <= range) o.awake = true; }

export function break_tile(s: lantern_state, rng: rng, i: number, by: miner, loud = false) {
    reach(s, rng, i, by, loud);
    const t = s.tiles.get(i), at = center(i);
    if (!DIG_HITS[t]) return;
    set_tile(s, i, FLOOR);
    delete s.cracks[i];
    by.stats.dug++;
    gain_charge(s, by, 'dig');
    if (cursed(s, at, 'hungry') && rng() < 0.02) gain_torch(s, by, at);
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
    if (t === ROOT) share(s, rng() < 0.3 ? 'gel' : 'wood', 1, { [by.id]: 1 }, at);
    if (t === NEST) { share(s, 'gel', 2, { [by.id]: 1 }, at); if (rng() < 0.15) { add_mob(s, 'slime', at, 1, true); s.events.push({ e: 'ambush', ...at }); } }
    if (t === FOSSIL) { if (rng() < 0.3) gain_crystal(s, at); else share(s, 'ore', 7, { [by.id]: 1 }, at); }
    if (t === LAMP) { if (rng() < 0.35) { by.lamps++; by.rev++; s.events.push({ e: 'gain', x: at.x, y: at.y, n: 1, k: 'lamp' }); } else gain_torch(s, by, at); }
    if (t === ODD) open_odd(s, rng, by, at);
    // 수정은 귀해서 쪼개지 않고 모두에게 하나씩 준다
    if (t === CRYSTAL) gain_crystal(s, at);
}
function gain_torch(s: lantern_state, m: miner, at: point, n = 1) { m.torches += n; m.rev++; s.events.push({ e: 'gain', x: at.x, y: at.y, n, k: 'torch' }); }

/** 이상한 벽. 좋은 일이 조금 더 잦아야 다음에도 두드려 본다. 나쁜 일은 모두 보고 피할 틈을 준다 */
function open_odd(s: lantern_state, rng: rng, by: miner, at: point) {
    const good = rng() < ODD_GOOD, roll = rng(), tell = (k: string) => { s.events.push({ e: good ? 'lucky' : 'cursed', ...at, k }); log(s, good ? 'lucky' : 'cursed', at, by, 0, k); };
    if (good) {
        if (roll < 0.35) { tell('ore'); share(s, 'ore', ODD_ORE, { [by.id]: 1 }, at); }
        else if (roll < 0.55) { tell('item'); give_item(s, by, roll_item(rng, floor_at(s, at), by.stat.luck, { least: 1 })); drop_unique(s, rng, by, at, UNIQUE_ODDS.chest); }
        else if (roll < 0.75) { tell('heal'); for (const m of active(s)) if (gap(m, at) <= 8) heal(s, m, 40); }
        else if (roll < 0.9) { tell('torch'); gain_torch(s, by, at, 2); }
        else { tell('crystal'); gain_crystal(s, at); }
        return;
    }
    if (roll < 0.35) { tell('mobs'); for (let i = 0; i < 2 + Math.min(1, s.crowd - 1); i++) { const o = add_mob(s, CROWD[theme_at(s, at)][0], at, 1, true); o.cooldown = 1; } }
    else if (roll < 0.65) { tell('blast'); s.zones.push({ ...at, r: 2.4, left: 1.2, total: 1.2, damage: ODD_BLAST * damage_scale(floor_at(s, at)), element: 'none' }); }
    else if (roll < 0.85) { tell('gas'); for (let i = 0; i < 3; i++) s.zones.push({ x: at.x + Math.cos(i * 2.1) * 1.6, y: at.y + Math.sin(i * 2.1) * 1.6, r: 1.5, left: 1 + i * 0.5, total: 1 + i * 0.5, damage: 6 * damage_scale(floor_at(s, at)), element: 'poison' }); }
    else { tell('dark'); s.torches = s.torches.filter((t) => gap(t, at) > 7); }
}
function gain_crystal(s: lantern_state, at: point) { for (const m of s.miners) if (m.status !== 'dead') { m.crystal++; m.rev++; } s.events.push({ e: 'gain', x: at.x, y: at.y, n: 1, k: 'crystal' }); }

// ---- 채집과 소품 ----

function take_find(s: lantern_state, rng: rng, f: find, by: miner, forced = false) {
    if (f.kind === 'switch') { f.item = 'on'; f.progress = 0; log(s, 'switch', f, by); blast_den(s, rng, by); return; }
    s.finds = s.finds.filter((x) => x !== f);
    if (f.kind === 'giant') { s.events.push({ e: 'break', x: f.x, y: f.y }); spill(s, rng, f, 22 + near_crowd(s, f) * 6, 3, rng() < 0.5 ? 1 : 0, 3); wake(s, f, BOMB_NOISE); log(s, 'giant', f, by); return; }
    if (f.kind === 'unique') { s.events.push({ e: 'claim', x: f.x, y: f.y, id: by.id, k: f.item }); give_item(s, by, { id: f.item!, rarity: 3, level: 0, deep: floor_at(s, f) }); return; }
    const roll = rng();
    s.events.push({ e: f.kind === 'mush' || f.kind === 'bloom' ? 'pick' : f.kind === 'safe' ? 'unlock' : f.kind === 'junk' ? 'rummage' : 'smash', x: f.x, y: f.y, k: f.kind });
    const torch = () => gain_torch(s, by, f), floor = floor_at(s, f);
    switch (f.kind) {
        case 'mush': share(s, 'gel', 1, { [by.id]: 1 }, f); heal(s, by, MUSH_HEAL); break;
        case 'bloom': torch(); break;
        case 'pot': if (roll < 0.4) share(s, 'gel', 1, { [by.id]: 1 }, f); else share(s, 'ore', 3, { [by.id]: 1 }, f); break;
        case 'barrel': share(s, 'wood', 2, { [by.id]: 1 }, f); break;
        case 'crate': if (roll < 0.25) torch(); else share(s, roll < 0.6 ? 'wood' : 'ore', roll < 0.6 ? 1 : 3, { [by.id]: 1 }, f); break;
        case 'junk':
            // 쓰레기는 꽝도 있고 놀라는 일도 있어야 뒤지는 맛이 난다
            if (roll < JUNK_MOB_ODDS) { add_mob(s, CROWD[theme_at(s, f)][0], f, 1, true); s.events.push({ e: 'ambush', x: f.x, y: f.y }); }
            else if (roll < JUNK_MOB_ODDS + JUNK_ITEM_ODDS) give_item(s, by, roll_item(rng, floor, by.stat.luck));
            else if (roll < 0.5) share(s, 'ore', 5, { [by.id]: 1 }, f);
            else if (roll < 0.7) share(s, 'wood', 2, { [by.id]: 1 }, f);
            else if (roll < 0.82) torch();
            else s.events.push({ e: 'dud', x: f.x, y: f.y });
            break;
        case 'keg': s.props.push({ kind: 'bomb', x: f.x, y: f.y, left: forced ? 0.25 : KEG_FUSE_S, power: 3, tick: 0, owner: by.id }); break;
        case 'safe': {
            const team = s.miners.filter((m) => m.status !== 'dead' && !m.away);
            spill(s, rng, f, SAFE_ORE, team.length, 0, 1.8);
            log(s, 'safe', f, by, forced ? 1 : 0);
            // 폭탄으로 따면 빠른 대신 안에 든 장비가 부서진다
            if (forced) { s.events.push({ e: 'charred', x: f.x, y: f.y }); break; }
            for (const m of team) { gain_charge(s, m, 'treasure'); give_item(s, m, roll_item(rng, floor, m.stat.luck, { least: 1 })); drop_unique(s, rng, m, f, UNIQUE_ODDS.safe); drop_costume(s, rng, m, COSTUME_ODDS.safe); }
        }
    }
}

/** 상자보다 뒤, 화로보다 먼저. 한 사람은 한 번에 하나만 만진다. 그대로 둘지 고를 만한 것만 E 를 눌러야 한다 */
const BY_HAND = ['bloom', 'shaft', 'switch'];
function hold_finds(s: lantern_state, rng: rng, hands: miner[], dt: number) {
    const busy = new Map<find, miner[]>();
    for (const m of hands) {
        const close = s.finds.filter((x) => OPEN_S[x.kind] && x.item !== 'on' && gap(x, m) <= USE_RANGE && clear_line(s.tiles, m, x)).sort((a, b) => gap(a, m) - gap(b, m));
        // 눌러야 하는 꽃이 더 가까이 있다고 옆의 금고까지 막으면 왜 안 열리는지 알 수 없다
        const f = close.find((x) => m.use || !BY_HAND.includes(x.kind));
        m.near = close.find((x) => x !== f && BY_HAND.includes(x.kind))?.kind ?? '';
        if (!f) continue;
        busy.set(f, [...(busy.get(f) ?? []), m]);
    }
    for (const f of [...s.finds]) {
        const need = OPEN_S[f.kind], crew = busy.get(f);
        if (!need || (!crew && !f.progress)) continue;
        if (!crew) { f.progress = Math.max(0, f.progress - dt * 0.5); continue; }
        f.progress += (f.kind === 'giant' ? crew.length ** GIANT_CREW : crew.length) * dt;
        if (f.kind === 'giant' && (f.noisy -= dt) <= 0) { f.noisy = 0.4; s.events.push({ e: 'dig', x: f.x, y: f.y }); }
        for (const m of crew) m.doing = { kind: f.kind, rate: f.progress / need };
        if (f.kind === 'safe' && (f.noisy -= dt) <= 0) { f.noisy = SAFE_NOISE_S; wake(s, f, SAFE_NOISE); s.events.push({ e: 'crank', x: f.x, y: f.y }); }
        if (f.progress < need) continue;
        if (f.kind === 'shaft') { f.progress = 0; fall(s, rng, active(s).filter((m) => gap(m, f) <= 2.5), crew[0], f, 2 + Math.floor(rng() * 4)); } else take_find(s, rng, f, crew[0]);
    }
    return new Set([...busy.values()].flat());
}

/** 여러 층 아래로 떨어진다. 구멍은 남아 있어 뒤늦게 따라갈 수도 있다 */
function fall(s: lantern_state, rng: rng, team: miner[], by: miner, hole: find | null, floors: number, damage = 8) {
    const from = hole ?? by, floor = floor_at(s, from);
    let to = hole?.to;
    if (!to) {
        const key = room_at(from) + 1024 * Math.max(1, Math.min(floors, drop_limit(s, floor) - floor));
        if (!s.rooms.has(key)) open_room(s, rng, key, by, false, (s.first + Math.floor(key / 1024)) % BOSS_EVERY ? 'cavern' : undefined);
        to = landing(s, key);
        if (hole) hole.to = to;
    }
    for (const m of team) { m.x = to.x; m.y = to.y; m.dark = 0; m.immune = Math.max(m.immune, 1.5); m.hp = Math.max(1, m.hp - damage); s.events.push({ e: 'fall', x: m.x, y: m.y, id: m.id, n: floor_at(s, to) - floor }); log(s, 'fall', m, m, floor_at(s, to)); }
}
/** 방 한가운데에서 가장 가까운 빈칸. 보스나 화로 위에 떨어지지 않게 비켜 선다 */
function landing(s: lantern_state, key: number): point {
    const at = room_spot(key), mid = { x: at.x + 8, y: at.y + 8 }, free: point[] = [];
    for (let y = 0; y < ROOM; y++) for (let x = 0; x < ROOM; x++) { const p = { x: at.x + x + 0.5, y: at.y + y + 0.5 }; if (!solid(s.tiles, p.x, p.y) && !s.hearths.some((h) => gap(h, p) < 5) && !s.mobs.some((o) => gap(o, p) < 3)) free.push(p); }
    const best = free.sort((a, b) => gap(a, mid) - gap(b, mid))[0];
    if (best) return best;
    for (const i of around(mid, 1.5)) set_tile(s, i, FLOOR);
    return { x: mid.x + 0.5, y: mid.y + 0.5 };
}

function dig(s: lantern_state, rng: rng, m: miner): boolean {
    const sx = Math.abs(m.face_x) > 0.3 ? Math.sign(m.face_x) : 0, sy = Math.abs(m.face_y) > 0.3 ? Math.sign(m.face_y) : 0;
    // 대각선을 볼 때는 바로 옆 벽부터 캔다. 모서리만 뚫리면 몸이 지나가지 못한다
    const aim = [[sx, 0], [0, sy], [sx, sy]].filter(([x, y]) => x || y).filter(([x, y]) => inside(m.x + x * 0.9, m.y + y * 0.9)).map(([x, y]) => tile_at(m.x + x * 0.9, m.y + y * 0.9)).find((i) => { reach(s, rng, i, m); return DIG_HITS[s.tiles.get(i)]; });
    if (aim === undefined) return false;
    const at = center(aim), force = Math.max(0.3, 1 + m.stat.dig / 100), here = tile_at(m.x, m.y), ahead = aim - here, flat = Math.abs(ahead) === 1;
    // 여러 칸을 함께 캐는 무기도 앞의 벽에 닿아 있을 때만 일한다
    for (const i of wears(m, 'w_wide') ? (flat ? [aim - MAP_W, aim + MAP_W] : [aim - 1, aim + 1]) : wears(m, 'w_cross') ? [here - 1, here + 1, here - MAP_W, here + MAP_W].filter((x) => x !== aim) : []) {
        if (i < 0) continue;
        reach(s, rng, i, m);
        if (!DIG_HITS[s.tiles.get(i)] || wall_level(s.tiles.get(i))) continue;
        s.cracks[i] = (s.cracks[i] ?? 0) + force;
        if (s.cracks[i] >= DIG_HITS[s.tiles.get(i)] - 0.001) break_tile(s, rng, i, m);
    }
    burn_lamp(m);
    s.cracks[aim] = (s.cracks[aim] ?? 0) + force;
    wake(s, at, NOISE_RANGE);
    s.events.push({ e: 'dig', x: at.x, y: at.y });
    if (s.cracks[aim] >= DIG_HITS[s.tiles.get(aim)] - 0.001) {
        break_tile(s, rng, aim, m);
        if (wears(m, 'w_axe') && ++m.digs % 5 === 0) for (const i of [aim - 1, aim + 1, aim - MAP_W, aim + MAP_W]) if (i >= 0) break_tile(s, rng, i, m);
    }
    return true;
}

function nearest_mob(s: lantern_state, at: point, range: number) {
    return s.mobs.filter((o) => gap(o, at) <= range + (is_boss(o.kind) ? 0.7 : 0) && sees(s, o) && clear_line(s.tiles, at, o)).sort((a, b) => gap(a, at) - gap(b, at))[0];
}
function push_mob(s: lantern_state, o: mob, from: point, dist: number) { if (!is_boss(o.kind) && o.kind !== 'pillar') walk(s.tiles, o, o.x - from.x, o.y - from.y, dist); }

const smash_near = (s: lantern_state, m: miner, range: number, kinds = SMASH) => s.finds.filter((f) => kinds.includes(f.kind) && gap(f, m) <= range && clear_line(s.tiles, m, f)).sort((a, b) => gap(a, m) - gap(b, m))[0];
function smash(s: lantern_state, rng: rng, m: miner, f: find) { m.face_x = f.x - m.x || m.face_x; m.face_y = f.y - m.y; wake(s, f, NOISE_RANGE); take_find(s, rng, f, m); }
const swing_wait = (m: miner) => SWING_S / Math.max(0.4, 1 + m.stat.swing / 100);
const AUTO_SMASH = SMASH.filter((k) => k !== 'keg');
/** 원거리 무기의 탄. 날아가며 어둠을 비춘다 */
const BULLETS: Record<string, { speed: number; power: number; spread: number[]; pierce: number }> = {
    w_bow: { speed: 13, power: 1, spread: [0], pierce: 1 }, w_wand: { speed: 9, power: 0.95, spread: [0], pierce: 1 }, w_disc: { speed: 10, power: 0.75, spread: [0], pierce: 4 }, w_lance: { speed: 8, power: 0.5, spread: [-0.28, 0, 0.28], pierce: 2 },
};

/** attack 을 누르면 앞의 것을 친다. 누르지 않아도 적이 닿으면 싸우고, 벽에 막히면 캔다 */
function swing(s: lantern_state, rng: rng, m: miner, blocked: boolean) {
    const gun = weapon_of(m), range = RANGED[gun?.id ?? ''] ?? SWING_RANGE, foe = m.attack || m.auto.fight ? nearest_mob(s, m, range) : undefined;
    if (!foe) {
        const prop = m.attack ? smash_near(s, m, SMASH_RANGE) : m.auto.use ? smash_near(s, m, AUTO_SMASH_RANGE, AUTO_SMASH) : undefined;
        if (prop) { m.swing = swing_wait(m); smash(s, rng, m, prop); }
        else if (m.attack) { m.swing = swing_wait(m); dig(s, rng, m); }
        else if (blocked && dig(s, rng, m)) m.swing = swing_wait(m) / (worn(m).map((g) => AUTO_DIG[g.id]).find(Boolean) ?? 1);
        // 부술 수 없는 벽은 깡 소리로 알린다. 아무 반응이 없으면 고장 난 줄 안다
        else if (blocked) { const hard = { x: m.x + Math.sign(m.dx) * 0.9, y: m.y + Math.sign(m.dy) * 0.9 }; if (solid(s.tiles, hard.x, hard.y)) { m.swing = swing_wait(m); s.events.push({ e: 'clank', x: m.x + Math.sign(m.dx) * 0.5, y: m.y + Math.sign(m.dy) * 0.5, id: m.id }); } }
        return;
    }
    m.swing = swing_wait(m);
    burn_lamp(m);
    const d = gap(foe, m) || 1, element = gun ? def_of(gun.id).element : 'none', blow: blow = HEAVY.includes(gun?.id ?? '') ? 'heavy' : '';
    m.face_x = (foe.x - m.x) / d; m.face_y = (foe.y - m.y) / d;
    const bullet = BULLETS[gun?.id ?? ''];
    if (bullet) {
        const a = Math.atan2(m.face_y, m.face_x);
        for (const turn of bullet.spread) s.shots.push({ x: m.x, y: m.y, vx: Math.cos(a + turn) * bullet.speed, vy: Math.sin(a + turn) * bullet.speed, left: range / bullet.speed + 0.15, damage: SWING_DAMAGE * bullet.power, element, owner: m.id, hit: [], pierce: bullet.pierce });
        s.events.push({ e: 'fire', x: m.x, y: m.y, k: gun!.id });
        return;
    }
    // 창은 겹친 둘을 함께 찌른다
    for (const o of gun?.id === 'w_spear' ? s.mobs.filter((x) => x === foe || (gap(x, m) <= range + 0.6 && gap(x, foe) < 1.4)).slice(0, 2) : [foe]) { push_mob(s, o, m, 0.45); hurt_mob(s, rng, o, SWING_DAMAGE, m, element, blow); }
}

// ---- 스킬. 장비는 종류와 세기만 정하고, 실제로 무슨 일이 일어나는지는 여기서 정한다 ----

function cast(s: lantern_state, rng: rng, m: miner, n: number) {
    const g = worn(m).find((x) => def_of(x.id).slot === SKILL_SLOTS[n]), d = g && def_of(g.id);
    if (!g || !d?.skill || m.status !== 'ok' || m.away || m.held > 0 || s.phase !== 'play' || m.cooldowns[g.uid] > 0) return;
    const cost = skill_mana(g.id);
    if (m.mana < cost) { s.events.push({ e: 'dry', x: m.x, y: m.y, id: m.id }); return; }
    m.mana -= cost;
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
            for (let i = 1; i <= Math.round(power); i++) { const x = m.x + sx * i, y = m.y + sy * i; if (y < 0) break; break_tile(s, rng, tile_at(x, y), m); }
            wake(s, m, NOISE_RANGE);
            break;
        }
        case 'burst': case 'bore': {
            const flat = Math.abs(fx) >= Math.abs(fy), ways = d.skill.kind === 'burst' ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : flat ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
            for (const [x, y] of ways) for (let i = 1; i <= Math.round(power); i++) { const px = m.x + x * i, py = m.y + y * i; if (!inside(px, py)) break; break_tile(s, rng, tile_at(px, py), m); }
            radius = d.skill.kind === 'burst' ? 2.6 : 0; if (radius) for (const o of near(radius)) hurt_mob(s, rng, o, SWING_DAMAGE * 2, m, 'none', 'heavy');
            wake(s, m, NOISE_RANGE);
            break;
        }
        case 'seek': seek(s, rng, m); break;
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
            for (const i of around(m, power)) { reach(s, rng, i, m); learn_tile(s, i); }
            for (const p of [...s.hearths, ...s.chests, ...s.finds, ...s.traps]) if (gap(p, m) <= power) p.found = true;
        }
    }
    m.cooldowns[g.uid] = skill_wait(g, m.stat.cool);
    s.events.push({ e: 'skill', x: m.x, y: m.y, n: radius, id: m.id, k: d.skill.kind });
}

// ---- 유니크 ----

const stars = (s: lantern_state, rng: rng, m: miner, times = 1) => { for (const o of s.mobs.filter((x) => gap(x, m) <= 10)) for (let i = 0; i < times; i++) { s.events.push({ e: 'star', x: o.x, y: o.y }); hurt_mob(s, rng, o, SWING_DAMAGE * 6, m, 'none', 'nova'); } };
function tunnel(s: lantern_state, rng: rng, m: miner, length: number) {
    const sx = Math.abs(m.face_x) >= Math.abs(m.face_y) ? Math.sign(m.face_x) || 1 : 0, sy = sx ? 0 : Math.sign(m.face_y);
    for (let i = 1; i <= length; i++) for (let k = -1; k <= 1; k++) { const x = m.x + sx * i + sy * k, y = m.y + sy * i + sx * k; if (inside(x, y)) break_tile(s, rng, tile_at(x, y), m); }
}
function use_unique(s: lantern_state, rng: rng, m: miner): string | null {
    const list = worn(m).filter((g) => def_of(g.id).unique), g = list.find((x) => (m.charge[x.id] ?? 0) >= def_of(x.id).unique!.need);
    if (!list.length) return '유니크 장비를 입으면 F로 특별한 힘을 써요.';
    if (!g) { const u = def_of(list[0].id).unique!; return `아직 차지 않았어요. ${u.need - (m.charge[list[0].id] ?? 0)}번 더!`; }
    if (m.status !== 'ok' || m.away || m.held > 0) return null;
    // 되돌이 신은 쓰는 순간 멀리 옮겨 간다. 협동은 누른 자리를 기준으로 본다
    const from = { x: m.x, y: m.y }, allies = (r: number) => active(s).filter((o) => gap(o, m) <= r);
    switch (g.id) {
        case 'w_mole': tunnel(s, rng, m, 14); break;
        case 'w_star': stars(s, rng, m); break;
        case 'h_sun': m.sun = 20; break;
        case 'h_eye': {
            const key = room_at(m);
            for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) { const k = key + dx + dy * 1024; if (k < 0) continue; if (!s.rooms.has(k)) open_room(s, rng, k, m); const at = room_spot(k); for (let y = 0; y < ROOM; y++) for (let x = 0; x < ROOM; x++) learn_tile(s, tile_at(at.x + x, at.y + y)); for (const p of [...s.hearths, ...s.chests, ...s.finds, ...s.traps]) if (room_at(p) === k) p.found = true; }
            break;
        }
        case 's_shell': for (const o of allies(9)) o.immune = Math.max(o.immune, 6); break;
        case 's_shroud': m.veil = 15; break;
        case 'b_wing': for (const o of active(s)) o.haste = 15; break;
        case 'b_door': {
            const mate = active(s).filter((o) => o !== m && gap(o, m) > 6).sort((a, b) => gap(a, m) - gap(b, m))[0], to: point = mate ?? homes(s).sort((a, b) => gap(a, m) - gap(b, m))[0];
            place(s, m, 0, to); m.dark = 0;
            break;
        }
        case 'r_hour': for (const o of s.mobs) if (gap(o, m) <= 13) o.frozen = Math.max(o.frozen, is_boss(o.kind) ? 3 : 7); break;
        case 'r_phoenix': for (const o of s.miners) if (!o.away) { if (o.status === 'down') rise(s, o); if (o.status === 'dead') respawn(s, o); o.hp = Math.max(o.hp, max_hp(o)); } break;
    }
    m.charge[g.id] = 0;
    s.events.push({ e: 'power', x: m.x, y: m.y, id: 'all', k: g.id });
    s.echoes = s.echoes.filter((e) => s.total - e.at <= DUO_S);
    const hit = (Object.keys(DUOS) as duo[]).map((k) => ({ k, mate: s.echoes.find((e) => e.by !== m.id && gap(e, from) <= DUO_RANGE && DUOS[k].pair.includes(g.id) && DUOS[k].pair.includes(e.id) && e.id !== g.id) })).find((x) => x.mate);
    if (!hit) { s.echoes.push({ id: g.id, by: m.id, at: s.total, ...from }); return null; }
    s.echoes = s.echoes.filter((e) => e !== hit.mate);
    switch (hit.k) {
        case 'express': tunnel(s, rng, m, 34); for (const o of active(s)) o.haste = 25; break;
        case 'sky': for (const o of s.mobs) if (gap(o, m) <= 13) o.frozen = Math.max(o.frozen, 4); stars(s, rng, m, 3); break;
        case 'eclipse': for (const o of s.mobs) if (gap(o, m) <= 15) o.stun = Math.max(o.stun, 6); for (const o of allies(10)) { o.veil = 12; o.sun = Math.max(o.sun, 12); } break;
        case 'abyss': fall(s, rng, active(s).filter((o) => o === m || gap(o, from) <= 10), m, null, 5, 0); break;
        case 'egg': for (const o of active(s)) { o.hp = max_hp(o); o.immune = Math.max(o.immune, 10); } break;
    }
    s.events.push({ e: 'duo', x: m.x, y: m.y, id: 'all', k: hit.k });
    return null;
}

function rise(s: lantern_state, d: miner) { d.status = 'ok'; d.hp = REVIVE_HP; d.dark = 0; d.revive = 0; d.immune = Math.max(d.immune, 1.5); s.events.push({ e: 'revive', x: d.x, y: d.y, id: d.id }); }
/** 가진 것은 그대로 둔 채 마지막으로 켠 화로에서 일어난다. 잃는 것은 돌아가는 길뿐이다 */
function respawn(s: lantern_state, m: miner) { place(s, m, s.miners.indexOf(m), s.last); rise(s, m); m.hp = max_hp(m) * 0.7; m.mana = max_mana(m); m.torches = Math.max(m.torches, 2); m.rev++; }

function heal(s: lantern_state, m: miner, n: number) {
    if (m.status !== 'ok') return;
    const before = m.hp;
    m.hp = Math.max(m.hp, Math.min(max_hp(m), m.hp + n * (theme_at(s, m) === 'poison' && !m.home ? 1 - POISON_HEAL_CUT * (1 - m.stat.poison / 100) : 1)));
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
            for (const i of around(p, 2.6)) break_tile(s, rng, i, owner, true);
            for (const f of [...s.finds]) if (gap(f, p) <= 2.6 && s.finds.includes(f) && (SMASH.includes(f.kind) || f.kind === 'safe')) take_find(s, rng, f, owner, true);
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
            for (const o of [...s.mobs]) if (by && b.left > 0 && !b.hit.includes(o.id) && gap(o, b) < (is_boss(o.kind) ? 1.3 : 0.7)) { b.hit.push(o.id); hurt_mob(s, rng, o, b.damage, by, b.element); if (b.hit.length >= (b.pierce ?? 99)) b.left = 0; }
        } else {
            const m = active(s).find((x) => gap(x, b) < 0.5);
            if (m) { hurt_miner(s, m, b.damage, b.element); if (b.web && m.immune <= 0) m.chill = HEX_S; b.left = 0; }
        }
    }
    s.shots = s.shots.filter((b) => b.left > 0);
    for (const z of s.zones) { z.left -= dt; if (z.left <= 0) { s.events.push({ e: z.shape === 'night' ? 'nightfall' : 'slam', x: z.x, y: z.y, n: z.r, x2: z.x2, y2: z.y2, k: z.shape }); for (const m of active(s)) if (in_zone(z, m)) { hurt_miner(s, m, z.damage, z.element); if (z.hold && m.hp > 0 && active(s).length > 1 && !active(s).some((x) => x.held > 0)) { let_go(m); m.held = HOLD_S; s.events.push({ e: 'hold', x: m.x, y: m.y, id: m.id }); } } } }
    s.zones = s.zones.filter((z) => z.left > 0);
}

export function in_zone(z: { x: number; y: number; r: number; shape?: string; x2?: number; y2?: number; r0?: number; safe?: point[] }, p: point) {
    if (z.shape === 'line') {
        const dx = z.x2! - z.x, dy = z.y2! - z.y, k = Math.max(0, Math.min(1, ((p.x - z.x) * dx + (p.y - z.y) * dy) / (dx * dx + dy * dy || 1)));
        return gap(p, { x: z.x + dx * k, y: z.y + dy * k }) <= z.r;
    }
    return gap(p, z) <= z.r && !(z.shape === 'ring' && gap(p, z) < z.r0!) && !(z.shape === 'night' && z.safe!.some((c) => gap(c, p) <= NIGHT_LIGHT));
}

// ---- 몬스터 ----

/** 모든 몬스터가 같은 '사람까지의 거리 지도'를 본다. 몬스터마다 길을 찾으면 수가 늘 때 느려진다 */
function find_path(s: lantern_state) {
    const dist = new Map<number, number>(), queue = active(s).filter((m) => !m.home && m.veil <= 0).map((m) => tile_at(m.x, m.y));
    for (const i of queue) dist.set(i, 0);
    for (let q = 0; q < queue.length; q++) {
        const i = queue[q], far = dist.get(i)! + 1;
        if (far > PATH_STEPS) break;
        for (const n of [i - 1, i + 1, i - MAP_W, i + MAP_W]) if (!dist.has(n) && s.tiles.get(n) === FLOOR) { dist.set(n, far); queue.push(n); }
    }
    return dist;
}

/** 보스와 실제로 싸우는 사람. 멀리서 딴 일을 하는 동료까지 세면 혼자 남은 사람이 못 푸는 기믹을 받는다 */
const fighters = (s: lantern_state, o: mob) => active(s).filter((m) => gap(m, o.home) <= BOSS_LEASH && m.veil <= 0);

/** 방패 기믹: 한 명은 쫓기며 시간을 끌고, 나머지는 기둥을 부순다. 혼자면 나눌 일이 없어 쓰지 않는다 */
function raise_shield(s: lantern_state, rng: rng, o: mob) {
    const team = fighters(s, o), home = o.home, bait = team[Math.floor(rng() * team.length)];
    o.shield = 1; o.chase = bait.id;
    // 쫓기는 사람이 묶여 있으면 달아날 수 없다. 기믹은 하나씩만 건다
    for (const m of s.miners) let_go(m);
    s.zones = s.zones.filter((z) => !z.hold);
    const turn = rng() * Math.PI * 2, count = team.length - 1;
    for (let i = 0; i < count; i++) {
        const at = { x: home.x, y: home.y }, a = turn + i * Math.PI * 2 / count;
        for (let k = 0; k < 20 && gap(at, home) < 5; k++) walk(s.tiles, at, Math.cos(a), Math.sin(a), 0.28);
        add_mob(s, 'pillar', at, 1, true);
    }
    s.events.push({ e: 'shield_up', x: o.x, y: o.y, id: 'all' });
}

/** 모든 공격은 바닥에 먼저 표시하거나 날아오는 것이 보인다. 보스에게 지면 내 탓이어야 한다 */
function boss_act(s: lantern_state, rng: rng, o: mob, prey: miner) {
    const angry = o.hp < o.max / 2, kind = MOBS[o.kind], minion = MINIONS[o.kind]!, team = fighters(s, o), alone = team.length === 1;
    const spray = (n: number) => { const turn = rng() * Math.PI; for (let i = 0; i < n; i++) { const a = turn + i * Math.PI * 2 / n; s.shots.push({ x: o.x, y: o.y, vx: Math.cos(a) * 4.5, vy: Math.sin(a) * 4.5, left: 2.4, damage: o.damage * 0.6, element: kind.element, owner: null, hit: [] }); } };
    const tell = (k: string, left: number) => { o.tell = { k, left }; };
    const warn = (x: number, y: number, r: number, left: number, hold = false) => s.zones.push({ x, y, r, left, total: left, damage: o.damage * (hold ? 0.5 : 1.3), element: kind.element, hold });
    if (o.kind === 'boss_warden') { warden_act(s, rng, o, prey, team); return; }
    const moves = alone ? ['slam', 'own', 'call'] : ['slam', 'hold', 'own', 'call'];
    const move = o.shield ? 'slam' : moves[o.next++ % moves.length];
    tell(move === 'own' && o.kind === 'boss_furnace' ? 'flame' : move, 1.2);
    if (move === 'slam') for (const m of team) warn(m.x, m.y, 1.9, alone ? 1.4 : 1.15);
    else if (move === 'hold') { const m = team[Math.floor(rng() * team.length)]; if (!team.some((x) => x.held > 0)) warn(m.x, m.y, 1.5, 1.1, true); }
    else if (move === 'own' && o.kind === 'boss_slime') spray(alone ? 7 : angry ? 14 : 9);
    else if (move === 'own') { const d = gap(prey, o) || 1; for (let i = 1; i <= 7; i++) warn(o.x + (prey.x - o.x) / d * i * 1.4, o.y + (prey.y - o.y) / d * i * 1.4, 1.1, 0.8 + i * 0.1); }
    else {
        const room = 8 - s.mobs.filter((x) => gap(x, o) < BOSS_LEASH).length;
        for (let i = 0; i < Math.min(room, alone ? 1 : 1 + team.length); i++) { const at = { x: o.x, y: o.y }; walk(s.tiles, at, rng() - 0.5, rng() - 0.5, 0.9); add_mob(s, minion, at, 1, true); }
        if (angry && !alone) spray(8);
    }
    o.act = alone ? (angry ? 3.2 : 4) : angry ? 2.1 : 3;
    s.events.push({ e: 'boss_act', x: o.x, y: o.y });
}

/** 상위 보스. 단계마다 새 공격이 더해지고, 가장 큰 공격 뒤에는 꼭 빈틈이 온다. 외워서 이기는 싸움이다 */
function warden_act(s: lantern_state, rng: rng, o: mob, prey: miner, team: miner[]) {
    const alone = team.length === 1, slow = (alone ? 1.3 : 1) * (o.phase === 3 ? 0.9 : 1), home = o.home;
    const MOVES = [['sweep', 'slam', 'ring'], ['night', 'sweep', 'ring', 'call'], ['cross', 'night', 'rain', 'ring']][o.phase - 1], move = MOVES[o.next++ % MOVES.length];
    const put = (z: Partial<zone> & point, left: number, hurt: number) => s.zones.push({ r: 1, damage: o.damage * hurt, element: 'none', left: left * slow, total: left * slow, ...z });
    const line = (a: number, left: number, from: point = o, reach_far = 11) => put({ x: from.x, y: from.y, shape: 'line', r: 0.9, x2: from.x + Math.cos(a) * reach_far, y2: from.y + Math.sin(a) * reach_far }, left, 1.3);
    let wait = 3.2;
    if (move === 'sweep') { const a = Math.atan2(prey.y - o.y, prey.x - o.x); [-0.55, 0, 0.55].forEach((turn, i) => line(a + turn, 1.2 + i * 0.25)); }
    else if (move === 'slam') for (const m of team) put({ x: m.x, y: m.y, r: 1.9 }, 1.25, 1.3);
    else if (move === 'ring') { put({ x: o.x, y: o.y, r: 8, r0: 2.6, shape: 'ring' }, 1.8, 1.4); wait = 3.6; }
    else if (move === 'night') {
        // 안전한 빛은 사람보다 하나 적게 하지 않는다. 자리싸움이 아니라 함께 뛰는 기믹이다
        const turn = rng() * 7, count = Math.max(2, team.length), safe: point[] = [];
        for (let i = 0; i < count; i++) { const p = { x: home.x, y: home.y }; for (let k = 0; k < 18 && gap(p, home) < 4.6; k++) walk(s.tiles, p, Math.cos(turn + i * 6.283 / count), Math.sin(turn + i * 6.283 / count), 0.28); safe.push(p); }
        put({ x: home.x, y: home.y, r: BOSS_LEASH, shape: 'night', safe }, 3.4, 2.6);
        // 온 힘을 쏟은 뒤라 한동안 무방비다
        o.stun = 0; wait = 3.4 * slow + 4.2;
    } else if (move === 'cross') { const a = rng() * 1.57; for (let i = 0; i < 4; i++) { line(a + i * 1.5708, 1.4, home, 10); line(a + 0.785 + i * 1.5708, 2.5, home, 10); } wait = 4; }
    else if (move === 'rain') { for (let i = 0; i < 12; i++) { const a = rng() * 6.283, d = Math.sqrt(rng()) * 6.5; put({ x: home.x + Math.cos(a) * d, y: home.y + Math.sin(a) * d, r: 1.35 }, 1.1 + i * 0.16, 1); } for (const m of team) put({ x: m.x, y: m.y, r: 1.5 }, 1.3, 1); wait = 4; }
    else for (let i = 0; i < (alone ? 1 : team.length + 1) && s.mobs.filter((x) => gap(x, o) < BOSS_LEASH).length < 8; i++) add_mob(s, 'bat', { x: o.x, y: o.y }, 1, true);
    o.tell = { k: move, left: move === 'night' ? 3.4 * slow : 1.4 };
    o.act = wait;
    s.events.push({ e: 'boss_act', x: o.x, y: o.y });
}

function move_mob(s: lantern_state, rng: rng, o: mob, dt: number) {
    if (o.mark && (o.mark.left -= dt) <= 0) o.mark = null;
    if (o.tell && (o.tell.left -= dt) <= 0) { const was = o.tell.k; o.tell = null; if (was === 'night' && o.awake) { o.stun = 4; s.events.push({ e: 'stun', x: o.x, y: o.y, id: 'all' }); } }
    if (o.kind === 'pillar') return;
    const boss = is_boss(o.kind), team = (boss ? fighters(s, o) : active(s).filter((m) => !m.home && m.veil <= 0)).sort((a, b) => gap(a, o) - gap(b, o));
    // 기믹 도중에 혼자 남으면 풀 수 없으니 끝내되, 상은 주지 않는다. 일부러 창을 닫는 것이 이득이면 안 된다
    if (boss && o.shield && team.length < 2) { s.mobs = s.mobs.filter((x) => x.kind !== 'pillar' || gap(x, o) > BOSS_LEASH); drop_shield(s, o, 0); }
    if (o.chase && !team.some((m) => m.id === o.chase)) o.chase = team[0]?.id ?? null;
    const prey = team.find((m) => m.id === o.chase) ?? team[0];
    if (o.stun > 0) { o.stun -= dt; return; }
    o.cooldown = Math.max(0, o.cooldown - dt);
    if (o.frozen > 0) { o.frozen -= dt; return; }
    o.slow = Math.max(0, o.slow - dt);
    // 접수방의 심장과 가로막은 포탑을 친다. 사람이 바로 곁에 있으면 사람부터 문다
    const mark = raid_target(s, o);
    if (mark && o.awake && !boss && (!prey || gap(prey, o) > 1.8)) {
        const d = gap(mark, o);
        if (d <= 1.25) { if (!o.cooldown) { o.cooldown = MOBS[o.kind].cooldown; mark.hp -= o.damage; s.events.push({ e: 'thud', x: mark.x, y: mark.y }); } return; }
        if (roomy_line(s.tiles, o, mark)) { walk(s.tiles, o, mark.x - o.x, mark.y - o.y, MOBS[o.kind].speed * (o.slow ? WEB_SLOW : 1) * dt); return; }
        if (gnaw(s, rng, o, mark, dt)) return;
    }
    if (!prey) {
        // 모두 달아나거나 쉼터에 들면 보스는 제자리로 돌아가고 나머지는 잠든다
        const home = o.home;
        if (boss && gap(home, o) > 1.5) walk(s.tiles, o, home.x - o.x, home.y - o.y, MOBS[o.kind].speed * 2 * dt); else o.awake = false;
        if (boss && (o.idle += dt) > BOSS_RESET_S && o.hp < o.max) { o.hp = o.max; o.raised = 0; o.phase = 1; o.next = 0; o.hurt = {}; s.zones = s.zones.filter((z) => gap(z, o.home) > BOSS_LEASH); }
        return;
    }
    o.idle = 0;
    const near = gap(prey, o);
    if (!o.awake) {
        if (near <= (boss ? 7 : WAKE_RANGE * (theme_at(s, o) === 'moss' ? RUSTLE : 1) * (wears(prey, 's_cloak') ? 0.5 : 1) * (prey.run && prey.moved > 0 ? 1.25 : 1)) && clear_line(s.tiles, o, prey)) { if (boss) wake_boss(s, o); else o.awake = true; }
        return;
    }
    if (o.kind === 'boss_warden' && o.hp > 0 && o.phase < 3 && o.hp < o.max * PHASE_AT[o.phase - 1]) {
        o.phase++; o.next = 0; o.act = PHASE_S; o.tell = { k: 'phase', left: PHASE_S }; s.zones = s.zones.filter((z) => gap(z, o.home) > BOSS_LEASH);
        s.events.push({ e: 'phase', x: o.x, y: o.y, n: o.phase, id: 'all' });
    }
    if (boss && o.kind !== 'boss_warden' && !o.shield && team.length > 1 && o.hp > 0 && SHIELD_AT.filter((k) => o.hp < o.max * k).length > o.raised) { o.raised++; raise_shield(s, rng, o); }
    if (boss && (o.act -= dt) <= 0) boss_act(s, rng, o, prey);
    // 큰 공격을 준비하는 동안에는 서 있다. 그래야 어디로 피할지 볼 수 있다
    if (o.tell && ['night', 'phase', 'cross'].includes(o.tell.k)) return;
    const kind = MOBS[o.kind], pace = (o.slow ? WEB_SLOW : 1) * (cursed(s, o, 'swift') && !boss ? 1.25 : 1) * (s.torches.some((t) => t.tier === 2 && gap(t, o) <= TORCHES[2].light) ? 0.6 : 1);
    if (kind.shoots && near <= kind.shoots && clear_line(s.tiles, o, prey)) {
        if (!o.cooldown) { o.cooldown = kind.cooldown; s.shots.push({ x: o.x, y: o.y, vx: (prey.x - o.x) / near * 5, vy: (prey.y - o.y) / near * 5, left: 1.6, damage: o.damage, element: kind.element, owner: null, hit: [], web: kind.web }); s.events.push({ e: 'spit', x: o.x, y: o.y }); }
        if (near < 3) walk(s.tiles, o, o.x - prey.x, o.y - prey.y, kind.speed * 0.6 * dt);
        return;
    }
    if (near <= (boss ? 1.5 : 0.9)) {
        if (o.cooldown) return;
        o.cooldown = kind.cooldown;
        hurt_miner(s, prey, o.damage, kind.element, o, rng);
        return;
    }
    let to: point = prey;
    if (!roomy_line(s.tiles, o, prey)) {
        const i = tile_at(o.x, o.y);
        const best = [i - 1, i + 1, i - MAP_W, i + MAP_W].sort((a, b) => (s.path.get(a) ?? Infinity) - (s.path.get(b) ?? Infinity))[0];
        if (!Number.isFinite(s.path.get(best) ?? Infinity)) { if (!gnaw(s, rng, o, prey, dt) && breaks(o.kind)) walk(s.tiles, o, prey.x - o.x, prey.y - o.y, MOBS[o.kind].speed * (o.slow ? WEB_SLOW : 1) * dt); return; }
        to = center(best);
    }
    walk(s.tiles, o, to.x - o.x, to.y - o.y, Math.min(kind.speed * pace * (o.shield ? SHIELD_CHASE : 1) * dt, gap(to, o)));
    // 한 점에 겹치면 몇 마리인지 알 수 없어서 서로 조금 밀어낸다
    for (const other of s.mobs) if (other !== o && gap(other, o) < 0.6) walk(s.tiles, o, o.x - other.x || 0.1, o.y - other.y || 0.1, dt);
}

// ---- 시간 ----

export const guarded = (s: lantern_state, h: hearth) => h.guard !== null && s.mobs.some((o) => o.id === h.guard);

function hold_use(s: lantern_state, rng: rng, dt: number) {
    for (const m of s.miners) { m.doing = null; m.near = ''; }
    const hands = active(s).filter((m) => (m.use || m.auto.use) && m.held <= 0);
    for (const d of s.miners) {
        if (d.status !== 'down') continue;
        const medic = hands.find((m) => gap(m, d) <= USE_RANGE);
        d.revive = medic ? d.revive + dt : 0;
        if (medic) medic.doing = { kind: 'rescue', rate: d.revive / REVIVE_S };
        if (!medic || d.revive < REVIVE_S) continue;
        rise(s, d);
        medic.stats.rescued++;
        log(s, 'rescue', d, medic, 0, d.name);
    }
    for (const d of active(s)) {
        if (d.held <= 0) continue;
        if (!d.snared) d.held -= dt;
        d.hp -= (d.snared ? SNARE_DRAIN : HOLD_DRAIN) * dt;
        const friend = hands.find((m) => m !== d && m.held <= 0 && gap(m, d) <= USE_RANGE);
        d.free = friend ? d.free + dt : 0;
        if (friend) friend.doing = { kind: 'free', rate: d.free / FREE_S };
        // 풀어 줄 사람이 아무도 없으면 놓아준다. 그러지 않으면 보고만 있다가 진다
        if (d.held > 0 && d.free < FREE_S && active(s).some((m) => m !== d && m.held <= 0)) continue;
        let_go(d);
        if (friend) friend.stats.rescued++;
        s.events.push({ e: 'freed', x: d.x, y: d.y, id: d.id });
    }
    for (const c of s.chests) {
        if (c.open || !hands.some((m) => gap(m, c) <= USE_RANGE)) continue;
        c.open = true;
        s.events.push({ e: 'chest', x: c.x, y: c.y });
        log(s, 'chest', c, hands.find((m) => gap(m, c) <= USE_RANGE)!);
        for (const m of s.miners) if (m.status !== 'dead' && !m.away) { gain_charge(s, m, 'treasure'); give_item(s, m, roll_item(rng, floor_at(s, c), m.stat.luck)); drop_unique(s, rng, m, c, UNIQUE_ODDS.chest); drop_costume(s, rng, m, COSTUME_ODDS.chest); }
    }
    const medics = hands.filter((m) => s.miners.some((d) => (d.status === 'down' || d.held > 0) && gap(d, m) <= USE_RANGE));
    const busy = hold_finds(s, rng, hands.filter((m) => !medics.includes(m)), dt);
    for (const m of hold_works(s, rng, hands.filter((m) => !medics.includes(m) && !busy.has(m)), dt)) busy.add(m);
    for (const h of s.hearths) {
        if (h.lit || !close_by(s, h) || guarded(s, h)) continue;
        // 여럿이 함께 붙으면 그만큼 빨리 켜진다
        const crew = hands.filter((m) => gap(m, h) <= USE_RANGE && !busy.has(m) && !medics.includes(m)), together = h.big ? active(s).filter((m) => gap(m, h) <= LOCAL * 1.5 && m.still < IDLE_S) : [];
        // 큰 화로는 근처에 있는 모두가 불씨를 모아야 켜진다. 여러 층을 함께 내려온 자리라 한 번은 모이게 한다
        const ready = together.every((m) => crew.includes(m) || gap(m, h) <= USE_RANGE), fire = ready ? crew.length : 0;
        if (!ready) for (const m of crew) m.near = 'two';
        for (const m of ready ? crew : []) m.doing = { kind: 'hearth', rate: h.progress / HEARTH_S };
        h.progress = Math.max(0, h.progress + (fire ? fire * dt : -dt * 0.5));
        if (fire && !h.woke) { h.woke = true; wake(s, h, HEARTH_WAKE_RANGE); s.events.push({ e: 'roar', x: h.x, y: h.y }); }
        if (h.progress >= HEARTH_S) light_hearth(s, rng, h);
    }
}

/** 화로를 켜면 그 자리가 쉼터로 남는다. 세계는 멈추지 않고 그대로 아래로 이어진다 */
export function light_hearth(s: lantern_state, rng: rng, h: hearth) {
    h.lit = true; h.progress = HEARTH_S;
    log(s, h.big ? 'great' : 'hearth', h, null, h.floor);
    if (h.big) for (const m of active(s)) drop_costume(s, rng, m, COSTUME_ODDS.great);
    s.events.push({ e: 'clear', x: h.x, y: h.y, n: h.floor, id: 'all' });
    s.mobs = s.mobs.filter((o) => is_boss(o.kind) || gap(o, h) > HOME_RANGE + 1);
    s.last = h;
    for (const m of s.miners) {
        // 쓰러지거나 죽은 사람도 화로가 켜지면 돌아온다
        if (m.status !== 'ok') { let_go(m); respawn(s, m); }
        if (gap(m, h) > LOCAL) continue;
        m.hp = Math.max(m.hp, max_hp(m) * (h.big ? 1 : 0.7)); m.torches = Math.max(m.torches, 2);
        m.rev++;
    }
    if (h.big) s.big = Math.max(s.big, h.floor);
    if (h.floor <= s.cleared) return;
    s.cleared = h.floor; s.time = 0;
}

/** 큰 화로가 가까워지면 보스를 알려 주고, 약점을 찌르는 무기를 하나씩 준다 */
function run_omen(s: lantern_state, rng: rng) {
    const gate = Math.ceil(s.deepest / BOSS_EVERY) * BOSS_EVERY;
    if (gate in s.plan || gate <= s.big || gate - s.deepest > BOSS_WARN) return;
    const gift = WEAK_WEAPON[MOBS[plan_boss(s, rng, gate)].weak!]!;
    s.events.push({ e: 'omen', x: 0, y: 0, id: 'all', n: gate });
    for (const m of s.miners) if (!m.bag.some((g) => g.id === gift)) give_item(s, m, { id: gift, rarity: 1, level: 0, deep: s.deepest });
}

/** 발판, 가시, 덫. 모두 밟는 순간 정해진다 */
function run_floor(s: lantern_state, dt: number) {
    const team = active(s);
    for (const v of [...s.vaults]) {
        const on = v.plates.filter((p) => team.some((m) => gap(m, p) <= PLATE_RANGE)).length;
        // 혼자면 발판 하나로 열린다. 사람 수 때문에 아예 못 여는 방은 만들지 않는다
        if (on < Math.min(v.plates.length, team.length)|| !on) continue;
        s.vaults = s.vaults.filter((x) => x !== v);
        for (const i of v.seals) set_tile(s, i, FLOOR);
        s.path_at = 0;
        s.events.push({ e: 'vault', x: v.plates[0].x, y: v.plates[0].y, id: 'all' });
        log(s, 'vault', v.plates[0], team.find((m) => gap(m, v.plates[0]) <= PLATE_RANGE || gap(m, v.plates[1]) <= PLATE_RANGE) ?? null);
    }
    for (const t of [...s.traps]) {
        t.rest = Math.max(0, t.rest - dt);
        const m = !t.rest && team.find((x) => gap(x, t) <= TRAP_RANGE);
        if (!m || wears(m, 'b_clog') || m.immune > 0) continue;
        if (t.kind === 'spike') { t.rest = SPIKE_REST_S; t.found = true; s.events.push({ e: 'spike', x: t.x, y: t.y }); log(s, 'spike', t, m); hurt_miner(s, m, SPIKE_DAMAGE * damage_scale(floor_at(s, t)), 'none'); continue; }
        // 풀어 줄 사람이 남아 있을 때만 문다. 혼자이거나 모두 묶이면 막다른 길이 된다
        if (m.held > 0 || !team.some((x) => x !== m && x.held <= 0 && gap(x, m) <= LOCAL)) continue;
        s.traps = s.traps.filter((x) => x !== t);
        let_go(m); m.held = HOLD_S; m.snared = true; m.x = t.x; m.y = t.y;
        s.events.push({ e: 'snare', x: t.x, y: t.y, id: m.id }); log(s, 'snare', t, m);
    }
}

export const speed_of = (theme: theme, m: { stat: stats; chill: number }) =>
    PLAYER_SPEED * (1 + m.stat.speed / 100) * (1 - (theme === 'ice' ? ICE_SLOW : 0) * (1 - m.stat.ice / 100)) * (m.chill > 0 ? 0.65 : 1);

/** 켜지 않고 지나친 큰 화로의 수 */
const skipped = (s: lantern_state, m: point) => Math.max(0, Math.floor((floor_at(s, m) - 1) / BOSS_EVERY) - Math.floor(s.big / BOSS_EVERY));
/** 달리기와 신발의 버릇까지 더한 지금 속도. 화면도 이 값으로 미리 움직인다 */
export const pace_of = (s: lantern_state, m: miner) => speed_of(m.home ? 'cave' : theme_at(s, m), m) * (m.run && !m.tired ? RUN_RATE : 1) * (m.haste > 0 ? 1.5 : 1) * (s.rails.has(tile_at(m.x, m.y)) ? RAIL_RATE : 1) * (wears(m, 'b_runner') ? 1 + Math.min(0.3, m.moved * 0.1) : 1);

function run_miner(s: lantern_state, rng: rng, m: miner, dt: number) {
    // 쉼터 안에서는 그곳의 위험이 닿지 않는다
    m.home = is_home(s, m);
    const theme = m.home ? 'cave' : theme_at(s, m);
    const tied = m.held > 0;
    if ((m.dx || m.dy) && !tied) { m.face_x = m.dx; m.face_y = m.dy; }
    const before = { x: m.x, y: m.y };
    if ((m.dx || m.dy) && !tied) walk(s.tiles, m, m.dx, m.dy, pace_of(s, m) * dt);
    const going = !!(m.dx || m.dy) && !tied, blocked = going && gap(before, m) < 0.02;
    m.moved = going && !blocked ? m.moved + dt : 0; m.still = going ? 0 : m.still + dt;
    for (const k of ['immune', 'veil', 'haste', 'sun'] as const) m[k] = Math.max(0, m[k] - dt);
    if (m.haste > 0) { m.stamina = max_stamina(m); m.tired = false; }
    else if (m.run && m.moved > 0 && !m.tired) { m.stamina -= RUN_COST * dt; if (m.stamina <= 0) { m.stamina = 0; m.tired = true; } }
    else { m.stamina = Math.min(max_stamina(m), m.stamina + REST_GAIN * (m.home ? 1.6 : 1) * dt); if (m.stamina >= TIRED_UNTIL) m.tired = false; }
    m.mana = Math.min(max_mana(m), m.mana + MANA_GAIN * (m.home ? 4 : 1) * dt);
    m.swap = Math.max(0, m.swap - dt);
    const tempo = theme === 'ice' ? 1 - ICE_SLOW * (1 - m.stat.ice / 100) : 1;
    for (const k of Object.keys(m.cooldowns)) if ((m.cooldowns[k] -= dt * tempo) <= 0) delete m.cooldowns[k];
    m.swing = Math.max(0, m.swing - dt);
    if (tied) m.swing = Math.max(m.swing, 0.1);
    else if (!m.swing) swing(s, rng, m, blocked);
    const pet = tied ? undefined : Object.entries(AUTO_ATTACK).find(([id]) => wears(m, id))?.[1];
    if (pet && (m.fly -= dt) <= 0) {
        const foe = nearest_mob(s, m, pet.range);
        m.fly = foe ? pet.every : 0.2;
        if (foe) { s.events.push({ e: 'spark', x: m.x, y: m.y, x2: foe.x, y2: foe.y }); hurt_mob(s, rng, foe, SWING_DAMAGE * pet.power, m, 'none'); }
    }
    m.chill = Math.max(0, m.chill - dt);
    if (m.venom > 0) { m.venom -= dt; m.hp -= 2.5 * (1 - m.stat.poison / 100) * dt; }
    if (theme === 'fire') m.hp -= FIRE_DRAIN * (1 - m.stat.fire / 100) * (merged(s, m) ? FIRE_TOGETHER : 1) * dt;
    m.shield_left -= dt;
    if (m.shield_left <= 0) m.shield = 0;
    const at = tile_at(m.x, m.y), lit = s.lit.has(at) || [at - 1, at + 1, at - MAP_W, at + MAP_W].some((i) => s.lit.has(i) && s.tiles.get(i) === FLOOR), bright = lit && s.torches.some((t) => t.tier === 2 && gap(t, m) <= TORCHES[2].light);
    m.safe = lit || m.veil > 0 || m.immune > 0 || lamp_near(s, m) || merged(s, m);
    if (m.safe) {
        m.dark = 0;
        if (lit && m.hp > 0) m.hp = Math.max(m.hp, Math.min(max_hp(m), m.hp + LIGHT_HEAL * (bright ? 2.5 : 1) * (theme === 'poison' ? 1 - POISON_HEAL_CUT * (1 - m.stat.poison / 100) : 1) * dt));
    } else { const grace = DARK_GRACE_S + (wears(m, 'h_candle') ? 5 : 0); m.dark += dt; if (m.dark > grace) m.hp -= Math.min(DARK_MAX, DARK_DRAIN + (m.dark - grace) * DARK_RAMP) * (cursed(s, m, 'hungry') ? 1.5 : 1) * (1 + SKIP_DARK * Math.min(SKIP_MAX, skipped(s, m))) * dt; }
    if (m.hp < max_hp(m) * DANGER && m.hp > 0 && !m.alarm) { m.alarm = true; s.events.push({ e: 'danger', x: m.x, y: m.y, id: m.id }); log(s, 'danger', m, m); }
    else if (m.hp > max_hp(m) * RELIEF) m.alarm = false;
}

export function tick_lantern(s: lantern_state, dt: number, ctx: game_ctx) {
    if (s.phase !== 'play') return;
    run_presence(s, dt);
    s.time += dt; s.total += dt;
    prune(s);
    for (const m of active(s)) run_miner(s, ctx.rng, m, dt);
    if (s.total >= s.path_at) { s.path = find_path(s); s.path_at = s.total + PATH_REFRESH_S; }
    for (const o of s.mobs.filter((x) => close_by(s, x))) move_mob(s, ctx.rng, o, dt);
    run_props(s, ctx.rng, dt);
    run_works(s, ctx.rng, dt);
    for (const m of s.miners) {
        if (m.status === 'down') {
            if (!s.miners.some((x) => x !== m && x.status === 'ok' && (!x.away || x.away_for < GONE_S))) m.bleed = Math.min(m.bleed, ALONE_BLEED_S);
            if ((m.bleed -= dt) > 0) continue;
            m.status = 'dead'; m.bleed = TOMB_S;
            s.tombs = [...s.tombs, { x: m.x, y: m.y, name: m.name, color: m.color }].slice(-TOMB_MAX);
            s.events.push({ e: 'dead', x: m.x, y: m.y, id: m.id }); log(s, 'dead', m, m);
        } else if (m.status === 'dead') { if ((m.bleed -= dt) <= 0) respawn(s, m); }
        else if (m.hp <= 0) { m.hp = 0; m.status = 'down'; let_go(m); m.bleed = BLEED_S; m.revive = 0; m.chill = m.venom = m.shield = 0; s.events.push({ e: 'down', x: m.x, y: m.y, id: m.id }); log(s, 'down', m, m); }
    }
    run_floor(s, dt);
    for (const m of active(s)) if (floor_at(s, m) > s.deepest) { s.deepest = floor_at(s, m); s.events.push({ e: 'floor', x: m.x, y: m.y, n: s.deepest, id: 'all' }); log(s, 'floor', m, m, s.deepest); for (const x of active(s)) gain_charge(s, x, 'floor'); }
    run_omen(s, ctx.rng);
    for (const f of [...s.finds]) if (f.kind === 'mush' || f.kind === 'unique') { const m = active(s).find((x) => (f.owner ?? x.id) === x.id && gap(x, f) <= (wears(x, 'b_magnet') ? MAGNET_RANGE : PICK_RANGE)); if (m) take_find(s, ctx.rng, f, m); }
    hold_use(s, ctx.rng, dt);
    look(s, ctx.rng);
}
/** 이 광산을 스스로 마친다. 죽음으로는 끝나지 않는다 */
export function end_lantern(s: lantern_state) { s.phase = 'dead'; }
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
    const item = m.bag.find((g) => g.uid === a.uid), camp = m.home;
    switch (a.type) {
        case 'keys':
            m.dx = Math.sign(Number(a.dx)) || 0; m.dy = Math.sign(Number(a.dy)) || 0;
            m.attack = a.attack === true; m.use = a.use === true; m.run = a.run === true;
            return null;
        case 'skill': if ([0, 1, 2].includes(a.n)) cast(s, ctx.rng, m, a.n); return null;
        case 'auto': m.auto = { fight: a.fight !== false, use: a.use !== false }; return null;
        case 'build': return build(s, m);
        case 'pick': if (Number.isInteger(a.n) && BUILDS[a.n]) m.build = a.n; return null;
        case 'lamp': return light_lamp(s, m);
        case 'say': if (Number.isInteger(a.n)) say(s, m, a.n); return null;
        case 'dress': if (a.id === '' || costumes_of(m.found).includes(a.id)) m.dress = a.id; return null;
        case 'power': return use_unique(s, ctx.rng, m);
        case 'giveup': if (m.status === 'down' && m.bleed < BLEED_S - 1) m.bleed = 0; return null;
        case 'tier': if ([0, 1, 2].includes(a.n)) m.tier = a.n; return null;
        case 'torch': {
            const kind = TORCHES[m.tier];
            if (m.status !== 'ok' || m.away || s.torches.some((t) => gap(t, m) < 1)) return null;
            if (m.gel < kind.gel || m.crystal < kind.crystal) return `${kind.name}에는 ${kind.gel ? `점액 ${kind.gel}개` : `수정 ${kind.crystal}개`}가 더 필요해요. T로 바꿀 수 있어요.`;
            if (m.torches > 0) { if (!wears(m, 'h_lucky') || ctx.rng() >= 0.4) m.torches--; }
            else if (m.wood >= TORCH_WOOD) m.wood -= TORCH_WOOD;
            else return `횃불이 없어요. 갱목에서 나무 ${TORCH_WOOD}개를 모으면 만들 수 있어요.`;
            m.gel -= kind.gel; m.crystal -= kind.crystal;
            m.rev++;
            s.torches.push({ x: m.x, y: m.y, tier: m.tier });
            s.events.push({ e: 'torch', x: m.x, y: m.y });
            return null;
        }
        case 'potion': {
            if (m.status !== 'ok' || m.away) return null;
            if (m.hp >= max_hp(m) - 1 && m.mana >= max_mana(m) - 1) return 'HP와 마력이 이미 가득해요.';
            if (m.potions > 0) m.potions--;
            else if (m.gel >= POTION_GEL) m.gel -= POTION_GEL;
            else return `물약이 없어요. 점액 ${POTION_GEL}개를 모으면 만들 수 있어요.`;
            m.rev++;
            heal(s, m, POTION_HEAL); m.mana = Math.min(max_mana(m), m.mana + POTION_MANA);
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
            if (!camp && SKILL_SLOTS.includes(slot)) { if (m.swap > 0) return '방금 갈아입었어요. 잠깐만 기다려 주세요.'; m.swap = SET_SWAP_S; }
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
            if (!camp) return '강화는 불 켜진 화로 곁에서 할 수 있어요.';
            if (!can_upgrade(item, s.deepest)) return '지금 깊이에서는 여기까지예요. 더 내려가면 다시 강화할 수 있어요.';
            const cost = upgrade_cost(item);
            if (m.ore < cost.ore || m.crystal < cost.crystal) return '재료가 모자라요.';
            m.ore -= cost.ore; m.crystal -= cost.crystal; item.level++;
            s.events.push({ e: 'forge', x: m.x, y: m.y, id: m.id, k: item.id, n: item.level });
            refit(m);
            return null;
        }
        case 'craft':
            if (!SLOTS.includes(a.slot)) return null;
            if (!camp) return '제작은 불 켜진 화로 곁에서 할 수 있어요.';
            if (m.bag.length >= BAG_MAX) return '가방이 가득 찼어요.';
            if (m.ore < CRAFT_COST.ore || m.crystal < CRAFT_COST.crystal) return '재료가 모자라요.';
            m.ore -= CRAFT_COST.ore; m.crystal -= CRAFT_COST.crystal;
            give_item(s, m, roll_item(ctx.rng, floor_at(s, m), m.stat.luck, { slot: a.slot, least: 1 }));
            return null;
        default: return null;
    }
}

// ---- 보기 ----

/** 남이 무엇을 얻었는지는 본인 화면에만 알린다 */
const PRIVATE = ['loot', 'memory', 'full', 'curse', 'room', 'charged', 'dry', 'claim', 'scene', 'lamp_on', 'lamp_out', 'danger'];
const DIRS = ['동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽', '북쪽', '북동쪽'];
const short = (n: number) => Math.round(n * 100) / 100;
const spot = (p: point) => ({ x: short(p.x), y: short(p.y) });

const compass = (from: point, to: point) => DIRS[(Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) + 8) % 8];

/** 어둠 속 몬스터, 화로, 상자, 함정은 아예 담지 않는다. 화면에서만 가리면 개발자 도구로 다 보인다 */
export function view_lantern(s: lantern_state, id: string) {
    const me = s.miners.find((m) => m.id === id), here: point = me ?? s.camp, show = s.scene?.who.includes(id) ? s.scene.key : -1, near = (p: point) => gap(p, here) <= NEAR || room_at(p) === show, lit_up = (p: point) => sees(s, p) || room_at(p) === show, key = room_at(here), floor = floor_at(s, here);
    const boss = s.mobs.filter((o) => is_boss(o.kind) && o.awake && near(o)).sort((a, b) => gap(a, here) - gap(b, here))[0];
    const gate = Math.ceil(floor / BOSS_EVERY) * BOSS_EVERY > s.big ? Math.ceil(floor / BOSS_EVERY) * BOSS_EVERY : Math.floor(floor / BOSS_EVERY + 1) * BOSS_EVERY, omen = gate - floor <= BOSS_WARN ? s.plan[gate] : undefined;
    // 방은 열렸는데 아직 불이 안 닿은 화로는 어느 쪽인지만 알려 준다
    const warm = s.hearths.filter((h) => !h.lit && gap(h, here) <= NEAR).sort((a, b) => +b.big - +a.big || gap(a, here) - gap(b, here))[0];
    const has = (item: string) => !!me && wears(me, item), marks = new Set(me ? borders(me) : []), u = me && worn(me).filter((g) => def_of(g.id).unique).sort((a, b) => (me.charge[b.id] ?? 0) / def_of(b.id).unique!.need - (me.charge[a.id] ?? 0) / def_of(a.id).unique!.need)[0];
    return {
        phase: s.phase, floor, cleared: s.cleared, deepest: s.deepest, theme: theme_at(s, here), curses: s.rooms.get(key)?.curses ?? [], time: short(s.time), total: short(s.total), camp: s.camp,
        torches: s.torches.filter((t) => gap(t, here) <= NEAR + 8).map((t) => ({ ...spot(t), r: short(torch_light(s, t) * dimmed(s, t)), tier: t.tier })),
        /** 켠 화로와 본 화로 */
        hearths: s.hearths.filter((h) => (h.lit || h.found) && (near(h) || h === s.last)).map((h) => ({ x: h.x, y: h.y, lit: h.lit, big: h.big, progress: short(h.progress), guarded: guarded(s, h) })),
        hint: warm ? compass(here, warm) : '', gate, skipped: me ? skipped(s, me) : 0,
        /** 가까운 방의 테마. 파티가 이미 연 방만 담는다 */
        regions: [-2, -1, 0, 1, 2].flatMap((dy) => [-2, -1, 0, 1, 2].flatMap((dx) => { const r = s.rooms.get(key + dx + dy * 1024); return r ? [[key + dx + dy * 1024, r.theme] as [number, theme]] : []; })),
        /** 벽 너머의 낌새. 방울을 지니면 어떤 방인지까지 안다 */
        borders: [...marks].flatMap((k) => { const p = s.promises.get(k); return p ? [{ key: k, theme: p.theme, sign: KINDS[p.kind].sign as sign, kind: has('t_bell') ? p.kind : undefined }] : []; }),
        scents: [...(has('t_lens') ? [...s.chests.filter((c) => !c.open), ...s.finds.filter((f) => f.kind === 'safe')].filter((p) => gap(p, here) <= LENS_RANGE && !sees(s, p)).map((p) => ({ ...spot(p), k: 'gold' })) : []), ...(has('r_owl') ? s.mobs.filter((o) => gap(o, here) <= OWL_RANGE && !sees(s, o)).map((o) => ({ ...spot(o), k: 'eye' })) : [])],
        self: me ? { mana: Math.floor(me.mana), mana_max: max_mana(me), stamina: Math.floor(me.stamina), stamina_max: max_stamina(me), tired: me.tired, speed: short(pace_of(s, me)), tier: me.tier, near: me.near, wait: short(swing_wait(me)), build: me.build, lamp: Math.ceil(me.lamp), lamps: me.lamps, unique: u ? { id: u.id, charge: me.charge[u.id] ?? 0, need: def_of(u.id).unique!.need } : null } : null,
        boss: boss ? { id: boss.id, kind: boss.kind, name: MOBS[boss.kind].name, hp: boss.hp, max: boss.max, shield: boss.shield > 0, stun: boss.stun > 0, chase: boss.chase, phase: boss.phase, tell: boss.tell?.k ?? null } : null,
        omen: omen ? { kind: omen, floor: gate, name: MOBS[omen].name, weak: MOBS[omen].weak!, tip: MOBS[omen].tip! } : null,
        tombs: s.tombs.filter(near),
        goal: s.goal && { ...spot(s.goal), name: s.goal.name }, scene: show >= 0,
        towers: s.towers.filter(near).map((t) => ({ id: t.id, kind: t.kind, ...spot(t), hp: Math.ceil(t.hp), max: t.max })),
        carts: s.carts.filter((c) => near(c) && s.known.get(tile_at(c.x, c.y)) === FLOOR).map((c) => ({ id: c.id, ...spot(c), dx: c.dx, dy: c.dy, load: c.load, cap: c.cap, hp: c.hp, max: c.max, fuse: short(c.fuse) })),
        rails: [...s.rails].filter(([i]) => near(center(i)) && s.known.get(i) === FLOOR),
        forts: s.forts.filter((f) => near(f) && s.known.get(tile_at(f.x, f.y)) === FLOOR).map((f) => ({ x: f.x, y: f.y, state: f.state, hp: Math.ceil(f.hp), max: f.max, wave: f.wave, left: Math.ceil(f.state === 'fight' ? f.rest : 0), cool: f.state === 'idle' ? Math.ceil(f.rest) : 0, foes: s.mobs.filter((o) => o.raid === f.key).length })),
        gems: s.gems.filter((c) => near(c) && (sees(s, c) || gap(c, here) < 5)).map((c) => ({ ...spot(c), k: c.kind })),
        glints: s.glints,
        miners: s.miners.map((m) => ({
            id: m.id, name: m.name, color: m.color, ...spot(m), fx: short(m.face_x), fy: short(m.face_y), moving: !!(m.dx || m.dy),
            hp: Math.ceil(m.hp), max: max_hp(m), shield: Math.ceil(m.shield), status: m.status, away: m.away, swing: short(m.swing), safe: m.safe, home: m.home, snared: m.snared, merged: m.status === 'ok' && !m.away && merged(s, m),
            light: short(light_of(m, merged(s, m)) * dimmed(s, m)), bleed: Math.ceil(m.bleed), revive: short(m.revive), held: m.held > 0, free: short(m.free), doing: m.doing && { kind: m.doing.kind, rate: short(m.doing.rate) }, glow: [m.immune > 0, m.veil > 0, m.haste > 0, m.sun > 0], run: m.run && m.moved > 0 && !m.tired, mood: m.mood_left > 0 ? m.mood : '', dress: m.dress, lamp: m.lamp > 0 ? short(m.lamp / LAMP_S) : 0, alarm: m.alarm, chill: m.chill > 0, venom: m.venom > 0, stats: m.stats,
            look: worn(m).map((g) => g.id),
        })),
        mobs: s.mobs.filter((o) => near(o) && (lit_up(o) || o.kind === 'pillar')).map((o) => ({ id: o.id, kind: o.kind, ...spot(o), hp: o.hp, max: o.max, awake: o.awake, frozen: o.frozen > 0, slow: o.slow > 0, raid: !!o.raid, mark: o.mark?.kind ?? null, stun: o.stun > 0, shield: o.shield > 0, phase: o.phase })),
        chests: s.chests.filter((c) => c.found && near(c)).map((c) => ({ x: c.x, y: c.y, open: c.open })),
        /** 덫은 여럿일 때만 나온다 */
        traps: s.traps.filter((t) => t.found && near(t) && (t.kind === 'spike' || near_crowd(s, t) > 1)).map((t) => ({ kind: t.kind, x: t.x, y: t.y, up: t.rest > 0 })),
        plates: s.vaults.flatMap((v) => v.plates).filter((p) => near(p) && s.known.get(tile_at(p.x, p.y)) === FLOOR).map((p) => ({ x: p.x, y: p.y, on: active(s).some((m) => gap(m, p) <= PLATE_RANGE) })),
        finds: s.finds.filter((f) => f.found && near(f)).map((f) => ({ kind: f.kind, x: f.x, y: f.y, rate: short(f.progress / (OPEN_S[f.kind] ?? 1)), item: f.item, owner: f.owner })),
        shots: s.shots.filter((b) => sees(s, b)).map((b) => ({ ...spot(b), element: b.element, mine: !!b.owner, vx: short(b.vx), vy: short(b.vy) })),
        // 맞기 전에 피할 수 있어야 하므로 내 발밑의 경고는 어두워도 보낸다
        zones: s.zones.filter((z) => gap(z, here) <= NEAR).map((z) => ({ ...spot(z), r: z.r, shape: z.shape, x2: z.x2 && short(z.x2), y2: z.y2 && short(z.y2), r0: z.r0, safe: z.safe?.map(spot), rate: short(1 - z.left / z.total), hold: !!z.hold })),
        props: s.props.filter(near).map((p) => ({ kind: p.kind, ...spot(p), left: short(p.left) })),
        cracks: Object.entries(s.cracks).filter(([i]) => s.seen.has(+i)).map(([i, n]) => [+i, short(n)]),
        events: s.events.filter((e) => (PRIVATE.includes(e.e) ? e.id === id : e.id || sees(s, e))).map((e) => ({ ...e, ...spot(e) })),
    };
}
export type lantern_view = ReturnType<typeof view_lantern>;

/** 내 가방. 자주 바뀌지 않아 따로 보낸다 */
export function view_gear(s: lantern_state, id: string) {
    const m = s.miners.find((p) => p.id === id);
    if (!m) return null;
    const { ore, wood, gel, crystal } = m;
    return { ore: Math.floor(ore), wood: Math.floor(wood), gel: Math.floor(gel), crystal, torches: m.torches, potions: m.potions, bag: m.bag, sets: m.sets, set: m.set, stat: m.stat, might: m.might, guard: m.guard, deal: short(deal_rate(m.might, floor_at(s, m))), take: short(take_rate(m.guard, floor_at(s, m))), deepest: s.deepest, charge: m.charge, found: gear_found(m.found), costumes: costumes_of(m.found) };
}
export type gear_view = NonNullable<ReturnType<typeof view_gear>>;
/** 쿨타임은 매번 줄어드니 가방이 아니라 매 틱에 싣는다 */
export const view_cooldowns = (s: lantern_state, id: string) => { const m = s.miners.find((p) => p.id === id); return m ? SKILL_SLOTS.map((k) => short(m.cooldowns[m.sets[m.set][k] ?? ''] ?? 0)) : [0, 0, 0]; };
