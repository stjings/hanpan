import { useEffect, useRef, useState } from 'preact/hooks';
import { BLEED_S, BUILDS, COSTUMES, CURSES, HALL_NAMES, KIND_NAMES, LANTERN_SEATS, LAMP_COST, LAMP_S, MOBS, ODD, SAYS, THEMES, UNKNOWN, grid, type curse, type gear_view, type hall_rank, type hall_row, type hall_size, type lantern_event, type lantern_view, type mob_kind } from '../../shared/lantern.ts';
import { CHARGE_TEXT, ITEMS, KITS, POTION_GEL, RARITY, STAT_NAMES, TORCHES, TORCH_WOOD, def_of, memory_stats, skill_mana, skill_wait } from '../../shared/lantern-items.ts';
import { NAME_MAX } from '../../shared/protocol.ts';
import { jukebox, sfx } from '../lantern-audio.ts';
import { get_name, my_token, read_setting, set_name, write_setting } from '../local.ts';
import { COLORS, Sprite, draw_hero } from '../sprite.tsx';
import { go } from '../main.tsx';
import { LUCK, MINI_H, MINI_W, draw_minimap, lantern_scene } from './lantern-draw.ts';
import { Bag, ELEMENT_NAMES, Icon } from './lantern-bag.tsx';
import { KEYS, Line, Settings, Talk, read_auto, type auto, type line } from './lantern-window.tsx';

