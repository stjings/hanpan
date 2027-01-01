import { DurableObject } from 'cloudflare:workers';
import type { env_vars } from './index.ts';
import type { game_ctx } from '../shared/types.ts';
import { NAME_MAX } from '../shared/protocol.ts';
import { LANTERN_SEATS, TICK_HZ, add_miner, create_lantern, input_lantern, tick_lantern, view_lantern, type lantern_state } from '../shared/lantern.ts';

interface person { id: string; token: string; name: string; color: number }
interface room_data { code: string; host: string; people: person[]; seq: number; state: lantern_state | null; expire_at: number }
interface tag { id: string; hits: number; since: number }

const IDLE_MS = 6 * 60 * 60 * 1000;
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
    timer: ReturnType<typeof setInterval> | null = null;
    saved_at = 0;

    constructor(ctx: DurableObjectState, env: env_vars) {
        super(ctx, env);
        ctx.blockConcurrencyWhile(async () => { this.data = (await ctx.storage.get<room_data>('room')) ?? null; });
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
        if (m.t === 'act' && d.state) input_lantern(d.state, me.id, m.a);
        else if (m.t === 'start' && d.host === me.id && d.state?.phase !== 'play') await this.start();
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

    scale() { return Number(this.env.TIME_SCALE) || 1; }
    game_ctx(): game_ctx { return { now: Date.now(), rng: Math.random, scale: this.scale() }; }

    online(except?: WebSocket): Set<string> {
        return new Set(this.ctx.getWebSockets().filter((w) => w !== except && w.readyState === WebSocket.OPEN)
            .map((w) => (w.deserializeAttachment() as tag | null)?.id).filter(Boolean) as string[]);
    }

    async start() {
        const d = this.data!;
        const on = this.online();
        d.people = d.people.filter((p) => on.has(p.id));
        d.state = create_lantern(d.people.map(({ id, name, color }) => ({ id, name, color, bot: false })), this.game_ctx());
        this.send_room();
        this.run();
        await this.save();
    }

    run() {
        if (this.timer || this.data?.state?.phase !== 'play' || !this.online().size) return;
        this.timer = setInterval(() => this.tick(), 1000 / TICK_HZ);
    }

    stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

    tick() {
        const s = this.data?.state;
        if (!s) return this.stop();
        s.events = []; s.changed = [];
        // 시험용 배속에서는 한 걸음을 크게 하지 않고 여러 번 걷는다. 크게 걸으면 벽을 뚫는다
        for (let i = Math.max(1, Math.round(1 / this.scale())); i > 0 && s.phase === 'play'; i--) tick_lantern(s, 1 / TICK_HZ);
        const tiles = s.changed.map((i) => [i, s.known[i]]);
        this.each((ws, you) => this.send(ws, { t: 'tick', view: view_lantern(s, you), tiles }));
        if (s.phase !== 'play') { this.stop(); this.ctx.waitUntil(this.save()); }
        else if (Date.now() - this.saved_at > SAVE_MS) this.ctx.waitUntil(this.save());
    }

    free_color() { return [0, 1, 2, 3].find((c) => !this.data!.people.some((p) => p.color === c)) ?? 0; }

    async join(ws: WebSocket, tag: tag, m: any) {
        const d = this.data!;
        const token = String(m.token ?? '');
        const name = String(m.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        if (!/^[\w-]{16,64}$/.test(token) || !name) return;
        const on = this.online(ws);
        const playing = d.state?.phase === 'play';
        let me = d.people.find((p) => p.token === token);
        if (!me) {
            if (!playing && d.people.length >= LANTERN_SEATS) d.people = d.people.filter((p) => on.has(p.id));
            if (d.people.length >= LANTERN_SEATS) { this.send(ws, { t: 'full' }); ws.close(4003, 'full'); return; }
            me = { id: `p${d.seq++}`, token, name, color: this.free_color() };
            d.people.push(me);
            if (playing) add_miner(d.state!, { id: me.id, name, color: me.color, bot: false });
        }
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
        this.mark_away(ws);
        if (!on.size) this.stop();
        this.send_room(ws);
        await this.save();
    }

    /** 접속이 끊긴 캐릭터는 세계에서 잠시 빼 둔다. 서 있는 채로 맞아 죽으면 돌아올 이유가 없다 */
    mark_away(except?: WebSocket) {
        const on = this.online(except);
        for (const m of this.data!.state?.miners ?? []) {
            m.away = !on.has(m.id);
            if (m.away) { m.dx = m.dy = 0; m.attack = m.use = false; }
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
        const members = d.people.map(({ id, name, color }) => ({ id, name, color, online: on.has(id) }));
        this.each((ws, you) => this.send(ws, { t: 'room', code: d.code, you, host: d.host, members, known: s ? s.known.join('') : null, view: s ? view_lantern(s, you) : null }), except);
    }

    async save() {
        const d = this.data;
        if (!d) return;
        this.saved_at = Date.now();
        d.expire_at = this.saved_at + IDLE_MS;
        // path 는 금방 다시 만들 수 있고 Infinity 가 많아 저장할 값어치가 없다
        await this.ctx.storage.put('room', { ...d, state: d.state && { ...d.state, path: [], path_at: 0, events: [], changed: [] } });
        const busy = d.state?.phase === 'play' && this.online().size > 0;
        await this.ctx.storage.setAlarm(busy ? this.saved_at + SAVE_MS * 3 : d.expire_at);
    }
}
