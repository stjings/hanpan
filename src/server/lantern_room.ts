import { DurableObject } from 'cloudflare:workers';
import type { env_vars } from './index.ts';
import type { page } from './lantern_book.ts';
import type { game_ctx } from '../shared/types.ts';
import { KITS } from '../shared/lantern-items.ts';
import { NAME_MAX } from '../shared/protocol.ts';
import { LANTERN_SEATS, NONE, TICK_HZ, UNKNOWN, add_miner, bank_of, create_lantern, end_lantern, gear_found, grid, hall_names_of, hall_size_of, input_lantern, leave_miner, return_miner, tick_lantern, view_cooldowns, view_gear, view_lantern, type hall_rank, type lantern_state } from '../shared/lantern.ts';

interface person { id: string; token: string; who: string; name: string; color: number; page: page; kit: number }
interface room_data { code: string; host: string; people: person[]; seq: number; state: lantern_state | null; expire_at: number;
    /** 명예의 전당에서 이 판을 가리키는 번호와 지금 순위 */
    run?: string; rank?: hall_rank | null }
/** 진행 중인 상태의 모양이 바뀌면 올린다. 옛 모양으로 저장된 판은 이어 하지 않고 버린다 */
const STATE_VERSION = 8;
interface tag { id: string; hits: number; since: number }

const IDLE_MS = 6 * 60 * 60 * 1000;
/** 내려가던 중이면 한 달 동안 이어 할 수 있다 */
const RUN_MS = 30 * 24 * 60 * 60 * 1000;
const SAVE_MS = 10 * 1000;
/** 키를 누르고 뗄 때마다 오므로 단계별 게임보다 넉넉하게 받는다 */
const BURST = 200;
const BURST_MS = 5000;
const MSG_MAX = 300;

/**
 * 마지막 등불 전용 방. 다른 게임과 달리 초당 15번 세계를 움직인다.
 * 이 방만 setInterval 을 쓰기로 했다. 접속자가 없거나 판이 끝나면 꼭 꺼야 방이 잠들 수 있다.
 */
export class lantern_room extends DurableObject<env_vars> {
    data: room_data | null = null;
    /** 사람마다 마지막으로 보낸 가방의 판 번호 */
    sent = new Map<WebSocket, number>();
    timer: ReturnType<typeof setInterval> | null = null;
    saved_at = 0;
    starting = false;

    constructor(ctx: DurableObjectState, env: env_vars) {
        super(ctx, env);
        ctx.blockConcurrencyWhile(async () => {
            this.data = (await ctx.storage.get<room_data>('room')) ?? null;
            if (this.data && (await ctx.storage.get<number>('version')) !== STATE_VERSION) { this.data.state = null; this.data.people = []; this.data.host = ''; }
            const s = this.data?.state as any;
            if (s) { s.tiles = grid.unpack(s.tiles, NONE); s.known = grid.unpack(s.known, UNKNOWN); }
        });
        ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }

    async open(code: string): Promise<boolean> {
        if (this.data) return false;
        this.data = { code, host: '', people: [], seq: 1, state: null, expire_at: 0 };
        await this.save();
        return true;
    }

    async fetch(): Promise<Response> {
        const [client, server] = Object.values(new WebSocketPair());
        this.ctx.acceptWebSocket(server);
        if (!this.data) { server.send(JSON.stringify({ t: 'gone' })); server.close(4004, 'no room'); }
        return new Response(null, { status: 101, webSocket: client });
    }

    async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
        const d = this.data;
        if (!d || typeof raw !== 'string' || raw.length > MSG_MAX) return;
        const tag: tag = ws.deserializeAttachment() ?? { id: '', hits: 0, since: Date.now() };
        if (Date.now() - tag.since > BURST_MS) { tag.since = Date.now(); tag.hits = 0; }
        tag.hits += 1;
        ws.serializeAttachment(tag);
        if (tag.hits > BURST) return;
        let m: any;
        try { m = JSON.parse(raw); } catch { return; }
        if (!m || typeof m !== 'object') return;

