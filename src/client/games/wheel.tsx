import { useEffect, useState } from 'preact/hooks';
import { DIAL_MAX, GLYPH_SIZE, NEEDLES, type dial_clue, type puzzle_kind, type wire, type wire_rule } from '../../shared/wheel.ts';
import { play } from '../local.ts';
import { Timer, Who, type game_props } from '../parts.tsx';
import { COLORS, Sprite, draw } from '../sprite.tsx';

const TITLE: Record<puzzle_kind, [string, string]> = {
    dial: ['바늘 맞추기', '단서를 모아 모든 바늘을 정답 숫자에 맞추고, 다 같이 고정하세요.'],
    glyph: ['이상한 무늬', '무늬를 말로 설명하세요. 설명을 들은 사람이 순서대로 누르면 돼요.'],
    crate: ['짐 균형 맞추기', '내 짐의 무게는 친구가 알아요. 왼쪽과 오른쪽 무게를 똑같이 맞추세요.'],
    wire: ['전선 자르기', '한 사람만 전선을 봐요. 1번 규칙부터 따져서 처음 맞는 규칙대로 자르세요.'],
};
const WIRE: Record<wire, [string, string]> = { r: ['빨강', '#E2452F'], b: ['파랑', '#3F86E0'], y: ['노랑', '#F5C93B'], w: ['하양', '#FFFFFF'], g: ['초록', '#3FA564'] };
const NTH = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째'];
const GONDOLAS = 10;
const CENTER = 150, RADIUS = 105;
const WINDY_SEC = 30;

/** 받침에 따라 조사를 고른다. 바늘 이름은 모두 받침이 없다 */
function clue_text(c: dial_clue) {
    const a = NEEDLES[c.a], b = 'b' in c ? NEEDLES[c.b] : '';
    switch (c.k) {
        case 'exact': return `‘${a}’는 ${c.n}이다`;
        case 'diff': return `‘${a}’는 ‘${b}’보다 ${c.n} 크다`;
        case 'sum': return `‘${a}’와 ‘${b}’를 더하면 ${c.n}이다`;
        case 'even': return `‘${a}’는 짝수다`;
        case 'odd': return `‘${a}’는 홀수다`;
        case 'max': return `‘${a}’가 혼자 가장 크다`;
    }
}
function rule_text({ when: w, cut }: wire_rule) {
    const name = 'color' in w ? WIRE[w.color][0] : '';
    const when = w.c === 'count' ? `${name} 선이 딱 ${w.n}개면` : w.c === 'many' ? `${name} 선이 2개 이상이면` : w.c === 'none' ? `${name} 선이 없으면`
        : w.c === 'last' ? `마지막 선이 ${name}이면` : w.c === 'ends' ? '첫 선과 마지막 선의 색이 같으면' : '모두 아니면';
    return `${when} ${cut.k === 'nth' ? `${NTH[cut.n - 1]} 선을` : `${cut.k === 'first_of' ? '첫' : '마지막'} ${WIRE[cut.color][0]} 선을`} 자른다`;
}

function Glyph({ bits, size = 84 }: { bits: string; size?: number }) {
    return <svg class="glyph" width={size} height={size} viewBox={`0 0 ${GLYPH_SIZE} ${GLYPH_SIZE}`} shape-rendering="crispEdges" aria-hidden="true">
        {[...bits].map((c, i) => c === '1' && <rect key={i} x={i % GLYPH_SIZE} y={Math.floor(i / GLYPH_SIZE)} width="1" height="1" />)}
    </svg>;
}

function Know({ kind, list }: { kind: puzzle_kind; list: any[] }) {
    if (kind === 'glyph') return <ul class="glyphs">{list.map((k) => <li key={k.n}><Glyph bits={k.glyph} /><b>{k.n}번째</b></li>)}</ul>;
    return <ul class="clues">{list.map((k, i) => <li key={i}>{kind === 'dial' ? clue_text(k) : kind === 'crate' ? <>짐 <b>{k.crate + 1}번</b>의 무게는 <b>{k.weight}</b></> : <><b>{k.n}번.</b> {rule_text(k)}</>}</li>)}</ul>;
}

