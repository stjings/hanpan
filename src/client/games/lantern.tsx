import { useEffect, useRef, useState } from 'preact/hooks';
import { BLEED_S, LANTERN_SEATS, MAP_H, MAP_W, PERKS, THEMES, USE_RANGE, type gear_view, type lantern_event, type lantern_view } from '../../shared/lantern.ts';
import { ITEMS, RARITY, STAT_NAMES, def_of, memory_stats } from '../../shared/lantern-items.ts';
import { NAME_MAX } from '../../shared/protocol.ts';
import { jukebox, music_setting, sfx, toggle_music } from '../lantern-audio.ts';
import { get_name, my_token, read_setting, set_name, write_setting } from '../local.ts';
import { COLORS, Sprite, draw_hero } from '../sprite.tsx';
import { go } from '../main.tsx';
import { Sound } from '../room.tsx';
import { draw_minimap, lantern_scene } from './lantern-draw.ts';
import { Bag, Codex, Icon } from './lantern-bag.tsx';

const PING_MS = 25000;
/** 한글 입력 상태에서도 되도록 글자가 아니라 자판 위치로 받는다 */
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ATTACK = ['Space', 'KeyJ'], USE = ['KeyE', 'KeyK'], TORCH = ['KeyQ', 'KeyL'];
const POTION = 'KeyR', SETS = ['KeyZ', 'KeyX', 'KeyC'], SKILLS = ['Digit1', 'Digit2', 'Digit3'], BAG = ['KeyI', 'Tab'];
const DRAIN_STEP = 6;
const LOW_HP = 0.3;
const TOAST_MS = 4200;
const LAST_MINE = 'hanpan_mine';

interface seat { id: string; name: string; color: number; online: boolean; best: number; found: number }
interface toast { key: number; text: string; icon?: string; color?: string }
interface mine_room { code: string; you: string; host: string; members: seat[]; dev: boolean }

export function lantern_home() {
    const [error, set_error] = useState('');
    const [busy, set_busy] = useState(false);
    const last = read_setting<string>(LAST_MINE, '');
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
        <p>어둠 속에서 화로를 찾아 불을 켜고, 더 깊이 내려가세요.<br />1~4명, PC 키보드용 시험판이에요.</p>
        <button class="btn big" onClick={create} disabled={busy}>{busy ? '방 여는 중' : '광산 열기'}</button>
        {last && <a class="btn line" href={`/lantern/${last}`}>광산 {last} 이어하기</a>}
        {error && <p class="error" role="alert">{error}</p>}
        <a href="/">한판으로 돌아가기</a>
    </div>;
}

