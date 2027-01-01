/** 진짜 서버에 여러 명이 접속해 끝까지 플레이한다. 실행: node tests/e2e.ts http://localhost:8801 */
import assert from 'node:assert/strict';
const BASE = process.argv[2] ?? 'http://localhost:8801';
const LIMIT_MS = 20000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class guest {
    room: any = null; msgs: any[] = []; ws!: WebSocket; last = ''; auto = true; acted = 0;
    name: string; code: string; token: string;
    constructor(name: string, code: string, token: string = crypto.randomUUID()) { this.name = name; this.code = code; this.token = token; }
    async join() {
        this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/rooms/${this.code}/ws`);
        this.ws.onmessage = (e) => {
            if (e.data === 'pong') return;
            const m = JSON.parse(e.data as string);
            this.msgs.push(m);
            if (m.t === 'room') { this.room = m; if (this.auto) this.move(); }
        };
        await new Promise((ok, no) => { this.ws.onopen = ok; this.ws.onerror = no; });
        this.send({ t: 'join', token: this.token, name: this.name });
        return this;
    }
    send(m: unknown) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
    /** 단계마다 한 번씩만 행동한다 */
    move() {
        const { view: v, game, you, round } = this.room;
        if (!v) return;
        const key = [round, v.phase, v.index ?? v.floor, v.deadline].join(':');
        if (key === this.last) return;
        this.last = key;
        let a: any = { type: 'ready' };
        if (game === 'auction' && v.phase === 'bid') { if (v.me.seller) return; a = { type: 'bid', amount: Math.floor(Math.random() * v.seats.find((p: any) => p.id === you).coins / 3) }; }
        if (game === 'elevator') {
            const ok = v.me.status === 'ok';
            if (v.phase === 'explore') a = ok ? { type: 'choose', choice: ['safe', 'deep', 'guard', 'repair'][Math.floor(Math.random() * 4)] } : { type: 'choose', choice: 'bless', target: v.seats.find((p: any) => p.status === 'ok').id };
            else if (v.phase !== 'report' && !ok) return;
            else if (v.phase === 'rescue') a = { type: 'rescue', target: v.seats.find((p: any) => p.status === 'trapped').id };
            else if (v.phase === 'vote') a = { type: 'vote', vote: v.escape_odds === 1 ? 'down' : 'up' };
        }
        this.acted++;
        this.send({ t: 'act', a });
    }
}
async function until(what: string, ok: () => unknown) {
    const end = Date.now() + LIMIT_MS;
    while (!ok()) { if (Date.now() > end) throw new Error(`시간 초과: ${what}`); await sleep(20); }
}
const open_room = async () => ((await (await fetch(`${BASE}/api/rooms`, { method: 'POST' })).json()) as any).code as string;

async function full_play(n: number) {
    const code = await open_room();
    const all: guest[] = [];
    for (let i = 0; i < n; i++) all.push(await new guest(`손님${i}`, code).join());
    await until('모두 입장', () => all.every((g) => g.room?.members.filter((m: any) => !m.bot).length === n));
    for (const game of ['elevator', 'auction']) {
        all[0].send({ t: 'start', game });
        await until(`${n}명 ${game} 시작`, () => all.every((g) => g.room.game === game && (g.room.playing || g.room.results)));
        await until(`${n}명 ${game} 종료`, () => all.every((g) => g.room.game === game && g.room.results));
        const r = all.map((g) => JSON.stringify(g.room.results));
        assert.ok(r.every((x) => x === r[0]), '모두 같은 결과를 본다');
        assert.equal(all[0].room.results.rows.length, Math.max(3, n));
    }
    const talk = all[0].msgs.filter((m) => m.t === 'chat').length;
    const errors = all.flatMap((g) => g.msgs.filter((m) => m.t === 'error').map((m) => m.text));
    for (const g of all) g.ws.close();
    return `${n}명: 탐험→경매 완주, 봇 수다 ${talk}번, 오류 메시지 ${errors.length}건 ${[...new Set(errors)].join(' / ')}`;
}

async function edges() {
    const code = await open_room();
    const a = await new guest('방장', code).join(), b = await new guest('<b>친구</b>', code).join();
    a.auto = b.auto = false;
    await until('둘 입장', () => a.room?.members.length === 2 && b.room);
    b.send({ t: 'start', game: 'auction' }); // 방장이 아니면 시작할 수 없다
    for (const junk of ['{', 'null', '[]', '"x"', '{"t":"start","game":"__proto__"}', '{"t":"act","a":{"type":"bid"}}', '{"t":"emote","n":"length"}', 'x'.repeat(5000)]) a.send(junk);
    await sleep(150);
    assert.equal(a.room.playing, false);
    a.send({ t: 'chat', text: '안녕' });
    await until('채팅', () => b.msgs.some((m) => m.t === 'chat' && m.text === '안녕'));
    a.send({ t: 'start', game: 'auction' });
    await until('시작', () => b.room.playing);
    const seen = b.msgs.filter((m) => m.t === 'room' && m.view?.phase === 'bid');
    assert.ok(seen.every((m) => m.view.lot.grade === null && !JSON.stringify(m).includes(a.token)), '등급과 남의 토큰이 새지 않는다');
    const you = b.room.you;
    b.ws.close(); // 접속이 끊겨도 같은 사람으로 돌아온다
    await until('끊김 표시', () => a.room.members.find((m: any) => m.id === you)?.online === false);
    const back = new guest('친구', code, b.token); back.auto = false; await back.join();
    await until('재접속', () => back.room?.you === you);
    a.ws.close(); // 방장이 나가면 남은 사람이 방장이 된다
    await until('방장 승계', () => back.room.host === you);
    await until('사람이 안 눌러도 판이 끝남', () => back.room.results);
    const fake = new guest('유령', 'ZZZZZ'); fake.auto = false; await fake.join();
    await until('없는 방 안내', () => fake.msgs.some((m) => m.t === 'gone'));
    assert.equal((await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { Origin: 'https://evil.example' } })).status, 403);
    const six = await open_room(); const crowd: guest[] = [];
    for (let i = 0; i < 7; i++) { const g = new guest(`p${i}`, six); g.auto = false; crowd.push(await g.join()); await sleep(20); }
    await until('7번째 거절', () => crowd[6].msgs.some((m) => m.t === 'full'));
    for (const g of [back, ...crowd]) g.ws.close();
    return '예외 상황: 권한, 쓰레기 입력, 정보 유출, 재접속, 방장 승계, 없는 방, 외부 사이트, 정원 초과 통과';
}
const out = await Promise.allSettled([full_play(2), full_play(3), full_play(6), edges()]);
for (const o of out) console.log(o.status === 'fulfilled' ? `통과  ${o.value}` : `실패  ${o.reason?.stack ?? o.reason}`);
process.exit(out.every((o) => o.status === 'fulfilled') ? 0 : 1);
