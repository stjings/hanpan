/** 배포한 주소가 살아 있는지 30초 안에 본다. 실행: node tests/smoke.ts https://주소 */
const BASE = process.argv[2];
const wait = async (what: string, ok: () => unknown, ms = 20000) => { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) throw new Error(`시간 초과: ${what}`); await new Promise((r) => setTimeout(r, 20)); } return Date.now() - t; };
async function play(game: string) {
    const { code } = await (await fetch(`${BASE}/api/rooms`, { method: 'POST' })).json() as { code: string };
    const join = async (name: string) => {
        const g: any = { room: null, chats: 0, ws: new WebSocket(`${BASE.replace('http', 'ws')}/api/rooms/${code}/ws`) };
        g.ws.onmessage = (e: any) => { const m = JSON.parse(e.data); if (m.t === 'room') g.room = m; if (m.t === 'chat') g.chats++; };
        await wait('연결', () => g.ws.readyState === 1);
        g.send = (m: unknown) => g.ws.send(JSON.stringify(m));
        g.send({ t: 'join', token: crypto.randomUUID(), name });
        await wait('입장', () => g.room);
        return g;
    };
    const a = await join('점검1'), b = await join('점검2');
    a.send({ t: 'chat', text: '들려?' });
    const chat_ms = await wait('채팅', () => b.chats);
    a.send({ t: 'start', game });
    await wait('시작', () => b.room.playing);
    if (game === 'wheel') { // 둘이면 봇이 없고 한 장치가 150초라, 저절로 넘어가기를 기다리지 않고 단서가 오가는지만 본다
        if (a.room.view.know.length + b.room.view.know.length === 0) throw new Error('아무에게도 단서가 없다');
        for (const g of [a, b]) g.send({ t: 'act', a: { type: 'shout' } });
        const shout_ms = await wait('단서 공유', () => a.room.view.shouts.length + b.room.view.shouts.length);
        a.ws.close(); b.ws.close();
        return `wheel: 채팅 왕복 ${chat_ms}ms, 단서 공유 ${shout_ms}ms`;
    }
    const act = game === 'auction' ? { type: 'bid', amount: 3 } : { type: 'choose', choice: 'guard' };
    a.send({ t: 'act', a: act }); b.send({ t: 'act', a: act });
    const bot_ms = await wait('봇이 알람으로 움직여 다음 단계로', () => ['result', 'report'].includes(b.room.view.phase));
    const next_ms = await wait('아무도 안 눌러도 시간이 지나 다음 단계로', () => !['result', 'report'].includes(b.room.view.phase));
    a.ws.close(); b.ws.close();
    return `${game}: 채팅 왕복 ${chat_ms}ms, 봇 행동 ${bot_ms}ms, 시간 초과 진행 ${next_ms}ms`;
}
const pages = ['/', '/dex', '/log', '/notes/01-multiplayer', '/log/2027-01-01-wheel', '/r/ABCDE', '/icon.svg'].map(async (p) => { const r = await fetch(BASE + p); if (!r.ok) throw new Error(`${p} ${r.status}`); });
const out = await Promise.allSettled([play('auction'), play('elevator'), play('wheel'), Promise.all(pages).then(() => '페이지 7개 정상')]);
for (const o of out) console.log(o.status === 'fulfilled' ? `통과  ${o.value}` : `실패  ${o.reason}`);
process.exit(out.every((o) => o.status === 'fulfilled') ? 0 : 1);

export {};