const PING_MS = 25000;
/** 한글 입력 상태에서도 되도록 글자가 아니라 자판 위치로 받는다 */
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ATTACK = ['Space', 'KeyJ'], USE = ['KeyE', 'KeyK'], RUN = ['ShiftLeft', 'ShiftRight'], SETS = ['KeyZ', 'KeyX', 'KeyC'], SKILLS = ['Digit1', 'Digit2', 'Digit3'], BAG = ['KeyI', 'Tab'];
const TAPS: Record<string, unknown> = { KeyQ: { type: 'torch' }, KeyL: { type: 'torch' }, KeyR: { type: 'potion' }, KeyF: { type: 'power' }, KeyG: { type: 'lamp' }, KeyV: { type: 'build' } };
/** 말의 단축키. 어느 자판 위치인지로 바꿔 둔다 */
const SAY_KEYS: Record<string, number> = Object.fromEntries(SAYS.flatMap((w, n) => (w.key ? [[`Digit${w.key}`, n]] : [])));
const DRESS_KEY = 'hanpan_mine_dress';
const LOG_MAX = 80, LOG_SHOWN = 7, LOG_FRESH_MS = 14000, BANNER_MS = 2800;
/** 받침에 맞는 조사를 고른다 */
const josa = (word: string, yes: string, no: string) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return word + (c >= 0 && c < 11172 && c % 28 ? yes : no); };
const SPOTS: Record<string, string> = { hearth: '화로', chest: '보물 상자', safe: '금고', giant: '거대 광맥', switch: '수상한 스위치', shaft: '수직굴' };
/** 서버가 보낸 기록을 문장으로 바꾼다. [문장, 분위기, 그림, 화면 가운데에 크게 띄울 말] */
const LOGS: Record<string, (e: lantern_event) => [string, line['tone'], string, string?]> = {
    floor: (e) => [`님이 ${e.n}층에 도착했습니다`, 'good', 'e_eye'],
    hearth: (e) => [`${e.n}층 화로를 밝혀 층을 클리어했습니다!`, 'good', 'hearth_lit', `${e.n}층 클리어!`],
    great: (e) => [`${e.n}층 큰 화로를 밝혔습니다!`, 'good', 'hearth_lit', `${e.n}층 큰 화로 점화!`],
    chest: () => ['님이 보물 상자를 열었습니다', 'good', 'chest'],
    safe: (e) => [e.n ? '님이 금고를 폭파했습니다' : '님이 금고를 열었습니다', 'good', 'safe'],
    vault: () => ['님이 봉인된 방을 열었습니다', 'good', 'plate_on'],
    giant: () => ['님이 거대 광맥을 캐냈습니다', 'good', 'e_gem'],
    unique: (e) => [`님 앞에 유니크 ${josa(def_of(e.w!).name, '이', '가')} 나타났습니다!`, 'good', e.w!],
    costume: (e) => [`님이 코스튬 ${josa(COSTUMES.find((c) => c.id === e.w)!.name, '을', '를')} 획득했습니다!`, 'good', `c_${e.w}`],
    spot: (e) => [`님이 ${josa(SPOTS[e.w!], '을', '를')} 발견했습니다`, '', e.w === 'hearth' ? 'hearth' : e.w === 'giant' ? 'e_gem' : e.w === 'switch' ? 'switch_off' : e.w === 'shaft' ? 'e_eye' : e.w!],
    boss: (e) => [`${josa(MOBS[e.w as mob_kind].name, '이', '가')} 나타났습니다!`, 'bad', 'e_dark', `${josa(MOBS[e.w as mob_kind].name, '이', '가')} 나타났습니다`],
    slain: (e) => [`님이 ${josa(MOBS[e.w as mob_kind].name, '을', '를')} 쓰러뜨렸습니다!`, 'good', 'e_star', `${MOBS[e.w as mob_kind].name} 격파!`],
    wave: (e) => [`${e.n}번째 무리가 몰려옵니다!`, 'bad', 'e_dark', `몰려옵니다! ${e.n}번째 무리`],
    fort_start: () => ['님이 방 접수를 시작했습니다. 수정 심장을 지키세요!', 'bad', 'e_fire', '수정 심장을 지키세요!'],
    fort_won: () => ['방을 접수했습니다! 광석이 쏟아집니다', 'good', 'e_gem', '방 접수 성공!'],
    fort_lost: () => ['방 접수에 실패했습니다. 잠시 뒤 다시 할 수 있어요', 'bad', 'e_dark', '접수 실패'],
    den: () => ['님이 몬스터 소굴을 터뜨렸습니다!', 'bad', 'e_dark', '몬스터 소굴이 열렸습니다!'],
    switch: () => ['님이 수상한 스위치를 눌렀습니다', '', 'switch_on'],
    spike: () => ['님이 가시를 밟았습니다', 'bad', 'trap_spike'], snare: () => ['님이 덫을 밟았습니다. 풀어 주세요!', 'bad', 'trap_snare'],
    danger: () => ['님의 HP가 위험합니다!', 'bad', 'e_heal'], down: () => ['님이 쓰러졌습니다. 일으켜 주세요!', 'bad', 'e_help'], dead: () => ['님이 쉼터로 돌아갑니다', 'bad', 'tomb'],
    rescue: (e) => [`님이 ${e.w} 님을 일으켰습니다`, 'good', 'e_heal'], fall: (e) => [`님이 ${e.n}층까지 떨어졌습니다`, '', 'e_eye'],
    lucky: (e) => [`님의 이상한 벽: ${LUCK[e.w!]}`, 'good', 'e_star'], cursed: (e) => [`님의 이상한 벽: ${LUCK[e.w!]}`, 'bad', 'e_dark'],
};
const DRAIN_STEP = 6;
const LOW_HP = 0.3;
const LESSON_MS = 8000;
const LAST_MINE = 'hanpan_mine';
/** 글로 미리 다 읽히지 않고, 처음 마주쳤을 때 한 번만 카드로 알려 준다. [그림, 제목, 한 줄] */
const LESSONS = {
    start: ['w_pick', '벽 쪽으로 걸어 보세요', 'WASD로 벽에 대고 걸으면 저절로 캐요. 적이 오면 저절로 싸워요.'],
    dark: ['e_dark', '불빛 밖은 HP가 줄어요', 'Q로 횃불을 놓으세요. 노란 원 안이 안전해요.'],
    hurt: ['potion', 'HP가 낮아요', 'R로 물약을 마시거나 횃불 곁에서 쉬세요.'],
    room: ['e_eye', '방은 여는 순간 정해져요', '벽 너머의 반짝임, 흘러내리는 모래, 땅울림이 무엇이 있는지 귀띔해요.'],
    border: ['e_eye', '벽의 색이 섞여 있어요', '벽 너머는 다른 곳이에요. 더 팔지 돌아갈지 골라 보세요.'],
    boss_near: ['e_dark', '땅이 울려요', '벽 너머에 보스가 있어요. 준비가 안 됐으면 돌아가세요.'],
    behind: ['w_pick', '이 층이 버거워요', '옆으로 파며 장비를 모으고 화로 곁에서 강화한 뒤 내려가세요.'],
    run: ['b_runner', 'Shift로 달려요', '노란 막대가 기력이에요. 바닥나면 잠깐 숨을 골라요.'],
    mana: ['r_moon', '스킬은 마력을 써요', '파란 막대예요. 적을 쓰러뜨리거나 쉬면 차요.'],
    glint: ['m_ore', '어둠 속 반짝임', '횃불 없이 캐면 훨씬 값져요. 대신 그 소리에 몬스터가 깨요.'],
    safe: ['safe', '금고예요', '곁에 서 있으면 열려요. 소리에 몬스터가 깨고, 함께면 빨라요.'],
    bloom: ['lantern_flower', '빛꽃은 안전한 빛이에요', 'E로 따면 횃불이 돼요. 그대로 둘지 골라 보세요.'],
    shaft: ['e_key', '수직굴이에요', 'E를 누르고 있으면 여러 층을 떨어져요. 많이 위험해져요.'],
    odd: ['e_eye', '이상한 벽이에요', '캐면 횡재할 수도, 큰일 날 수도 있어요.'],
    trap: ['trap_spike', '바닥의 가시를 피하세요', '덫에 걸리면 동료가 곁에 와서 풀어 줘야 해요.'],
    plates: ['plate', '봉인된 방이에요', '발판을 밟으면 열려요. 여럿이면 양쪽을 함께 밟아야 해요.'],
    home: ['hearth_lit', '여기가 새 쉼터예요', '죽으면 여기서 다시 일어나요. I로 가방을 열어 강화하세요.'],
    great: ['e_fire', '큰 화로예요', '보스를 쓰러뜨리면 켤 수 있어요. 10층마다 하나씩 있어요.'],
    skipped: ['e_dark', '큰 화로를 지나쳤어요', '안 켠 만큼 어둠이 더 빨리 스며들어요.'],
    unique: ['e_star', '유니크가 떨어졌어요!', '빛기둥으로 가서 주우세요. 입고 F를 누르면 특별한 힘을 써요.'],
    combo: ['e_star', '연계 성공!', '얼린 적은 망치나 불로, 돌진에 맞은 적은 내리쳐 보세요.'],
    mate_down: ['e_help', '동료가 쓰러졌어요', `${BLEED_S}초 안에 곁에 가서 서 있으면 일으켜요.`],
    lamp: ['backlamp', 'G로 등불을 메요', '2분 남짓 타는 안전한 빛이에요. 달리고 캐면 더 빨리 꺼져요.'],
    build: ['wall_1', 'V로 벽을 쌓아요', '몬스터를 막을 수 있어요. B로 더 단단한 벽과 포탑을 골라요.'],
    cart: ['cart', '폭탄 수레예요', '몸으로 밀면 달려가 벽을 터뜨려요. E로 폭탄을 더 실어요.'],
    fort: ['core', '접수할 수 있는 방이에요', 'E로 시작해 수정 심장을 세 번 지키면 쉼터가 되고 광석이 쏟아져요.'],
    giant: ['giant_ore', '거대 광맥이에요', '곁에 있으면 저절로 캐요. 여럿이면 몇 배 빨라요.'],
    switch: ['switch_off', '벽 속 스위치예요', 'E로 누르면 먼 곳의 소굴이 터지며 드러나요. 보물도, 몬스터도 많아요.'],
    goal: ['t_seek', '목표가 생겼어요', '하늘색 화살표를 따라 파고들면 닿아요.'],
    say: ['f_come', '4~9로 말해요', '오른쪽 위 내 카드와 기록에 떠요. Enter를 누르면 더 많은 표정이 있어요.'],
    costume: ['c_cat', '코스튬을 얻었어요', 'I를 누르고 코스튬 탭에서 갈아입으세요.'],
    tomb: ['tomb', '마지막 화로에서 일어났어요', '장비와 재료는 그대로예요. 온 길도 남아 있어요.'],
} satisfies Record<string, [string, string, string]>;
type lesson = keyof typeof LESSONS;
const LESSON_KEY = 'hanpan_mine_lessons';
/** 쉼터를 스쳐 지날 때마다 곡이 바뀌면 어수선하다. 이만큼 머물러야 쉼터 곡으로 넘어간다 */
const HOME_SONG_MS = 2500;
const FIGHT_RANGE = 6;
/** 위력이 이만큼 모자라면 옆으로 돌라고 알려 준다 */
const BEHIND = 5;

