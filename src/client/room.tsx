import { useEffect, useRef, useState } from 'preact/hooks';
import { CHAT_MAX, EMOTES, MAX_SEATS, MIN_SEATS, NAME_MAX, type chat_msg, type room_view } from '../shared/protocol.ts';
import { GAME_INFO, info_of } from './info.ts';
import { add_to_dex, get_name, my_token, play, set_name, sound, toggle_sound } from './local.ts';
import { Item } from './parts.tsx';
import { Sprite, COLORS } from './sprite.tsx';
import { auction_view } from './games/auction.tsx';
import { elevator_view } from './games/elevator.tsx';
import { wheel_view } from './games/wheel.tsx';

const SCREENS: Record<string, any> = { auction: auction_view, elevator: elevator_view, wheel: wheel_view };
const PING_MS = 25000;
const BUBBLE_MS = 3500;

export function room_page({ code }: { code: string }) {
    const [name, save_name] = useState(get_name());
    const [draft, set_draft] = useState(get_name());
    const [room, set_room] = useState<room_view | null>(null);
    const [skew, set_skew] = useState(0);
    const [link, set_link] = useState<'on' | 'off' | 'gone' | 'full'>('off');
    const [chat, set_chat] = useState<chat_msg[]>([]);
    const [bubbles, set_bubbles] = useState<Record<string, string>>({});
    const [toast, set_toast] = useState('');
    const ws = useRef<WebSocket | null>(null);

    const send = (m: unknown) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); };

    useEffect(() => {
        if (!name) return;
        let closed = false, tries = 0, retry = 0;
        const pop = (id: string, text: string) => {
            set_bubbles((b) => ({ ...b, [id]: text }));
            setTimeout(() => set_bubbles((b) => { if (b[id] !== text) return b; const { [id]: _, ...rest } = b; return rest; }), BUBBLE_MS);
        };
        const connect = () => {
            const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/rooms/${code}/ws`);
            ws.current = s;
            s.onopen = () => { tries = 0; s.send(JSON.stringify({ t: 'join', token: my_token, name })); };
            s.onmessage = (e) => {
                if (e.data === 'pong') return;
                const m = JSON.parse(e.data);
                if (m.t === 'room') { set_link('on'); set_skew(m.now - Date.now()); set_room(m); }
                else if (m.t === 'chat') { set_chat((c) => [...c, m].slice(-80)); pop(m.id, m.text.length > 24 ? `${m.text.slice(0, 24)}…` : m.text); }
                else if (m.t === 'emote') { pop(m.id, m.text); play('tap'); }
                else if (m.t === 'error') { set_toast(m.text); setTimeout(() => set_toast(''), 2500); }
                else if (m.t === 'gone' || m.t === 'full') { closed = true; set_link(m.t); }
            };
            s.onclose = () => {
                if (closed) return;
                set_link('off');
                retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++));
            };
        };
        connect();
        const ping = setInterval(() => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send('ping'); }, PING_MS);
        return () => { closed = true; clearTimeout(retry); clearInterval(ping); ws.current?.close(); };
    }, [name, code]);

    const results = room?.results;
    useEffect(() => {
        if (!results || !room) return;
        const mine = results.rows.findIndex((r) => r.id === room.you);
        if (mine < 0) return;
        add_to_dex(`${code}:${room.round}:${room.game}`, results.rows[mine].items);
        play(mine === 0 ? 'great' : 'good');
    }, [!!results, room?.round]);

    // 휴대폰에서는 시작 버튼이 아래쪽에 있어, 그대로 두면 새 화면의 중간부터 보인다
    useEffect(() => { scrollTo(0, 0); }, [room?.playing, room?.round]);

    if (!name) return (
        <form class="gate" onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (v) { set_name(v); save_name(v); } }}>
            <Sprite id="hero" size={96} />
            <h1>방 {code}</h1>
            <label for="name">친구들이 알아볼 이름</label>
            <input id="name" value={draft} maxLength={NAME_MAX} autoFocus onInput={(e) => set_draft(e.currentTarget.value)} />
            <button class="btn big">들어가기</button>
        </form>
    );
    if (link === 'gone' || link === 'full') return (
        <div class="gate"><Sprite id="ghost" size={96} /><h1>{link === 'gone' ? '없는 방이에요' : '자리가 꽉 찼어요'}</h1>
            <p>{link === 'gone' ? '코드가 틀렸거나, 6시간 넘게 비어 있어 정리된 방이에요.' : `한 방에는 ${MAX_SEATS}명까지 들어올 수 있어요.`}</p><a class="btn big" href="/">새 방 만들기</a></div>
    );
    if (!room) return <div class="gate"><Sprite id="bot" size={96} /><p>방 {code}에 들어가는 중…</p></div>;

    const Screen = room.playing && room.game ? SCREENS[room.game] : null;
    return (
        <div class={`room${Screen ? ` on_${room.game}` : ''}`}>
            <header class="room_top">
                <a class="logo" href="/">한판</a>
                <span>방 <b class="code">{code}</b></span>
                {link === 'off' && <span class="error" role="status">다시 연결하는 중…</span>}
                <Sound />
            </header>
            <main class="stage">
                {Screen ? <Screen view={room.view} you={room.you} skew={skew} bubbles={bubbles} act={(a: any) => { play('tap'); send({ t: 'act', a }); }} />
                    : room.results ? <Results room={room} send={send} /> : <Lobby room={room} send={send} bubbles={bubbles} />}
            </main>
            <Chat chat={chat} send={send} />
            {toast && <div class="toast" role="alert">{toast}</div>}
        </div>
    );
}

export function Sound() {
    const [on, set_on] = useState(sound.on);
    return <button class="btn tiny" onClick={(e) => { toggle_sound(); set_on(sound.on); play('good'); e.currentTarget.blur(); }}>소리 {on ? '켜짐' : '꺼짐'}</button>;
}

function Lobby({ room, send, bubbles }: { room: room_view; send: (m: unknown) => void; bubbles: Record<string, string> }) {
    const [copied, set_copied] = useState(false);
    const host = room.you === room.host;
    const url = `${location.origin}/r/${room.code}`;
    const bots = room.members.filter((m) => m.bot).length;
    const stash = room.stash[room.you] ?? 0;
    async function invite() {
        // 휴대폰에서는 카톡 등으로 바로 보내는 공유창을, PC 에서는 복사를 쓴다
        if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: '한판 할래?', url }); return; } catch { /* 공유를 취소하면 복사로 넘어간다 */ } }
        try { await navigator.clipboard.writeText(url); set_copied(true); setTimeout(() => set_copied(false), 2000); } catch { prompt('이 주소를 복사해 보내세요', url); }
    }
    return (
        <div class="lobby">
            <ul class="seats">
                {Array.from({ length: MAX_SEATS }, (_, i) => {
                    const m = room.members[i];
                    return <li key={m?.id ?? i} class={m ? (m.online ? '' : 'is_away') : 'is_open'} style={m && { '--c': COLORS[m.color][0] }}>
                        {m && bubbles[m.id] && <span class="bubble">{bubbles[m.id]}</span>}
                        {m ? <Sprite id={m.bot ? 'bot' : 'hero'} color={m.color} size={72} /> : null}
                        <b>{m?.name ?? '빈자리'}</b>
                        <span>{m ? [m.id === room.you && '나', m.id === room.host && '방장', m.wins > 0 && `${m.wins}승`, !m.online && '자리 비움'].filter(Boolean).join(' · ') : ''}</span>
                    </li>;
                })}
            </ul>
            <div class="row">
                <button class="btn big" onClick={invite}>{copied ? '복사했어요!' : '초대 링크 보내기'}</button>
                {host && <><button class="btn line" disabled={room.members.length >= MAX_SEATS} onClick={() => send({ t: 'bot', add: true })}>봇 추가</button>
                    <button class="btn line" disabled={!bots} onClick={() => send({ t: 'bot', add: false })}>봇 빼기</button></>}
            </div>
            {room.members.length < MIN_SEATS && <p class="hint">경매장과 엘리베이터는 {MIN_SEATS}명이 안 되면 봇이 끼어요. 관람차는 둘부터 사람끼리만 해요.</p>}
            {stash > 0 && <p class="notice">지난 게임에서 얻은 유물 {stash}점이 있어요. 경매장을 열면 가장 비싼 것이 출품돼요. 진짜 값은 나만 알아요.</p>}
            <h2>{host ? '무슨 게임 할까요?' : '방장이 게임을 고르고 있어요'}</h2>
            <div class="games">
                {GAME_INFO.filter((g) => g.ready).map((g) => (
                    <article key={g.id} class={`game g_${g.id}`}>
                        <Sprite id={g.relic} size={72} dark />
                        <div>
                            <h3>{g.name}</h3>
                            <p class="meta">{g.kind} · {g.time}</p>
                            <ol>{g.rules.map((r) => <li key={r}>{r}</li>)}</ol>
                            {host && <button class="btn" onClick={() => send({ t: 'start', game: g.id })}>시작하기</button>}
                        </div>
                    </article>
                ))}
            </div>
        </div>
    );
}

function Results({ room, send }: { room: room_view; send: (m: unknown) => void }) {
    const r = room.results!;
    const host = room.you === room.host;
    const next = room.game === 'auction' ? 'elevator' : 'auction';
    const has_stash = Object.values(room.stash).some((n) => n > 0);
    const member = (id: string) => room.members.find((m) => m.id === id);
    return (
        <div class="results">
            <p class="meta">{info_of(room.game!).name}</p>
            <h1>{r.title}</h1>
            <ol>
                {r.rows.map((row, i) => (
                    <li key={row.id} class={i === 0 ? 'is_first' : ''}>
                        <span class="rank">{i + 1}</span>
                        <Sprite id={member(row.id)?.bot ? 'bot' : 'hero'} color={member(row.id)?.color ?? 0} size={56} />
                        <div><b>{row.name}{row.id === room.you ? ' (나)' : ''}</b><span>{row.detail}</span><div class="items">{row.items.map((it) => <Item key={it.uid} item={it} />)}</div></div>
                        <strong>{row.score}</strong>
                    </li>
                ))}
            </ol>
            {host ? <div class="row">
                <button class="btn big" onClick={() => send({ t: 'start', game: next })}>{next === 'elevator' ? '이어서 지하 탐험' : has_stash ? '얻은 유물로 경매 열기' : '이어서 경매 열기'}</button>
                <button class="btn line" onClick={() => send({ t: 'start', game: room.game })}>같은 게임 한 판 더</button>
                <button class="btn line" onClick={() => send({ t: 'lobby' })}>다른 게임 고르기</button>
            </div> : <p>방장이 다음 판을 고르고 있어요.</p>}
        </div>
    );
}

function Chat({ chat, send }: { chat: chat_msg[]; send: (m: unknown) => void }) {
    const [text, set_text] = useState('');
    const list = useRef<HTMLOListElement>(null);
    useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [chat.length]);
    return (
        <aside class="chat">
            <ol ref={list} aria-live="polite">
                {chat.length ? chat.map((c, i) => <li key={i}><b style={{ '--c': COLORS[c.color][0] }}>{c.name}</b> {c.text}</li>) : <li class="hint">여기서 떠들거나, 아래 버튼으로 한마디 던져요.</li>}
            </ol>
            <div class="emotes">{EMOTES.map((e, n) => <button key={e} onClick={() => send({ t: 'emote', n })}>{e}</button>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send({ t: 'chat', text }); set_text(''); }}>
                <label class="sr" for="chat">채팅</label>
                <input id="chat" value={text} maxLength={CHAT_MAX} autoComplete="off" placeholder="할 말" onInput={(e) => set_text(e.currentTarget.value)} />
                <button class="btn">보내기</button>
            </form>
        </aside>
    );
}
