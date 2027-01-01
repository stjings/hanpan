import { BEDROCK, BLEED_S, BLOOM_LIGHT, COMBOS, CRYSTAL, DUOS, FLOOR, FOSSIL, FORT_LIGHT, FREE_S, GLOOM, HEARTH_S, LAMP, LIGHT_CAMP, LIGHT_FLARE, LIGHT_SHOT, MAP_W, NEST, ODD, ORE, REVIVE_S, ROOM, ROOT, SAYS, SCENE_S, SEAL, TELLS, UNKNOWN, WALL_1, WAVES, WOOD, grid, room_spot, walk, type combo, type duo, type find_kind, type lantern_event, type lantern_view, type theme } from '../../shared/lantern.ts';
import { TORCHES, def_of } from '../../shared/lantern-items.ts';
import { read_setting, write_setting } from '../local.ts';
import { COLORS, HERO_H, draw, draw_hero, has_sprite, paint } from '../sprite.tsx';
import { GLINT, LOOKS, T, ground, light_mask, noise, type spark } from './lantern-ground.ts';

/** 화면 가로에 대략 이만큼의 칸이 보이게 확대한다. 모니터가 크다고 더 멀리 보이면 불공평하다 */
const TILES_WIDE = 30;
const SNAP = 1.2;
/** 가 본 곳은 불빛이 없어도 형태가 보일 만큼만 덮는다. 검정 대신 테마 색을 섞어야 어두워도 아늑하다 */
const DARKNESS = 0.7;
const MOTES = 24;
/** 다른 테마로 넘어갈 때 어둠 색이 바뀌는 데 걸리는 정도(초당) */
const MOOD_SPEED = 0.8;
const MUSH_ART: Partial<Record<theme, string>> = { moss: 'mushroom_red', poison: 'mushroom_red', ice: 'mushroom_blue', water: 'mushroom_blue' };
const FIND_ART: Record<Exclude<find_kind, 'mush'>, string> = { bloom: 'lantern_flower', pot: 'pot', barrel: 'barrel', crate: 'crate', junk: 'junk', safe: 'safe', keg: 'keg', shaft: 'shaft', unique: 'e_star', giant: 'giant_ore', switch: 'switch_off' };
export const LUCK: Record<string, string> = { ore: '횡재!', item: '보물이 숨어 있었다!', heal: '따뜻한 기운', torch: '횃불 꾸러미!', crystal: '수정이다!', mobs: '몬스터 둥지였다!', blast: '터진다! 피해!', gas: '독가스! 피해!', dark: '횃불이 꺼졌다!' };
const FLOAT_S = 0.9;
const BIND = '#C48BFF';
const ELEMENTS: Record<string, string> = { none: '#FFF8E7', fire: '#FF8A2A', ice: '#9BE4FF', poison: '#B6E04A' };
const GAINS: Record<string, [string, string]> = { ore: ['m_ore', '#FFD34D'], wood: ['m_wood', '#E0A868'], gel: ['m_gel', '#8BE08A'], crystal: ['m_crystal', '#D9A6FF'], torch: ['torch', '#FFB03A'], lamp: ['backlamp', '#FFD34D'] };
/** 머리 위에 뜨는 그림. 글을 읽지 않아도 무엇을 하는 중인지 보이게 한다 */
const DOING: Record<string, string> = { chest: 'e_lock', safe: 'e_lock', junk: 'e_hand', bloom: 'e_hand', shaft: 'e_hand', hearth: 'e_fire', rescue: 'e_heal', free: 'e_hand', giant: 'e_gem', switch: 'e_hand', cart: 'e_cart', fort: 'e_fire' };
/** 누르면 할 수 있는 일 */
const NEAR_TEXT: Record<string, string> = { shaft: '뛰어내리기', bloom: '횃불로 따기', switch: '스위치 누르기', cart: '폭탄 싣기', cart_poor: '광석 4개 필요', fort: '방 접수하기', two: '모두 모여야 켜져요' };
/** 옆모습이라 걷는 쪽을 바라보게 뒤집는 것과, 떠다니는 것 */
const SIDEWAYS = ['hound', 'archer', 'skeleton', 'snowcap', 'ogre'], FLOATS = ['bat', 'wisp', 'jelly'];
const FLASH_S = 0.1, STOP_S = 0.05, DROP_S = 0.16;
/** 발밑 바닥마다 튀는 것 */
const STEPS: Record<theme, string[]> = { cave: ['#8d6a4c', '#6b4e38'], ice: ['#E8FAFF', '#9BE4FF'], fire: ['#FF8A2A', '#FFD34D'], poison: ['#8fb04a', '#5d7a34'], moss: ['#7ec46a', '#4c8a4a'], water: ['#9be4ff', '#3b8fb0'], ruin: ['#b3a68f', '#7d7264'] };
const GRAVITY = 26;
const SPECKS_MAX = 220;
const SAY_STEP = 25;
export const screen_setting = { shake: read_setting('hanpan_mine_shake', true) };
export const set_shake = (on: boolean) => { screen_setting.shake = on; write_setting('hanpan_mine_shake', on); };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

interface body { x: number; y: number }
/** z 는 바닥에서 뜬 높이(칸) */
interface speck { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; color: string; age: number; life: number }
interface floating { x: number; y: number; text: string; color: string; age: number; icon?: string; sum?: number }
/** 위에서 떨어져 쌓이는 벽과 물건 */
interface drop { x: number; y: number; id: string; age: number; wall: boolean }
interface effect { x: number; y: number; x2: number; y2: number; r: number; color: string; age: number; life: number; line: boolean }

