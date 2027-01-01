import { DurableObject } from 'cloudflare:workers';
import type { env_vars } from './index.ts';
import type { game_ctx, game_results, player, relic_item } from '../shared/types.ts';
import { GAMES } from '../shared/games.ts';
import { BOT_LINES, BOT_NAMES, pick } from '../shared/relics.ts';
import { CHAT_MAX, EMOTES, MAX_SEATS, MIN_SEATS, NAME_MAX, type room_view } from '../shared/protocol.ts';

interface person { id: string; token: string; name: string; color: number; wins: number; bot: boolean }
interface room_data {
    code: string; host: string; people: person[]; seq: number; round: number;
    game: string | null; state: any | null; results: game_results | null;
    stash: Record<string, relic_item[]>; bot_at: number; expire_at: number;
}
interface tag { id: string; hits: number; since: number }

const IDLE_MS = 6 * 60 * 60 * 1000;
const BURST = 25;
const BURST_MS = 5000;
const MSG_MAX = 1000;
const TALK_ODDS = 0.5;

/**
 * 방 하나 = 이 객체 하나. 게임의 정답은 오직 여기에만 있고 브라우저는 화면만 그린다.
 * 아무도 말을 안 하면 메모리에서 내려가므로, 바뀔 때마다 저장하고 타이머는 setTimeout 대신 alarm 을 쓴다.
 */
export class room extends DurableObject<env_vars> {
    data: room_data | null = null;

    constructor(ctx: DurableObjectState, env: env_vars) {
        super(ctx, env);
        ctx.blockConcurrencyWhile(async () => { this.data = (await ctx.storage.get<room_data>('room')) ?? null; });
        ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }

    async open(code: string): Promise<boolean> {
        if (this.data) return false;
        this.data = { code, host: '', people: [], seq: 1, round: 0, game: null, state: null, results: null, stash: {}, bot_at: 0, expire_at: 0 };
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
        if (Date.now() - tag.since > BURST_MS * this.scale()) { tag.since = Date.now(); tag.hits = 0; }
        tag.hits += 1;
        ws.serializeAttachment(tag);
        if (tag.hits > BURST) return;
        let m: any;
        try { m = JSON.parse(raw); } catch { return; }
        if (!m || typeof m !== 'object') return;

        if (m.t === 'join') return this.join(ws, tag, m);
        const me = d.people.find((p) => p.id === tag.id);
        if (!me) return;
        const fail = (text: string) => ws.send(JSON.stringify({ t: 'error', text }));
        const is_host = d.host === me.id;

        switch (m.t) {
            case 'chat': {
                const text = String(m.text ?? '').trim().slice(0, CHAT_MAX);
                if (text) this.send_all({ t: 'chat', id: me.id, name: me.name, color: me.color, text });
                return;
            }
            case 'emote':
                if (EMOTES[m.n]) this.send_all({ t: 'emote', id: me.id, text: EMOTES[m.n] });
                return;
            case 'bot':
                if (!is_host || this.playing()) return;
                if (m.add && d.people.length < MAX_SEATS) this.add_bot();
                else if (!m.add) d.people = d.people.filter((p) => p !== d.people.findLast((x) => x.bot));
                break;
            case 'start': {
                if (!is_host) return fail('방장만 시작할 수 있어요.');
                if (this.playing() || !Object.hasOwn(GAMES, String(m.game))) return;
                this.start(m.game);
                break;
            }
            case 'lobby':
                if (!is_host || this.playing()) return;
                d.game = null; d.state = null; d.results = null;
                break;
            case 'act': {
                if (!this.playing() || !m.a || typeof m.a !== 'object') return;
                const error = this.step(() => GAMES[d.game!].act(d.state, me.id, m.a, this.game_ctx()));
                if (error) return fail(error);
                if (this.playing() && !d.bot_at) this.plan_bots();
                break;
            }
            default: return;
        }
        await this.commit();
    }

    async webSocketClose(ws: WebSocket) { await this.left(ws); }
    async webSocketError(ws: WebSocket) { await this.left(ws); }

