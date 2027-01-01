import { BEDROCK, FLOOR, HEARTH_S, LIGHT_ALONE, LIGHT_CAMP, LIGHT_MERGED, LIGHT_TORCH, MAP_H, MAP_W, ORE, PLAYER_SPEED, REVIVE_S, UNKNOWN, walk, type lantern_event, type lantern_view } from '../../shared/lantern.ts';
import { COLORS, draw } from '../sprite.tsx';

const T = 16;
/** 화면 가로에 대략 이만큼의 칸이 보이게 확대한다. 모니터가 크다고 더 멀리 보이면 불공평하다 */
const TILES_WIDE = 24;
const SNAP = 1.2;
const VOID = '#07050e';
const FLOAT_S = 0.8;

interface body { x: number; y: number }
interface floating { x: number; y: number; text: string; color: string; age: number }

const images = new Map<string, HTMLImageElement>();
function image(id: string, color = 0) {
    const key = `${id}:${color}`;
    let img = images.get(key);
    if (!img) { img = new Image(); img.src = draw(id, color); images.set(key, img); }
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

    reset(known: number[], view: lantern_view, you: string) { this.known = known; this.view = view; this.you = you; this.me = null; this.bodies.clear(); this.floats = []; }

    push(view: lantern_view, tiles: [number, number][]) {
        for (const [i, t] of tiles) this.known[i] = t;
        this.view = view;
        for (const e of view.events) this.react(e);
    }

    react(e: lantern_event) {
        const pop = (text: string, color: string) => this.floats.push({ x: e.x, y: e.y - 0.4, text, color, age: 0 });
        if (e.e === 'hit') pop(String(e.n), '#FFF8E7');
        else if (e.e === 'hurt') { pop(`-${e.n}`, '#FF8A76'); if (e.id === this.you) this.shake = 0.18; }
        else if (e.e === 'ore') pop(`+${e.n}`, '#FFD34D');
        else if (e.e === 'revive') pop('일어났다!', '#9BE8A6');
        else if (e.e === 'roar') { pop('몰려온다!', '#FF8A76'); this.shake = 0.35; }
    }

    /** 내 캐릭터는 서버 답을 기다리지 않고 먼저 움직이고, 서버 위치로 조금씩 맞춘다 */
    move_me(dt: number) {
        const real = this.view!.miners.find((m) => m.id === this.you);
        if (!real) return;
        if (!this.me || Math.hypot(real.x - this.me.x, real.y - this.me.y) > SNAP) this.me = { x: real.x, y: real.y };
        const going = real.status === 'ok' && this.view!.phase === 'play' && (this.keys.dx || this.keys.dy);
        if (going) walk(this.known, this.me, this.keys.dx, this.keys.dy, PLAYER_SPEED * dt);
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
        const cx = Math.round(focus.x * T - w / 2 + jolt), cy = Math.round(focus.y * T - h / 2);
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
        // 아래쪽에 있는 것이 앞에 보이도록 세로 위치 순으로 그린다
        const things: { y: number; run: () => void }[] = [];
        for (const t of v.torches) { const p = px(t); things.push({ y: t.y, run: () => g.drawImage(image('torch'), p.x - 8, p.y - 12) }); }
        if (v.hearth) { const p = px(v.hearth); things.push({ y: v.hearth.y, run: () => {
            g.drawImage(image(v.phase === 'clear' || v.hearth!.progress > 0 ? 'hearth_lit' : 'hearth'), p.x - 8, p.y - 11);
            if (v.phase === 'play' && v.hearth!.progress > 0) this.gauge(g, p.x, p.y - 16, v.hearth!.progress / HEARTH_S, '#F08A24');
        } }); }
        for (const o of v.mobs) {
            const b = this.body_of(`m${o.id}`, o, dt), p = px(b);
            const hop = o.kind === 'bat' ? Math.sin(now * 12 + o.id) * 2 - 3 : o.awake ? -Math.abs(Math.sin(now * 7 + o.id)) * 3 : 0;
            things.push({ y: b.y, run: () => {
                this.shadow(g, p.x, p.y + 5, 5);
                g.drawImage(image(o.kind), p.x - 8, Math.round(p.y - 9 + hop));
                if (o.hp < o.max) this.gauge(g, p.x, p.y - 12, o.hp / o.max, '#D9432F');
            } });
        }
        for (const m of v.miners) {
            if (m.away) continue;
            const b = this.body_of(m.id, m, dt), p = px(b);
            things.push({ y: b.y, run: () => this.miner(g, m, p, now) });
        }
        things.sort((a, b) => a.y - b.y).forEach((t) => t.run());

        if (v.phase !== 'clear') this.darken(g, w, h, cx, cy, now);
        g.font = '8px Galmuri7'; g.textAlign = 'center';
        for (const m of v.miners) {
            if (m.away || m.id === this.you) continue;
            const p = px(this.bodies.get(m.id) ?? m);
            this.label(g, m.name, p.x, p.y - 14, COLORS[m.color][0]);
        }
        for (const f of this.floats) { f.age += dt; const p = px(f); this.label(g, f.text, p.x, Math.round(p.y - 8 - f.age * 16), f.color); }
        this.floats = this.floats.filter((f) => f.age < FLOAT_S);
    }

    miner(g: CanvasRenderingContext2D, m: lantern_view['miners'][number], p: body, now: number) {
        g.save();
        g.translate(p.x, p.y);
        if (m.status !== 'ok') {
            g.globalAlpha = m.status === 'dead' ? 0.35 : 1;
            g.rotate(Math.PI / 2);
            g.drawImage(image('hero', m.color), -8, -8);
            g.restore();
            if (m.status === 'down') this.gauge(g, p.x, p.y - 12, m.revive ? m.revive / REVIVE_S : m.bleed / 25, m.revive ? '#58B368' : '#D9432F');
            return;
        }
        this.shadow(g, 0, 6, 5);
        const bob = m.moving ? Math.round(Math.abs(Math.sin(now * 11)) * -2) : 0;
        if (m.fx < 0) g.scale(-1, 1);
        g.drawImage(image('hero', m.color), -8, -10 + bob);
        const swing = m.swing > 0 ? m.swing / 0.35 : 0;
        g.translate(5, -1 + bob);
        g.rotate(swing ? 1.5 - swing * 2.4 : 0.2);
        g.drawImage(image('pick'), -2, -12);
        g.restore();
    }

    tile(g: CanvasRenderingContext2D, i: number, x: number, y: number) {
        const t = this.known[i];
        if (t === UNKNOWN || t === undefined) return;
        if (t === FLOOR) {
            g.fillStyle = noise(i, 1) < 0.5 ? '#4a3a3f' : '#46363b';
            g.fillRect(x, y, T, T);
            g.fillStyle = '#3b2d33';
            for (let k = 0; k < 3; k++) g.fillRect(x + Math.floor(noise(i, k + 2) * 14), y + Math.floor(noise(i, k + 7) * 14), 2, 1);
            if (noise(i, 12) < 0.12) { g.fillStyle = '#6b5a5c'; g.fillRect(x + 5, y + 8, 3, 2); g.fillStyle = '#2c2127'; g.fillRect(x + 5, y + 10, 3, 1); }
            return;
        }
        const rock = t === BEDROCK;
        g.fillStyle = rock ? '#23212e' : '#8a5f3c'; g.fillRect(x, y, T, T);
        g.fillStyle = rock ? '#2f2c3d' : '#9c6e47';
        for (let k = 0; k < 4; k++) g.fillRect(x + Math.floor(noise(i, k + 2) * 13), y + Math.floor(noise(i, k + 7) * 13), 3, 1);
        // 앞이 트인 벽에는 앞면을 그려 높이가 느껴지게 한다
        if (this.known[i + MAP_W] === FLOOR) {
            g.fillStyle = rock ? '#171520' : '#553722'; g.fillRect(x, y + 9, T, 7);
            g.fillStyle = rock ? '#100e17' : '#3c2618'; g.fillRect(x, y + 15, T, 1); g.fillRect(x + Math.floor(noise(i, 3) * 12), y + 11, 1, 4);
        }
        g.fillStyle = rock ? '#3b384b' : '#b98557';
        if (this.known[i - MAP_W] === FLOOR) g.fillRect(x, y, T, 1);
        if (this.known[i - 1] === FLOOR) g.fillRect(x, y, 1, T);
        if (this.known[i + 1] === FLOOR) g.fillRect(x + T - 1, y, 1, T);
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
            ...v.miners.filter((m) => m.status === 'ok' && !m.away).map((m) => ({ ...(this.bodies.get(m.id) ?? m), r: m.merged ? LIGHT_MERGED : LIGHT_ALONE, warm: m.merged ? 0.8 : 0.35 }))];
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
        g.fillStyle = t === FLOOR ? '#8d7468' : t === ORE ? '#FFD34D' : t === BEDROCK ? '#3b384b' : '#4a3226';
        g.fillRect(i % MAP_W, Math.floor(i / MAP_W), 1, 1);
    });
    const dot = (p: body, color: string, r = 1) => { g.fillStyle = color; g.fillRect(Math.floor(p.x) - (r - 1), Math.floor(p.y) - (r - 1), r * 2 - 1, r * 2 - 1); };
    for (const p of [v.camp, ...v.torches]) dot(p, '#F08A24');
    if (v.hearth) dot(v.hearth, '#FFF8E7', 2);
    for (const m of v.miners) if (!m.away && m.status !== 'dead') dot(m, m.id === you ? '#FFF8E7' : COLORS[m.color][0], m.id === you ? 1 : 2);
}
