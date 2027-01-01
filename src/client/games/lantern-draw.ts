import { BEDROCK, BLOOM_LIGHT, COMBOS, CRYSTAL, FLOOR, FOSSIL, FREE_S, GLOOM, HEARTH_S, LAMP, LIGHT_CAMP, LIGHT_FLARE, MAP_W, NEST, ODD, ORE, PLAYER_SPEED, REVIVE_S, ROOT, SEAL, UNKNOWN, WOOD, walk, type combo, type find_kind, type lantern_event, type lantern_view, type theme } from '../../shared/lantern.ts';
import { COLORS, HERO_H, draw, draw_hero, has_sprite } from '../sprite.tsx';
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
const FIND_ART: Record<Exclude<find_kind, 'mush'>, string> = { bloom: 'lantern_flower', pot: 'pot', barrel: 'barrel', crate: 'crate', junk: 'junk', safe: 'safe', keg: 'keg' };
const LUCK: Record<string, string> = { ore: '횡재!', item: '보물이 숨어 있었다!', heal: '따뜻한 기운', torch: '횃불 꾸러미!', crystal: '수정이다!', mobs: '몬스터 둥지였다!', blast: '터진다! 피해!', gas: '독가스! 피해!', dark: '횃불이 꺼졌다!' };
const FLOAT_S = 0.9;
const BIND = '#C48BFF';
const ELEMENTS: Record<string, string> = { none: '#FFF8E7', fire: '#FF8A2A', ice: '#9BE4FF', poison: '#B6E04A' };
const GAINS: Record<string, [string, string]> = { ore: ['m_ore', '#FFD34D'], wood: ['m_wood', '#E0A868'], gel: ['m_gel', '#8BE08A'], crystal: ['m_crystal', '#D9A6FF'], torch: ['torch', '#FFB03A'] };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

interface body { x: number; y: number }
interface floating { x: number; y: number; text: string; color: string; age: number; icon?: string; sum?: number }
interface effect { x: number; y: number; x2: number; y2: number; r: number; color: string; age: number; life: number; line: boolean }

const images = new Map<string, HTMLImageElement>();
function image(id: string, color = 0) {
    const key = `${id}:${color}`;
    let img = images.get(key);
    if (!img) { img = new Image(); img.src = draw(id, color); images.set(key, img); }
    return img;
}
function hero(look: string[], color: number) {
    const url = draw_hero(look, color);
    let img = images.get(url);
    if (!img) { img = new Image(); img.src = url; images.set(url, img); }
    return img;
}
export class lantern_scene {
    known: number[] = [];
    view: lantern_view | null = null;
    you = '';
    keys = { dx: 0, dy: 0 };
    me: body | null = null;
    shake = 0;
    bodies = new Map<string, body>();
    floats: floating[] = [];
    effects: effect[] = [];
    /** 가방을 열면 그만큼 가려지므로 내 자리를 보이는 쪽 가운데로 옮긴다(화면 픽셀) */
    shift = 0;
    speed = PLAYER_SPEED;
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

    reset(known: number[], view: lantern_view, you: string) { this.known = known; this.view = view; this.you = you; this.me = null; this.bodies.clear(); this.floats = []; this.effects = []; this.land.reset(known); this.land.learn(view.regions); this.mood = rgb(LOOKS[view.theme].dark); }

    push(view: lantern_view, tiles: [number, number][]) {
        this.land.learn(view.regions);
        for (const [i, t] of tiles) this.land.set(i, t);
        this.view = view;
        for (const e of view.events) this.react(e);
    }