interface seat { id: string; name: string; color: number; online: boolean; best: number; found: number; kit: number }
interface mine_room { code: string; you: string; host: string; members: seat[]; dev: boolean; rank: hall_rank | null }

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
        <p>어둠 속을 파고들어 장비를 모으고, 더 깊은 화로에 불을 켜세요.<br />혼자서도, 친구 넷까지도. PC 키보드로 해요.</p>
        <button class="btn big" onClick={create} disabled={busy}>{busy ? '광산 여는 중' : '새 광산 시작'}</button>
        {last && <a class="btn line" href={`/lantern/${last}`}>하던 광산 이어하기 ({last})</a>}
        {error && <p class="error" role="alert">{error}</p>}
        <Hall />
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
    const [open, set_open] = useState<'' | 'bag' | 'settings' | 'talk'>('');
    const [building, set_building] = useState(false);
    const [auto, set_auto] = useState<auto>(read_auto);
    const [lessons, set_lessons] = useState<lesson[]>([]);
    const told = useRef(new Set(read_setting<string[]>(LESSON_KEY, [])));
    const teach = (k: lesson) => { if (told.current.has(k)) return; told.current.add(k); write_setting(LESSON_KEY, [...told.current]); set_lessons((l) => [...l, k]); };
    const [log, set_log] = useState<line[]>([]);
    const [banner, set_banner] = useState<{ key: number; text: string; tone: string } | null>(null);
    useEffect(() => { if (!banner) return; const t = setTimeout(() => set_banner(null), BANNER_MS); return () => clearTimeout(t); }, [banner]);
    const music = useRef<jukebox | null>(null);
    const [link, set_link] = useState<'on' | 'off' | 'gone' | 'full'>('off');
    const ws = useRef<WebSocket | null>(null);
    const scene = useRef<lantern_scene | null>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const send = (m: unknown) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); };

    useEffect(() => {
        if (!name || !canvas.current) return;
        const stage = scene.current = new lantern_scene(canvas.current);
        let closed = false, tries = 0, retry = 0, hp = 0, drained = 0, you = '', count = 0, waits = [0, 0, 0], dead = false, count_rooms = 0, weak = 99;
        let people: lantern_view['miners'] = [];
        /** who 는 그 일을 한 사람. 없으면 모두의 일이다 */
        const write = (text: string, icon?: string, tone: line['tone'] = '', who?: string) => { const now = new Date(), m = people.find((p) => p.id === who); set_log((l) => [...l, { key: count++, at: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, ms: +now, name: m?.name ?? '', color: m ? COLORS[m.color][0] : '', text: m ? text : text.replace(/^님(이|의| 앞에)? /, ''), icon, tone }].slice(-LOG_MAX)); };
        const notify = (text: string, icon?: string, tone: line['tone'] = '') => write(text, icon, tone);
        const hear = (e: lantern_event) => {
            const mine = e.id === you;
            if (e.e === 'log') { const [text, tone, icon, big] = LOGS[e.k!](e); write(text, icon, tone, e.id); if (big) set_banner({ key: count++, text: big, tone }); return; }
            if (e.e === 'say') { const w = SAYS.find((x) => x.id === e.k)!; write(`: ${w.text}`, `f_${w.id}`, 'call', e.id); return sfx(w.loud && !mine ? 'call' : 'say'); }
            if (e.e === 'costume' && mine) teach('costume');
            if (e.e === 'hit') { const real = people.find((p) => p.id === you); if (real && Math.hypot(real.x - e.x, real.y - e.y) > 9) return; }
            if (e.e === 'clear') teach('home');
            if (e.e === 'hit' && e.k === 'shield') return sfx('block', 0.6);
            if (e.e === 'combo') teach('combo');
            if (e.e === 'unique') teach('unique');
            if (e.e === 'revive' && mine && dead) { dead = false; teach('tomb'); }
            if (e.e === 'dead' && mine) dead = true;
            if (e.e === 'room') { if (mine && count_rooms++ > 1) teach('room'); return; }
            if (e.e === 'curse') { const c = CURSES[e.k as curse]; sfx('cursed'); return notify(`변이 · ${c.name}: ${c.bad}. 대신 ${c.good}`, 'e_dark', 'bad'); }
            if (e.e === 'charged') { sfx('ready'); return; }
            if (e.e === 'omen') return notify(`${e.n}층 큰 화로에 보스가 있어요`, 'e_dark', 'bad');
            if (e.e === 'dry') { if (mine) { sfx('dud', 0.5); teach('mana'); } return; }
            if (e.e === 'fire') return sfx(e.k === 'w_bow' ? 'shot' : e.k!, mine ? 0.7 : 0.35);
            if (e.e === 'skill') return sfx(e.k!, mine ? 1 : 0.5);
            if (e.e === 'hit' && e.k === 'weak') return sfx('weak');
            if (e.e === 'loot') { if (!mine) return; sfx(e.n! >= 2 ? 'rare' : 'loot'); return write(`님이 ${RARITY[e.n!].name} ${josa(def_of(e.k!).name, '을', '를')} 획득했습니다`, e.k, e.n! >= 2 ? 'good' : '', you); }
            if (e.e === 'memory') { if (!mine) return; const m = def_of(e.k!).memory; sfx('memory'); return notify(`도감에 새김: ${STAT_NAMES[m.stat]} +${m.value} 영구`, e.k, 'good'); }
            if (e.e === 'full') { if (mine) notify(`가방이 가득 차 ${def_of(e.k!).name}을 광석 ${e.n}개로 바꿨어요`, e.k); return; }
            if (e.e === 'clank') { if (mine) sfx('block', 0.5); return; }
            if (['hurt', 'block', 'swap', 'forge', 'heal'].includes(e.e)) return sfx(e.e, mine ? 1 : 0.35);
            sfx(e.e);
        };
        /** 어둠이나 열기로 조금씩 닳는 HP 는 맞은 소리가 없어서 모르고 죽는다. 몇씩 닳을 때마다 알려 준다 */
        const feel = (v: lantern_view) => {
            const me = v.miners.find((m) => m.id === you);
            if (!me || me.status !== 'ok') { hp = 0; drained = 0; return; }
            if (v.phase === 'play') { teach('start'); if (!me.safe) teach('dark'); if (me.hp < me.max * 0.5) teach('hurt'); if (v.miners.some((m) => m.status === 'down' && m.id !== you)) teach('mate_down'); }
            const struck = v.events.some((e) => e.e === 'hurt' && e.id === you);
            if (me.hp < hp && !struck) { drained += hp - me.hp; if (drained >= DRAIN_STEP) { sfx('drain'); stage.react({ e: 'hurt', x: me.x, y: me.y, n: Math.round(drained) }); drained = 0; } }
            hp = me.hp;
            // 큰 놈은 늘 달아올라 있으면 금세 무뎌진다. 체력이 반 아래로 내려가면 몰아친다
            music.current?.phase((v.boss?.phase ?? 1) as 1 | 2 | 3); music.current?.peril(me.hp < me.max * LOW_HP);
            music.current?.fight(v.boss ? v.boss.hp < v.boss.max / 2 : v.mobs.some((o) => o.awake && !o.frozen && Math.hypot(o.x - me.x, o.y - me.y) < FIGHT_RANGE));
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
                    if (m.view) { people = m.view.miners; const dress = read_setting<string>(DRESS_KEY, ''); if (dress) s.send(JSON.stringify({ t: 'act', a: { type: 'dress', id: dress } })); stage.reset(grid.unpack(m.known, UNKNOWN), m.view, m.you); m.view.events.forEach(hear); }
                } else if (m.t === 'gear') { set_gear(m.gear); weak = Math.min(m.gear.might, m.gear.guard + 2); }
                else if (m.t === 'error') notify(m.text);
                else if (m.t === 'rank') set_room((old) => old && { ...old, rank: m.rank });
                else if (m.t === 'tick') {
                    people = m.view.miners; stage.push(m.view, m.tiles); set_view(m.view); set_cooldowns(m.cooldowns);
                    m.view.events.forEach(hear); feel(m.view);
                    if (m.view.glints.length) teach('glint');
                    for (const k of ['safe', 'bloom', 'shaft', 'giant', 'switch'] as const) if (m.view.finds.some((f: { kind: string }) => f.kind === k)) teach(k);
                    if (m.view.traps.length) teach('trap');
                    if (m.view.carts.length) teach('cart');
                    if (m.view.forts.some((f: { state: string }) => f.state === 'idle')) teach('fort');
                    if (m.view.goal && !m.view.scene) teach('goal');
                    if (m.view.total > 45) teach('lamp');
                    if (m.view.total > 80) teach('build');
                    if (m.view.total > 60 && m.view.miners.length > 1) teach('say');
                    if (m.view.plates.length) teach('plates');
                    if (m.view.skipped) teach('skipped');
                    if (m.view.hearths.some((h: { big: boolean; lit: boolean }) => h.big && !h.lit)) teach('great');
                    if (m.view.borders.some((b: { theme: string }) => b.theme !== m.view.theme)) teach('border');
                    if (m.view.borders.some((b: { sign: string }) => b.sign === 'boss')) teach('boss_near');
                    if (m.view.floor - weak >= BEHIND) teach('behind');
                    if (m.view.total > 25) teach('run');
                    if (m.tiles.some(([, t]: [number, number]) => t === ODD)) teach('odd');
                    m.cooldowns.forEach((c: number, i: number) => { if (!c && waits[i]) sfx('ready'); });
                    waits = m.cooldowns;
                } else if (m.t === 'gone' || m.t === 'full') { closed = true; if (m.t === 'gone') write_setting(LAST_MINE, ''); set_link(m.t); }
            };
            s.onclose = () => { if (closed) return; set_link('off'); retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++)); };
        };
        stage.on_omen = () => sfx('rumble');
        connect();
        const ping = setInterval(() => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send('ping'); }, PING_MS);
        return () => { closed = true; clearTimeout(retry); clearInterval(ping); ws.current?.close(); stage.close(); };
    }, [name, code]);

    // 고른 코스튬은 다음 광산에서도 입는다
    const act = (a: unknown) => { const x = a as { type: string; id?: string }; if (x.type === 'dress') write_setting(DRESS_KEY, x.id ?? ''); send({ t: 'act', a }); };
    const modes = useRef({ building: false }); modes.current.building = building;
    const phase = view?.phase;
    useEffect(() => { if (link === 'on' && phase === 'play') act({ type: 'auto', ...auto }); }, [auto, link, phase]);
    // 카드는 한 장씩, 다 읽을 만큼 보여 준다
    const lesson = lessons[0];
    useEffect(() => { if (!lesson) return; const t = setTimeout(() => set_lessons((l) => l.slice(1)), LESSON_MS); return () => clearTimeout(t); }, [lesson]);
    const tier = useRef(0); tier.current = view?.self?.tier ?? 0;
    useEffect(() => {
        if (phase !== 'play') return;
        const held = new Set<string>();
        let last = '';
        const sync = () => {
            let dx = 0, dy = 0;
            for (const k of held) if (MOVE[k]) { dx += MOVE[k][0]; dy += MOVE[k][1]; }
            dx = Math.sign(dx); dy = Math.sign(dy);
            if (scene.current) scene.current.keys = { dx, dy };
            const a = { type: 'keys', dx, dy, attack: ATTACK.some((k) => held.has(k)), use: USE.some((k) => held.has(k)), run: RUN.some((k) => held.has(k)) };
            const text = JSON.stringify(a);
            if (text !== last) { last = text; send({ t: 'act', a }); }
        };
        const down = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const tap = TAPS[e.code] ?? (e.code === 'KeyT' ? { type: 'tier', n: (tier.current + 1) % TORCHES.length } : SETS.includes(e.code) ? { type: 'set', n: SETS.indexOf(e.code) } : SKILLS.includes(e.code) ? { type: 'skill', n: SKILLS.indexOf(e.code) } : null);
            if (scene.current?.cut && ['Escape', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); scene.current.skip_cut(); return; }
            if (e.code === 'Enter') { e.preventDefault(); if (!e.repeat) set_open((o) => (o ? '' : 'talk')); return; }
            if (e.code === 'KeyB' || (e.code === 'Escape' && modes.current.building)) { e.preventDefault(); if (!e.repeat) set_building((b) => !b); return; }
            const digit = e.code.startsWith('Digit') ? Number(e.code.slice(5)) - 1 : -1;
            if (modes.current.building && BUILDS[digit]) { e.preventDefault(); send({ t: 'act', a: { type: 'pick', n: digit } }); return; }
            if (e.code in SAY_KEYS) { e.preventDefault(); if (!e.repeat) send({ t: 'act', a: { type: 'say', n: SAY_KEYS[e.code] } }); return; }
            if (BAG.includes(e.code) || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) set_open((o) => (o ? '' : e.code === 'Escape' ? 'settings' : 'bag')); return; }
            if (!tap && !MOVE[e.code] && ![...ATTACK, ...USE, ...RUN].includes(e.code)) return;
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
    // 위급하면 배경음악에 심장박동이 깔린다. 어둠의 심장 소리까지 겹치면 박자가 어긋난다
    const low = phase === 'play' && me?.status === 'ok' && me.hp < me.max * LOW_HP;
    const in_dark = phase === 'play' && me?.status === 'ok' && !me.safe;
    useEffect(() => { if (!in_dark || low) return; const t = setInterval(() => sfx('heart'), 1100); return () => clearInterval(t); }, [in_dark, low]);

    useEffect(() => { if (!low) return; sfx('danger'); const t = setInterval(() => sfx('danger'), 1400); return () => clearInterval(t); }, [low]);
    useEffect(() => { const j = music.current = new jukebox(); return () => j.close(); }, []);
    const [rested, set_rested] = useState(false), home = !!me?.home;
    useEffect(() => { const t = setTimeout(() => set_rested(home), HOME_SONG_MS); return () => clearTimeout(t); }, [home]);
    const song = !phase ? 'camp' : phase === 'dead' ? '' : view!.boss ? (view!.boss!.kind === 'boss_warden' ? 'warden' : 'boss') : rested ? 'camp' : view!.theme;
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

    const down = phase === 'play' && (me?.status === 'down' || me?.status === 'dead') ? me : null;
    return <div class="lantern">
        <canvas ref={canvas} class="lantern_view" aria-label="광산 화면" />
        {in_dark && <div class="lantern_dread" />}
        {low && <div class="lantern_dread is_near" />}
        {room && view && me && gear && phase !== 'dead' && !view.scene && <Hud room={room} view={view} me={me} gear={gear} cooldowns={cooldowns} scene={scene.current} open={set_open} act={act} building={building} set_building={set_building} />}
        {phase === 'play' && open !== 'talk' && <ul class={building ? 'mine_log is_up' : 'mine_log'} aria-label="기록">{log.slice(-LOG_SHOWN).filter((x) => Date.now() - x.ms < LOG_FRESH_MS).map((x) => <Line key={x.key} x={x} />)}</ul>}
        {view?.scene && <div class="lantern_cinema"><p>{view.goal?.name ?? '숨은 방'}<small>스페이스로 넘기기</small></p></div>}
        {banner && phase === 'play' && !view?.scene && <p class={`lantern_banner is_${banner.tone}`} key={banner.key}>{banner.text}</p>}
        {lesson && phase === 'play' && !view?.scene && <button class="lantern_lesson" key={lesson} onClick={(e) => { set_lessons((l) => l.slice(1)); e.currentTarget.blur(); }}><Icon id={LESSONS[lesson][0]} size={48} /><span><b>{LESSONS[lesson][1]}</b>{LESSONS[lesson][2]}</span></button>}
        {down && <div class="lantern_down"><Icon id={down.status === 'dead' ? 'tomb' : 'hero_help'} size={96} /><b>{down.status === 'dead' ? '마지막 화로에서 다시 일어나요' : `동료를 기다리는 중 · ${down.bleed}초`}</b><small>장비와 재료는 그대로예요</small>
            {down.status === 'down' && down.bleed < BLEED_S - 1 && <button class="btn" onClick={() => act({ type: 'giveup' })}>기다리지 않고 화로에서 일어나기</button>}</div>}
        {!room && <p class="lantern_note">광산 {code}에 들어가는 중…</p>}
        {room && link === 'off' && <p class="lantern_note" role="status">다시 연결하는 중…</p>}
        {room && (!phase || phase === 'dead') && <Panel room={room} view={view} gear={gear} start={(floor) => send({ t: 'start', floor })} pick={(n) => send({ t: 'kit', n })} />}
        {open === 'bag' && gear && view && phase !== 'dead' && <Bag gear={gear} camp={home} color={me?.color ?? 0} dress={me?.dress ?? ''} floor={view.floor} wait={view.self?.wait ?? 0.35} act={act} close={() => set_open('')} />}
        {open === 'talk' && phase === 'play' && <Talk log={log} say={(n) => act({ type: 'say', n })} close={() => set_open('')} />}
        {open === 'settings' && room && <Settings close={() => set_open('')} auto={auto} set_auto={set_auto} host={phase === 'play' && room.you === room.host} finish={() => send({ t: 'end' })} relearn={() => { told.current.clear(); write_setting(LESSON_KEY, []); }} />}
        {(!phase || phase === 'dead') && room && <button class="btn tiny lantern_gear" onClick={() => set_open('settings')}>설정 (Esc)</button>}
    </div>;
}