/** 한 단계를 풀 때마다 우리 칸이 꼭대기에서 땅 쪽으로 한 칸씩 내려간다 */
function Wheel({ stage, color, windy }: { stage: number; color: number; windy: boolean }) {
    const step = 180 / 5, turn = stage * step;
    return (
        <svg class={`wheel_art${windy ? ' is_windy' : ''}`} viewBox="0 0 300 330" role="img" aria-label={`땅까지 ${5 - stage}칸 남음`}>
            <path d="M150 150 L92 322 M150 150 L208 322" class="leg" />
            <rect x="0" y="318" width="300" height="12" class="ground" />
            <g class="turn" style={{ transform: `rotate(${turn}deg)` }}>
                <circle cx={CENTER} cy={CENTER} r={RADIUS} class="rim" /><circle cx={CENTER} cy={CENTER} r={RADIUS - 18} class="rim thin" />
                {Array.from({ length: GONDOLAS }, (_, i) => {
                    const t = ((i * step - 90) * Math.PI) / 180, x = CENTER + Math.cos(t) * RADIUS, y = CENTER + Math.sin(t) * RADIUS;
                    return <g key={i}>
                        <line x1={CENTER} y1={CENTER} x2={x} y2={y} class="spoke" />
                        <rect x={CENTER + Math.cos(t + 0.31) * RADIUS - 3} y={CENTER + Math.sin(t + 0.31) * RADIUS - 3} width="6" height="6" class={`bulb b${i % 2}`} />
                        <g class="turn" style={{ transform: `rotate(${-turn}deg)`, transformOrigin: `${x}px ${y}px` }}>
                            <image href={draw('gondola', i === 0 ? color : 1)} x={x - 20} y={y - 4} width="40" height="40" opacity={i === 0 ? 1 : 0.45} />
                        </g>
                    </g>;
                })}
                <circle cx={CENTER} cy={CENTER} r="10" class="hub" />
            </g>
        </svg>
    );
}