        if (m.t === 'join') return this.join(ws, tag, m);
        const me = d.people.find((p) => p.id === tag.id);
        if (!me) return;
        // 서버가 꺼졌다 켜지면 타이머만 사라진다. 메시지가 왔을 때 다시 돌린다
        this.run();
        if (m.t === 'act' && d.state) {
            const text = input_lantern(d.state, me.id, m.a, this.game_ctx());
            if (text) this.send(ws, { t: 'error', text });
        } else if (m.t === 'kit' && !this.going() && KITS[m.n] && Number.isInteger(m.n)) { me.kit = m.n; this.send_room(); await this.save(); }
        else if (m.t === 'end' && d.host === me.id && this.going()) { end_lantern(d.state!); this.settle(); this.stop(); this.send_room(); await this.save(); }
        else if (m.t === 'start' && d.host === me.id && !this.going()) await this.start(Number(m.floor));
    }

    async webSocketClose(ws: WebSocket) { await this.left(ws); }
    async webSocketError(ws: WebSocket) { await this.left(ws); }

    async alarm() {
        const d = this.data;
        if (!d) return;
        if (!this.online().size && Date.now() >= d.expire_at) { this.stop(); this.data = null; await this.ctx.storage.deleteAll(); return; }
        // 판 도중에 서버가 꺼져 방에 사람만 남아 있을 때도 여기서 다시 돌기 시작한다
        this.run();
        await this.save();
    }

    // ---- 내부 ----

    going() { return this.data?.state?.phase === 'play'; }
    book() { return this.env.BOOK.get(this.env.BOOK.idFromName('book')); }
    scale() { return Number(this.env.TIME_SCALE) || 1; }
    game_ctx(): game_ctx { return { now: Date.now(), rng: Math.random, scale: this.scale() }; }

    online(except?: WebSocket): Set<string> {
        return new Set(this.ctx.getWebSockets().filter((w) => w !== except && w.readyState === WebSocket.OPEN)
            .map((w) => (w.deserializeAttachment() as tag | null)?.id).filter(Boolean) as string[]);
    }

    async start(floor: number) {
        // 기록책을 읽는 사이에 시작을 또 누르면 광석을 꺼낸 판이 덮어써진다
        if (this.starting) return;
        this.starting = true;
        try { await this.begin(floor); } finally { this.starting = false; }
    }

    async begin(floor: number) {
        const d = this.data!;
        const banks = new Map(await Promise.all(d.people.filter((p) => this.online().has(p.id)).map(async (p) => [p.id, await this.book().take(p.who)] as const)));
        const on = this.online();
        d.people = d.people.filter((p) => on.has(p.id));
        // 깊은 층부터 시작하는 것은 개발할 때만 된다. 공개 서버에는 DEV 가 없다
        const first = this.env.DEV === '1' && floor > 1 && floor < 100 ? Math.floor(floor) : 1;
        d.state = create_lantern(d.people.map(({ id, name, color, page, kit }) => ({ id, name, color, kit, bot: false, found: page.found, bank: banks.get(id) ?? 0 })), this.game_ctx(), first);
        d.run = crypto.randomUUID(); d.rank = null;
        this.keep_learned();
        this.send_room();
        this.run();
        await this.save();
    }

    run() {
        if (this.timer || !this.going() || !this.online().size) return;
        this.timer = setInterval(() => this.tick(), 1000 / TICK_HZ);
    }

    stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

    tick() {
        const s = this.data?.state;
        if (!s) return this.stop();
        const { phase, cleared } = s;
        // 시험용 배속에서는 한 걸음을 크게 하지 않고 여러 번 걷는다. 크게 걸으면 벽을 뚫는다
        for (let i = Math.max(1, Math.round(1 / this.scale())); i > 0 && s.phase === phase && s.cleared === cleared; i--) tick_lantern(s, 1 / TICK_HZ, this.game_ctx());
        this.keep_learned();
        if (s.phase !== phase || s.cleared !== cleared) {
            this.settle();
            this.ctx.waitUntil(this.save());
        } else if (Date.now() - this.saved_at > SAVE_MS) this.ctx.waitUntil(this.save());
        const tiles = s.changed.map((i) => [i, s.known.get(i)]);
        this.each((ws, you) => { this.send(ws, { t: 'tick', view: view_lantern(s, you), tiles, cooldowns: view_cooldowns(s, you) }); this.send_gear(ws, you); });
        this.sent_all();
        if (s.phase === 'dead') this.stop();
    }

    /** 키 입력은 틱과 틱 사이에 온다. 틱을 시작할 때 비우면 그때 생긴 효과가 아무에게도 안 간다 */
    sent_all() { const s = this.data?.state; if (s) { s.events = []; s.changed = []; } }

    keep_learned() {
        const d = this.data!;
        for (const { player, item } of d.state?.learned ?? []) {
            const p = d.people.find((x) => x.id === player);
            if (!p || p.page.found.includes(item)) continue;
            p.page.found.push(item);
            this.ctx.waitUntil(this.book().learn(p.who, item));
        }
        if (d.state) d.state.learned = [];
    }

    settle() {
        const d = this.data!, s = d.state!;
        if (s.phase === 'play') this.ctx.waitUntil(this.record());
        const cleared = s.cleared;
        for (const p of d.people) {
            const m = s.miners.find((x) => x.id === p.id);
            if (!m) continue;
            p.page.best = Math.max(p.page.best, cleared);
            this.ctx.waitUntil(this.book().settle(p.who, cleared, s.phase === 'dead' ? bank_of(m) : 0));
        }
    }

    async record() {
        const d = this.data!, s = d.state!, run = d.run;
        // 개발용으로 깊은 층부터 시작한 판은 기록이 아니다
        if (!run || s.first > 1) return;
        const size = hall_size_of(s), floor = s.cleared;
        const rank = await this.book().record(run, size, floor, Math.round(s.total), hall_names_of(s));
        // 답을 기다리는 사이에 새 판을 시작했을 수 있다
        if (this.data?.run !== run) return;
        d.rank = { size, rank, floor };
        this.each((ws) => this.send(ws, { t: 'rank', rank: d.rank }));
    }

    send_gear(ws: WebSocket, you: string) {
        const s = this.data!.state, rev = s?.miners.find((m) => m.id === you)?.rev;
        if (!s || rev === undefined || this.sent.get(ws) === rev) return;
        this.sent.set(ws, rev);
        this.send(ws, { t: 'gear', gear: view_gear(s, you) });
    }

    /** 고르지 않아도 서로 다른 꾸러미를 받게 한다. 같은 것을 일부러 고르는 것은 막지 않는다 */
    free_kit() { return Math.max(0, KITS.findIndex((_, n) => !this.data!.people.some((p) => p.kit === n))); }
    free_color() { return [0, 1, 2, 3].find((c) => !this.data!.people.some((p) => p.color === c)) ?? 0; }

    async join(ws: WebSocket, tag: tag, m: any) {
        const d = this.data!;
        const token = String(m.token ?? '');
        const name = String(m.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        if (!/^[\w-]{16,64}$/.test(token) || !name) return;
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
        const who = [...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, '0')).join('');
        // 한 연결은 한 사람이다. 토큰만 바꿔 들어와 유령 동료를 늘리지 못하게 한다
        if (tag.id && d.people.find((p) => p.id === tag.id)?.token !== token) return;
        // 책에서 읽는 동안 같은 사람이 두 번 들어올 수 있어, 자리 확인은 반드시 다 읽은 뒤에 한다
        const page = await this.book().read(who);
        const bank = this.going() && !d.people.some((p) => p.token === token) ? await this.book().take(who) : 0;
        if ((ws.deserializeAttachment() as tag | null)?.id && !tag.id) return;
        const on = this.online(ws);
        const playing = this.going();
        let me = d.people.find((p) => p.token === token);
        if (!me) {
            if (!playing && d.people.length >= LANTERN_SEATS) d.people = d.people.filter((p) => on.has(p.id));
            if (d.people.length >= LANTERN_SEATS) { this.send(ws, { t: 'full' }); ws.close(4003, 'full'); return; }
            me = { id: `p${d.seq++}`, token, who, name, color: this.free_color(), page, kit: this.free_kit() };
            d.people.push(me);
            if (playing) { add_miner(d.state!, { id: me.id, name, color: me.color, kit: me.kit, bot: false, found: page.found, bank }); this.keep_learned(); }
        } else if (!playing) me.page = page;
        ws.serializeAttachment({ ...tag, id: me.id });
        if (!d.host || !on.has(d.host)) d.host = me.id;
        this.mark_away();
        this.send_room();
        this.run();
        await this.save();
    }

    async left(ws: WebSocket) {
        const d = this.data;
        const id = (ws.deserializeAttachment() as tag | null)?.id;
        const on = this.online(ws);
        if (!d || !id || on.has(id)) return;
        if (d.host === id) d.host = d.people.find((p) => on.has(p.id))?.id ?? d.host;
        this.sent.delete(ws);
        this.mark_away(ws);
        if (!on.size) this.stop();
        this.send_room(ws);
        await this.save();
    }

    /** 접속이 끊긴 캐릭터는 세계에서 잠시 빼 둔다. 서 있는 채로 맞아 죽으면 돌아올 이유가 없다 */
    mark_away(except?: WebSocket) {
        const on = this.online(except);
        for (const m of this.data!.state?.miners ?? []) {
            if (on.has(m.id)) return_miner(m); else leave_miner(this.data!.state!, m);
        }
    }

    send(ws: WebSocket, msg: unknown) { try { ws.send(JSON.stringify(msg)); } catch { /* 방금 끊긴 연결은 close 이벤트가 정리한다 */ } }
    each(run: (ws: WebSocket, you: string) => void, except?: WebSocket) {
        for (const ws of this.ctx.getWebSockets()) {
            const you = (ws.deserializeAttachment() as tag | null)?.id;
            if (ws !== except && you) run(ws, you);
        }
    }

    /** 사람이 들고 날 때와 새 판을 열 때만 전체 지도를 보낸다. 나머지는 바뀐 칸만 보낸다 */
    send_room(except?: WebSocket) {
        const d = this.data!, s = d.state;
        const on = this.online(except);
        const members = d.people.map(({ id, name, color, page, kit }) => ({ id, name, color, kit, online: on.has(id), best: page.best, found: gear_found(page.found).length }));
        this.each((ws, you) => { this.send(ws, { t: 'room', code: d.code, you, host: d.host, members, known: s ? s.known.pack() : null, view: s ? view_lantern(s, you) : null, dev: this.env.DEV === '1', rank: d.rank ?? null }); this.sent.delete(ws); this.send_gear(ws, you); }, except);
        this.sent_all();
    }

    async save() {
        const d = this.data;
        if (!d) return;
        this.saved_at = Date.now();
        d.expire_at = this.saved_at + (this.going() ? RUN_MS : IDLE_MS);
        // path 는 금방 다시 만들 수 있고 Infinity 가 많아 저장할 값어치가 없다
        await this.ctx.storage.put('version', STATE_VERSION);
        // 한 번에 저장할 수 있는 크기가 정해져 있어 지도는 칸마다 글자 하나로 줄인다
        await this.ctx.storage.put('room', { ...d, state: d.state && { ...d.state, tiles: d.state.tiles.pack(), known: d.state.known.pack(), path: new Map(), path_at: 0, seen: new Set(), lit: new Set(), events: [], changed: [] } });
        const busy = this.going() && this.online().size > 0;
        await this.ctx.storage.setAlarm(busy ? this.saved_at + SAVE_MS * 3 : d.expire_at);
    }
}