    async alarm() {
        const d = this.data;
        if (!d) return;
        const now = Date.now();
        if (!this.online().size && now >= d.expire_at) { this.data = null; await this.ctx.storage.deleteAll(); return; }
        if (this.playing()) {
            const g = GAMES[d.game!];
            if (d.bot_at && now >= d.bot_at) {
                d.bot_at = 0;
                let moved = false;
                this.step(() => {
                    for (const id of this.auto_ids()) {
                        if (d.state.over) break;
                        const a = g.bot(d.state, id, this.game_ctx());
                        if (a && !g.act(d.state, id, a, this.game_ctx())) moved = true;
                    }
                });
                // 여러 번 손대야 하는 장치가 있어, 할 일이 남았으면 다시 생각할 시간을 잡는다
                if (moved && this.playing() && !d.bot_at) this.plan_bots();
            }
            if (this.playing() && now >= d.state.deadline) this.step(() => g.timeout(d.state, this.game_ctx()));
        }
        await this.commit();
    }

    // ---- 내부 ----

    playing() { return !!this.data?.state && !this.data.state.over; }
    scale() { return Number(this.env.TIME_SCALE) || 1; }
    game_ctx(): game_ctx { return { now: Date.now(), rng: Math.random, scale: this.scale() }; }

    online(except?: WebSocket): Set<string> {
        return new Set(this.ctx.getWebSockets().filter((w) => w !== except && w.readyState === WebSocket.OPEN)
            .map((w) => (w.deserializeAttachment() as tag | null)?.id).filter(Boolean) as string[]);
    }

    /** 봇과 접속이 끊긴 사람. 끊긴 사람 때문에 모두가 매번 시간을 꽉 채워 기다리지 않게 대신 둔다 */
    auto_ids(): string[] {
        const on = this.online();
        const seats: player[] = this.data!.state.seats;
        return seats.filter((p) => p.bot || !on.has(p.id)).map((p) => p.id);
    }

    /** 게임을 한 걸음 진행하고, 단계가 바뀌었으면 봇이 생각할 시간을 다시 잡는다 */
    step<T>(run: () => T): T {
        const d = this.data!;
        const before = `${d.state.phase}:${d.state.deadline}`;
        const out = run();
        if (`${d.state.phase}:${d.state.deadline}` !== before) this.bot_talk();
        if (d.state.over) this.finish();
        else if (`${d.state.phase}:${d.state.deadline}` !== before) this.plan_bots();
        return out;
    }

    /** 단계가 바뀔 때 봇 하나가 한마디 한다. 둘이서 해도 시끌벅적하게 만들려는 것이다 */
    bot_talk() {
        const s = this.data!.state;
        const bots = s.seats.filter((p: player) => p.bot);
        if (!bots.length) return;
        let who = pick<any>(bots, Math.random), mood = '';
        if (this.data!.game === 'auction' && s.phase === 'result') {
            const won = bots.find((p: player) => p.id === s.history.at(-1).winner);
            who = won ?? who; mood = won ? 'bid_win' : 'bid_lose';
        } else if (this.data!.game === 'elevator') {
            const stuck = bots.find((p: any) => p.status === 'trapped');
            const saved = bots.find((p: player) => s.news.some((n: string) => n.startsWith(`${p.name}:`) && n.includes('살았다')));
            if (s.phase === 'rescue' && stuck) { who = stuck; mood = 'trapped'; }
            else if (s.phase === 'vote' && saved) { who = saved; mood = 'rescued'; }
            else if (s.phase === 'explore' && who.status === 'ok') mood = 'descend';
            else if (s.outcome === 'escaped' && who.status === 'ok') mood = 'ascend';
        }
        // 갇혔을 때는 구해 달라는 신호라서 항상 말한다
        if (!mood || (mood !== 'trapped' && Math.random() > TALK_ODDS)) return;
        this.send_all({ t: 'chat', id: who.id, name: who.name, color: who.color, text: pick(BOT_LINES[mood], Math.random) });
    }

    plan_bots() { this.data!.bot_at = Date.now() + (2500 + Math.random() * 3000) * this.scale(); }

    start(game: string) {
        const d = this.data!;
        const on = this.online();
        // 나간 사람의 자리는 새 판을 시작할 때 비운다
        d.people = d.people.filter((p) => p.bot || on.has(p.id));
        const { min_seats = MIN_SEATS, bots_only_to_fill } = GAMES[game];
        while (d.people.length < min_seats) this.add_bot();
        const humans = d.people.filter((p) => !p.bot);
        const seats = (bots_only_to_fill && humans.length >= min_seats ? humans : d.people).slice(0, MAX_SEATS).map(({ id, name, bot, color }) => ({ id, name, bot, color }));
        d.game = game; d.results = null; d.round += 1;
        d.state = GAMES[game].create(seats, this.game_ctx(), d.stash);
        if (game === 'auction') d.stash = {};
        this.plan_bots();
    }