const images = new Map<string, HTMLImageElement>();
function image(id: string, color = 0) {
    const key = `${id}:${color}`;
    let img = images.get(key);
    if (!img) { img = new Image(); img.src = draw(id, color); images.set(key, img); }
    return img;
}
/** 맞은 순간 하얗게 번쩍이는 모습 */
const whites = new Map<string, HTMLCanvasElement>();
function white(id: string) {
    let c = whites.get(id);
    if (!c) { c = paint(id); const g = c.getContext('2d')!; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); whites.set(id, c); }
    return c;
}
function hero(look: string[], color: number, dress: string) {
    const url = draw_hero(look, color, dress);
    let img = images.get(url);
    if (!img) { img = new Image(); img.src = url; images.set(url, img); }
    return img;
}
export class lantern_scene {
    known = new grid(UNKNOWN);
    specks: speck[] = [];
    /** 천장에서 떨어지는 모래와 돌을 얼마나 더 떨어뜨릴까 */
    crumble = 0;
    trail = new Map<string, body & { step: number }>();
    omen_at = 0;
    /** 몬스터마다 맞은 지 얼마나 됐고 어느 쪽으로 밀렸는가 */
    struck = new Map<number, { age: number; x: number; y: number; hard: boolean }>();
    facing = new Map<number, boolean>();
    /** 세게 맞힌 순간 세계가 잠깐 멎는다. 묵직함은 대부분 여기서 나온다 */
    stop = 0;
    hurt_at = 9;
    drops: drop[] = [];
    cut: { x: number; y: number; age: number } | null = null;
    beams: (() => void)[] = [];
    /** 벽 너머의 낌새를 소리로도 알린다 */
    on_omen: (sign: string) => void = () => {};
    view: lantern_view | null = null;
    you = '';
    keys = { dx: 0, dy: 0 };
    me: body | null = null;
    shake = 0;
    bodies = new Map<string, body>();
    floats: floating[] = [];
    effects: effect[] = [];
    land = new ground();
    sparks: spark[] = [];
    /** 지금 어둠 색. 테마가 바뀌면 서서히 따라간다 */
    mood = rgb(LOOKS.cave.dark);
    canvas: HTMLCanvasElement;
    shade = document.createElement('canvas');
    last = performance.now();
    frame = 0;

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        // 캔버스 글꼴은 화면에 쓰인 적이 없으면 저절로 받아 오지 않는다
        document.fonts.load('8px Galmuri7', '가');
        const loop = (now: number) => { this.draw(Math.min(0.1, (now - this.last) / 1000), now / 1000); this.last = now; this.frame = requestAnimationFrame(loop); };
        this.frame = requestAnimationFrame(loop);
    }
    close() { cancelAnimationFrame(this.frame); }

    reset(known: grid, view: lantern_view, you: string) { this.known = known; this.view = view; this.you = you; this.me = null; this.bodies.clear(); this.floats = []; this.effects = []; this.specks = []; this.trail.clear(); this.struck.clear(); this.facing.clear(); this.drops = []; this.cut = null; this.land.reset(known); this.land.learn([...view.regions, ...view.borders.map((b) => [b.key, b.theme] as [number, theme])]); this.mood = rgb(LOOKS[view.theme].dark); }

    push(view: lantern_view, tiles: [number, number][]) {
        this.land.learn([...view.regions, ...view.borders.map((b) => [b.key, b.theme] as [number, theme])]);
        for (const [i, t] of tiles) this.land.set(i, t);
        this.view = view;
        for (const e of view.events) this.react(e);
    }

    /** 부서지고 튀는 것. 화면이 어수선하지 않게 개수에 한도를 둔다 */
    burst(x: number, y: number, n: number, colors: string[], o: { speed?: number; up?: number; life?: number; z?: number; size?: number } = {}) {
        for (let i = 0; i < n && this.specks.length < SPECKS_MAX; i++) {
            const a = Math.random() * 6.283, v = (o.speed ?? 2) * (0.3 + Math.random() * 0.7);
            this.specks.push({ x, y, z: o.z ?? 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: (o.up ?? 4) * (0.5 + Math.random() * 0.5), size: o.size ?? (Math.random() < 0.3 ? 2 : 1), color: colors[i % colors.length], age: 0, life: (o.life ?? 0.6) * (0.7 + Math.random() * 0.5) });
        }
    }
    rock(x: number, y: number) { const c = LOOKS[this.land.theme_at(Math.floor(x), Math.floor(y))]; return [c.top[1], c.face[0], c.rim]; }
    /** 화면을 흔들고 천장에서 모래와 돌을 떨어뜨린다 */
    quake(power: number, crumble = power * 12) { this.shake = Math.max(this.shake, power); this.crumble = Math.min(40, this.crumble + crumble); }

    react(e: lantern_event) {
        const pop = (text: string, color: string, icon?: string) => this.floats.push({ x: e.x, y: e.y - 0.4 - this.floats.filter((f) => f.age < 0.15 && Math.hypot(f.x - e.x, f.y - e.y) < 1.5).length * 0.45, text, color, age: 0, icon });
        const ring = (r: number, color: string, life = 0.35) => this.effects.push({ x: e.x, y: e.y, x2: 0, y2: 0, r, color, age: 0, life, line: false });
        const line = (color: string) => this.effects.push({ x: e.x, y: e.y, x2: e.x2!, y2: e.y2!, r: 0, color, age: 0, life: 0.12, line: true });
        const mine = e.id === this.you, CURSE_POP = '변이!', line_from = (from: body, color: string) => this.effects.push({ x: from.x, y: from.y, x2: e.x, y2: e.y, r: 0, color, age: 0, life: 0.25, line: true });
        switch (e.e) {
            case 'hit': {
                const from = this.me ?? e, d = Math.hypot(e.x - from.x, e.y - from.y) || 1, hard = e.k === 'weak' || e.n! >= 30;
                if (e.m !== undefined) this.struck.set(e.m, { age: 0, x: (e.x - from.x) / d, y: (e.y - from.y) / d, hard });
                if (e.k !== 'shield' && d < 6) {
                    this.burst(e.x, e.y, hard ? 7 : 3, hard ? ['#FFD34D', '#FFF8E7', '#FF8A2A'] : ['#FFF8E7', '#FFD98A'], { speed: hard ? 5 : 3.5, up: 3, life: 0.28, z: 0.4 });
                    const a = Math.random() * 3, r = hard ? 0.7 : 0.42; for (const turn of hard ? [0, 1.57] : [0]) this.effects.push({ x: e.x - Math.cos(a + turn) * r, y: e.y - Math.sin(a + turn) * r, x2: e.x + Math.cos(a + turn) * r, y2: e.y + Math.sin(a + turn) * r, r: 0, color: '#FFFFFF', age: 0, life: 0.09, line: true });
                    if (d < 3) { this.stop = Math.max(this.stop, hard ? STOP_S * 1.6 : STOP_S * 0.7); this.shake = Math.max(this.shake, hard ? 0.14 : 0.05); }
                }
                // 여럿이 때리면 숫자가 쌓여 정작 볼 것을 가린다. 거의 동시에 난 것은 하나로 더한다
                const same = this.floats.find((f) => f.sum && f.age < 0.25 && Math.hypot(f.x - e.x, f.y - e.y) < 1);
                if (same) { same.sum! += e.n!; same.text = e.k === 'weak' ? `${same.sum}!` : String(same.sum); if (e.k === 'weak') same.color = '#FFD34D'; break; }
                pop(e.k === 'weak' ? `${e.n}!` : String(e.n), e.k === 'weak' ? '#FFD34D' : e.k === 'shield' ? '#8E8799' : '#FFF8E7');
                this.floats.at(-1)!.sum = e.n; break;
            }
            case 'combo': pop(`${COMBOS[e.k as combo].name}!${e.n ? ' 협공' : ''}`, '#FFD34D'); ring(2.4, e.k === 'crush' ? '#FFB03A' : '#9BE4FF', 0.45); this.shake = 0.25; break;
            case 'break': this.burst(e.x, e.y, 8, this.rock(e.x, e.y), { speed: 2.6 }); break;
            case 'dig': this.burst(e.x, e.y, 2, this.rock(e.x, e.y), { speed: 1.6, up: 3 }); break;
            case 'kill': this.burst(e.x, e.y, 14, ['#FFF8E7', '#FFD98A', '#C9C3B4'], { speed: 4.5, up: 5 }); ring(0.9, '#FFF8E7', 0.18); if (this.me && Math.hypot(e.x - this.me.x, e.y - this.me.y) < 4) { this.stop = Math.max(this.stop, STOP_S * 1.4); this.shake = Math.max(this.shake, 0.12); } break;
            case 'build': this.drops.push({ x: e.x, y: e.y, id: e.k!, age: -this.drops.length * 0.03, wall: e.k!.startsWith('wall') }); break;
            case 'pulse': ring(e.n!, e.k === 'ice' ? '#9BE4FF' : '#FF8A2A', 0.3); break;
            case 'thud': this.burst(e.x, e.y, 4, ['#FF8FD0', '#FFF8E7'], { speed: 2.5 }); this.shake = Math.max(this.shake, 0.08); break;
            case 'spill': ring(3, '#FFD34D', 0.6); this.burst(e.x, e.y, 24, ['#FFD34D', '#FFF8E7', '#9BE4FF'], { speed: 5, up: 8 }); this.quake(0.35, 10); break;
            case 'cart': this.burst(e.x, e.y, 8, ['#FFD34D', '#C9C3B4'], { speed: 2 }); break;
            case 'load': pop('폭탄 실음', '#FFB03A'); break;
            case 'fuse': pop('터진다!', '#FF8A76'); break;
            case 'fort': ring(6, e.k === 'lost' ? '#8E8799' : '#FF8FD0', 0.9); this.quake(0.5, 20); break;
            case 'wave': this.quake(0.45, 18); break;
            case 'den': this.quake(0.8, 34); break;
            case 'costume': pop('코스튬!', '#FF8FD0'); ring(2, '#FF8FD0', 0.7); this.burst(e.x, e.y, 18, ['#FF8FD0', '#FFD34D', '#9BE4FF', '#FFF8E7'], { speed: 3, up: 7, life: 1 }); break;
            case 'lamp_on': ring(4, '#FFD98A', 0.6); break;
            case 'lamp_out': pop('등불이 꺼졌다', '#8E8799'); break;
            case 'scene': if (mine) this.cut = { x: e.x, y: e.y, age: 0 }; break;
            case 'unique': ring(3, '#FFD34D', 1); pop(`${def_of(e.k!).name}!`, '#FFD34D'); this.quake(0.35, 6); break;
            case 'claim': ring(1.6, '#FFD34D', 0.6); this.burst(e.x, e.y, 16, ['#FFD34D', '#FFF8E7'], { speed: 3, up: 6 }); break;
            case 'power': pop(def_of(e.k!).unique!.name, '#FFD34D'); ring(4, '#FFD34D', 0.7); this.quake(0.3, 8); break;
            case 'duo': pop(`협동! ${DUOS[e.k as duo].name}`, '#7DF5E1'); ring(7, '#7DF5E1', 1); this.quake(0.6, 20); break;
            case 'star': line_from({ x: e.x + 3, y: e.y - 8 }, '#FFF8E7'); ring(1.3, '#C48BFF', 0.4); this.burst(e.x, e.y, 6, ['#C48BFF', '#FFF8E7', '#9BE4FF'], { speed: 3 }); this.shake = Math.max(this.shake, 0.2); break;
            case 'charged': if (mine) pop('유니크 준비!', '#FFD34D'); break;
            case 'curse': pop(CURSE_POP, '#FF8FB4'); this.quake(0.3, 10); break;
            case 'dry': pop('마력 부족', '#7FB2FF'); break;
            case 'fall': this.quake(0.5, 20); this.burst(e.x, e.y, 14, this.rock(e.x, e.y), { speed: 3 }); if (mine) pop(`${e.n}층 아래로!`, '#FFD34D'); break;
            case 'phase': ring(6, '#FF5A3A', 0.9); this.quake(0.8, 30); break;
            case 'nightfall': ring(11, '#5B3690', 0.7); this.quake(0.6, 24); break;
            case 'boss_act': this.crumble += 4; break;
            case 'torch': ring(7.5, '#FFD98A', 0.7); this.burst(e.x, e.y, 6, ['#FFD34D', '#F08A24'], { speed: 1.5, up: 5 }); break;
            case 'dead': this.burst(e.x, e.y, 14, ['#C9C3B4', '#7D7A78'], { speed: 2, up: 5 }); break;
            case 'lucky': pop(LUCK[e.k!], '#FFD34D'); ring(1.8, '#FFD34D', 0.6); break;
            case 'cursed': pop(LUCK[e.k!], '#FF8A76'); ring(1.8, '#B04A6A', 0.6); this.shake = 0.25; break;
            case 'pick': ring(0.6, '#8BE08A', 0.3); break;
            case 'smash': ring(0.7, '#E0A868', 0.25); this.burst(e.x, e.y, 7, ['#E0A868', '#8A5A2B', '#C9C3B4'], { speed: 2.4 }); break;
            case 'dud': pop('꽝…', '#8E8799'); break;
            case 'ambush': pop('뭔가 튀어나왔다!', '#FF8A76'); this.shake = 0.2; break;
            case 'crank': pop('덜컹', '#C9C3B4'); ring(4, '#8E8799', 0.4); break;
            case 'unlock': pop('금고가 열렸다!', '#FFD34D'); ring(1.8, '#FFD34D', 0.6); break;
            case 'charred': pop('장비는 부서졌다', '#8E8799'); break;
            case 'vault': pop('봉인이 풀렸다!', BIND); ring(5, BIND, 0.8); this.shake = 0.5; break;
            case 'spike': pop('가시!', '#FF8A76'); break;
            case 'snare': pop('덫에 걸렸다!', BIND); this.shake = mine ? 0.3 : 0.1; break;
            case 'gloom': ring(1.2, GLINT, 0.5); break;
            case 'fade': ring(0.7, '#8E8799', 0.4); break;
            case 'hold': pop('붙잡혔다!', BIND); this.shake = mine ? 0.3 : 0.1; break;
            case 'freed': pop('풀려났다!', '#9BE8A6'); break;
            case 'shield_up': ring(3, BIND, 0.7); this.shake = 0.5; break;
            case 'pillar': ring(1.6, BIND, 0.5); this.shake = 0.25; break;
            case 'stun': pop('쓰러졌다!', '#FFD34D'); ring(3, '#FFD34D', 0.6); this.shake = 0.5; break;
            case 'hurt': pop(`-${e.n}`, '#FF6A55'); if (mine) { this.shake = 0.2; this.hurt_at = 0; this.stop = Math.max(this.stop, STOP_S); } this.burst(e.x, e.y, 5, ['#FF6A55', '#FFF8E7'], { speed: 3, life: 0.3, z: 0.4 }); break;
            case 'block': pop('막음', '#9BE4FF'); break;
            case 'gain': pop(`+${Math.round(e.n!)}`, GAINS[e.k!][1], GAINS[e.k!][0]); break;
            case 'heal': pop(`+${e.n}`, '#8BE08A'); break;
            case 'revive': pop('일어났다!', '#9BE8A6'); break;
            case 'roar': pop('몰려온다!', '#FF8A76'); this.quake(0.4, 14); break;
            case 'boss_wake': this.quake(0.7, 30); break;
            case 'boom': ring(e.n!, '#FF8A2A', 0.45); this.burst(e.x, e.y, 18, ['#FF8A2A', '#FFD34D', '#5b4a40'], { speed: 5, up: 6 }); this.quake(0.4, 16); break;
            case 'slam': if (e.k === 'line') this.effects.push({ x: e.x, y: e.y, x2: e.x2!, y2: e.y2!, r: 0, color: '#FF5A3A', age: 0, life: 0.3, line: true }); else ring(e.n!, '#FF5A3A', 0.3); this.burst(e.x, e.y, 6, this.rock(e.x, e.y), { speed: 3 }); this.shake = Math.max(this.shake, 0.18); this.crumble += 2; break;
            case 'shot': line('#FFF8E7'); break;
            case 'spark': line('#FFE97A'); break;
            case 'swap': ring(0.8, '#FFF8E7', 0.25); break;
            case 'skill': if (e.n) ring(e.n, e.k === 'frost' ? '#9BE4FF' : e.k === 'heal' ? '#8BE08A' : e.k === 'nova' ? '#FFB03A' : '#FFF8E7', 0.4); break;
        }
    }

    /** 내 캐릭터는 서버 답을 기다리지 않고 먼저 움직이고, 서버 위치로 조금씩 맞춘다 */
    move_me(dt: number) {
        const real = this.view!.miners.find((m) => m.id === this.you);
        if (!real) return;
        if (!this.me || Math.hypot(real.x - this.me.x, real.y - this.me.y) > SNAP) this.me = { x: real.x, y: real.y };
        const going = real.status === 'ok' && !real.held && this.view!.phase !== 'dead' && (this.keys.dx || this.keys.dy);
        if (going) walk(this.known, this.me, this.keys.dx, this.keys.dy, this.view!.self!.speed * dt);
        const pull = Math.min(1, dt * (going ? 1.5 : 9));
        this.me.x += (real.x - this.me.x) * pull;
        this.me.y += (real.y - this.me.y) * pull;
        this.bodies.set(this.you, this.me);
    }

    body_of(key: string, to: body, dt: number): body {
        if (key === this.you && this.me) return this.me;
        const b = this.bodies.get(key);
        if (!b || Math.hypot(b.x - to.x, b.y - to.y) > 3) { const fresh = { x: to.x, y: to.y }; this.bodies.set(key, fresh); return fresh; }
        const pull = 1 - Math.exp(-dt * 16);
        b.x += (to.x - b.x) * pull; b.y += (to.y - b.y) * pull;
        return b;
    }

    draw(dt: number, now: number) {
        const v = this.view, box = this.canvas;
        const scale = Math.max(2, Math.round(box.clientWidth / (TILES_WIDE * T)));
        const w = Math.ceil(box.clientWidth / scale), h = Math.ceil(box.clientHeight / scale);
        if (box.width !== w || box.height !== h) { box.width = w; box.height = h; }
        const g = box.getContext('2d')!;
        g.imageSmoothingEnabled = false;
        g.fillStyle = LOOKS.cave.deep[0]; g.fillRect(0, 0, w, h);
        if (!v) return;
        this.move_me(dt);
        // 내 걸음은 그대로 두고 나머지만 잠깐 멎는다. 조작까지 멎으면 묵직한 것이 아니라 버벅이는 것이 된다
        if (this.stop > 0) { this.stop -= dt; dt *= 0.1; }
        this.hurt_at += dt;
        const focus = this.camera(dt, v);
        this.shake = Math.max(0, this.shake - dt);
        const jolt = screen_setting.shake && this.shake ? Math.sin(now * 90) * Math.min(3, 1 + this.shake * 3) : 0, bounce = jolt ? Math.round(Math.cos(now * 73) * Math.abs(jolt) * 0.6) : 0;
        const cx = Math.round(focus.x * T - w / 2 + jolt), cy = Math.round(focus.y * T - h / 2) + bounce;
        const px = (p: body) => ({ x: Math.round(p.x * T - cx), y: Math.round(p.y * T - cy) });

        this.land.feet = [...v.miners.filter((m) => !m.away && m.status === 'ok').map((m) => this.bodies.get(m.id) ?? m), ...v.mobs.map((o) => this.bodies.get(`m${o.id}`) ?? o)];
        this.walkers(v);
        this.sparks = this.land.draw(g, cx, cy, w, h, now);
        for (const [i, n] of v.cracks) {
            g.fillStyle = 'rgba(0,0,0,.55)';
            const x = (i % MAP_W) * T - cx, y = Math.floor(i / MAP_W) * T - cy;
            for (let k = 0; k < n * 4; k++) g.fillRect(x + 2 + Math.floor(noise(i, k + 20) * 12), y + 2 + Math.floor(noise(i, k + 40) * 12), 2, 1);
        }

        for (const [i, way] of v.rails) { const x = (i % MAP_W) * T - cx, y = Math.floor(i / MAP_W) * T - cy; if (way) { g.save(); g.translate(x + 8, y + 8); g.rotate(Math.PI / 2); g.drawImage(image('rail'), -8, -8); g.restore(); } else g.drawImage(image('rail'), x, y); }
        for (const t of v.traps) { const p = px(t); g.globalAlpha = t.kind === 'spike' && !t.up ? 0.7 : 1; g.drawImage(image(`trap_${t.kind}`), p.x - 8, p.y - 8); g.globalAlpha = 1; }
        for (const t of v.plates) { const p = px(t); g.drawImage(image(t.on ? 'plate_on' : 'plate'), p.x - 8, p.y - 8); }
        for (const z of v.zones) this.zone(g, z, px, w, h);
        // 아래쪽에 있는 것이 앞에 보이도록 세로 위치 순으로 그린다
        const things: { y: number; run: () => void }[] = [];
        const fire = (p: body, big: boolean, lit: boolean, progress = 0) => { const q = px(p); things.push({ y: p.y, run: () => { if (big) g.drawImage(image(lit || progress > 0 ? 'hearth_big_lit' : 'hearth_big'), q.x - 16, q.y - 26); else g.drawImage(image(lit || progress > 0 ? 'hearth_lit' : 'hearth'), q.x - 8, q.y - 11); if (!lit && progress > 0) this.gauge(g, q.x, q.y - (big ? 32 : 16), progress / HEARTH_S, '#F08A24'); } }); };
        fire(v.camp, false, true);
        for (const f of v.hearths) fire(f, f.big, f.lit, f.progress);
        for (const t of v.tombs) { const p = px(t); things.push({ y: t.y, run: () => { this.shadow(g, p.x, p.y + 5, 6); g.drawImage(image('tomb', t.color), p.x - 8, p.y - 9); } }); }
        for (const f of v.finds) {
            if (f.kind === 'shaft') { const p = px(f); g.drawImage(image('shaft'), p.x - 16, p.y - 16); continue; }
            if (f.kind === 'unique') { this.pillar_of_light(g, f, px, now, things, v); continue; }
            if (f.kind === 'giant') { const p = px(f), jolt = f.rate > 0 ? Math.round(Math.sin(now * 40)) : 0; things.push({ y: f.y, run: () => { this.shadow(g, p.x, p.y + 8, 11); g.drawImage(image('giant_ore'), p.x - 16 + jolt, p.y - 22, 32, 32); if (f.rate > 0) this.gauge(g, p.x, p.y - 28, f.rate, '#FFD34D'); } }); continue; }
            if (f.kind === 'switch') { const p = px(f); things.push({ y: f.y, run: () => g.drawImage(image(f.item === 'on' ? 'switch_on' : 'switch_off'), p.x - 8, p.y - 10) }); continue; }
            const p = px(f), id = f.kind === 'mush' ? MUSH_ART[this.land.theme_at(Math.floor(f.x), Math.floor(f.y))] ?? 'mushroom_brown' : FIND_ART[f.kind];
            things.push({ y: f.y, run: () => { this.shadow(g, p.x, p.y + 5, 6); g.drawImage(image(id), p.x - 8, p.y - 9 + (f.kind === 'safe' && f.rate > 0 ? Math.round(Math.sin(now * 30)) : 0)); if (f.rate > 0) this.gauge(g, p.x, p.y - 15, f.rate, '#FFD34D'); } });
        }
        for (const t of v.torches) { const p = px(t); things.push({ y: t.y, run: () => g.drawImage(image(TORCHES[t.tier].id), p.x - 8, p.y - 12) }); }
        for (const c of v.chests) { const p = px(c); things.push({ y: c.y, run: () => { this.shadow(g, p.x, p.y + 5, 7); g.globalAlpha = c.open ? 0.4 : 1; g.drawImage(image(has_sprite('chest') ? 'chest' : 'r02'), p.x - 8, p.y - 9); g.globalAlpha = 1; } }); }
        for (const o of v.props) { const p = px(o); things.push({ y: o.y, run: () => {
            const blink = o.kind === 'bomb' && Math.sin(now * (o.left < 0.5 ? 50 : 20)) > 0;
            g.drawImage(image(`t_${o.kind}`), p.x - 8, p.y - 10 + (blink ? -1 : 0));
            if (blink) { g.fillStyle = 'rgba(255,90,40,.5)'; g.fillRect(p.x - 5, p.y - 6, 10, 10); }
        } }); }
        for (const t of v.towers) { const p = px(t); things.push({ y: t.y, run: () => { this.shadow(g, p.x, p.y + 5, 7); g.drawImage(image(`tower_${t.kind}`), p.x - 8, p.y - 10); if (t.hp < t.max) this.gauge(g, p.x, p.y - 15, t.hp / t.max, '#7DF5E1'); } }); }
        for (const c of v.carts) { const b = this.body_of(`c${c.id}`, c, dt), p = px(b), going = !!(c.dx || c.dy), jolt = going || c.fuse ? Math.round(Math.sin(now * 50)) : 0; things.push({ y: b.y, run: () => { this.shadow(g, p.x, p.y + 5, 7); g.drawImage(image(c.dy ? 'cart_up' : 'cart'), p.x - 8, p.y - 10 + jolt); for (let k = 0; k < c.cap; k++) { g.fillStyle = '#1B1410'; g.fillRect(p.x - c.cap * 2 + k * 4, p.y - 15, 4, 4); g.fillStyle = k < c.load ? '#FF6A55' : '#4A3340'; g.fillRect(p.x - c.cap * 2 + k * 4 + 1, p.y - 14, 2, 2); } if (c.hp < c.max) this.gauge(g, p.x, p.y + 8, c.hp / c.max, '#C9C3B4'); if (going) this.burst(b.x, b.y + 0.3, 1, ['#FFD34D', '#FF8A2A'], { speed: 1, up: 2, life: 0.25 }); } }); }
        for (const f of v.forts) { const p = px(f), won = f.state === 'won', jolt = f.state === 'fight' ? Math.round(Math.sin(now * 5) * 1) : 0; if (won) continue; things.push({ y: f.y, run: () => { this.shadow(g, p.x, p.y + 8, 11); g.globalAlpha = f.cool ? 0.6 : 1; g.drawImage(image(f.state === 'fight' ? 'core' : 'core_dim'), p.x - 12, p.y - 16 + jolt); g.globalAlpha = 1; if (f.state === 'fight') this.gauge(g, p.x, p.y - 22, f.hp / f.max, '#FF8FD0'); } }); }
        for (const c of v.gems) { const p = px(c), id = c.k === 'crystal' ? 'gem' : 'm_ore'; things.push({ y: c.y, run: () => g.drawImage(image(id), p.x - 5, Math.round(p.y - 6 + Math.sin(now * 5 + c.x * 3) * 1.5), 10, 10) }); }
        for (const o of v.mobs) {
            if (o.kind === 'pillar') { const p = px(o); things.push({ y: o.y, run: () => this.pillar(g, p.x, p.y) }); continue; }
            const b = this.body_of(`m${o.id}`, o, dt), p = px(b), boss = o.kind.startsWith('boss_'), size = o.kind === 'boss_warden' ? 64 : boss ? 48 : o.kind === 'ogre' ? 32 : 16;
            const hop = o.frozen ? 0 : FLOATS.includes(o.kind) ? Math.sin(now * 12 + o.id) * 2 - 3 : o.kind === 'golem' || o.kind === 'boss_furnace' ? -Math.abs(Math.sin(now * 4 + o.id)) : o.awake ? -Math.abs(Math.sin(now * 7 + o.id)) * 3 : 0;
            const hit = this.struck.get(o.id), k = hit ? Math.max(0, 1 - hit.age / 0.16) : 0, art = o.kind === 'boss_warden' && o.phase > 1 ? `boss_warden_${o.phase}` : o.kind;
            if (hit && (hit.age += dt) > 0.3) this.struck.delete(o.id);
            if (Math.abs(o.x - b.x) > 0.03) this.facing.set(o.id, o.x < b.x);
            const flip = SIDEWAYS.includes(o.kind) && this.facing.get(o.id) ? -1 : 1, kick = boss ? 2 : hit?.hard ? 7 : 4;
            things.push({ y: b.y, run: () => {
                this.shadow(g, p.x, p.y + 5, boss ? 16 : o.kind === 'ogre' ? 11 : 5);
                // 맞은 쪽으로 밀리며 납작해졌다가 돌아온다
                g.save(); g.translate(Math.round(p.x + (hit ? hit.x * k * kick : 0)), Math.round(p.y + 7 + (hit ? hit.y * k * kick : 0))); g.scale(flip * (1 + k * 0.22), 1 - k * 0.18);
                g.drawImage(hit && hit.age < FLASH_S ? white(art) : image(art), -size / 2, Math.round(hop - size), size, size); g.restore();
                if (o.slow && !o.frozen) { g.fillStyle = 'rgba(155,228,255,.3)'; g.fillRect(p.x - size / 2 + 2, p.y + 7 - size, size - 4, size); }
                if (o.frozen) { g.fillStyle = 'rgba(155,228,255,.55)'; g.fillRect(p.x - size / 2 + 1, p.y + 7 - size, size - 2, size); }
                if (!boss && o.hp < o.max) this.gauge(g, p.x, p.y - 13, o.hp / o.max, '#FF6A55');
            } });
        }
        for (const m of v.miners) {
            if (m.away) continue;
            const b = this.body_of(m.id, m, dt), p = px(b);
            things.push({ y: b.y, run: () => this.miner(g, m, p, now) });
        }
        things.sort((a, b) => a.y - b.y).forEach((t) => t.run());

        this.omens(v, now);
        this.darken(g, w, h, cx, cy, now, dt);
        this.rubble(g, px, w, h, dt);
        this.signs(g, v, px, now, w, h);
        for (const f of v.forts) if (f.state === 'fight' && f.left) { const p = px(f); this.label(g, `${f.wave + 1}번째 무리까지 ${f.left}초`, p.x, p.y - 27, '#FF8FD0'); }
        for (const o of this.drops) {
            o.age += dt; if (o.age < 0) continue;
            const p = px(o), k = Math.min(1, o.age / DROP_S);
            if (k < 1) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(p.x - 8, p.y - 8, 16, 16); g.drawImage(image(o.id), p.x - 8, Math.round(p.y - 8 - (1 - k * k) * 44)); }
            else { this.burst(o.x, o.y + 0.4, 7, this.rock(o.x, o.y), { speed: 3, up: 2, life: 0.35 }); this.shake = Math.max(this.shake, 0.12); o.age = 99; }
        }
        this.drops = this.drops.filter((o) => o.age < 9);
        for (const b of v.shots) {
            const p = px(b), len = Math.hypot(b.vx, b.vy) || 1, color = b.mine && b.element === 'none' ? '#FFE97A' : ELEMENTS[b.element];
            // 꼬리를 남겨야 어디서 어디로 가는지 한 장면만 봐도 보인다
            for (let k = 4; k > 0; k--) { g.globalAlpha = 0.5 - k * 0.1; g.fillStyle = color; g.fillRect(Math.round(p.x - b.vx / len * k * 4) - 1, Math.round(p.y - 4 - b.vy / len * k * 4) - 1, 3, 3); }
            g.globalAlpha = 1;
            if (b.mine) { g.fillStyle = color; g.fillRect(p.x - 3, p.y - 5, 7, 3); g.fillRect(p.x - 1, p.y - 7, 3, 7); g.fillStyle = '#FFFFFF'; g.fillRect(p.x - 1, p.y - 5, 3, 3); }
            else { g.fillStyle = '#1B1410'; g.fillRect(p.x - 3, p.y - 7, 6, 6); g.fillStyle = ELEMENTS[b.element]; g.fillRect(p.x - 2, p.y - 6, 4, 4); }
            if (Math.random() < 0.35) this.burst(b.x, b.y, 1, [color], { speed: 0.6, up: 1, z: 0.3, life: 0.3, size: 1 });
        }
        for (const e of this.effects) {
            e.age += dt;
            const p = px(e), k = Math.min(1, e.age / e.life);
            g.globalAlpha = 1 - k; g.strokeStyle = e.color; g.lineWidth = e.line ? 1 : 2;
            g.beginPath();
            if (e.line) { const q = px({ x: e.x2, y: e.y2 }); g.moveTo(p.x, p.y - 4); g.lineTo(q.x, q.y - 4); } else g.arc(p.x, p.y, e.r * T * (0.35 + k * 0.65), 0, 7);
            g.stroke(); g.globalAlpha = 1;
        }
        this.effects = this.effects.filter((e) => e.age < e.life);
        // HP 는 어둠보다 위에 그린다. 어두울 때야말로 봐야 하는 숫자다
        for (const m of v.miners) if (!m.away && m.status === 'ok') {
            const p = px(this.bodies.get(m.id) ?? m), me = m.id === this.you, wide = me ? 24 : 18, rate = m.hp / m.max;
            g.fillStyle = '#1B1410'; g.fillRect(p.x - wide / 2 - 1, p.y + 9, wide + 2, me ? 5 : 4);
            g.fillStyle = rate < 0.3 ? (Math.sin(now * 12) > 0 ? '#FFFFFF' : '#FF3B2F') : rate < 0.6 ? '#FFB03A' : '#5FD873'; g.fillRect(p.x - wide / 2, p.y + 10, Math.round(wide * rate), me ? 3 : 2);
            if (m.shield) { g.fillStyle = '#9BE4FF'; g.fillRect(p.x - wide / 2, p.y + 9, Math.min(wide, Math.round(wide * m.shield / 50)), 1); }
        }
        for (const m of v.miners) if (!m.away && m.status !== 'dead' && !m.mood) this.bubble(g, v, m, px(this.bodies.get(m.id) ?? m), now);
        g.font = '8px Galmuri7'; g.textAlign = 'center';
        for (const m of v.miners) {
            if (m.away || m.id === this.you) continue;
            const p = px(this.bodies.get(m.id) ?? m);
            this.label(g, m.name, p.x, p.y - 17, COLORS[m.color][0]);
        }
        // 말은 이름보다 위에 그리고, 붙어 선 사람끼리 겹치면 위로 쌓는다. 가려진 말은 안 한 말과 같다
        const said: number[][] = [];
        for (const m of v.miners) if (!m.away && m.mood && m.status !== 'dead') this.face(g, m, px(this.bodies.get(m.id) ?? m), now, said);
        g.textAlign = 'center';
        if (v.goal && !this.cut) this.goal(g, v.goal, px, now, w, h);
        if (this.hurt_at < 0.22) { g.fillStyle = `rgba(255,40,30,${0.32 * (1 - this.hurt_at / 0.22)})`; g.fillRect(0, 0, w, h); }
        for (const f of this.floats) { f.age += dt; const p = px(f), y = Math.round(p.y - 8 - f.age * 16); if (f.icon && has_sprite(f.icon)) g.drawImage(image(f.icon), p.x - 16, y - 9, 12, 12); this.label(g, f.text, p.x + (f.icon ? 4 : 0), y, f.color); }
        this.floats = this.floats.filter((f) => f.age < FLOAT_S);
    }

    /** 탐지기나 스위치가 드러낸 방으로 카메라가 다녀온다. 그동안 규칙이 나를 지켜 준다 */
    camera(dt: number, v: lantern_view): body {
        const me = this.me ?? v.camp, c = this.cut;
        if (!c) return me;
        if ((c.age += dt) >= SCENE_S) { this.cut = null; return me; }
        const go = 0.9, k = Math.min(1, c.age / go, (SCENE_S - c.age) / go), ease = k * k * (3 - 2 * k);
        return { x: me.x + (c.x - me.x) * ease, y: me.y + (c.y - me.y) * ease };
    }
    skip_cut() { if (!this.cut || this.cut.age > SCENE_S - 0.9) return false; this.cut.age = SCENE_S - 0.9; return true; }

    /** 목표까지의 방향과 거리. 화면 밖이면 가장자리에 붙는다 */
    goal(g: CanvasRenderingContext2D, to: { x: number; y: number; name: string }, px: (p: body) => body, now: number, w: number, h: number) {
        const p = px(to), x = Math.min(w - 46, Math.max(46, p.x)), y = Math.min(h - 84, Math.max(70, p.y)), me = this.me ?? to, a = Math.atan2(p.y - y, p.x - x), out = x !== p.x || y !== p.y;
        g.save(); g.translate(x, y); if (out) g.rotate(a); else g.rotate(Math.PI / 2); g.translate(Math.round(Math.sin(now * 5) * 2), 0);
        g.fillStyle = '#1B1410'; g.fillRect(4, -6, 12, 12); g.fillStyle = '#7DF5E1'; for (let k = 0; k < 5; k++) g.fillRect(5 + k * 2, k - 5, 2, 10 - k * 2); g.restore();
        this.label(g, `${to.name} ${Math.round(Math.hypot(to.x - me.x, to.y - me.y))}칸`, x, y - 11, '#7DF5E1');
    }

    /** 어둠에 묻히면 안 되는 것들. 반짝임은 안 보이는 벽 속에서도 보여야 유혹이 된다 */
    signs(g: CanvasRenderingContext2D, v: lantern_view, px: (p: body) => body, now: number, w: number, h: number) {
        g.font = '8px Galmuri7'; g.textAlign = 'center';
        for (const i of v.glints) {
            const beat = Math.sin(now * 3 + i * 1.7), p = px({ x: (i % MAP_W) + 0.5, y: Math.floor(i / MAP_W) + 0.5 });
            if (beat < -0.3) continue;
            const r = beat > 0.6 ? 3 : 2;
            g.fillStyle = GLINT; g.fillRect(p.x - r, p.y, r * 2 + 1, 1); g.fillRect(p.x, p.y - r, 1, r * 2 + 1);
            g.fillStyle = '#FFFFFF'; g.fillRect(p.x, p.y, 1, 1);
        }
        for (const c of v.scents) { const p = px(c); g.globalAlpha = 0.65 + Math.sin(now * 4 + c.x) * 0.3; if (c.k === 'eye') { g.fillStyle = '#FF5A3A'; g.fillRect(p.x - 3, p.y - 2, 2, 2); g.fillRect(p.x + 2, p.y - 2, 2, 2); } else { g.fillStyle = '#FFD34D'; g.fillRect(p.x - 3, p.y, 7, 1); g.fillRect(p.x, p.y - 3, 1, 7); } g.globalAlpha = 1; }
        const boss = v.boss && v.mobs.find((o) => o.id === v.boss!.id), at = boss && px(this.bodies.get(`m${boss.id}`) ?? boss);
        for (const o of v.mobs) {
            const p = px(o.kind === 'pillar' ? o : this.bodies.get(`m${o.id}`) ?? o), top = p.y - (o.kind === 'boss_warden' ? 62 : o.kind.startsWith('boss_') ? 46 : 18);
            if (o.kind === 'pillar') {
                if (at) this.dashes(g, p, { x: at.x, y: at.y - 16 }, BIND, now);
                this.pillar(g, p.x, p.y); this.gauge(g, p.x, p.y - 24, o.hp / o.max, BIND);
            }
            if (o.mark) { const ice = o.mark === 'ice'; g.fillStyle = '#1B1410'; g.fillRect(p.x - 4, top - 4, 9, 9); g.fillStyle = ice ? '#9BE4FF' : '#FFB03A'; if (ice) { g.fillRect(p.x - 2, top, 5, 1); g.fillRect(p.x, top - 2, 1, 5); } else { g.fillRect(p.x, top - 3, 1, 4); g.fillRect(p.x, top + 2, 1, 1); } }
            if (o.stun) for (let k = 0; k < 4; k++) { const a = now * 4 + k * Math.PI / 2; g.fillStyle = '#FFD34D'; g.fillRect(Math.round(p.x + Math.cos(a) * 16) - 1, Math.round(top + Math.sin(a) * 4) - 1, 3, 3); }
        }
        if (at && v.boss!.tell) {
            const text = TELLS[v.boss!.tell!] ?? '', wide = Math.ceil(g.measureText(text).width) + 10, y = at.y - (boss!.kind === 'boss_warden' ? 74 : 58);
            g.fillStyle = '#1B1410'; g.fillRect(at.x - wide / 2 - 1, y - 9, wide + 2, 14); g.fillStyle = Math.sin(now * 14) > 0 ? '#FF5A3A' : '#C93A22'; g.fillRect(at.x - wide / 2, y - 8, wide, 12);
            this.label(g, text, at.x, y + 1, '#FFF8E7');
        }
        if (at && v.boss!.shield) {
            g.strokeStyle = BIND; g.lineWidth = 2; g.globalAlpha = 0.6 + Math.sin(now * 6) * 0.25;
            g.beginPath(); g.arc(at.x, at.y - 16, 28, 0, 7); g.stroke(); g.globalAlpha = 1;
        }
        const bait = v.boss?.chase && v.miners.find((m) => m.id === v.boss!.chase);
        if (at && bait) { const p = px(this.bodies.get(bait.id) ?? bait); this.dashes(g, { x: at.x, y: at.y - 8 }, p, '#FF5A3A', now); this.label(g, '쫓기는 중', p.x, p.y + 25, '#FF8A76'); }
        for (const m of v.miners) {
            const word = SAYS.find((w) => w.id === m.mood && w.loud), calls = m.status === 'ok' && !m.held && (word || (m.alarm && m.id !== this.you));
            if (m.away || m.status === 'dead' || (!m.held && m.status === 'ok' && !calls)) continue;
            const p = px(this.bodies.get(m.id) ?? m), right = w;
            if (m.id !== this.you && (p.x < 8 || p.y < 8 || p.x > right - 8 || p.y > h - 8)) {
                // 화면 밖이면 어느 쪽인지라도 알아야 늦기 전에 간다
                const x = Math.min(right - 40, Math.max(40, p.x)), y = Math.min(h - 60, Math.max(44, p.y)), a = Math.atan2(p.y - y, p.x - x);
                g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#1B1410'; g.fillRect(4, -5, 10, 10); g.fillStyle = '#FF6A55'; for (let k = 0; k < 4; k++) g.fillRect(5 + k * 2, k - 4, 2, 8 - k * 2); g.restore();
                this.label(g, `${m.name} ${word ? word.text : m.held ? '붙잡힘' : m.alarm && m.status === 'ok' ? 'HP 위험!' : `${m.bleed}초`}`, x, y - 9, '#FF8A76');
                continue;
            }
            if (calls) continue;
            if (m.status === 'down') { this.label(g, `${m.bleed}초`, p.x, p.y + 20, '#FF8A76'); continue; }
            if (m.snared) g.drawImage(image('trap_snare_shut'), p.x - 8, p.y - 3);
            else for (let k = -6; k <= 6; k += 4) { g.fillStyle = '#1B1410'; g.fillRect(p.x + k - 1, p.y - 13, 3, 21); g.fillStyle = BIND; g.fillRect(p.x + k, p.y - 12, 1, 19); }
            this.gauge(g, p.x, p.y - 20, m.free / FREE_S, '#9BE8A6');
        }
    }

    /** 경고 바닥. 어두운 선 위에 밝은 선을 둘러 붉은 바닥에서도, 색을 못 가려도 보이게 한다 */
    zone(g: CanvasRenderingContext2D, z: lantern_view['zones'][number], px: (p: body) => body, w: number, h: number) {
        const p = px(z), R = z.r * T, edge = (trace: () => void, dash = false) => { for (const [color, width] of [['rgba(20,8,12,.7)', 3], [z.hold ? '#F0D9FF' : '#FFD9B0', z.hold ? 2 : 1]] as const) { g.strokeStyle = color; g.lineWidth = width; if (dash && width < 3) g.setLineDash([5, 4]); g.beginPath(); trace(); g.stroke(); g.setLineDash([]); } };
        const weak = z.hold ? 'rgba(150,70,255,.28)' : 'rgba(255,50,30,.22)', strong = z.hold ? 'rgba(196,139,255,.5)' : 'rgba(255,90,40,.4)';
        if (z.shape === 'night') {
            // 안전한 자리만 밝게 남긴다. 설명을 안 읽어도 빛으로 뛰어가게 된다
            g.fillStyle = `rgba(20,6,40,${0.35 + z.rate * 0.45})`; g.beginPath(); g.rect(0, 0, w, h); for (const c of z.safe!) { const q = px(c); g.moveTo(q.x + 2 * T, q.y); g.arc(q.x, q.y, 2 * T, 0, 7, true); } g.fill('evenodd');
            for (const c of z.safe!) { const q = px(c); g.strokeStyle = '#FFE97A'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 2 * T, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,233,122,.3)'; g.beginPath(); g.arc(q.x, q.y, 2 * T * z.rate, 0, 7); g.fill(); }
            return;
        }
        if (z.shape === 'line') {
            const q = px({ x: z.x2!, y: z.y2! }), a = Math.atan2(q.y - p.y, q.x - p.x), len = Math.hypot(q.x - p.x, q.y - p.y);
            g.save(); g.translate(p.x, p.y); g.rotate(a);
            g.fillStyle = weak; g.fillRect(0, -R, len, R * 2); g.fillStyle = strong; g.fillRect(0, -R, len * z.rate, R * 2);
            edge(() => g.rect(0, -R, len, R * 2)); g.restore();
            return;
        }
        const inner = (z.r0 ?? 0) * T;
        g.fillStyle = weak; g.beginPath(); g.arc(p.x, p.y, R, 0, 7); if (inner) { g.moveTo(p.x + inner, p.y); g.arc(p.x, p.y, inner, 0, 7, true); } g.fill('evenodd');
        g.fillStyle = strong; g.beginPath(); g.arc(p.x, p.y, inner + (R - inner) * z.rate, 0, 7); if (inner) { g.moveTo(p.x + inner, p.y); g.arc(p.x, p.y, inner, 0, 7, true); } g.fill('evenodd');
        edge(() => g.arc(p.x, p.y, R, 0, 7), z.hold);
        if (inner) { g.strokeStyle = '#FFE97A'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, inner, 0, 7); g.stroke(); }
    }

    /** 유니크가 떨어진 자리의 빛기둥. 주인의 색이라 누구 것인지 바로 안다 */
    pillar_of_light(g: CanvasRenderingContext2D, f: lantern_view['finds'][number], px: (p: body) => body, now: number, things: { y: number; run: () => void }[], v: lantern_view) {
        const p = px(f), color = COLORS[v.miners.find((m) => m.id === f.owner)?.color ?? 0][0], beat = 0.75 + Math.sin(now * 3) * 0.25;
        things.push({ y: f.y, run: () => this.shadow(g, p.x, p.y + 5, 6) });
        this.beams.push(() => {
            g.globalCompositeOperation = 'lighter';
            for (const [half, tint, a] of [[11, color, 0.28], [6, '#FFD34D', 0.35], [2, '#FFF8E7', 0.6]] as [number, string, number][]) { const fade = g.createLinearGradient(0, p.y - 130, 0, p.y + 4); fade.addColorStop(0, `${tint}00`); fade.addColorStop(1, tint); g.globalAlpha = a * beat; g.fillStyle = fade; g.fillRect(p.x - half, p.y - 130, half * 2, 134); }
            g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
            g.drawImage(image(f.item!), p.x - 8, Math.round(p.y - 14 + Math.sin(now * 2.5) * 2));
        });
        if (Math.random() < 0.3) this.specks.push({ x: f.x + Math.random() - 0.5, y: f.y, z: 0.2, vx: 0, vy: 0, vz: 7, size: 1, color: '#FFD34D', age: 0, life: 0.8 });
    }

    /** 걷는 것들이 바닥과 부딪힌 흔적. 물은 튀고 재는 날리고 얼음은 반짝인다 */
    walkers(v: lantern_view) {
        const movers = [...v.miners.filter((m) => !m.away && m.status === 'ok').map((m) => ({ id: m.id, run: m.run })), ...v.mobs.filter((o) => o.awake && o.kind !== 'bat').map((o) => ({ id: `m${o.id}`, run: false }))];
        for (const o of movers) {
            const b = this.bodies.get(o.id);
            if (!b) continue;
            const t = this.trail.get(o.id);
            if (!t) { this.trail.set(o.id, { x: b.x, y: b.y, step: 0 }); continue; }
            if (Math.hypot(b.x - t.x, b.y - t.y) < (o.run ? 0.55 : 0.8)) continue;
            const tx = Math.floor(b.x), ty = Math.floor(b.y), wet = this.land.wet(tx, ty), name = this.land.theme_at(tx, ty), side = ++t.step % 2 ? 0.14 : -0.14;
            t.x = b.x; t.y = b.y;
            if (wet) { this.burst(b.x, b.y + 0.3, o.run ? 8 : 5, STEPS.water, { speed: 1.5, up: 4, life: 0.4 }); this.effects.push({ x: b.x, y: b.y + 0.3, x2: 0, y2: 0, r: 0.8, color: '#8fe9f0', age: 0, life: 0.5, line: false }); }
            else this.burst(b.x + side, b.y + 0.35, o.run ? 4 : name === 'cave' || name === 'ruin' ? 2 : 3, STEPS[name], { speed: o.run ? 1.6 : 0.8, up: name === 'fire' ? 5 : 2, life: name === 'fire' ? 0.8 : 0.4 });
        }
        if (this.trail.size > 200) this.trail.clear();
    }

    /** 벽 너머의 낌새. 보스는 땅이 울리고, 둥지는 모래가 흘러내리고, 보물은 금빛이, 쉼터는 온기가 샌다 */
    omens(v: lantern_view, now: number) {
        const me = this.me;
        if (!me) return;
        for (const b of v.borders) {
            if (b.sign === 'none') continue;
            const at = room_spot(b.key), x = Math.max(at.x, Math.min(at.x + ROOM, me.x)), y = Math.max(at.y, Math.min(at.y + ROOM, me.y)), flat = Math.abs(y - me.y) < 0.01 ? 0 : 1;
            const spot = () => { const k = (Math.random() - 0.5) * 7; return { x: x + (flat ? k : 0), y: y + (flat ? 0 : k) }; };
            if (b.sign === 'hoard' && Math.random() < 0.12) { const p = spot(); this.burst(p.x, p.y, 1, ['#FFD34D', '#FFF8E7'], { speed: 0.5, up: 2.5, life: 0.9, size: 2 }); }
            if (b.sign === 'calm' && Math.random() < 0.1) { const p = spot(); this.specks.push({ x: p.x, y: p.y, z: 0, vx: (me.x - p.x) * 0.15, vy: (me.y - p.y) * 0.15, vz: 2.6, size: 1, color: '#FFB03A', age: 0, life: 1.3 }); }
            if (b.sign === 'nest' && Math.random() < 0.07) { const p = spot(); this.burst(p.x, p.y, 2, this.rock(p.x, p.y), { speed: 0.5, up: 0.5, z: 0.8, life: 0.5 }); }
            if (b.sign === 'boss' && now > this.omen_at) { this.omen_at = now + 5; this.quake(0.45, 14); for (let i = 0; i < 5; i++) { const p = spot(); this.burst(p.x, p.y, 3, this.rock(p.x, p.y), { speed: 1, up: 1, z: 0.8 }); } this.on_omen('boss'); }
        }
    }

    /** 튀는 조각과 천장에서 떨어지는 모래·돌 */
    rubble(g: CanvasRenderingContext2D, px: (p: body) => body, w: number, h: number, dt: number) {
        if (this.crumble > 0 && this.me) {
            const n = Math.min(this.crumble, dt * 26); this.crumble -= n;
            for (let i = 0; i < n + 0.5 && this.specks.length < SPECKS_MAX; i++) if (Math.random() < n) { const x = this.me.x + (Math.random() - 0.5) * w / T, y = this.me.y + (Math.random() - 0.5) * h / T, big = Math.random() < 0.2; this.specks.push({ x, y, z: 5 + Math.random() * 3, vx: 0, vy: 0, vz: 0, size: big ? 4 : Math.random() < 0.5 ? 2 : 1, color: this.rock(x, y)[big ? 1 : 2], age: 0, life: 1.4 }); }
        }
        for (const s of this.specks) {
            s.age += dt; s.vz -= GRAVITY * dt * (s.color === '#FFB03A' || s.size === 1 && s.vz > 0 && s.life > 1 ? 0.05 : 0.6); s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
            if (s.z < 0) { s.z = 0; s.vz = s.size > 2 && Math.abs(s.vz) > 3 ? -s.vz * 0.3 : 0; s.vx *= 0.5; s.vy *= 0.5; }
            const p = px({ x: s.x, y: s.y }), y = Math.round(p.y - s.z * T);
            g.globalAlpha = Math.min(1, (s.life - s.age) * 4);
            if (s.size > 2) { g.fillStyle = '#1B1410'; g.fillRect(p.x - 1, y - 1, s.size + 2, s.size + 2); }
            g.fillStyle = s.color; g.fillRect(p.x, y, s.size, s.size);
        }
        g.globalAlpha = 1;
        this.specks = this.specks.filter((s) => s.age < s.life);
        for (const run of this.beams) run();
        this.beams = [];
    }

    /** 무엇을 하는 중인지, 무엇이 위험한지는 화면 아래 글이 아니라 머리 위 말풍선으로 알린다. 가장 급한 것 하나만 */
    bubble(g: CanvasRenderingContext2D, v: lantern_view, m: lantern_view['miners'][number], p: body, now: number) {
        const mine = m.id === this.you, self = v.self, boss = v.boss;
        let icon = '', rate = 0, text = '', color = '#FFF8E7';
        if (m.status === 'down') { icon = 'e_help'; }
        else if (m.held) { icon = 'e_help'; }
        else if (mine && boss?.chase === m.id) { icon = 'e_eye'; text = '달아나!'; color = '#FF8A76'; }
        else if (m.doing) { icon = DOING[m.doing.kind] ?? 'e_hand'; rate = Math.min(1, m.doing.rate); }
        else if (!m.safe) { icon = 'e_dark'; if (Math.sin(now * 9) < -0.4) return; }
        else if (mine && m.hp < m.max * 0.3) { icon = 'e_heal'; text = 'R'; if (Math.sin(now * 7) < -0.4) return; }
        else if (mine && self?.near) { icon = 'e_key'; text = NEAR_TEXT[self.near] ?? ''; if (self.near === 'two') icon = 'e_two'; }
        else if (!mine && m.alarm) { icon = 'e_help'; if (Math.sin(now * 10) < -0.5) return; }
        else if (mine && boss?.shield) { text = '기둥을 부숴!'; color = BIND; }
        else if (mine && boss?.stun) { text = '지금!'; color = '#FFD34D'; }
        else if (mine && self?.tired) { icon = 'e_tired'; }
        else if (mine && self?.unique && self.unique.charge >= self.unique.need && v.mobs.some((o) => o.awake)) { icon = 'e_star'; text = 'F'; }
        if (!icon && !text) return;
        g.font = '8px Galmuri7'; g.textAlign = 'left';
        const label = text ? Math.ceil(g.measureText(text).width) : 0, wide = (icon ? 14 : 0) + (label ? label + 4 : 0) + 4, x = Math.round(p.x - wide / 2), y = Math.round(p.y - 36 - (mine ? 0 : 9) + Math.sin(now * 3) * 1);
        g.fillStyle = '#1B1410'; g.fillRect(x - 1, y - 1, wide + 2, 18); g.fillRect(p.x - 2, y + 17, 5, 2); g.fillRect(p.x - 1, y + 19, 3, 1);
        g.fillStyle = text && !icon ? '#2a1a30' : '#F4E6CC'; g.fillRect(x, y, wide, 16);
        if (rate) { g.fillStyle = '#FFB03A'; g.fillRect(x, y + 16 - Math.round(rate * 16), wide, Math.round(rate * 16)); }
        if (icon) g.drawImage(image(icon), x + 1, y);
        if (text) { g.fillStyle = icon ? '#1B1410' : color; g.fillText(text, x + (icon ? 17 : 4), y + 11); }
        g.textAlign = 'center';
    }

    /** 동료가 고른 표정과 말. 하는 일을 알리는 작은 말풍선보다 크고 통통 튄다 */
    face(g: CanvasRenderingContext2D, m: lantern_view['miners'][number], p: body, now: number, said: number[][]) {
        const w = SAYS.find((x) => x.id === m.mood);
        if (!w) return;
        g.font = '8px Galmuri7'; g.textAlign = 'left';
        const wide = Math.ceil(g.measureText(w.text).width) + 30, x = Math.round(p.x - wide / 2), hop = Math.round(Math.abs(Math.sin(now * 6)) * 3), hot = !!w.loud && Math.sin(now * 14) > 0;
        let top = Math.round(p.y - 46);
        for (let hit = said[0]; hit; top = hit ? hit[2] - SAY_STEP : top) hit = said.find((b) => x - 4 < b[1] && b[0] < x + wide + 4 && Math.abs(b[2] - top) < SAY_STEP)!;
        const stacked = top !== Math.round(p.y - 46);
        said.push([x, x + wide, top]);
        const y = top - hop;
        g.fillStyle = hot ? '#FF5A3A' : '#1B1410'; g.fillRect(x - 2, y - 2, wide + 4, 24); if (!stacked) { g.fillRect(p.x - 3, y + 22, 7, 2); g.fillRect(p.x - 1, y + 24, 3, 2); }
        g.fillStyle = '#F4E6CC'; g.fillRect(x, y, wide, 20); g.fillStyle = COLORS[m.color][0]; g.fillRect(x, y + 18, wide, 2);
        g.drawImage(image(`f_${w.id}`), x + 3, y + 1); g.fillStyle = '#1B1410'; g.fillText(w.text, x + 23, y + 13);
        g.textAlign = 'center';
    }

    dashes(g: CanvasRenderingContext2D, a: body, b: body, color: string, now: number) {
        g.strokeStyle = color; g.lineWidth = 1; g.globalAlpha = 0.75; g.setLineDash([4, 4]); g.lineDashOffset = -now * 24;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        g.setLineDash([]); g.globalAlpha = 1;
    }

    pillar(g: CanvasRenderingContext2D, x: number, y: number) {
        const box = (ox: number, oy: number, bw: number, bh: number, color: string) => { g.fillStyle = color; g.fillRect(x + ox, y + oy, bw, bh); };
        box(-8, 2, 16, 6, '#1B1410'); box(-7, 3, 14, 4, '#5B5470'); box(-6, -14, 12, 17, '#1B1410'); box(-5, -13, 10, 16, '#7A7194'); box(2, -13, 3, 16, '#544C6B');
        box(-8, -17, 16, 5, '#1B1410'); box(-7, -16, 14, 3, '#9990B5'); box(-3, -9, 6, 8, '#1B1410'); box(-2, -8, 4, 6, BIND); box(-2, -8, 1, 4, '#F0D9FF');
    }

    miner(g: CanvasRenderingContext2D, m: lantern_view['miners'][number], p: body, now: number) {
        g.save();
        g.translate(p.x, p.y);
        if (m.status !== 'ok') {
            // 죽은 자리에는 묘비가 선다. 몸은 그리지 않는다
            if (m.status === 'down') { this.shadow(g, 0, 6, 6); g.drawImage(image('hero_help', m.color), -8, -9 + (Math.sin(now * 8) > 0 ? -1 : 0)); }
            g.restore();
            if (m.status === 'down') this.gauge(g, p.x, p.y + 10, m.revive ? m.revive / REVIVE_S : m.bleed / BLEED_S, m.revive ? '#58B368' : '#D9432F');
            return;
        }
        const [immune, veil, haste, sun] = m.glow;
        if (immune) { g.strokeStyle = '#FFD34D'; g.globalAlpha = 0.6 + Math.sin(now * 9) * 0.3; g.lineWidth = 2; g.beginPath(); g.arc(0, -3, 13, 0, 7); g.stroke(); g.globalAlpha = 1; }
        if (sun) { g.fillStyle = 'rgba(255,240,170,.35)'; g.beginPath(); g.arc(0, -3, 16 + Math.sin(now * 4) * 2, 0, 7); g.fill(); }
        if ((haste || m.run) && m.moving) { g.globalAlpha = 0.3; for (const k of [1, 2]) g.drawImage(hero(m.look, m.color, m.dress), -8 - Math.round(m.fx * k * 4), 6 - HERO_H - Math.round(m.fy * k * 4)); g.globalAlpha = 1; }
        if (veil) g.globalAlpha = 0.45;
        this.shadow(g, 0, 6, 5);
        // 옷을 갈아입으면 몸 색이 바뀌므로 발밑의 색으로 누구인지 알린다
        g.fillStyle = COLORS[m.color][0]; g.fillRect(-6, 6, 12, 1);
        // 표정마다 몸짓도 다르다
        const dance = m.mood === 'dance', hop = ['joy', 'laugh', 'wow', 'love', 'come'].includes(m.mood) ? Math.round(Math.abs(Math.sin(now * 9)) * -5) : 0, sway = dance ? Math.round(Math.sin(now * 10) * 3) : m.mood === 'angry' ? Math.round(Math.sin(now * 45)) : 0;
        if (sway || hop) g.translate(sway, hop);
        if (m.mood === 'sad' || m.mood === 'sorry' || m.mood === 'thanks') g.rotate(0.14 * (m.fx < 0 ? -1 : 1));
        const bob = m.moving ? Math.round(Math.abs(Math.sin(now * 11)) * -2) : 0;
        if (dance ? Math.sin(now * 5) < 0 : m.fx < 0) g.scale(-1, 1);
        if (m.lamp) { g.drawImage(image('backlamp'), -13, -9 + bob, 12, 12); if (m.lamp < 0.15 && Math.sin(now * 12) > 0) { g.fillStyle = '#FF5A3A'; g.fillRect(-9, -11 + bob, 3, 2); } }
        g.drawImage(hero(m.look, m.color, m.dress), -8, 6 - HERO_H + bob);
        if (m.venom) { g.fillStyle = 'rgba(160,220,60,.35)'; g.fillRect(-5, -8 + bob, 10, 13); }
        if (m.chill) { g.fillStyle = 'rgba(155,228,255,.4)'; g.fillRect(-5, -8 + bob, 10, 13); }
        const swing = m.swing > 0 ? m.swing / 0.35 : 0;
        g.translate(5, -1 + bob);
        g.rotate(swing ? 1.5 - swing * 2.4 : 0.2);
        const held = m.look.find((id) => id.startsWith('w_')) ?? 'pick';
        g.drawImage(image(has_sprite(held) ? held : 'pick'), -2, -12);
        g.restore();
    }

    darken(g: CanvasRenderingContext2D, w: number, h: number, cx: number, cy: number, now: number, dt: number) {
        const v = this.view!, c = this.shade, look = LOOKS[v.theme], to = rgb(look.dark);
        this.mood = this.mood.map((n, i) => n + (to[i] - n) * Math.min(1, dt * MOOD_SPEED));
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        const s = c.getContext('2d')!;
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, w, h);
        s.fillStyle = `rgba(${this.mood.map(Math.round).join(',')},${DARKNESS})`; s.fillRect(0, 0, w, h);
        s.globalCompositeOperation = 'destination-out';
        // 따뜻한 빛은 HP 가 안 닳는 곳에만 쓴다. 혼자 든 등불이 주황이면 안전한 줄 안다
        const lights = [...[v.camp, ...v.hearths.filter((h) => h.lit)].map((f) => ({ x: f.x, y: f.y, r: LIGHT_CAMP, warm: 1, tint: 0 })), ...v.torches.map((t) => ({ x: t.x, y: t.y, r: t.r, warm: 1, tint: t.tier === 2 ? 1 : 0 })),
            ...v.finds.filter((f) => f.kind === 'bloom').map((f) => ({ x: f.x, y: f.y, r: BLOOM_LIGHT, warm: 0.8, tint: 0 })), ...v.finds.filter((f) => f.kind === 'unique').map((f) => ({ x: f.x, y: f.y, r: 3, warm: 1, tint: 0 })),
            ...v.props.filter((p) => p.kind === 'flare').map((p) => ({ x: p.x, y: p.y, r: LIGHT_FLARE, warm: 1, tint: 0 })),
            ...v.shots.map((b) => ({ x: b.x, y: b.y, r: b.mine ? LIGHT_SHOT : 1.4, warm: 0, tint: 0 })), ...v.zones.flatMap((z) => (z.safe ?? []).map((c) => ({ ...c, r: 2.4, warm: 1, tint: 0 }))),
            ...v.miners.filter((m) => m.status !== 'dead' && !m.away).map((m) => ({ ...(this.bodies.get(m.id) ?? m), r: m.glow[3] ? 11 : m.status === 'down' ? 2 : m.light, warm: m.glow[3] ? 1 : m.merged || m.lamp ? 0.8 : 0, tint: 0 })), ...v.forts.filter((f) => f.state === 'fight').map((f) => ({ x: f.x, y: f.y, r: FORT_LIGHT, warm: 1, tint: 1 })), ...v.towers.map((t) => ({ x: t.x, y: t.y, r: 1.8, warm: 0, tint: 0 })), ...v.gems.map((c) => ({ x: c.x, y: c.y, r: 0.9, warm: 0, tint: 0 })), ...(this.cut ? [{ x: this.cut.x, y: this.cut.y, r: 11, warm: 0, tint: 0 }] : [])];
        for (const o of v.hearths) if (!o.lit && o.progress) lights.push({ x: o.x, y: o.y, r: Math.round(2 + o.progress * 2), warm: 1, tint: 0 });
        const shown = lights.filter((l) => { const r = l.r * T * 1.5; return l.x * T - cx > -r && l.y * T - cy > -r && l.x * T - cx < w + r && l.y * T - cy < h + r; });
        const lift = (l: { x: number; y: number; r: number }, safe: boolean) => { const m = light_mask(l.r, safe); s.drawImage(m, Math.round(l.x * T - cx - m.width / 2), Math.round(l.y * T - cy - m.height / 2)); };
        for (const l of shown) lift(l, l.warm > 0);
        s.globalAlpha = 0.5;
        for (const l of this.sparks) lift(l, false);
        s.globalAlpha = 1;
        g.drawImage(c, 0, 0);
        // 어디까지가 안전한지 선으로도 보여 준다. 은은한 빛만으로는 경계를 몰라 죽는다
        g.strokeStyle = '#FFD98A'; g.lineWidth = 1; g.setLineDash([3, 5]); g.lineDashOffset = -now * 4;
        for (const l of shown) if (l.warm === 1) { g.globalAlpha = 0.28; g.beginPath(); g.arc(Math.round(l.x * T - cx), Math.round(l.y * T - cy), l.r * T, 0, 7); g.stroke(); }
        g.setLineDash([]); g.globalAlpha = 1;
        g.globalCompositeOperation = 'lighter';
        const glow = (l: { x: number; y: number }, r: number, stops: [number, string][]) => { const x = l.x * T - cx, y = l.y * T - cy, f = g.createRadialGradient(x, y, 0, x, y, r); for (const [at, color] of stops) f.addColorStop(at, color); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
        v.shots.forEach((b) => glow(b, (b.mine ? 2.4 : 1.4) * T, [[0, `${b.mine && b.element === 'none' ? '#FFE97A' : ELEMENTS[b.element]}88`], [0.4, `${ELEMENTS[b.element]}33`], [1, `${ELEMENTS[b.element]}00`]]));
        shown.forEach((l, i) => { if (!l.warm) return; if (l.tint) { glow(l, l.r * T, [[0, 'rgba(120,190,255,.17)'], [0.6, 'rgba(110,150,255,.07)'], [1, 'rgba(110,150,255,0)']]); return; } const a = (0.115 + Math.sin(now * 5 + i * 2) * 0.015) * l.warm; glow(l, l.r * T, [[0, `rgba(255,158,74,${a})`], [0.6, `rgba(255,128,50,${a * 0.45})`], [1, 'rgba(255,110,40,0)']]); });
        this.sparks.forEach((l, i) => { g.globalAlpha = 0.8 + Math.sin(now * 1.5 + i) * 0.2; glow(l, l.r * T * 1.2, [[0, `${l.color}2c`], [1, `${l.color}00`]]); });
        g.globalCompositeOperation = 'source-over';
        // 눈, 재, 거품, 반딧불. 같은 점이 테마마다 다른 쪽으로 흐른다
        const wrap = (n: number, size: number) => ((n % size) + size) % size;
        for (let k = 0; k < MOTES; k++) {
            g.globalAlpha = Math.max(0, Math.sin(now * 1.3 + k * 2.1)) * 0.75; g.fillStyle = look.glow[k % look.glow.length];
            g.fillRect(Math.round(wrap(noise(k, 1) * w * 1.3 + Math.sin(now * 0.4 + k) * 10 + now * look.drift[0] - cx, w)), Math.round(wrap(noise(k, 2) * h * 1.3 + now * look.drift[1] - cy, h)), k % 5 ? 1 : 2, k % 5 ? 1 : 2);
        }
        g.globalAlpha = 1;
    }

    shadow(g: CanvasRenderingContext2D, x: number, y: number, r: number) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - r, y, r * 2, 2); g.fillRect(x - r + 1, y - 1, r * 2 - 2, 4); }
    gauge(g: CanvasRenderingContext2D, x: number, y: number, rate: number, color: string) {
        g.fillStyle = '#1B1410'; g.fillRect(x - 9, y, 18, 4);
        g.fillStyle = color; g.fillRect(x - 8, y + 1, Math.round(16 * Math.min(1, Math.max(0, rate))), 2);
    }
    label(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
        g.fillStyle = '#1B1410';
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(text, x + ox, y + oy);
        g.fillStyle = color; g.fillText(text, x, y);
    }
}