function Hud({ room, view, me, gear, cooldowns, scene, open, act, building, set_building }: { room: mine_room; view: lantern_view; me: lantern_view['miners'][number]; gear: gear_view; cooldowns: number[]; scene: lantern_scene | null; open: (o: 'bag' | 'settings' | 'talk') => void; act: (a: unknown) => void; building: boolean; set_building: (b: boolean) => void }) {
    const map = useRef<HTMLCanvasElement>(null), self = view.self!;
    useEffect(() => { if (map.current && scene) draw_minimap(map.current, scene.land, view, room.you); }, [view]);
    const theme = THEMES[view.theme], rate = me.hp / me.max, kind = TORCHES[self.tier], u = self.unique, power = u && def_of(u.id).unique!;
    const worn = (slot: 'weapon' | 'tool' | 'relic') => gear.bag.find((g) => g.uid === gear.sets[gear.set][slot]), tap = (a: unknown) => (e: MouseEvent) => { act(a); (e.currentTarget as HTMLElement).blur(); };
    const left = view.gate - view.floor, known = view.borders.filter((b) => b.kind), plan = BUILDS[self.build], fort = view.forts.find((f) => f.state === 'fight');
    const MATS = [['ore', 'm_ore'], ['wood', 'm_wood'], ['gel', 'm_gel'], ['crystal', 'm_crystal']] as const, price = (b: typeof plan) => MATS.filter(([k]) => b.cost[k]), rich = (b: typeof plan) => MATS.every(([k]) => gear[k] >= (b.cost[k] ?? 0));
    return <>
        <ul class="lantern_party" aria-label="파티">
            {[me, ...view.miners.filter((m) => m.id !== me.id)].map((m) => { const word = m.away ? undefined : SAYS.find((w) => w.id === m.mood); return <li key={m.id} class={`${m.away ? 'is_away' : `s_${m.status}${m.alarm && m !== me ? ' is_alarm' : ''}`}${word ? ' is_talking' : ''}`} style={{ '--c': COLORS[m.color][0] }}>
                <img class="sprite" src={draw_hero(m.look, m.color, m.dress)} width={32} height={40} alt="" />
                <div><b>{m.name}</b><span class={`lantern_bar${m.hp < m.max * LOW_HP ? ' is_low' : ''}`}><i style={{ width: `${m.hp / m.max * 100}%` }} /></span></div>
                <span>{m.away ? '자리 비움' : m.status === 'down' ? `${m.bleed}초` : m.status === 'dead' ? '묘비' : m.hp}</span>
                {word && <p class={word.loud ? 'is_loud' : ''} key={word.id}><Sprite id={`f_${word.id}`} size={32} />{word.text}</p>}
            </li>; })}
        </ul>
        <div class="lantern_goal"><b>{view.floor}층 · {theme.name}</b>
            {view.boss ? <><span>{view.boss.name}{view.boss.kind === 'boss_warden' ? ` · ${view.boss.phase}단계` : ''}</span><span class={`lantern_boss${view.boss.shield ? ' is_shield' : ''}`}><i style={{ width: `${view.boss.hp / view.boss.max * 100}%` }} /></span></>
                : fort ? <><span>수정 심장 지키기 · {fort.left ? `${fort.wave + 1}번째 무리까지 ${fort.left}초` : `${fort.wave}번째 무리, 남은 적 ${fort.foes}`}</span><span class="lantern_boss is_core"><i style={{ width: `${fort.hp / fort.max * 100}%` }} /></span></>
                : view.goal ? <span>목표: {view.goal.name}</span>
                : <span>{view.hint ? `${view.hint}에 화로가 있다` : left ? `${view.gate}층 큰 화로까지 ${left}층` : '이 층 어딘가에 큰 화로가 있다'}</span>}
            {view.omen && !view.boss ? <small class="is_hot">{view.omen.floor}층 {view.omen.name} · 약점 {ELEMENT_NAMES[view.omen.weak]}</small> : view.theme !== 'cave' && !view.boss && <small>{theme.rule}</small>}
            {view.curses.length > 0 && <span class="lantern_curses">{view.curses.map((c) => <em key={c} title={`${CURSES[c].bad} / ${CURSES[c].good}`}>{CURSES[c].name}</em>)}</span>}
            {known.length > 0 && <span class="lantern_curses">{known.map((b) => <em key={b.key} class="is_bell">{KIND_NAMES[b.kind!]}</em>)}</span>}</div>
        <canvas ref={map} class="lantern_map" width={MINI_W} height={MINI_H} aria-label="지도" />
        <ul class="lantern_mats">{([['m_ore', '광석', gear.ore], ['m_wood', '나무', gear.wood], ['m_gel', '점액', gear.gel], ['m_crystal', '수정', gear.crystal]] as [string, string, number][]).map(([id, name, n]) => <li key={id} class={n ? '' : 'is_none'}><Icon id={id} size={32} /><span>{name}</span><b key={n}>{n}</b></li>)}</ul>
        {building && <div class="lantern_builds" role="group" aria-label="지을 것"><p><kbd>1</kbd>~<kbd>6</kbd> 고르기 <kbd>V</kbd> 짓기 <kbd>B</kbd> 닫기</p>{BUILDS.map((b, n) => <button key={b.id} class={`${self.build === n ? 'is_on' : ''}${rich(b) ? '' : ' is_poor'}`} title={b.text} onClick={tap({ type: 'pick', n })}><kbd>{n + 1}</kbd><Icon id={b.id} size={40} /><b>{b.name}</b><small>{b.text}</small><span>{price(b).map(([k, icon]) => <em key={k} class={gear[k] >= b.cost[k]! ? '' : 'is_bad'}><Icon id={icon} size={20} />{b.cost[k]}</em>)}</span></button>)}</div>}
        <div class="lantern_core">
            <div class={`lantern_hp${rate < LOW_HP ? ' is_low' : rate < 0.6 ? ' is_mid' : ''}`} role="meter" aria-label="HP" aria-valuenow={me.hp} aria-valuemax={me.max}>
                <em style={{ width: `${rate * 100}%` }} /><i style={{ width: `${rate * 100}%` }} />{me.shield > 0 && <u style={{ width: `${Math.min(100, me.shield / me.max * 100)}%` }} />}
                <b>HP {me.hp} / {me.max}{me.shield > 0 ? ` · 보호막 ${me.shield}` : ''}</b>
            </div>
            <div class="lantern_gauges">
                <div class="is_mana" role="meter" aria-label="마력" aria-valuenow={self.mana} aria-valuemax={self.mana_max}><i style={{ width: `${self.mana / self.mana_max * 100}%` }} /><b>마력 {self.mana}</b></div>
                <div class={`is_stamina${self.tired ? ' is_tired' : ''}`} role="meter" aria-label="기력" aria-valuenow={self.stamina} aria-valuemax={self.stamina_max}><i style={{ width: `${self.stamina / self.stamina_max * 100}%` }} /><b>{self.tired ? '숨 고르는 중' : `기력 ${self.stamina}`}</b></div>
            </div>
            <ul class="lantern_slots">
                {(['weapon', 'tool', 'relic'] as const).map((s, n) => { const g = worn(s), d = g && def_of(g.id), wait = cooldowns[n], poor = g && self.mana < skill_mana(g.id); return <li key={s} class={wait ? 'is_wait' : poor ? 'is_poor' : ''}><button title={d?.skill?.text} onClick={tap({ type: 'skill', n })}>
                    <kbd>{n + 1}</kbd>{g && d ? <><Icon id={g.id} size={40} /><small>{d.skill?.name}</small>{wait > 0 && <><i style={{ height: `${Math.min(100, wait / skill_wait(g, gear.stat.cool) * 100)}%` }} /><b>{Math.ceil(wait)}</b></>}</> : <small>비었음</small>}</button></li>; })}
                <li class={u ? (u.charge >= u.need ? 'is_ready' : 'is_wait') : 'is_none'}><button title={power ? `${power.text}. ${CHARGE_TEXT[power.charge]} ${u!.charge}/${u!.need}` : '유니크 장비를 입으면 쓸 수 있어요'} onClick={tap({ type: 'power' })}><kbd>F</kbd>{u && power ? <><Icon id={u.id} size={40} /><small>{u.charge >= u.need ? power.name : `${CHARGE_TEXT[power.charge].split(' ').at(-1)} ${u.charge}/${u.need}`}</small>{u.charge < u.need && <i style={{ height: `${(1 - u.charge / u.need) * 100}%` }} />}</> : <><Icon id="e_star" size={40} /><small>유니크</small></>}</button></li>
                <li><button title={`${kind.text}. T로 바꿔요`} onClick={tap({ type: 'torch' })}><kbd>Q</kbd><kbd class="is_right">T</kbd><Icon id={kind.id} size={40} /><small>{kind.name} {gear.torches + Math.floor(gear.wood / TORCH_WOOD)}</small></button></li>
                <li><button title="HP와 마력 회복" onClick={tap({ type: 'potion' })}><kbd>R</kbd><Icon id="potion" size={40} /><small>물약 {gear.potions + Math.floor(gear.gel / POTION_GEL)}</small></button></li>
                <li class={self.lamp ? 'is_lit' : self.lamps || (gear.wood >= LAMP_COST.wood && gear.gel >= LAMP_COST.gel) ? '' : 'is_none'}><button title="등에 메는 안전한 빛. 달리고 캐면 빨리 꺼져요" onClick={tap({ type: 'lamp' })}><kbd>G</kbd><Icon id="backlamp" size={40} /><small>{self.lamp ? `${self.lamp}초` : `등불 ${self.lamps + Math.min(Math.floor(gear.wood / LAMP_COST.wood), Math.floor(gear.gel / LAMP_COST.gel))}`}</small>{self.lamp > 0 && <i style={{ height: `${(1 - self.lamp / LAMP_S) * 100}%` }} />}</button></li>
                <li class={rich(plan) ? '' : 'is_none'}><button title={`${plan.text}. B로 바꿔요`} onClick={(e) => { set_building(!building); e.currentTarget.blur(); }}><kbd>V</kbd><kbd class="is_right">B</kbd><Icon id={plan.id} size={40} /><small>{plan.name}</small></button></li>
            </ul>
        </div>
        <div class="lantern_sets">
            {['Z', 'X', 'C'].map((k, n) => <button key={k} class={gear.set === n ? 'is_on' : ''} onClick={tap({ type: 'set', n })}><kbd>{k}</kbd><small>세트 {n + 1}</small>{(['weapon', 'hat', 'suit', 'shoes'] as const).map((s) => { const g = gear.bag.find((x) => x.uid === gear.sets[n][s]); return g ? <Icon key={s} id={g.id} size={24} /> : <span key={s} class="is_empty" />; })}</button>)}
            <div><button onClick={(e) => { open('bag'); e.currentTarget.blur(); }}><kbd>I</kbd> 가방 {gear.bag.length}</button><button onClick={(e) => { open('settings'); e.currentTarget.blur(); }}><kbd>Esc</kbd> 설정</button><button class="is_wide" onClick={(e) => { open('talk'); e.currentTarget.blur(); }}><kbd>Enter</kbd> 말하기와 기록</button></div>
        </div>
    </>;
}

