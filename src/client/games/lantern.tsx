import { useEffect, useRef, useState } from 'preact/hooks';
import { LANTERN_SEATS, MAP_H, MAP_W, PLAYER_HP, TORCH_COST, type lantern_view } from '../../shared/lantern.ts';
import { NAME_MAX } from '../../shared/protocol.ts';
import { get_name, my_token, play, set_name } from '../local.ts';
import { COLORS, Sprite } from '../sprite.tsx';
import { go } from '../main.tsx';
import { Sound } from '../room.tsx';
import { draw_minimap, lantern_scene } from './lantern-draw.ts';

const PING_MS = 25000;
const USE_RANGE = 1.6;
/** 한글 입력 상태에서도 되도록 글자가 아니라 자판 위치로 받는다 */
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ATTACK = ['Space', 'KeyJ'], USE = ['KeyE', 'KeyK'], TORCH = ['KeyQ', 'KeyL'];
const SOUNDS: Record<string, string> = { dig: 'dig', break: 'break', hit: 'hit', hurt: 'hurt', torch: 'torch', roar: 'roar', kill: 'tap', revive: 'good', down: 'bad', clear: 'great' };

interface seat { id: string; name: string; color: number; online: boolean }
interface mine_room { code: string; you: string; host: string; members: seat[] }

export function lantern_home() {
    const [error, set_error] = useState('');
    const [busy, set_busy] = useState(false);
    async function create() {
        set_busy(true); set_error('');
        try {
            const d = await (await fetch('/api/lantern', { method: 'POST' })).json() as { code?: string; error?: string };
            if (d.code) return go(`/lantern/${d.code}`);
            set_error(d.error ?? '방을 만들지 못했어요.');
        } catch { set_error('서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.'); }
        set_busy(false);
    }
    return <div class="gate lantern_gate">
        <Sprite id="lantern" size={128} />
        <h1>마지막 등불</h1>
        <p>어둠 속에서 화로를 찾아 불을 켜세요.<br />1~4명, PC 키보드용 시험판이에요.</p>
        <button class="btn big" onClick={create} disabled={busy}>{busy ? '방 여는 중' : '광산 열기'}</button>
        {error && <p class="error" role="alert">{error}</p>}
        <a href="/">한판으로 돌아가기</a>
    </div>;
}