/** 지도가 끝이 없으니 내 둘레만 보여 준다 */
export const MINI_W = 72, MINI_H = 52;
const MINI_COLORS: Record<number, string> = { [FLOOR]: '#8d7468', [ORE]: '#FFD34D', [WOOD]: '#C08A4E', [CRYSTAL]: '#D9A6FF', [GLOOM]: GLINT, [BEDROCK]: '#3b384b', [ODD]: '#FF8FB4', [FOSSIL]: '#FFF8E7', [ROOT]: '#8A5A2B', [NEST]: '#58B368', [LAMP]: '#B9F0FF', [SEAL]: '#A06CD5', [WALL_1]: '#C08A4E', [WALL_1 + 1]: '#C9C3B4', [WALL_1 + 2]: '#7FB2FF' };
const SIGN_ART: Record<string, [string, string]> = { boss: ['!', '#FF5A3A'], nest: ['!', '#FFB03A'], hoard: ['$', '#FFD34D'], calm: ['+', '#8BE08A'], fort: ['F', '#FF8FD0'] };
export function draw_minimap(c: HTMLCanvasElement, land: ground, v: lantern_view, you: string) {
    const g = c.getContext('2d')!, me = v.miners.find((m) => m.id === you) ?? v.camp, top = Math.floor(me.y - MINI_H / 2), left = Math.floor(me.x - MINI_W / 2);
    g.clearRect(0, 0, MINI_W, MINI_H);
    for (let y = Math.max(0, -top); y < MINI_H; y++) for (let x = 0; x < MINI_W; x++) { const t = land.known.get((y + top) * MAP_W + x + left); if (t !== UNKNOWN) { g.fillStyle = MINI_COLORS[t] ?? LOOKS[land.themes.get(Math.floor((y + top) / ROOM) * 1024 + Math.floor((x + left) / ROOM)) ?? 'cave'].face[1]; g.fillRect(x, y, 1, 1); } }
    const dot = (p: body, color: string, r = 1) => { g.fillStyle = color; g.fillRect(Math.floor(p.x) - left - (r - 1), Math.floor(p.y) - top - (r - 1), r * 2 - 1, r * 2 - 1); };
    for (const p of v.torches) dot(p, '#F08A24');
    dot(v.camp, '#F08A24', 2);
    for (const p of v.hearths) dot(p, p.lit ? '#F08A24' : '#FFF8E7', p.big ? 3 : 2);
    for (const c of v.chests) if (!c.open) { dot(c, '#FFD34D', 2); dot(c, '#1B1410'); }
    for (const f of v.finds) { if (f.kind === 'safe') { dot(f, '#FFF8E7', 2); dot(f, '#7D7A78'); } if (f.kind === 'unique') dot(f, '#FFD34D', 3); if (f.kind === 'shaft') { dot(f, '#FFF8E7', 3); dot(f, '#000', 2); } }
    for (const p of v.plates) dot(p, '#B9F0FF');
    for (const t of v.tombs) dot(t, '#C9C3B4');
    for (const f of v.forts) dot(f, '#FF8FD0', 3);
    for (const c of v.carts) dot(c, '#FF8A2A', 2);
    for (const t of v.towers) dot(t, '#7DF5E1');
    if (v.goal) dot({ x: Math.max(left + 2, Math.min(left + MINI_W - 3, v.goal.x)), y: Math.max(top + 2, Math.min(top + MINI_H - 3, v.goal.y)) }, '#7DF5E1', 3);
    for (const o of v.mobs) if (o.kind === 'pillar') dot(o, BIND, 2);
    g.font = '8px Galmuri7'; g.textAlign = 'center';
    for (const b of v.borders) { const at = room_spot(b.key), s = SIGN_ART[b.sign]; if (!s) continue; g.fillStyle = s[1]; g.fillText(s[0], Math.max(4, Math.min(MINI_W - 4, at.x + 8 - left)), Math.max(8, Math.min(MINI_H - 2, at.y + 11 - top))); }
    for (const m of v.miners) if (!m.away && m.status !== 'dead') dot(m, m.id === you ? '#FFF8E7' : COLORS[m.color][0], 2);
}
