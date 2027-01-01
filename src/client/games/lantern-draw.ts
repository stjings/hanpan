import { BEDROCK, COMBOS, CRYSTAL, FLOOR, FREE_S, GLOOM, HEARTH_S, LIGHT_CAMP, LIGHT_FLARE, LIGHT_TORCH, MAP_H, MAP_W, ORE, PLAYER_SPEED, REVIVE_S, UNKNOWN, WOOD, walk, type combo, type lantern_event, type lantern_view, type theme } from '../../shared/lantern.ts';
import { COLORS, HERO_H, draw, draw_hero, has_sprite } from '../sprite.tsx';

const T = 16;
/** 화면 가로에 대략 이만큼의 칸이 보이게 확대한다. 모니터가 크다고 더 멀리 보이면 불공평하다 */
const TILES_WIDE = 24;
const SNAP = 1.2;
const VOID = '#07050e';
const FLOAT_S = 0.9;
/** [바닥 밝음, 바닥 어두움, 바닥 점, 벽, 벽 무늬, 벽 앞면, 벽 그늘, 벽 테두리] */
const LOOKS: Record<theme, string[]> = {
    cave: ['#4a3a3f', '#46363b', '#3b2d33', '#8a5f3c', '#9c6e47', '#553722', '#3c2618', '#b98557'],
    ice: ['#3d5068', '#394a62', '#56708c', '#7fa9c4', '#a5cbe0', '#456b8a', '#2c4a66', '#d3f0fb'],
    fire: ['#40292a', '#3a2425', '#6e2c1c', '#6b3730', '#8a4434', '#40201f', '#2a1214', '#e0662e'],
    poison: ['#38432f', '#343d2c', '#4d5c36', '#6a5578', '#7d6690', '#3f3049', '#291e32', '#a3c457'],
    moss: ['#33402f', '#2e3a2b', '#48603a', '#4f6a45', '#6a8c52', '#33452f', '#1f2c1e', '#9cc468'],
    water: ['#26414a', '#223a44', '#3a6470', '#4a6f78', '#659099', '#2c4a54', '#193038', '#8fd0cc'],
    ruin: ['#423c48', '#3c3642', '#57505c', '#6e6270', '#8a7b86', '#463c4a', '#2b2430', '#c9a987'],
};
const GLINT = '#7DF5E1';
const BIND = '#C48BFF';
const ELEMENTS: Record<string, string> = { none: '#FFF8E7', fire: '#FF8A2A', ice: '#9BE4FF', poison: '#B6E04A' };
const GAINS: Record<string, [string, string]> = { ore: ['m_ore', '#FFD34D'], wood: ['m_wood', '#E0A868'], gel: ['m_gel', '#8BE08A'], crystal: ['m_crystal', '#D9A6FF'] };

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
/** 칸 번호로 정해지는 난수. 프레임마다 무늬가 바뀌면 바닥이 지글거린다 */
const noise = (i: number, n: number) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };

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
    look = LOOKS.cave;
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

    reset(known: number[], view: lantern_view, you: string) { this.known = known; this.view = view; this.you = you; this.me = null; this.bodies.clear(); this.floats = []; this.effects = []; this.look = LOOKS[view.theme]; }

    push(view: lantern_view, tiles: [number, number][]) {
        for (const [i, t] of tiles) this.known[i] = t;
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
        g.fillStyle = VOID; g.fillRect(0, 0, w, h);
        if (!v) return;
        this.move_me(dt);
        const focus = this.me ?? v.camp;
        this.shake = Math.max(0, this.shake - dt);
        const jolt = this.shake ? Math.sin(now * 90) * 2 : 0;
        const cx = Math.round(focus.x * T - w / 2 + this.shift / scale + jolt), cy = Math.round(focus.y * T - h / 2);
        const px = (p: body) => ({ x: Math.round(p.x * T - cx), y: Math.round(p.y * T - cy) });

        for (let y = Math.max(0, Math.floor(cy / T)); y <= Math.min(MAP_H - 1, (cy + h) / T); y++)
            for (let x = Math.max(0, Math.floor(cx / T)); x <= Math.min(MAP_W - 1, (cx + w) / T); x++) this.tile(g, y * MAP_W + x, x * T - cx, y * T - cy);
        for (const [i, n] of v.cracks) {
            g.fillStyle = 'rgba(0,0,0,.55)';
            const x = (i % MAP_W) * T - cx, y = Math.floor(i / MAP_W) * T - cy;
            for (let k = 0; k < n * 4; k++) g.fillRect(x + 2 + Math.floor(noise(i, k + 20) * 12), y + 2 + Math.floor(noise(i, k + 40) * 12), 2, 1);
        }

        const camp = px(v.camp);
        g.drawImage(image('hearth_lit'), camp.x - 8, camp.y - 10);
        for (const z of v.zones) {
            const p = px(z), r = z.r * T;
            // 맞으면 아픈 것과 붙잡히는 것은 피해야 할 절박함이 달라 색을 나눈다
            g.fillStyle = z.hold ? 'rgba(150,70,255,.28)' : 'rgba(255,50,30,.22)'; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
            g.fillStyle = z.hold ? 'rgba(196,139,255,.5)' : 'rgba(255,90,40,.4)'; g.beginPath(); g.arc(p.x, p.y, r * z.rate, 0, 7); g.fill();
            // 색을 못 가려도 알 수 있게 모양도 다르게 한다
            if (z.hold) { g.strokeStyle = '#F0D9FF'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.stroke(); g.setLineDash([]); }
        }
        // 아래쪽에 있는 것이 앞에 보이도록 세로 위치 순으로 그린다
        const things: { y: number; run: () => void }[] = [];
        for (const t of v.torches) { const p = px(t); things.push({ y: t.y, run: () => g.drawImage(image('torch'), p.x - 8, p.y - 12) }); }
        for (const c of v.chests) { const p = px(c); things.push({ y: c.y, run: () => { this.shadow(g, p.x, p.y + 5, 7); g.globalAlpha = c.open ? 0.4 : 1; g.drawImage(image(has_sprite('chest') ? 'chest' : 'r02'), p.x - 8, p.y - 9); g.globalAlpha = 1; } }); }
        for (const o of v.props) { const p = px(o); things.push({ y: o.y, run: () => {
            const blink = o.kind === 'bomb' && Math.sin(now * (o.left < 0.5 ? 50 : 20)) > 0;
            g.drawImage(image(`t_${o.kind}`), p.x - 8, p.y - 10 + (blink ? -1 : 0));
            if (blink) { g.fillStyle = 'rgba(255,90,40,.5)'; g.fillRect(p.x - 5, p.y - 6, 10, 10); }
        } }); }
        if (v.hearth) { const p = px(v.hearth); things.push({ y: v.hearth.y, run: () => {
            g.drawImage(image(v.phase === 'camp' || v.hearth!.progress > 0 ? 'hearth_lit' : 'hearth'), p.x - 8, p.y - 11);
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

        if (v.phase !== 'camp') this.darken(g, w, h, cx, cy, now);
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
            for (let k = -6; k <= 6; k += 4) { g.fillStyle = '#1B1410'; g.fillRect(p.x + k - 1, p.y - 13, 3, 21); g.fillStyle = BIND; g.fillRect(p.x + k, p.y - 12, 1, 19); }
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

    tile(g: CanvasRenderingContext2D, i: number, x: number, y: number) {
        const t = this.known[i];
        if (t === UNKNOWN || t === undefined) return;
        const c = this.look;
        if (t === FLOOR) {
            g.fillStyle = noise(i, 1) < 0.5 ? c[0] : c[1]; g.fillRect(x, y, T, T);
            g.fillStyle = c[2];
            for (let k = 0; k < 3; k++) g.fillRect(x + Math.floor(noise(i, k + 2) * 14), y + Math.floor(noise(i, k + 7) * 14), 2, 1);
            if (noise(i, 12) < 0.12) { g.fillStyle = c[4]; g.fillRect(x + 5, y + 8, 3, 2); g.fillStyle = c[6]; g.fillRect(x + 5, y + 10, 3, 1); }
            return;
        }
        const rock = t === BEDROCK;
        g.fillStyle = rock ? '#23212e' : c[3]; g.fillRect(x, y, T, T);
        g.fillStyle = rock ? '#2f2c3d' : c[4];
        for (let k = 0; k < 4; k++) g.fillRect(x + Math.floor(noise(i, k + 2) * 13), y + Math.floor(noise(i, k + 7) * 13), 3, 1);
        // 앞이 트인 벽에는 앞면을 그려 높이가 느껴지게 한다
        if (this.known[i + MAP_W] === FLOOR) {
            g.fillStyle = rock ? '#171520' : c[5]; g.fillRect(x, y + 9, T, 7);
            g.fillStyle = rock ? '#100e17' : c[6]; g.fillRect(x, y + 15, T, 1); g.fillRect(x + Math.floor(noise(i, 3) * 12), y + 11, 1, 4);
        }
        g.fillStyle = rock ? '#3b384b' : c[7];
        if (this.known[i - MAP_W] === FLOOR) g.fillRect(x, y, T, 1);
        if (this.known[i - 1] === FLOOR) g.fillRect(x, y, 1, T);
        if (this.known[i + 1] === FLOOR) g.fillRect(x + T - 1, y, 1, T);
        if (t === WOOD) for (const [bx, by, bw, bh] of [[2, 1, 3, 14], [11, 1, 3, 14], [1, 3, 14, 3]]) { g.fillStyle = '#1B1410'; g.fillRect(x + bx - 1, y + by - 1, bw + 2, bh + 2); g.fillStyle = '#C08A4E'; g.fillRect(x + bx, y + by, bw, bh); g.fillStyle = '#8A5A2B'; g.fillRect(x + bx + (bw > 4 ? 0 : bw - 1), y + by + (bw > 4 ? bh - 1 : 0), bw > 4 ? bw : 1, bw > 4 ? 1 : bh); }
        if (t === CRYSTAL) for (const [bx, by, bh] of [[3, 5, 8], [7, 2, 12], [11, 6, 7]]) { g.fillStyle = '#1B1410'; g.fillRect(x + bx - 1, y + by - 1, 5, bh + 2); g.fillStyle = '#B57BEA'; g.fillRect(x + bx, y + by, 3, bh); g.fillStyle = '#F0D9FF'; g.fillRect(x + bx, y + by, 1, bh - 2); }
        if (t === GLOOM) for (const [bx, by, bw] of [[3, 3, 4], [9, 6, 4], [4, 10, 3]]) { g.fillStyle = '#0A1620'; g.fillRect(x + bx - 1, y + by - 1, bw + 2, bw + 2); g.fillStyle = '#2FA89B'; g.fillRect(x + bx, y + by, bw, bw); g.fillStyle = GLINT; g.fillRect(x + bx, y + by, bw - 1, 1); g.fillRect(x + bx, y + by, 1, bw - 1); }
        if (t === ORE) for (let k = 0; k < 4; k++) {
            const ox = x + 2 + Math.floor(noise(i, k + 30) * 10), oy = y + 2 + Math.floor(noise(i, k + 50) * 10);
            g.fillStyle = '#1B1410'; g.fillRect(ox - 1, oy - 1, 4, 4); g.fillStyle = '#FFD34D'; g.fillRect(ox, oy, 2, 2); g.fillStyle = '#FFF8E7'; g.fillRect(ox, oy, 1, 1);
        }
    }

    darken(g: CanvasRenderingContext2D, w: number, h: number, cx: number, cy: number, now: number) {
        const v = this.view!, c = this.shade;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        const s = c.getContext('2d')!;
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, w, h);
        s.fillStyle = 'rgba(7,5,14,.86)'; s.fillRect(0, 0, w, h);
        s.globalCompositeOperation = 'destination-out';
        const lights = [{ ...v.camp, r: LIGHT_CAMP, warm: 1 }, ...v.torches.map((t) => ({ ...t, r: LIGHT_TORCH, warm: 1 })),
            ...v.props.filter((p) => p.kind === 'flare').map((p) => ({ x: p.x, y: p.y, r: LIGHT_FLARE, warm: 1 })),
            ...v.miners.filter((m) => m.status === 'ok' && !m.away).map((m) => ({ ...(this.bodies.get(m.id) ?? m), r: m.light, warm: m.merged ? 0.8 : 0.35 }))];
        if (v.hearth?.progress) lights.push({ x: v.hearth.x, y: v.hearth.y, r: 2 + v.hearth.progress * 2, warm: 1 });
        lights.forEach((l, i) => {
            const x = l.x * T - cx, y = l.y * T - cy, r = l.r * T * (1 + Math.sin(now * 7 + i * 2) * 0.02);
            if (x < -r || y < -r || x > w + r || y > h + r) return;
            const fade = s.createRadialGradient(x, y, 0, x, y, r);
            // 부드럽게 번지면 픽셀 그림과 따로 논다. 계단처럼 끊어서 어두워지게 한다
            [[0, 1], [0.55, 1], [0.56, 0.8], [0.72, 0.8], [0.73, 0.55], [0.87, 0.55], [0.88, 0.28], [0.99, 0.28], [1, 0]].forEach(([at, a]) => fade.addColorStop(at, `rgba(0,0,0,${a})`));
            s.fillStyle = fade; s.fillRect(x - r, y - r, r * 2, r * 2);
        });
        g.drawImage(c, 0, 0);
        g.globalCompositeOperation = 'lighter';
        for (const l of lights) {
            const x = l.x * T - cx, y = l.y * T - cy, r = l.r * T * 0.8;
            const glow = g.createRadialGradient(x, y, 0, x, y, r);
            glow.addColorStop(0, `rgba(255,150,50,${0.2 * l.warm})`); glow.addColorStop(1, 'rgba(255,120,30,0)');
            g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        g.globalCompositeOperation = 'source-over';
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

export function draw_minimap(c: HTMLCanvasElement, known: number[], v: lantern_view, you: string) {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, MAP_W, MAP_H);
    known.forEach((t, i) => {
        if (t === UNKNOWN) return;
        g.fillStyle = t === FLOOR ? '#8d7468' : t === ORE ? '#FFD34D' : t === WOOD ? '#C08A4E' : t === CRYSTAL ? '#D9A6FF' : t === GLOOM ? GLINT : t === BEDROCK ? '#3b384b' : '#4a3226';
        g.fillRect(i % MAP_W, Math.floor(i / MAP_W), 1, 1);
    });
    const dot = (p: body, color: string, r = 1) => { g.fillStyle = color; g.fillRect(Math.floor(p.x) - (r - 1), Math.floor(p.y) - (r - 1), r * 2 - 1, r * 2 - 1); };
    for (const p of [v.camp, ...v.torches]) dot(p, '#F08A24');
    for (const c of v.chests) if (!c.open) { dot(c, '#FFD34D', 2); dot(c, '#1B1410'); }
    if (v.hearth) dot(v.hearth, '#FFF8E7', 2);
    for (const o of v.mobs) if (o.kind === 'pillar') dot(o, BIND, 2);
    for (const m of v.miners) if (!m.away && m.status !== 'dead') dot(m, m.id === you ? '#FFF8E7' : COLORS[m.color][0], m.id === you ? 1 : 2);
}