    react(e: lantern_event) {
        const pop = (text: string, color: string, icon?: string) => this.floats.push({ x: e.x, y: e.y - 0.4 - this.floats.filter((f) => f.age < 0.15 && Math.hypot(f.x - e.x, f.y - e.y) < 1.5).length * 0.45, text, color, age: 0, icon });
        const ring = (r: number, color: string, life = 0.35) => this.effects.push({ x: e.x, y: e.y, x2: 0, y2: 0, r, color, age: 0, life, line: false });
        const line = (color: string) => this.effects.push({ x: e.x, y: e.y, x2: e.x2!, y2: e.y2!, r: 0, color, age: 0, life: 0.12, line: true });
        const mine = e.id === this.you;
        switch (e.e) {
            case 'hit': {
                // 여럿이 때리면 숫자가 쌓여 정작 볼 것을 가린다. 거의 동시에 난 것은 하나로 더한다
                const same = this.floats.find((f) => f.sum && f.age < 0.25 && Math.hypot(f.x - e.x, f.y - e.y) < 1);
                if (same) { same.sum! += e.n!; same.text = e.k === 'weak' ? `${same.sum}!` : String(same.sum); if (e.k === 'weak') same.color = '#FFD34D'; break; }
                pop(e.k === 'weak' ? `${e.n}!` : String(e.n), e.k === 'weak' ? '#FFD34D' : e.k === 'shield' ? '#8E8799' : '#FFF8E7');
                this.floats.at(-1)!.sum = e.n; break;
            }
            case 'combo': pop(`${COMBOS[e.k as combo].name}!${e.n ? ' 협공' : ''}`, '#FFD34D'); ring(2.4, e.k === 'crush' ? '#FFB03A' : '#9BE4FF', 0.45); this.shake = 0.25; break;
            case 'lucky': pop(LUCK[e.k!], '#FFD34D'); ring(1.8, '#FFD34D', 0.6); break;
            case 'cursed': pop(LUCK[e.k!], '#FF8A76'); ring(1.8, '#B04A6A', 0.6); this.shake = 0.25; break;
            case 'pick': ring(0.6, '#8BE08A', 0.3); break;
            case 'smash': ring(0.7, '#E0A868', 0.25); break;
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
            case 'hurt': pop(`-${e.n}`, '#FF6A55'); if (mine) this.shake = 0.18; break;
            case 'block': pop('막음', '#9BE4FF'); break;
            case 'gain': pop(`+${Math.round(e.n!)}`, GAINS[e.k!][1], GAINS[e.k!][0]); break;
            case 'heal': pop(`+${e.n}`, '#8BE08A'); break;
            case 'revive': pop('일어났다!', '#9BE8A6'); break;
            case 'roar': pop('몰려온다!', '#FF8A76'); this.shake = 0.35; break;
            case 'boss_wake': this.shake = 0.7; break;
            case 'boom': ring(e.n!, '#FF8A2A', 0.45); this.shake = 0.35; break;
            case 'slam': ring(e.n!, '#FF5A3A', 0.3); this.shake = 0.15; break;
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
        if (going) walk(this.known, this.me, this.keys.dx, this.keys.dy, this.speed * (real.chill ? 0.65 : 1) * dt);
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
        const focus = this.me ?? v.camp;
        this.shake = Math.max(0, this.shake - dt);
        const jolt = this.shake ? Math.sin(now * 90) * 2 : 0;
        const cx = Math.round(focus.x * T - w / 2 + this.shift / scale + jolt), cy = Math.round(focus.y * T - h / 2);
        const px = (p: body) => ({ x: Math.round(p.x * T - cx), y: Math.round(p.y * T - cy) });

        this.sparks = this.land.draw(g, cx, cy, w, h, now);
        for (const [i, n] of v.cracks) {
            g.fillStyle = 'rgba(0,0,0,.55)';
            const x = (i % MAP_W) * T - cx, y = Math.floor(i / MAP_W) * T - cy;
            for (let k = 0; k < n * 4; k++) g.fillRect(x + 2 + Math.floor(noise(i, k + 20) * 12), y + 2 + Math.floor(noise(i, k + 40) * 12), 2, 1);
        }

        for (const t of v.traps) { const p = px(t); g.globalAlpha = t.kind === 'spike' && !t.up ? 0.7 : 1; g.drawImage(image(`trap_${t.kind}`), p.x - 8, p.y - 8); g.globalAlpha = 1; }
        for (const t of v.plates) { const p = px(t); g.drawImage(image(t.on ? 'plate_on' : 'plate'), p.x - 8, p.y - 8); }
        for (const z of v.zones) {
            const p = px(z), r = z.r * T;
            // 맞으면 아픈 것과 붙잡히는 것은 피해야 할 절박함이 달라 색을 나눈다
            g.fillStyle = z.hold ? 'rgba(150,70,255,.28)' : 'rgba(255,50,30,.22)'; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
            g.fillStyle = z.hold ? 'rgba(196,139,255,.5)' : 'rgba(255,90,40,.4)'; g.beginPath(); g.arc(p.x, p.y, r * z.rate, 0, 7); g.fill();
            // 붉은 용암 바닥에서는 색만으로 안 보이고, 색을 못 가리는 사람도 있다. 어두운 선 위에 밝은 선을 두르고 모양도 달리한다
            g.beginPath(); g.arc(p.x, p.y, r, 0, 7);
            g.strokeStyle = 'rgba(20,8,12,.7)'; g.lineWidth = 3; g.stroke();
            g.strokeStyle = z.hold ? '#F0D9FF' : '#FFD9B0'; g.lineWidth = z.hold ? 2 : 1; if (z.hold) g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
        }
        // 아래쪽에 있는 것이 앞에 보이도록 세로 위치 순으로 그린다
        const things: { y: number; run: () => void }[] = [];
        for (const f of [v.camp, ...v.fires]) { const p = px(f); things.push({ y: f.y, run: () => g.drawImage(image('hearth_lit'), p.x - 8, p.y - 10) }); }
        for (const h of v.spare) { const p = px(h); things.push({ y: h.y, run: () => { g.drawImage(image(h.progress > 0 ? 'hearth_lit' : 'hearth'), p.x - 8, p.y - 11); if (h.progress > 0) this.gauge(g, p.x, p.y - 16, h.progress / HEARTH_S, '#F08A24'); } }); }
        for (const f of v.finds) {
            const p = px(f), id = f.kind === 'mush' ? MUSH_ART[this.land.theme_at(Math.floor(f.x), Math.floor(f.y))] ?? 'mushroom_brown' : FIND_ART[f.kind];
            things.push({ y: f.y, run: () => { this.shadow(g, p.x, p.y + 5, 6); g.drawImage(image(id), p.x - 8, p.y - 9 + (f.kind === 'safe' && f.rate > 0 ? Math.round(Math.sin(now * 30)) : 0)); if (f.rate > 0) this.gauge(g, p.x, p.y - 15, f.rate, '#FFD34D'); } });
        }
        for (const t of v.torches) { const p = px(t); things.push({ y: t.y, run: () => g.drawImage(image('torch'), p.x - 8, p.y - 12) }); }
        for (const c of v.chests) { const p = px(c); things.push({ y: c.y, run: () => { this.shadow(g, p.x, p.y + 5, 7); g.globalAlpha = c.open ? 0.4 : 1; g.drawImage(image(has_sprite('chest') ? 'chest' : 'r02'), p.x - 8, p.y - 9); g.globalAlpha = 1; } }); }
        for (const o of v.props) { const p = px(o); things.push({ y: o.y, run: () => {
            const blink = o.kind === 'bomb' && Math.sin(now * (o.left < 0.5 ? 50 : 20)) > 0;
            g.drawImage(image(`t_${o.kind}`), p.x - 8, p.y - 10 + (blink ? -1 : 0));
            if (blink) { g.fillStyle = 'rgba(255,90,40,.5)'; g.fillRect(p.x - 5, p.y - 6, 10, 10); }
        } }); }
        if (v.hearth) { const p = px(v.hearth); things.push({ y: v.hearth.y, run: () => {
            g.drawImage(image(v.hearth!.progress > 0 ? 'hearth_lit' : 'hearth'), p.x - 8, p.y - 11);
            if (v.phase === 'play' && v.hearth!.progress > 0) this.gauge(g, p.x, p.y - 16, v.hearth!.progress / HEARTH_S, '#F08A24');
        } }); }
        for (const o of v.mobs) {
            if (o.kind === 'pillar') { const p = px(o); things.push({ y: o.y, run: () => this.pillar(g, p.x, p.y) }); continue; }
            const b = this.body_of(`m${o.id}`, o, dt), p = px(b), boss = o.kind.startsWith('boss_'), size = boss ? 48 : 16;
            const hop = o.frozen ? 0 : o.kind === 'bat' ? Math.sin(now * 12 + o.id) * 2 - 3 : o.kind === 'golem' || o.kind === 'boss_furnace' ? -Math.abs(Math.sin(now * 4 + o.id)) : o.awake ? -Math.abs(Math.sin(now * 7 + o.id)) * 3 : 0;
            things.push({ y: b.y, run: () => {
                this.shadow(g, p.x, p.y + 5, boss ? 16 : 5);
                g.drawImage(image(o.kind), p.x - size / 2, Math.round(p.y + 7 - size + hop), size, size);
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

        this.darken(g, w, h, cx, cy, now, dt);
        this.signs(g, v, px, now, w, h, scale);
        for (const b of v.shots) { const p = px(b); g.fillStyle = '#1B1410'; g.fillRect(p.x - 3, p.y - 7, 6, 6); g.fillStyle = b.mine ? '#FFF8E7' : ELEMENTS[b.element]; g.fillRect(p.x - 2, p.y - 6, 4, 4); g.fillStyle = ELEMENTS[b.element]; g.fillRect(p.x - 1, p.y - 5, 2, 2); }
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
        g.font = '8px Galmuri7'; g.textAlign = 'center';
        for (const m of v.miners) {
            if (m.away || m.id === this.you) continue;
            const p = px(this.bodies.get(m.id) ?? m);
            this.label(g, m.name, p.x, p.y - 17, COLORS[m.color][0]);
        }
        for (const f of this.floats) { f.age += dt; const p = px(f), y = Math.round(p.y - 8 - f.age * 16); if (f.icon && has_sprite(f.icon)) g.drawImage(image(f.icon), p.x - 16, y - 9, 12, 12); this.label(g, f.text, p.x + (f.icon ? 4 : 0), y, f.color); }
        this.floats = this.floats.filter((f) => f.age < FLOAT_S);
    }

    /** 어둠에 묻히면 안 되는 것들. 반짝임은 안 보이는 벽 속에서도 보여야 유혹이 된다 */
    signs(g: CanvasRenderingContext2D, v: lantern_view, px: (p: body) => body, now: number, w: number, h: number, scale: number) {
        g.font = '8px Galmuri7'; g.textAlign = 'center';
        for (const i of v.glints) {
            const beat = Math.sin(now * 3 + i * 1.7), p = px({ x: (i % MAP_W) + 0.5, y: Math.floor(i / MAP_W) + 0.5 });
            if (beat < -0.3) continue;
            const r = beat > 0.6 ? 3 : 2;
            g.fillStyle = GLINT; g.fillRect(p.x - r, p.y, r * 2 + 1, 1); g.fillRect(p.x, p.y - r, 1, r * 2 + 1);
            g.fillStyle = '#FFFFFF'; g.fillRect(p.x, p.y, 1, 1);
        }
        const boss = v.boss && v.mobs.find((o) => o.id === v.boss!.id), at = boss && px(this.bodies.get(`m${boss.id}`) ?? boss);
        for (const o of v.mobs) {
            const p = px(o.kind === 'pillar' ? o : this.bodies.get(`m${o.id}`) ?? o), top = p.y - (o.kind.startsWith('boss_') ? 46 : 18);
            if (o.kind === 'pillar') {
                if (at) this.dashes(g, p, { x: at.x, y: at.y - 16 }, BIND, now);
                this.pillar(g, p.x, p.y); this.gauge(g, p.x, p.y - 24, o.hp / o.max, BIND);
            }
            if (o.mark) { const ice = o.mark === 'ice'; g.fillStyle = '#1B1410'; g.fillRect(p.x - 4, top - 4, 9, 9); g.fillStyle = ice ? '#9BE4FF' : '#FFB03A'; if (ice) { g.fillRect(p.x - 2, top, 5, 1); g.fillRect(p.x, top - 2, 1, 5); } else { g.fillRect(p.x, top - 3, 1, 4); g.fillRect(p.x, top + 2, 1, 1); } }
            if (o.stun) for (let k = 0; k < 4; k++) { const a = now * 4 + k * Math.PI / 2; g.fillStyle = '#FFD34D'; g.fillRect(Math.round(p.x + Math.cos(a) * 16) - 1, Math.round(top + Math.sin(a) * 4) - 1, 3, 3); }
        }
        if (at && v.boss!.shield) {
            g.strokeStyle = BIND; g.lineWidth = 2; g.globalAlpha = 0.6 + Math.sin(now * 6) * 0.25;
            g.beginPath(); g.arc(at.x, at.y - 16, 28, 0, 7); g.stroke(); g.globalAlpha = 1;
        }
        const bait = v.boss?.chase && v.miners.find((m) => m.id === v.boss!.chase);
        if (at && bait) { const p = px(this.bodies.get(bait.id) ?? bait); this.dashes(g, { x: at.x, y: at.y - 8 }, p, '#FF5A3A', now); this.label(g, '쫓기는 중', p.x, p.y + 25, '#FF8A76'); }
        for (const m of v.miners) {
            if (m.away || m.status === 'dead' || (!m.held && m.status === 'ok')) continue;
            const p = px(this.bodies.get(m.id) ?? m), right = w - Math.max(0, this.shift * 2 / scale);
            if (m.id !== this.you && (p.x < 8 || p.y < 8 || p.x > right - 8 || p.y > h - 8)) {
                // 화면 밖이면 어느 쪽인지라도 알아야 늦기 전에 간다
                const x = Math.min(right - 40, Math.max(40, p.x)), y = Math.min(h - 60, Math.max(44, p.y)), a = Math.atan2(p.y - y, p.x - x);
                g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#1B1410'; g.fillRect(4, -5, 10, 10); g.fillStyle = '#FF6A55'; for (let k = 0; k < 4; k++) g.fillRect(5 + k * 2, k - 4, 2, 8 - k * 2); g.restore();
                this.label(g, `${m.name} ${m.held ? '붙잡힘' : `${m.bleed}초`}`, x, y - 9, '#FF8A76');
                continue;
            }
            if (m.status === 'down') { if (m.id !== this.you) this.label(g, `E 구조 · ${m.bleed}초`, p.x, p.y + 25, '#FF8A76'); continue; }
            if (m.snared) g.drawImage(image('trap_snare_shut'), p.x - 8, p.y - 3);
            else for (let k = -6; k <= 6; k += 4) { g.fillStyle = '#1B1410'; g.fillRect(p.x + k - 1, p.y - 13, 3, 21); g.fillStyle = BIND; g.fillRect(p.x + k, p.y - 12, 1, 19); }
            this.gauge(g, p.x, p.y - 20, m.free / FREE_S, '#9BE8A6');
            if (m.id !== this.you) this.label(g, 'E 풀어 주기', p.x, p.y + 25, BIND);
        }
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
            g.globalAlpha = m.status === 'dead' ? 0.35 : 1;
            g.rotate(Math.PI / 2);
            g.drawImage(hero(m.look, m.color), -8, -8);
            g.restore();
            if (m.status === 'down') this.gauge(g, p.x, p.y - 12, m.revive ? m.revive / REVIVE_S : m.bleed / 25, m.revive ? '#58B368' : '#D9432F');
            return;
        }
        this.shadow(g, 0, 6, 5);
        // 옷을 갈아입으면 몸 색이 바뀌므로 발밑의 색으로 누구인지 알린다
        g.fillStyle = COLORS[m.color][0]; g.fillRect(-6, 6, 12, 1);
        const bob = m.moving ? Math.round(Math.abs(Math.sin(now * 11)) * -2) : 0;
        if (m.fx < 0) g.scale(-1, 1);
        g.drawImage(hero(m.look, m.color), -8, 6 - HERO_H + bob);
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
        const lights = [...[v.camp, ...v.fires].map((f) => ({ x: f.x, y: f.y, r: LIGHT_CAMP, warm: 1 })), ...v.torches.map((t) => ({ ...t, warm: 1 })),
            ...v.finds.filter((f) => f.kind === 'bloom').map((f) => ({ x: f.x, y: f.y, r: BLOOM_LIGHT, warm: 0.8 })),
            ...v.props.filter((p) => p.kind === 'flare').map((p) => ({ x: p.x, y: p.y, r: LIGHT_FLARE, warm: 1 })),
            ...v.miners.filter((m) => m.status === 'ok' && !m.away).map((m) => ({ ...(this.bodies.get(m.id) ?? m), r: m.light, warm: m.merged ? 0.8 : 0 }))];
        for (const o of [v.hearth, ...v.spare]) if (o?.progress) lights.push({ x: o.x, y: o.y, r: Math.round(2 + o.progress * 2), warm: 1 });
        const shown = lights.filter((l) => { const r = l.r * T * 1.5; return l.x * T - cx > -r && l.y * T - cy > -r && l.x * T - cx < w + r && l.y * T - cy < h + r; });
        const lift = (l: { x: number; y: number; r: number }, safe: boolean) => { const m = light_mask(l.r, safe); s.drawImage(m, Math.round(l.x * T - cx - m.width / 2), Math.round(l.y * T - cy - m.height / 2)); };
        for (const l of shown) lift(l, l.warm > 0);
        s.globalAlpha = 0.5;
        for (const l of this.sparks) lift(l, false);
        s.globalAlpha = 1;
        g.drawImage(c, 0, 0);
        g.globalCompositeOperation = 'lighter';
        const glow = (l: { x: number; y: number }, r: number, stops: [number, string][]) => { const x = l.x * T - cx, y = l.y * T - cy, f = g.createRadialGradient(x, y, 0, x, y, r); for (const [at, color] of stops) f.addColorStop(at, color); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
        shown.forEach((l, i) => { if (!l.warm) return; const a = (0.115 + Math.sin(now * 5 + i * 2) * 0.015) * l.warm; glow(l, l.r * T, [[0, `rgba(255,158,74,${a})`], [0.6, `rgba(255,128,50,${a * 0.45})`], [1, 'rgba(255,110,40,0)']]); });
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
export const MINI_W = MAP_W, MINI_H = 52;
const MINI_COLORS: Record<number, string> = { [FLOOR]: '#8d7468', [ORE]: '#FFD34D', [WOOD]: '#C08A4E', [CRYSTAL]: '#D9A6FF', [GLOOM]: GLINT, [BEDROCK]: '#3b384b', [ODD]: '#FF8FB4', [FOSSIL]: '#FFF8E7', [ROOT]: '#8A5A2B', [NEST]: '#58B368', [LAMP]: '#B9F0FF', [SEAL]: '#A06CD5' };
export function draw_minimap(c: HTMLCanvasElement, known: number[], v: lantern_view, you: string) {
    const g = c.getContext('2d')!, me = v.miners.find((m) => m.id === you) ?? v.camp, top = Math.max(0, Math.floor(me.y - MINI_H / 2));
    g.clearRect(0, 0, MINI_W, MINI_H);
    for (let y = 0; y < MINI_H; y++) for (let x = 0; x < MAP_W; x++) { const t = known[(y + top) * MAP_W + x] ?? UNKNOWN; if (t !== UNKNOWN) { g.fillStyle = MINI_COLORS[t] ?? '#4a3226'; g.fillRect(x, y, 1, 1); } }
    const dot = (p: body, color: string, r = 1) => { g.fillStyle = color; g.fillRect(Math.floor(p.x) - (r - 1), Math.floor(p.y) - top - (r - 1), r * 2 - 1, r * 2 - 1); };
    for (const p of v.torches) dot(p, '#F08A24');
    for (const p of [v.camp, ...v.fires]) dot(p, '#F08A24', 2);
    for (const c of v.chests) if (!c.open) { dot(c, '#FFD34D', 2); dot(c, '#1B1410'); }
    for (const f of v.finds) if (f.kind === 'safe') { dot(f, '#FFF8E7', 2); dot(f, '#7D7A78'); }
    for (const p of v.plates) dot(p, '#B9F0FF');
    for (const h of [v.hearth, ...v.spare]) if (h) dot(h, '#FFF8E7', 2);
    for (const o of v.mobs) if (o.kind === 'pillar') dot(o, BIND, 2);
    for (const m of v.miners) if (!m.away && m.status !== 'dead') dot(m, m.id === you ? '#FFF8E7' : COLORS[m.color][0], m.id === you ? 1 : 2);
}
