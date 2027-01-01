import { useEffect } from 'preact/hooks';
import { EVENTS } from '../../shared/relics.ts';
import { play } from '../local.ts';
import { Item, Timer, Who, type game_props } from '../parts.tsx';

const ACTS = [
    { id: 'safe', name: '조심히 수색', gain: '유물 0~1점' }, { id: 'deep', name: '깊이 뒤지기', gain: '유물 2점' },
    { id: 'guard', name: '망보기', gain: '모두의 위험 −10%' }, { id: 'repair', name: '엘리베이터 수리', gain: '내구도 +14' },
];
const ACT_NAME: Record<string, string> = { ...Object.fromEntries(ACTS.map((a) => [a.id, a.name])), bless: '지켜주기', prank: '장난치기' };
const PHASE: Record<string, string> = { explore: '무엇을 할까?', report: '이번 층 결과', rescue: '친구가 갇혔다!', vote: '더 내려갈까?' };

export function elevator_view({ view: v, you, skew, act, bubbles }: game_props) {
    const ev = EVENTS.find((e) => e.id === v.event)!;
    const me = v.me;
    const name = (id: string) => v.seats.find((p: any) => p.id === id)?.name ?? '';
    const targets = (status: string) => v.seats.filter((p: any) => p.status === status);
    const mine = v.report.find((r: any) => r.id === you);
    useEffect(() => { play(v.phase === 'report' ? (mine?.trapped ? 'bad' : 'good') : v.phase === 'rescue' ? 'bad' : 'turn'); }, [v.phase, v.floor]);
    const odds = Math.round(v.escape_odds * 100);

    return (
        <div class="elevator">
            <div class="shaft" aria-hidden="true">
                {Array.from({ length: v.max_floor }, (_, i) => <span key={i} class={i + 1 === v.floor ? 'is_here' : i + 1 < v.floor ? 'is_past' : ''}>{i + 1}</span>)}
            </div>
            <div class="deep">
                <div class="bar"><b>지하 {v.floor}층 · {PHASE[v.phase]}</b><Timer deadline={v.deadline} skew={skew} /></div>
                <div class="lift">
                    <label for="lift">엘리베이터 내구도 {v.lift}</label>
                    <meter id="lift" min={0} max={100} low={v.up_cost} high={v.up_cost + v.shake} optimum={100} value={v.lift} />
                    <span class={odds < 100 ? 'is_hot' : ''}>지금 올라가면 탈출 확률 {odds}%</span>
                </div>

                <section class="event"><h2>{ev.name}</h2><p>{ev.text}</p></section>
                {v.news.length > 0 && <ul class="news" role="status">{v.news.map((n: string) => <li key={n}>{n}</li>)}</ul>}

                {v.phase === 'explore' && me?.status === 'ok' && (
                    <div class="choices">
                        {ACTS.map((a) => (
                            <button key={a.id} class={me.pending.choice === a.id ? 'is_on' : ''} onClick={() => act({ type: 'choose', choice: a.id })}>
                                <b>{a.name}</b><span>{a.id === 'deep' && ev.loot ? `유물 ${2 + ev.loot}점!` : a.gain}</span><em>갇힐 확률 {Math.round(v.risks[a.id])}%</em>
                            </button>
                        ))}
                    </div>
                )}
                {v.phase === 'explore' && me?.status === 'ghost' && (
                    <div class="panel"><p>유령이 됐어요. 한 명을 골라 위험을 줄이거나 키워요. 뜻대로 되면 활약 +5.</p>
                        {targets('ok').map((p: any) => <div class="row" key={p.id}><b>{p.name}</b>
                            {['bless', 'prank'].map((c) => <button key={c} class={`btn ${me.pending.target === p.id && me.pending.choice === c ? '' : 'line'}`} onClick={() => act({ type: 'choose', choice: c, target: p.id })}>{ACT_NAME[c]}</button>)}</div>)}
                    </div>
                )}

                {v.phase === 'report' && (
                    <div class="panel">
                        <ul class="report">{v.report.map((r: any) => <li key={r.id} class={r.trapped ? 'is_bad' : ''}><b>{name(r.id)}</b><span>{r.choice ? ACT_NAME[r.choice] : '구경'}{r.target ? ` → ${name(r.target)}` : ''}</span>
                            <em>{[r.trapped && '갇혔다!', r.found > 0 && `유물 ${r.found}점`, r.fame > 0 && `활약 +${r.fame}`].filter(Boolean).join(' · ') || '빈손'}</em></li>)}</ul>
                        {me && <button class="btn" disabled={v.seats.find((p: any) => p.id === you).done} onClick={() => act({ type: 'ready' })}>확인</button>}
                    </div>
                )}

                {v.phase === 'rescue' && (me?.status === 'ok'
                    ? <div class="panel"><p>혼자 가면 75%, 둘이 가면 반드시 구해요. 가는 사람은 활약 +10, 대신 유물을 떨어뜨릴 수 있어요.</p>
                        <div class="row">{targets('trapped').map((p: any) => <button key={p.id} class={`btn big ${me.pending.rescue === p.id ? 'is_on' : ''}`} onClick={() => act({ type: 'rescue', target: p.id })}>{p.name} 구하러 가기</button>)}
                            <button class={`btn line ${me.pending.rescue === null ? 'is_on' : ''}`} onClick={() => act({ type: 'rescue', target: null })}>못 본 척하기</button></div></div>
                    : <p class="wait">{me?.status === 'trapped' ? '갇혔어요! 친구들에게 구해 달라고 말하세요. 내 가방에 뭐가 있는지도요.' : '친구들이 결정하는 중이에요.'}</p>)}

                {v.phase === 'vote' && (me?.status === 'ok'
                    ? <div class="panel"><p>내려가면 내구도가 {v.down_cost}~{v.down_cost + v.shake} 닳고, 사건에 따라 더 닳아요. 동점이면 내려가요.</p>
                        <div class="row"><button class={`btn big ${me.pending.vote === 'down' ? 'is_on' : ''}`} disabled={v.floor >= v.max_floor} onClick={() => act({ type: 'vote', vote: 'down' })}>한 층만 더</button>
                            <button class={`btn big up ${me.pending.vote === 'up' ? 'is_on' : ''}`} onClick={() => act({ type: 'vote', vote: 'up' })}>이제 올라가자 ({odds}%)</button></div></div>
                    : <p class="wait">친구들이 투표하는 중이에요.</p>)}

                {me && <section class="bag"><h3>내 가방 {me.value}코인 <small>남들에게는 개수만 보여요</small></h3><div class="items">{me.bag.length ? me.bag.map((it: any) => <Item key={it.uid} item={it} size={48} />) : <span class="hint">아직 비었어요</span>}</div></section>}

                <ul class="table">
                    {v.seats.map((p: any) => <li key={p.id} class={`${p.done ? 'is_done' : ''} s_${p.status}`}>
                        <Who p={p} bubble={bubbles[p.id]}><em>유물 {p.bag}점</em></Who>
                        <span class="state">{p.status === 'trapped' ? '갇힘' : p.status === 'ghost' ? '유령' : v.phase === 'report' ? (p.done || p.bot ? '확인' : '확인 전') : p.done ? '정했음' : '고민 중'}</span>
                    </li>)}
                </ul>
            </div>
        </div>
    );
}