function Panel({ room, view, gear, start, pick }: { room: mine_room; view: lantern_view | null; gear: gear_view | null; start: (floor: number) => void; pick: (n: number) => void }) {
    const [copied, set_copied] = useState(false);
    const host = room.you === room.host, me = room.members.find((m) => m.id === room.you);
    const url = `${location.origin}/lantern/${room.code}`;
    async function invite() { try { await navigator.clipboard.writeText(url); set_copied(true); setTimeout(() => set_copied(false), 2000); } catch { prompt('이 주소를 복사해 보내세요', url); } }
    return <section class="lantern_panel">
        <small>광산 번호 {room.code} · 이 번호의 링크로 친구가 들어와요</small>
        {view ? <>
            <h1>{view.deepest}층까지 내려갔어요</h1>
            <p>{Math.floor(view.total / 60)}분 동안의 탐험을 마쳤어요. {view.cleared > 0 ? `가장 깊이 켠 화로는 ${view.cleared}층이에요.` : '켠 화로는 없었어요.'} 도감 보너스와 광석 {Math.floor((gear?.ore ?? 0) * 0.2)}개(모은 것의 20%)를 다음 광산에 가져가요.</p>
            {room.rank && <p class="lantern_record">명예의 전당 {HALL_NAMES[room.rank.size]} <b>{room.rank.rank}위</b> ({room.rank.floor}층)</p>}
            <table><thead><tr><th>이름</th><th>처치</th><th>피해</th><th>채굴</th><th>구조</th></tr></thead>
                <tbody>{view.miners.map((m) => <tr key={m.id}><th>{m.name}</th><td>{m.stats.kills}</td><td>{m.stats.damage}</td><td>{m.stats.dug}</td><td>{m.stats.rescued}</td></tr>)}</tbody></table>
        </> : <>
            <h1>마지막 등불</h1>
            <p>파고, 모으고, 강해져서 더 깊이. 방은 여는 순간 정해져서 매번 다른 광산이 돼요.</p>
            <ul class="mine_keys">{KEYS.slice(0, 7).map(([k, text]) => <li key={k}><kbd>{k}</kbd>{text}</li>)}</ul>
        </>}
        <div class="lantern_kits" role="group" aria-label="시작 꾸러미">{KITS.map((k, n) => <button key={k.name} class={me?.kit === n ? 'is_on' : ''} aria-pressed={me?.kit === n} onClick={() => pick(n)}>
            <span>{k.gear.map((id) => <Icon key={id} id={id} size={32} />)}</span><b>{k.name}</b><small>{k.text}</small></button>)}</div>
        <div class="row">
            {host ? <button class="btn big" onClick={() => start(1)}>{view ? '새 광산으로 시작' : '시작하기'}</button> : <p>방장이 시작하기를 기다리고 있어요.</p>}
            <button class="btn line" onClick={invite}>{copied ? '복사했어요!' : '친구 부르기 (링크 복사)'}</button>
        </div>
        {host && room.dev && <p class="lantern_dev">개발용 {[10, 20, 50].map((f) => <button key={f} onClick={() => start(f)}>{f}층부터</button>)}</p>}
        {view && <Hall size={room.rank?.size ?? Math.min(3, view.miners.length) as hall_size} rank={room.rank?.rank} />}
        {me && <p class="lantern_record">내 최고 기록 <b>{me.best}층</b> · 도감 <b>{me.found}/{ITEMS.length}</b>{gear && gear.found.length > 0 && <> · 도감으로 얻은 보너스 합 <b>+{Object.values(memory_stats(gear.found)).reduce((a, b) => a + b, 0)}</b></>}</p>}
        <ul class="lantern_seats">{Array.from({ length: LANTERN_SEATS }, (_, i) => { const m = room.members[i]; return <li key={m?.id ?? i} class={m?.online ? '' : 'is_away'}>{m && <Sprite id="hero" color={m.color} size={48} />}<b>{m?.name ?? '빈자리'}</b>{m && <small>{KITS[m.kit].name}</small>}</li>; })}</ul>
    </section>;
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
/** 깊이 내려간 순서, 같으면 빨리 깬 순서 */
function Hall({ size = 1, rank }: { size?: hall_size; rank?: number }) {
    const [rows, set_rows] = useState<hall_row[][] | null>(null);
    const [tab, set_tab] = useState<hall_size>(size);
    const [failed, set_failed] = useState(false);
    useEffect(() => { fetch('/api/lantern/hall').then((r) => r.json() as Promise<hall_row[][]>).then(set_rows).catch(() => set_failed(true)); }, []);
    const list = rows?.[tab - 1];
    return <section class="lantern_hall">
        <h2>명예의 전당</h2>
        <div class="bag_sets">{([1, 2, 3] as hall_size[]).map((n) => <button key={n} class={tab === n ? 'is_on' : ''} onClick={() => set_tab(n)}>{HALL_NAMES[n]}</button>)}</div>
        {failed ? <p>기록을 불러오지 못했어요.</p> : !list ? <p>기록을 불러오는 중…</p> : !list.length ? <p>아직 아무도 없어요. 첫 이름을 남겨 보세요.</p>
            : <ol>{list.map((r, i) => <li key={i} class={tab === size && rank === i + 1 ? 'is_mine' : ''}><b>{i + 1}</b><span>{r.names.join(', ')}</span><strong>{r.floor}층</strong><small>{clock(r.seconds)}</small></li>)}</ol>}
        <small>화로를 하나라도 켜면 이름과 기록이 여기에 공개돼요.</small>
    </section>;
}