    finish() {
        const d = this.data!;
        d.results = GAMES[d.game!].results(d.state);
        d.bot_at = 0;
        if (d.game !== 'auction') d.stash = d.results.stash;
        const top = d.results.rows.filter((r) => r.score === d.results!.rows[0].score).map((r) => r.id);
        for (const p of d.people) if (top.includes(p.id)) p.wins += 1;
    }

    free_color() { return [0, 1, 2, 3, 4, 5].find((c) => !this.data!.people.some((p) => p.color === c)) ?? 0; }

    add_bot() {
        const d = this.data!;
        const name = BOT_NAMES.find((n) => !d.people.some((p) => p.name === n)) ?? '봇';
        d.people.push({ id: `p${d.seq++}`, token: '', name, color: this.free_color(), wins: 0, bot: true });
    }

    async join(ws: WebSocket, tag: tag, m: any) {
        const d = this.data!;
        const token = String(m.token ?? '');
        const name = String(m.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        if (!/^[\w-]{16,64}$/.test(token) || !name) return;
        let me = d.people.find((p) => !p.bot && p.token === token);
        if (!me) {
            // 사람이 오면 봇이 자리를 비켜준다
            if (d.people.length >= MAX_SEATS && !this.playing()) d.people = d.people.filter((p) => p !== d.people.findLast((x) => x.bot));
            if (d.people.length >= MAX_SEATS) { ws.send(JSON.stringify({ t: 'full' })); ws.close(4003, 'full'); return; }
            me = { id: `p${d.seq++}`, token, name, color: this.free_color(), wins: 0, bot: false };
            d.people.push(me);
        } else if (!this.playing()) me.name = name;
        ws.serializeAttachment({ ...tag, id: me.id });
        if (!d.host || !this.online().has(d.host)) d.host = me.id;
        await this.commit();
    }

    async left(ws: WebSocket) {
        const d = this.data;
        if (!d) return;
        const id = (ws.deserializeAttachment() as tag | null)?.id;
        const on = this.online(ws);
        if (!id || on.has(id)) return;
        if (d.host === id) d.host = d.people.find((p) => on.has(p.id))?.id ?? d.host;
        if (this.playing() && !d.bot_at) this.plan_bots();
        await this.commit(ws);
    }

    async commit(except?: WebSocket) {
        const d = this.data!;
        await this.save();
        const on = this.online(except);
        const members = d.people.map(({ id, name, color, wins, bot }) => ({ id, name, color, wins, bot, online: bot || on.has(id) }));
        const stash = Object.fromEntries(Object.entries(d.stash).map(([id, list]) => [id, list.length]));
        for (const ws of this.ctx.getWebSockets()) {
            const you = (ws.deserializeAttachment() as tag | null)?.id;
            if (ws === except || !you) continue;
            const msg: room_view = {
                t: 'room', code: d.code, you, host: d.host, members, game: d.game, round: d.round, playing: this.playing(),
                view: this.playing() ? GAMES[d.game!].view(d.state, you) : null, results: d.results, stash, now: Date.now(),
            };
            try { ws.send(JSON.stringify(msg)); } catch { /* 방금 끊긴 연결은 close 이벤트가 정리한다 */ }
        }
    }

    async save() {
        const d = this.data!;
        d.expire_at = Date.now() + IDLE_MS;
        await this.ctx.storage.put('room', d);
        // 아무도 없으면 게임 시계를 세워 둔다. 돌아왔을 때 이어서 할 수 있고 무료 사용량도 아낀다
        const active = this.playing() && this.online().size > 0;
        const next = active ? Math.min(d.state.deadline, d.bot_at || Infinity) : d.expire_at;
        // 알람은 정수 밀리초로만 맞춰진다. 소수점을 버리면 마감보다 먼저 울리고, 같은 시각으로 다시 걸면 무시되어 판이 멈춘다
        await this.ctx.storage.setAlarm(Math.max(Math.ceil(next), Date.now() + 1));
    }

    send_all(msg: unknown) {
        const text = JSON.stringify(msg);
        for (const ws of this.ctx.getWebSockets()) if ((ws.deserializeAttachment() as tag | null)?.id) ws.send(text);
    }
}