export function wheel_view({ view: v, you, skew, act, bubbles }: game_props) {
    const me = v.seats.find((p: any) => p.id === you);
    const name = (id: string) => v.seats.find((p: any) => p.id === id)?.name ?? '';
    const b = v.board, last = v.log.at(-1);
    const locked = !!b?.locked?.includes(you);
    const passed = v.stage + (v.phase === 'report' ? 1 : 0);
    const [windy, set_windy] = useState(false);
    useEffect(() => {
        set_windy(false);
        if (v.phase !== 'solve') return;
        const t = setTimeout(() => set_windy(true), Math.max(0, v.deadline - Date.now() - skew - WINDY_SEC * 1000));
        return () => clearTimeout(t);
    }, [v.deadline]);
    useEffect(() => { if (v.misses) play('bad'); }, [v.misses]);
    useEffect(() => { play(v.phase === 'report' && last?.ok ? 'great' : 'turn'); }, [v.phase, v.stage]);
    useEffect(() => { if (b?.step || b?.at) play('good'); }, [b?.step, b?.at]);

    return (
        <div class="wheel">
            <div class="bar"><b>{v.stage + 1} / {v.total} · {TITLE[v.kind as puzzle_kind][0]}</b><Timer deadline={v.deadline} skew={skew} /></div>
            <div class="wheel_top">
                <Wheel stage={passed} color={me?.color ?? 0} windy={windy} />
                <div>
                    <p class="goal">{v.phase === 'solve' ? TITLE[v.kind as puzzle_kind][1] : last?.ok ? `풀었다! ${last.left}초 남기고 한 칸 내려갑니다.` : '못 풀었지만, 바람에 밀려 한 칸 내려갑니다.'}</p>
                    <div class="pins" role="img" aria-label={`안전핀 ${v.pins}개 남음`}>{Array.from({ length: v.max_pins }, (_, i) => <span key={i} class={i < v.pins ? '' : 'is_out'}><Sprite id="pin" size={32} /></span>)}<b>안전핀 {v.pins}개</b></div>
                    {v.note && <p class="miss" role="alert" key={v.misses}>{v.note}</p>}
                    {v.phase === 'solve' && v.kind === 'glyph' && <p class="progress">{Array.from({ length: b.length }, (_, i) => <span key={i} class={i < b.step ? 'is_done' : i === b.step ? 'is_now' : ''}>{i + 1}</span>)}<b>{b.step + 1}번째 무늬를 누를 차례</b></p>}
                    {v.phase === 'solve' && v.kind === 'wire' && <p class="progress"><b>상자 {b.at + 1} / {b.total} · {b.operator === you ? '내가' : `${name(b.operator)} 님이`} 자를 차례</b></p>}
                </div>
            </div>

            {v.phase === 'solve' && (
                <div class="two">
                    {me && <section class="know">
                        <h2>말로 알려 주세요</h2>
                        {v.know.length ? <Know kind={v.kind} list={v.know} /> : <p>이번에는 단서가 없어요. 친구 말을 잘 들어 보세요.</p>}
                        {v.shouts.map((s: any) => <div key={s.id} class="shout"><h3>{name(s.id)}의 단서</h3><Know kind={v.kind} list={s.know} /></div>)}
                    </section>}
                    <section class="hands">
                        <h2>{v.kind === 'crate' ? '짐을 올려 주세요' : '직접 움직이세요'}</h2>

                        {v.kind === 'dial' && <>
                            <ul class="needles">{b.needles.map((n: any, i: number) => {
                                const mine = n.owner === you;
                                return <li key={i} class={mine ? 'is_mine' : ''}>
                                    <b>{NEEDLES[i]}</b><strong>{n.value}</strong><small>{mine ? '내 바늘' : name(n.owner)}</small>
                                    {mine && <span class="nums">{Array.from({ length: DIAL_MAX }, (_, k) => <button key={k} aria-label={`${NEEDLES[i]} 바늘을 ${k + 1}로`} class={n.value === k + 1 ? 'is_on' : ''} disabled={locked} onClick={() => act({ type: 'set', needle: i, value: k + 1 })}>{k + 1}</button>)}</span>}
                                </li>;
                            })}</ul>
                            {me && <button class={`btn big ${locked ? 'is_on' : ''}`} onClick={() => act({ type: 'lock' })}>{locked ? '고정 풀기' : '고정하기'}</button>}
                        </>}

                        {v.kind === 'glyph' && <div class="buttons">{b.buttons.map((x: any, i: number) => <button key={x.id} disabled={x.used} aria-label={`내 무늬 단추 ${i + 1}`} onClick={() => act({ type: 'press', id: x.id })}><Glyph bits={x.glyph} size={72} /></button>)}</div>}

                        {v.kind === 'crate' && <>
                            <div class="scale">{(['L', 'R'] as const).map((side) => <div key={side}><small>{side === 'L' ? '왼쪽' : '오른쪽'}</small>{b.crates.map((c: any, i: number) => c.side === side && <span key={i} class="crate" style={{ '--c': COLORS[v.seats.find((p: any) => p.id === c.owner).color][0] }}>{i + 1}</span>)}</div>)}</div>
                            <ul class="loads">{b.crates.map((c: any, i: number) => <li key={i}><span class="crate" style={{ '--c': COLORS[v.seats.find((p: any) => p.id === c.owner).color][0] }}>{i + 1}</span>
                                {c.owner === you ? <span class="row">{(['L', 'R'] as const).map((side) => <button key={side} class={`btn ${c.side === side ? 'is_on' : 'line'}`} disabled={locked} onClick={() => act({ type: 'place', crate: i, side })}>{side === 'L' ? '왼쪽' : '오른쪽'}</button>)}</span> : <small>{name(c.owner)}의 짐{c.side ? '' : ' · 아직 안 올림'}</small>}</li>)}</ul>
                            {me && b.crates.some((c: any) => c.owner === you) && <button class={`btn big ${locked ? 'is_on' : ''}`} onClick={() => act({ type: 'lock' })}>{locked ? '확정 풀기' : '이대로 확정'}</button>}
                        </>}

                        {v.kind === 'wire' && (b.wires
                            ? <ol class="wires">{b.wires.map((w: wire, i: number) => <li key={i}><button style={{ '--c': WIRE[w][1] }} onClick={() => act({ type: 'cut', index: i })}><span>{NTH[i]}</span><i /><b>{WIRE[w][0]}</b></button></li>)}</ol>
                            : <p>{name(b.operator)} 님만 전선을 볼 수 있어요. 무슨 색이 몇 개인지 물어보고 규칙을 따져 주세요.</p>)}
                    </section>
                </div>
            )}

            {v.phase === 'report' && me && (
                <section class="panel">
                    <h3>이번에 고마웠던 사람은?</h3>
                    <div class="row">{v.seats.filter((p: any) => p.id !== you).map((p: any) => <button key={p.id} class={`btn ${v.thanks === p.id ? 'is_on' : 'line'}`} onClick={() => act({ type: 'thanks', target: p.id })}>{p.name}</button>)}</div>
                    <button class="btn" disabled={me.done} onClick={() => act({ type: 'ready' })}>{me.done ? '다른 사람 기다리는 중' : '다음 장치로'}</button>
                </section>
            )}

            <ul class="table">{v.seats.map((p: any) => <li key={p.id} class={p.done ? 'is_done' : ''}><Who p={p} bubble={bubbles[p.id]}><em>고마워요 {p.fame / 5}표</em></Who>{p.done && <span class="state">{v.phase === 'report' ? '확인' : v.kind === 'crate' ? '확정함' : '고정함'}</span>}</li>)}</ul>
        </div>
    );
}