export function lantern_page({ code }: { code: string }) {
    const [name, save_name] = useState(get_name());
    const [draft, set_draft] = useState(get_name());
    const [room, set_room] = useState<mine_room | null>(null);
    const [view, set_view] = useState<lantern_view | null>(null);
    const [gear, set_gear] = useState<gear_view | null>(null);
    const [cooldowns, set_cooldowns] = useState([0, 0, 0]);
    const [open, set_open] = useState<'' | 'bag' | 'codex'>('');
    const [toasts, set_toasts] = useState<toast[]>([]);
    const music = useRef<jukebox | null>(null);
    const [link, set_link] = useState<'on' | 'off' | 'gone' | 'full'>('off');
    const ws = useRef<WebSocket | null>(null);
    const scene = useRef<lantern_scene | null>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const send = (m: unknown) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); };

    useEffect(() => {
        if (!name || !canvas.current) return;
        const stage = scene.current = new lantern_scene(canvas.current);
        let closed = false, tries = 0, retry = 0, hp = 0, drained = 0, you = '', count = 0, waits = [0, 0, 0];
        const notify = (text: string, icon?: string, color?: string) => { const key = count++; set_toasts((l) => [...l, { key, text, icon, color }].slice(-5)); setTimeout(() => set_toasts((l) => l.filter((x) => x.key !== key)), TOAST_MS); };
        const hear = (e: lantern_event) => {
            const mine = e.id === you;
            if (e.e === 'skill') return sfx(e.k!, mine ? 1 : 0.5);
            if (e.e === 'hit' && e.k === 'weak') return sfx('weak');
            if (e.e === 'loot') { if (!mine) return; sfx(e.n! >= 2 ? 'rare' : 'loot'); return notify(`${RARITY[e.n!].name} ${def_of(e.k!).name} 획득`, e.k, `var(--r${e.n})`); }
            if (e.e === 'memory') { if (!mine) return; const m = def_of(e.k!).memory; sfx('memory'); return notify(`도감에 새김: ${STAT_NAMES[m.stat]} +${m.value} 영구`, e.k, '#9BE4FF'); }
            if (e.e === 'full') { if (mine) notify(`가방이 가득 차 ${def_of(e.k!).name}을 광석 ${e.n}개로 바꿨어요`, e.k); return; }
            if (['hurt', 'block', 'swap', 'forge', 'heal'].includes(e.e)) return sfx(e.e, mine ? 1 : 0.35);
            sfx(e.e);
        };
        /** 어둠이나 열기로 조금씩 닳는 HP 는 맞은 소리가 없어서 모르고 죽는다. 몇씩 닳을 때마다 알려 준다 */
        const feel = (v: lantern_view) => {
            const me = v.miners.find((m) => m.id === you);
            if (!me || me.status !== 'ok') { hp = 0; drained = 0; return; }
            const struck = v.events.some((e) => e.e === 'hurt' && e.id === you);
            if (me.hp < hp && !struck) { drained += hp - me.hp; if (drained >= DRAIN_STEP) { sfx('drain'); stage.react({ e: 'hurt', x: me.x, y: me.y, n: Math.round(drained) }); drained = 0; } }
            hp = me.hp;
        };
        const connect = () => {
            const s = ws.current = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/lantern/${code}/ws`);
            s.onopen = () => { tries = 0; s.send(JSON.stringify({ t: 'join', token: my_token, name })); };
            s.onmessage = (e) => {
                if (e.data === 'pong') return;
                const m = JSON.parse(e.data);
                if (m.t === 'room') {
                    you = m.you; write_setting(LAST_MINE, code);
                    set_link('on'); set_room(m); set_view(m.view);
                    if (m.view) { stage.reset([...m.known].map(Number), m.view, m.you); m.view.events.forEach(hear); }
                } else if (m.t === 'gear') { set_gear(m.gear); stage.speed = m.gear.speed; }
                else if (m.t === 'error') notify(m.text);
                else if (m.t === 'tick') {
                    stage.push(m.view, m.tiles); set_view(m.view); set_cooldowns(m.cooldowns);
                    m.view.events.forEach(hear); feel(m.view);
                    m.cooldowns.forEach((c: number, i: number) => { if (!c && waits[i]) sfx('ready'); });
                    waits = m.cooldowns;
                } else if (m.t === 'gone' || m.t === 'full') { closed = true; if (m.t === 'gone') write_setting(LAST_MINE, ''); set_link(m.t); }
            };
            s.onclose = () => { if (closed) return; set_link('off'); retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++)); };
        };
        connect();
        const ping = setInterval(() => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send('ping'); }, PING_MS);
        return () => { closed = true; clearTimeout(retry); clearInterval(ping); ws.current?.close(); stage.close(); };
    }, [name, code]);

    const act = (a: unknown) => send({ t: 'act', a });
    const phase = view?.phase;
    useEffect(() => {
        if (phase !== 'play' && phase !== 'camp') return;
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
            const tap = TORCH.includes(e.code) ? { type: 'torch' } : e.code === POTION ? { type: 'potion' } : SETS.includes(e.code) ? { type: 'set', n: SETS.indexOf(e.code) } : SKILLS.includes(e.code) ? { type: 'skill', n: SKILLS.indexOf(e.code) } : null;
            if (BAG.includes(e.code) || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) set_open((o) => (o || e.code === 'Escape' ? '' : 'bag')); return; }
            if (!tap && !MOVE[e.code] && ![...ATTACK, ...USE].includes(e.code)) return;
            e.preventDefault();
            if (e.repeat) return;
            if (tap) send({ t: 'act', a: tap });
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
    useEffect(() => { if (!in_dark) return; const t = setInterval(() => sfx('heart'), 1100); return () => clearInterval(t); }, [in_dark]);

    const low = phase === 'play' && me?.status === 'ok' && me.hp < me.max * LOW_HP;
    useEffect(() => { if (!low) return; sfx('danger'); const t = setInterval(() => sfx('danger'), 1400); return () => clearInterval(t); }, [low]);
    useEffect(() => { const j = music.current = new jukebox(); return () => j.close(); }, []);
    const song = !phase || phase === 'camp' ? 'camp' : phase === 'dead' ? '' : view!.boss ? 'boss' : view!.theme;
    useEffect(() => { music.current?.play(song); }, [song]);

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
        {in_dark && <div class="lantern_dread" />}
        {low && <div class="lantern_dread is_near" />}
        {room && view && me && gear && phase !== 'dead' && <Hud room={room} view={view} me={me} gear={gear} cooldowns={cooldowns} scene={scene.current} open={set_open} act={act} />}
        <ul class="lantern_toasts">{toasts.map((x) => <li key={x.key} style={{ color: x.color }}>{x.icon && <Icon id={x.icon} size={28} />}{x.text}</li>)}</ul>
        <div class="lantern_sound"><Sound /><Music /></div>
        {!room && <p class="lantern_note">광산 {code}에 들어가는 중…</p>}
        {room && link === 'off' && <p class="lantern_note" role="status">다시 연결하는 중…</p>}
        {room && view && phase === 'camp' && !open && <Camp room={room} view={view} act={act} open={set_open} />}
        {room && (!phase || phase === 'dead') && !open && <Panel room={room} view={view} gear={gear} start={(floor) => send({ t: 'start', floor })} />}
        {open === 'bag' && gear && view && phase !== 'dead' && <Bag gear={gear} camp={phase === 'camp'} color={me?.color ?? 0} act={act} close={() => set_open('')} codex={() => set_open('codex')} />}
        {open === 'codex' && gear && <Codex found={gear.found} close={() => set_open('')} back={() => set_open('bag')} />}
    </div>;
}

function Music() {
    const [on, set_on] = useState(music_setting.on);
    return <button class="btn tiny" onClick={(e) => { toggle_music(); set_on(music_setting.on); e.currentTarget.blur(); }}>음악 {on ? '켜짐' : '꺼짐'}</button>;
}

function Hud({ room, view, me, gear, cooldowns, scene, open, act }: { room: mine_room; view: lantern_view; me: lantern_view['miners'][number]; gear: gear_view; cooldowns: number[]; scene: lantern_scene | null; open: (o: 'bag') => void; act: (a: unknown) => void }) {
    const map = useRef<HTMLCanvasElement>(null);
    useEffect(() => { if (map.current && scene) draw_minimap(map.current, scene.known, view, room.you); }, [view]);
    const near = (p: { x: number; y: number }) => Math.hypot(p.x - me.x, p.y - me.y) <= USE_RANGE;
    const fallen = view.miners.find((m) => m.status === 'down' && m.id !== me.id), chest = view.chests.find((c) => !c.open && near(c));
    const play = view.phase === 'play', theme = THEMES[view.theme], rate = me.hp / me.max;
    const light = me.status === 'down' ? '쓰러졌어요. 동료를 불러요' : me.status === 'dead' ? '불빛이 꺼졌어요. 쉼터에서 다시 일어나요' : !play ? '쉼터' : me.merged ? '등불이 합쳐졌다 · 피해 +20%' : me.safe ? '안전한 불빛 안' : '어둠이 스며든다!';
    const tip = me.status !== 'ok' || !play ? null : fallen && near(fallen) ? `E를 누르고 있으면 ${fallen.name} 구조` : chest ? 'E를 누르면 상자 열기' : fallen ? `쓰러진 동료: ${fallen.name}` : view.hearth && near(view.hearth) ? (view.guarded ? '보스를 쓰러뜨려야 켤 수 있어요' : 'E를 누르고 있으면 화로 점화') : null;
    const worn = (slot: 'weapon' | 'tool' | 'relic') => gear.bag.find((g) => g.uid === gear.sets[gear.set][slot]);
    return <>
        <ul class="lantern_party">
            {view.miners.map((m) => <li key={m.id} class={m.away ? 'is_away' : `s_${m.status}`} style={{ '--c': COLORS[m.color][0] }}>
                <img class="sprite" src={draw_hero(m.look, m.color)} width={32} height={40} alt="" />
                <div><b>{m.name}</b><span class={`lantern_bar${m.hp < m.max * LOW_HP ? ' is_low' : ''}`}><i style={{ width: `${m.hp / m.max * 100}%` }} /></span></div>
                <span>{m.away ? '자리 비움' : m.status === 'down' ? `${m.bleed}초` : m.status === 'dead' ? '사망' : m.hp}</span>
            </li>)}
        </ul>
        {play && <div class="lantern_goal"><b>{view.floor}층 · {theme.name}</b>
            {view.boss ? <><span>{view.boss.name}</span><span class="lantern_boss"><i style={{ width: `${view.boss.hp / view.boss.max * 100}%` }} /></span></>
                : <span>{view.guarded ? `보스가 화로를 지킨다 · ${view.hint}` : view.hearth ? '화로를 켜라. 몬스터가 몰려온다' : `화로를 찾아라 · ${view.hint}에서 온기`}</span>}
            {view.theme !== 'cave' && <small>{theme.rule} ({theme.advice})</small>}</div>}
        <canvas ref={map} class="lantern_map" width={MAP_W} height={MAP_H} aria-label="미니맵" />
        {tip && <p class="lantern_tip">{tip}</p>}
        <ul class="lantern_mats">{([['m_ore', '광석', gear.ore], ['m_wood', '나무', gear.wood], ['m_gel', '점액', gear.gel], ['m_crystal', '수정', gear.crystal]] as [string, string, number][]).map(([id, name, n]) => <li key={id} title={name}><Icon id={id} size={32} /><span>{name}</span><b key={n}>{n}</b></li>)}</ul>
        <div class="lantern_core">
            <strong class={me.safe ? '' : 'is_hot'}>{light}</strong>
            <div class={`lantern_hp${rate < LOW_HP ? ' is_low' : rate < 0.6 ? ' is_mid' : ''}`} role="meter" aria-label="HP" aria-valuenow={me.hp} aria-valuemax={me.max}>
                <em style={{ width: `${rate * 100}%` }} /><i style={{ width: `${rate * 100}%` }} />{me.shield > 0 && <u style={{ width: `${Math.min(100, me.shield / me.max * 100)}%` }} />}
                <b>HP {me.hp} / {me.max}{me.shield > 0 ? ` +${me.shield}` : ''}</b>
            </div>
            <ul class="lantern_slots">
                {(['weapon', 'tool', 'relic'] as const).map((s, n) => { const g = worn(s), d = g && def_of(g.id), wait = cooldowns[n]; return <li key={s} class={wait ? 'is_wait' : ''} title={d?.skill?.text}>
                    <kbd>{n + 1}</kbd>{g && d ? <><Icon id={g.id} size={40} /><small>{d.skill?.name}</small>{wait > 0 && <><i style={{ height: `${Math.min(100, wait / d.skill!.cooldown * 100)}%` }} /><b>{Math.ceil(wait)}</b></>}</> : <small>비었음</small>}</li>; })}
                <li title="횃불"><kbd>Q</kbd><Icon id="torch" size={40} /><small>횃불 {gear.torches}{gear.wood >= 2 ? ` (+${Math.floor(gear.wood / 2)})` : ''}</small></li>
                <li title="물약"><kbd>R</kbd><Icon id="potion" size={40} /><small>물약 {gear.potions}{gear.gel >= 3 ? ` (+${Math.floor(gear.gel / 3)})` : ''}</small></li>
            </ul>
        </div>
        <div class="lantern_sets">
            {['Z', 'X', 'C'].map((k, n) => <button key={k} class={gear.set === n ? 'is_on' : ''} onClick={(e) => { act({ type: 'set', n }); e.currentTarget.blur(); }}><kbd>{k}</kbd>{(['weapon', 'hat', 'suit', 'shoes'] as const).map((s) => { const g = gear.bag.find((x) => x.uid === gear.sets[n][s]); return g ? <Icon key={s} id={g.id} size={24} /> : <span key={s} class="is_empty" />; })}</button>)}
            <button onClick={(e) => { open('bag'); e.currentTarget.blur(); }}><kbd>I</kbd> 가방 {gear.bag.length}</button>
            <small>WASD 이동 · 스페이스 공격·채굴 · E 점화·구조·상자</small>
        </div>
    </>;
}

/** 층 사이의 쉼터. 시간에 쫓기지 않고 강화하고 다음 길을 고른다 */
function Camp({ room, view, act, open }: { room: mine_room; view: lantern_view; act: (a: unknown) => void; open: (o: 'bag') => void }) {
    const mine = view.miners.find((m) => m.id === room.you)?.vote, waiting = view.miners.filter((m) => !m.away && m.vote === null);
    return <section class="lantern_camp">
        <h1>{view.floor}층에 불이 켜졌다</h1>
        <p>{view.next_boss ? <b class="is_hot">땅이 크게 울린다. 다음 층에 보스가 있다.</b> : '벽 너머로 세 갈래 기척이 느껴진다.'} 가방에서 장비를 강화하고, 다음 길에 맞게 갈아입으세요.</p>
        <div class="lantern_exits">{view.exits.map((x, n) => { const t = THEMES[x.theme], p = PERKS[x.perk]; return <button key={n} class={`t_${x.theme}${mine === n ? ' is_on' : ''}`} onClick={() => act({ type: 'vote', n: mine === n ? null : n })}>
            <b>{t.name}</b><span>{t.clue}</span><span>{p.clue}</span><small>{t.rule}<br />{p.rule}<br />추천: {t.advice}</small>
            <em>{view.miners.filter((m) => m.vote === n).map((m) => <i key={m.id} style={{ background: COLORS[m.color][0] }}>{m.name}</i>)}</em></button>; })}</div>
        <div class="row"><button class="btn" onClick={() => open('bag')}>가방 열고 강화하기 (I)</button>{mine !== null && waiting.length > 0 && <span>{waiting.map((m) => m.name).join(', ')} 기다리는 중</span>}</div>
    </section>;
}

function Panel({ room, view, gear, start }: { room: mine_room; view: lantern_view | null; gear: gear_view | null; start: (floor: number) => void }) {
    const [copied, set_copied] = useState(false);
    const host = room.you === room.host, me = room.members.find((m) => m.id === room.you);
    const url = `${location.origin}/lantern/${room.code}`;
    async function invite() { try { await navigator.clipboard.writeText(url); set_copied(true); setTimeout(() => set_copied(false), 2000); } catch { prompt('이 주소를 복사해 보내세요', url); } }
    return <section class="lantern_panel">
        {view ? <>
            <h1>{view.floor}층에서 등불이 꺼졌다</h1>
            <p>{Math.floor(view.total / 60)}분 {Math.floor(view.total % 60)}초 동안 {view.floor - 1}개 층을 밝혔어요. 장비는 잃었지만 도감 보너스와 광석 {Math.floor((gear?.ore ?? 0) * 0.2)}개는 남아요.</p>
            <table><thead><tr><th>이름</th><th>처치</th><th>피해</th><th>채굴</th><th>구조</th></tr></thead>
                <tbody>{view.miners.map((m) => <tr key={m.id}><th>{m.name}</th><td>{m.stats.kills}</td><td>{m.stats.damage}</td><td>{m.stats.dug}</td><td>{m.stats.rescued}</td></tr>)}</tbody></table>
        </> : <>
            <h1>마지막 등불</h1>
            <ul class="lantern_rules">
                <li>불빛 밖에서는 HP가 줄어요. 둘이 붙으면 등불이 합쳐져 안전하고 더 세져요.</li>
                <li>화로를 찾아 켜면 한 층을 깨요. 10층마다 보스가 기다려요.</li>
                <li>장비마다 스킬이 달라요. 가방(I)에서 세트를 만들고 Z, X, C로 갈아입으세요.</li>
                <li>처음 얻은 장비는 도감에 새겨져, 죽어도 작은 보너스가 영원히 남아요.</li>
                <li>쓰러진 동료는 {BLEED_S}초 안에 구할 수 있어요. 혼자면 바로 끝이에요.</li>
            </ul>
        </>}
        {me && <p class="lantern_record">내 최고 기록 <b>{me.best}층</b> · 도감 <b>{me.found}/{ITEMS.length}</b>{gear && gear.found.length > 0 && <> · 영구 보너스 <b>{Object.values(memory_stats(gear.found)).reduce((a, b) => a + b, 0)}</b></>}</p>}
        <ul class="lantern_seats">{Array.from({ length: LANTERN_SEATS }, (_, i) => { const m = room.members[i]; return <li key={m?.id ?? i} class={m?.online ? '' : 'is_away'}>{m && <Sprite id="hero" color={m.color} size={48} />}<b>{m?.name ?? '빈자리'}</b></li>; })}</ul>
        <div class="row">
            {host ? <button class="btn big" onClick={() => start(1)}>{view ? '다시 내려가기' : '내려가기'}</button> : <p>방장이 시작하기를 기다리고 있어요.</p>}
            {host && room.dev && <button class="btn line" onClick={() => start(10)}>개발용: 10층 보스부터</button>}
            <button class="btn line" onClick={invite}>{copied ? '복사했어요!' : '초대 링크 복사'}</button>
        </div>
    </section>;
}
