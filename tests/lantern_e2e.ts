/** 진짜 서버에서 마지막 등불을 정상 속도로 끝까지 플레이한다. 실행: node tests/lantern_e2e.ts http://localhost:8802 */
import assert from 'node:assert/strict';
import { bot_keys, bot_taps } from './lantern_bot.ts';
import { UNKNOWN, grid } from '../src/shared/lantern.ts';
const BASE = process.argv[2] ?? 'http://localhost:8802';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(what: string, ok: () => unknown, ms = 10000) { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error(`시간 초과: ${what}`); await sleep(10); } }
const open_room = async () => ((await (await fetch(`${BASE}/api/lantern`, { method: 'POST' })).json()) as any).code as string;

const same = (a: grid, b: grid) => a.rooms.size === b.rooms.size && [...a.rooms].every(([k, r]) => b.rooms.get(k)?.join() === r.join());

class guest {
    room: any = null; view: any = null; known = new grid(UNKNOWN); ticks: number[] = []; bytes = 0; refused = ''; rank: any = null; heard = new Set<string>(); gear: any = null; gears = 0; cooldowns = [0, 0, 0]; floors = 0; ws!: WebSocket; plan: any = {}; last = ''; auto = false;
    name: string; code: string; token: string;
    constructor(name: string, code: string, token: string = crypto.randomUUID()) { this.name = name; this.code = code; this.token = token; }
    async join() {
        this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/lantern/${this.code}/ws`);
        this.ws.onmessage = (e) => {
            const m = JSON.parse(e.data as string);
            if (m.t === 'gear') { this.gear = m.gear; this.gears++; }
            else if (m.t === 'rank') this.rank = m.rank;
            else if (m.t === 'error') return;
            else if (m.t === 'room') { this.room = m; this.view = m.view; if (m.known) this.known = grid.unpack(m.known, UNKNOWN); }
            else if (m.t === 'tick') { this.view = m.view; this.cooldowns = m.cooldowns; for (const [i, t] of m.tiles) this.known.set(i, t); for (const x of m.view.events) this.heard.add(x.e); this.ticks.push(Date.now()); this.bytes += e.data.length; if (this.auto) this.move(); }
            else this.refused = m.t;
        };
        await new Promise((ok, no) => { this.ws.onopen = ok; this.ws.onerror = no; });
        this.send({ t: 'join', token: this.token, name: this.name });
        return this;
    }
    send(m: unknown) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
    get me() { return this.view.miners.find((m: any) => m.id === this.room.you); }
    move() {
        if (this.view.phase === 'dead' || !this.gear) return;
        const a = bot_keys(this.view, this.known, this.gear, this.room.you, true, 'roam', this.plan), text = JSON.stringify(a);
        if (text !== this.last) { this.last = text; this.send({ t: 'act', a }); }
        if (this.ticks.length % 4 === 0) for (const a of bot_taps(this.view, this.known, this.gear, this.cooldowns, this.room.you)) this.send({ t: 'act', a });
    }
}

async function full_play(n: number) {
    const code = await open_room(), all: guest[] = [];
    for (let i = 0; i < n; i++) all.push(await new guest(`손님${i}`, code).join());
    await until('모두 입장', () => all.every((g) => g.room?.members.length === n));
    for (const g of all) g.auto = true;
    all[0].send({ t: 'start' });
    await until('시작', () => all.every((g) => g.ticks.length > 5));
    // 1분 남짓이면 쉼터와 강화, 다음 층까지 모두 거친다
    await until('1분 진행', () => all.every((g) => g.view.phase === 'dead') || Date.now() - all[0].ticks[0] > 55000, 70000);
    await sleep(150);
    assert.ok(all.every((g) => g.view.cleared === all[0].view.cleared && same(g.known, all[0].known)), '모두 같은 결과와 지도를 본다');
    const gaps = all[0].ticks.slice(1).map((t, i) => t - all[0].ticks[i]).sort((a, b) => a - b), sec = (all[0].ticks.at(-1)! - all[0].ticks[0]) / 1000;
    const top = all[0].view.cleared;
    if (top) {
        // 순위표는 15초쯤 캐시될 수 있어 주소를 다르게 부른다
        const hall = await (await fetch(`${BASE}/api/lantern/hall?${crypto.randomUUID()}`)).json() as any[][], row = all[0].rank && hall[all[0].rank.size - 1][all[0].rank.rank - 1];
        assert.equal(all[0].rank?.size, Math.min(3, n)); assert.equal(all[0].rank.floor, top);
        assert.ok(all[0].rank.rank > 20 || hall[all[0].rank.size - 1].some((x) => x.floor === top && x.names.length === n), `명예의 전당에 올라간다 ${JSON.stringify(row)}`);
        assert.ok(all.every((g) => !JSON.stringify(hall).includes(g.token)));
    }
    for (const g of all) g.ws.close();
    return `${n}명: 명예의 전당 ${all[0].rank ? `${all[0].rank.rank}위` : '기록 없음'}, 화로 ${top}개 ${all[0].view.phase} ${all[0].view.total}초, 가방 전송 ${all[0].gears}번, 초당 ${(gaps.length / sec).toFixed(1)}번, 간격 중간 ${gaps[gaps.length >> 1]}ms 상위1% ${gaps[Math.floor(gaps.length * 0.99)]}ms, 1인 ${(all[0].bytes / sec / 1024).toFixed(1)}KB/초`;
}

async function edges() {
    const code = await open_room();
    const a = await new guest('방장', code).join(); await until('방장 입장', () => a.room);
    const b = await new guest('친구', code).join(); await until('친구 입장', () => b.room);
    b.send({ t: 'start' }); await sleep(200); assert.ok(!a.view, '방장만 시작한다');
    assert.notEqual(b.room.members[0].kit, b.room.members[1].kit, '안 골라도 서로 다른 꾸러미를 받는다');
    for (const n of [9, -1, 1.5, 'length', '__proto__']) b.send({ t: 'kit', n }); b.send({ t: 'kit', n: 2 }); await until('꾸러미 고르기', () => a.room.members[1].kit === 2);
    a.send({ t: 'start' }); await until('꾸러미를 입고 시작', () => b.gear?.bag.some((g: any) => g.id === 't_hook')); await until('시작', () => b.ticks.length > 2);
    for (const junk of ['{', 'null', '[]', '{"t":"act"}', '{"t":"act","a":{"type":"keys","dx":"x"}}', 'x'.repeat(5000)]) a.send(junk);
    assert.ok(!JSON.stringify([b.room, b.view]).includes(a.token), '남의 토큰이 새지 않는다');
    assert.ok(b.known.rooms.size < 9 && !JSON.stringify(b.view).includes('fate'), '안 가 본 곳은 오지 않는다');
    a.send({ t: 'act', a: { type: 'torch' } }); a.send({ t: 'act', a: { type: 'skill', n: 0 } });
    await until('누른 순간의 효과가 모두에게 간다', () => [a, b].every((g) => g.heard.has('torch') && g.heard.has('skill')));
    const members = b.room.members.length; b.send({ t: 'join', token: crypto.randomUUID(), name: '유령' }); await sleep(300); assert.equal(a.room.members.length, members, '한 연결로 두 사람이 되지 못한다');
    const x = a.me.x; a.send({ t: 'act', a: { type: 'keys', dx: a.me.x > a.view.camp.x ? -1 : 1, dy: 0 } });
    await until('이동', () => Math.abs(b.view.miners[0].x - x) > 0.5);
    const you = b.room.you; b.ws.close(); await until('자리 비움', () => a.view.miners.find((m: any) => m.id === you)?.away);
    const back = await new guest('친구', code, b.token).join(); await until('재접속', () => back.room?.you === you && back.ticks.length > 2); assert.equal(back.me.away, false);
    a.ws.close(); back.ws.close(); await sleep(400); // 모두 나가면 시계가 멈추고, 돌아오면 이어진다
    const stopped = back.view.time; await sleep(1500);
    const again = await new guest('방장', code, a.token).join(); await until('이어하기', () => again.ticks.length > 2);
    assert.ok(again.view.time < stopped + 1, `비어 있는 동안 시간이 흐르지 않는다 (${stopped} → ${again.view.time})`);
    const crowd: guest[] = []; for (let i = 0; i < 3; i++) { crowd.push(await new guest(`p${i}`, code).join()); await sleep(50); }
    await until('정원 초과 거절', () => crowd[2].refused === 'full');
    const ghost = await new guest('유령', 'ZZZZZ').join().catch(() => null); await until('없는 방', () => ghost?.refused === 'gone');
    assert.equal((await fetch(`${BASE}/api/lantern`, { method: 'POST', headers: { Origin: 'https://evil.example' } })).status, 403);
    for (const g of [again, ...crowd]) g.ws.close();
    // 도감은 방이 아니라 사람에게 남는다. 새 방에서도 이어져야 한다
    const next = await new guest('방장', await open_room(), a.token).join(); await until('도감 이어짐', () => next.room?.members[0].found >= 2);
    const stranger = await new guest('남', await open_room()).join(); await until('남은 비어 있음', () => stranger.room?.members[0].found === 0);
    next.ws.close(); stranger.ws.close();
    return '예외 상황: 권한, 쓰레기 입력, 정보 유출, 재접속, 멈췄다 이어하기, 정원 초과, 없는 방, 외부 사이트 통과';
}
const out = await Promise.allSettled([full_play(1), full_play(2), full_play(4), edges()]);
for (const o of out) console.log(o.status === 'fulfilled' ? `통과  ${o.value}` : `실패  ${o.reason?.stack ?? o.reason}`);
process.exit(out.every((o) => o.status === 'fulfilled') ? 0 : 1);