export function lantern_page({ code }: { code: string }) {
    const [name, save_name] = useState(get_name());
    const [draft, set_draft] = useState(get_name());
    const [room, set_room] = useState<mine_room | null>(null);
    const [view, set_view] = useState<lantern_view | null>(null);
    const [link, set_link] = useState<'on' | 'off' | 'gone' | 'full'>('off');
    const ws = useRef<WebSocket | null>(null);
    const scene = useRef<lantern_scene | null>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const send = (m: unknown) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); };

    useEffect(() => {
        if (!name || !canvas.current) return;
        const stage = scene.current = new lantern_scene(canvas.current);
        let closed = false, tries = 0, retry = 0;
        const connect = () => {
            const s = ws.current = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/lantern/${code}/ws`);
            s.onopen = () => { tries = 0; s.send(JSON.stringify({ t: 'join', token: my_token, name })); };
            s.onmessage = (e) => {
                if (e.data === 'pong') return;
                const m = JSON.parse(e.data);
                if (m.t === 'room') {
                    set_link('on'); set_room(m); set_view(m.view);
                    if (m.view) stage.reset([...m.known].map(Number), m.view, m.you);
                } else if (m.t === 'tick') {
                    stage.push(m.view, m.tiles); set_view(m.view);
                    // 같은 소리가 한꺼번에 여러 번 나면 찢어지게 들린다
                    for (const n of new Set<string>(m.view.events.map((x: { e: string }) => SOUNDS[x.e]).filter(Boolean))) play(n);
                } else if (m.t === 'gone' || m.t === 'full') { closed = true; set_link(m.t); }
            };
            s.onclose = () => { if (closed) return; set_link('off'); retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++)); };
        };
        connect();
        const ping = setInterval(() => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send('ping'); }, PING_MS);
        return () => { closed = true; clearTimeout(retry); clearInterval(ping); ws.current?.close(); stage.close(); };
    }, [name, code]);

    const phase = view?.phase;
    useEffect(() => {
        if (phase !== 'play') return;
        const held = new Set<string>();
        let last = '';
        const sync = () => {
            let dx = 0, dy = 0;
            for (const k of held) if (MOVE[k]) { dx += MOVE[k][0]; dy += MOVE[k][1]; }
            dx = Math.sign(dx); dy = Math.sign(dy);
            if (scene.current) scene.current.keys = { dx, dy };
            const a = { type: 'keys', dx, dy, attack: ATTACK.some((k) => held.has(k)), use: USE.some((k) => held.has(k)) };
            const text = JSON.stringify(a);
            if (text !== last) { last = text; send({ t: 'act', a }); }
        };
        const down = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const mine = MOVE[e.code] || [...ATTACK, ...USE, ...TORCH].includes(e.code);
            if (!mine) return;
            e.preventDefault();
            if (e.repeat) return;
            if (TORCH.includes(e.code)) send({ t: 'act', a: { type: 'torch' } });
            else { held.add(e.code); sync(); }
        };
        const up = (e: KeyboardEvent) => { if (held.delete(e.code)) sync(); };
        // 창을 바꾸면 키를 뗀 신호가 오지 않아 혼자 계속 걸어간다
        const drop = () => { held.clear(); sync(); };
        addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', drop);
        // 재접속하면 서버는 눌린 키를 잊는다. 새 연결에는 다시 알려 준다
        sync();
        return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', drop); };
    }, [phase, link]);

    const me = view?.miners.find((m) => m.id === room?.you);
    const in_dark = phase === 'play' && me?.status === 'ok' && !me.safe;
    useEffect(() => { if (!in_dark) return; const t = setInterval(() => play('heart'), 1100); return () => clearInterval(t); }, [in_dark]);

    if (!name) return (
        <form class="gate lantern_gate" onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (v) { set_name(v); save_name(v); } }}>
            <Sprite id="lantern" size={96} /><h1>광산 {code}</h1>
            <label for="name">친구들이 알아볼 이름</label>
            <input id="name" value={draft} maxLength={NAME_MAX} autoFocus onInput={(e) => set_draft(e.currentTarget.value)} />
            <button class="btn big">들어가기</button>
        </form>
    );
    if (link === 'gone' || link === 'full') return <div class="gate lantern_gate"><Sprite id="ghost" size={96} /><h1>{link === 'gone' ? '없는 광산이에요' : '자리가 꽉 찼어요'}</h1><a class="btn big" href="/lantern">새 광산 열기</a></div>;

    return <div class="lantern">
        <canvas ref={canvas} class="lantern_view" aria-label="광산 화면" />
        {in_dark && <div class={`lantern_dread${me.hp < 40 ? ' is_near' : ''}`} />}
        {room && view && me && <Hud room={room} view={view} me={me} scene={scene.current} />}
        <div class="lantern_sound"><Sound /></div>
        {!room && <p class="lantern_note">광산 {code}에 들어가는 중…</p>}
        {room && link === 'off' && <p class="lantern_note" role="status">다시 연결하는 중…</p>}
        {room && phase !== 'play' && <Panel room={room} view={view} start={() => send({ t: 'start' })} />}
    </div>;
}

function Hud({ room, view, me, scene }: { room: mine_room; view: lantern_view; me: lantern_view['miners'][number]; scene: lantern_scene | null }) {
    const map = useRef<HTMLCanvasElement>(null);
    useEffect(() => { if (map.current && scene) draw_minimap(map.current, scene.known, view, room.you); }, [view]);
    const near = (p: { x: number; y: number }) => Math.hypot(p.x - me.x, p.y - me.y) <= USE_RANGE;
    const fallen = view.miners.find((m) => m.status === 'down' && m.id !== me.id);
    const light = me.status === 'down' ? '쓰러졌어요. 동료를 불러요' : me.status === 'dead' ? '불빛이 꺼졌어요' : me.merged ? '등불이 합쳐졌다' : me.safe ? '안전한 불빛 안' : '어둠이 스며든다';
    const tip = me.status !== 'ok' ? null : fallen && near(fallen) ? `E를 누르고 있으면 ${fallen.name} 구조` : fallen ? `쓰러진 동료: ${fallen.name}` : view.hearth && near(view.hearth) ? 'E를 누르고 있으면 화로 점화' : null;
    return <>
        <ul class="lantern_party">
            {view.miners.map((m) => <li key={m.id} class={m.away ? 'is_away' : `s_${m.status}`} style={{ '--c': COLORS[m.color][0] }}>
                <Sprite id={m.status === 'dead' ? 'ghost' : 'hero'} color={m.color} size={32} />
                <div><b>{m.name}</b><span class="lantern_bar"><i style={{ width: `${m.hp / PLAYER_HP * 100}%` }} /></span></div>
                <span>{m.away ? '자리 비움' : m.status === 'down' ? `${m.bleed}초` : m.status === 'dead' ? '사망' : m.hp}</span>
            </li>)}
        </ul>
        <div class="lantern_goal"><b>{view.hearth ? '화로를 켜라' : '화로를 찾아라'}</b><span>{view.hearth ? '불을 붙이면 몬스터가 몰려와요' : `${view.hint}에서 온기가 느껴진다`}</span></div>
        <canvas ref={map} class="lantern_map" width={MAP_W} height={MAP_H} aria-label="미니맵" />
        {tip && <p class="lantern_tip">{tip}</p>}
        <div class="lantern_foot">
            <strong class={me.safe ? '' : 'is_hot'}>{light}</strong>
            <span>광석 <b>{me.ore}</b></span>
            <span>횃불 <b>{me.torches || (me.ore >= TORCH_COST ? `광석 ${TORCH_COST}개로 제작` : '없음')}</b></span>
            <span class="lantern_keys"><kbd>WASD</kbd> 이동 <kbd>스페이스</kbd> 공격·채굴 <kbd>Q</kbd> 횃불 <kbd>E</kbd> 점화·구조</span>
        </div>
    </>;
}

function Panel({ room, view, start }: { room: mine_room; view: lantern_view | null; start: () => void }) {
    const [copied, set_copied] = useState(false);
    const host = room.you === room.host;
    const url = `${location.origin}/lantern/${room.code}`;
    async function invite() { try { await navigator.clipboard.writeText(url); set_copied(true); setTimeout(() => set_copied(false), 2000); } catch { prompt('이 주소를 복사해 보내세요', url); } }
    return <section class="lantern_panel">
        {view ? <>
            <h1>{view.phase === 'clear' ? '불이 켜졌다!' : '마지막 등불이 꺼졌다'}</h1>
            <p>{Math.floor(view.time / 60)}분 {Math.floor(view.time % 60)}초 동안 버텼어요.</p>
            <table><thead><tr><th>이름</th><th>광석</th><th>처치</th><th>피해</th><th>채굴</th><th>구조</th></tr></thead>
                <tbody>{view.miners.map((m) => <tr key={m.id}><th>{m.name}</th><td>{m.ore}</td><td>{m.stats.kills}</td><td>{m.stats.damage}</td><td>{m.stats.dug}</td><td>{m.stats.rescued}</td></tr>)}</tbody></table>
        </> : <>
            <h1>마지막 등불</h1>
            <ul class="lantern_rules">
                <li>불빛 밖에서는 HP가 줄어요. 오래 있을수록 빨라져요.</li>
                <li>둘이 가까이 붙으면 등불이 합쳐져 어둠 속에서도 안전해요.</li>
                <li>횃불을 꽂으며 길을 내고, 화로를 찾아 불을 켜면 이겨요.</li>
                <li>쓰러진 동료는 25초 안에 구할 수 있어요. 혼자면 바로 끝이에요.</li>
            </ul>
        </>}
        <ul class="lantern_seats">{Array.from({ length: LANTERN_SEATS }, (_, i) => { const m = room.members[i]; return <li key={m?.id ?? i} class={m?.online ? '' : 'is_away'}>{m && <Sprite id="hero" color={m.color} size={48} />}<b>{m?.name ?? '빈자리'}</b></li>; })}</ul>
        <div class="row">
            {host ? <button class="btn big" onClick={start}>{view ? '다시 내려가기' : '내려가기'}</button> : <p>방장이 시작하기를 기다리고 있어요.</p>}
            <button class="btn line" onClick={invite}>{copied ? '복사했어요!' : '초대 링크 복사'}</button>
        </div>
    </section>;
}
