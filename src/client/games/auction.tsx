import { useEffect, useState } from 'preact/hooks';
import { PEEK_COST, SET_BONUS, SET_SIZE, type hint } from '../../shared/auction.ts';
import { GRADES, GRADE_ORDER, KINDS, get_relic, item_value } from '../../shared/relics.ts';
import { play } from '../local.ts';
import { Item, Timer, Who, type game_props } from '../parts.tsx';
import { Sprite } from '../sprite.tsx';

const HINTS: Record<hint, string> = {
    none: '이번 유물은 아무 소문도 못 들었어요.', not_fake: '짝퉁은 확실히 아니에요.', not_master: '걸작은 아니에요.',
    at_least_real: '진품이거나 그 이상이에요!', at_most_normal: '잘해야 보통이에요.',
};

export function auction_view({ view: v, you, skew, act, bubbles }: game_props) {
    const r = get_relic(v.lot.relic);
    const me = v.seats.find((p: any) => p.id === you);
    const [amount, set_amount] = useState(0);
    useEffect(() => { set_amount(me ? Math.min(me.coins, r.base) : 0); play('turn'); }, [v.index]);
    useEffect(() => { if (v.last) play(v.last.winner === you ? 'great' : 'good'); }, [!!v.last]);
    const name = (id: string) => v.seats.find((p: any) => p.id === id)?.name ?? '';
    const put = (n: number) => set_amount(Math.max(0, Math.min(me.coins, Math.round(n) || 0)));
    const mine_same = me ? me.items.filter((it: any) => get_relic(it.relic).kind === r.kind).length : 0;

    return (
        <div class="auction">
            <div class="bar"><b>{v.index + 1} / {v.total}번째 유물</b><Timer deadline={v.deadline} skew={skew} /></div>

            <section class={`lot${v.last ? ` is_${v.last.lot.grade}` : ''}`}>
                <div class="pedestal"><Sprite id={r.id} size={160} alt={r.name} dark />{v.last && <span class="stamp">{GRADES[v.last.lot.grade as 'fake'].label}</span>}</div>
                <div class="lot_text">
                    <p class="meta">{KINDS[r.kind]}{v.lot.seller && ` · ${name(v.lot.seller)} 출품`}</p>
                    <h2>{r.name}</h2>
                    <p class="say">“{r.line}”</p>
                    <table class="odds"><caption class="sr">등급별 값과 확률</caption><tbody>
                        <tr>{GRADE_ORDER.map((g) => <th key={g} scope="col" class={`is_${g}`}>{GRADES[g].label}</th>)}</tr>
                        <tr>{GRADE_ORDER.map((g) => <td key={g}>{Math.round(r.base * GRADES[g].mult)}<small>{Math.round(GRADES[g].odds * 100)}%</small></td>)}</tr>
                    </tbody></table>
                </div>
            </section>

            {v.phase === 'bid' && me && (
                <section class="panel">
                    <p class="secret"><b>{v.lot.grade ? '감정 결과' : '나만 아는 소문'}</b>{v.lot.grade ? `이 유물은 ${GRADES[v.lot.grade as 'fake'].label}이에요. 값은 ${Math.round(r.base * GRADES[v.lot.grade as 'fake'].mult)}코인.` : HINTS[v.me.hint as hint]}</p>
                    {mine_same % SET_SIZE === SET_SIZE - 1 && <p class="hint">이걸 사면 {KINDS[r.kind]} {SET_SIZE}점 완성! +{SET_BONUS}</p>}
                    {v.me.seller ? <p class="wait">내가 내놓은 유물이에요. 입 꾹 다물고 비싸게 팔아 보세요.</p>
                        : v.me.bid !== null ? <p class="wait">{v.me.bid ? `${v.me.bid}코인을 써냈어요.` : '이번엔 넘겼어요.'} 다른 사람을 기다리는 중.</p>
                            : <div class="bidder">
                                <label for="bid">입찰액 <small>가진 코인 {me.coins}</small></label>
                                <div class="stepper">
                                    <button class="btn line" onClick={() => put(amount - 5)} aria-label="5 내리기">−5</button>
                                    <input id="bid" type="number" inputMode="numeric" min={0} max={me.coins} value={amount} onInput={(e) => put(e.currentTarget.valueAsNumber)} />
                                    <button class="btn line" onClick={() => put(amount + 5)} aria-label="5 올리기">+5</button>
                                </div>
                                <input type="range" aria-label="입찰액 조절" min={0} max={me.coins} value={amount} onInput={(e) => put(e.currentTarget.valueAsNumber)} />
                                <div class="row">
                                    <button class="btn big" disabled={!amount} onClick={() => act({ type: 'bid', amount })}>{amount}코인 입찰</button>
                                    <button class="btn line" onClick={() => act({ type: 'bid', amount: 0 })}>넘기기</button>
                                    <button class="btn line" disabled={!v.me.peeks || me.coins < PEEK_COST || !!v.lot.grade} onClick={() => act({ type: 'peek' })}>몰래 감정 −{PEEK_COST} ({v.me.peeks}번 남음)</button>
                                </div>
                            </div>}
                </section>
            )}

            {v.last && (
                <section class="panel">
                    <h3>{v.last.winner ? `${name(v.last.winner)} 낙찰! ${v.last.price}코인에 사서 ${item_value(v.last.lot) - v.last.price >= 0 ? `${item_value(v.last.lot) - v.last.price} 이득` : `${v.last.price - item_value(v.last.lot)} 손해`}` : '아무도 사지 않았어요'}</h3>
                    <ul class="bids">{v.seats.filter((p: any) => p.id in v.last.bids).sort((a: any, b: any) => v.last.bids[b.id] - v.last.bids[a.id]).map((p: any) => <li key={p.id} class={p.id === v.last.winner ? 'is_win' : ''}><b>{p.name}</b>{v.last.bids[p.id] || '넘김'}</li>)}</ul>
                    {me && <button class="btn" disabled={me.done} onClick={() => act({ type: 'ready' })}>{me.done ? '다른 사람 기다리는 중' : '다음 유물'}</button>}
                </section>
            )}

            <ul class="table">
                {v.seats.map((p: any) => (
                    <li key={p.id} class={p.done ? 'is_done' : ''}>
                        <Who p={p} bubble={bubbles[p.id]}><em>{p.coins}코인</em></Who>
                        <span class="state">{p.peeked && v.phase === 'bid' ? '감정함 · ' : ''}{v.phase === 'result' ? (p.done || p.bot ? '확인' : '확인 전') : p.done ? '완료' : '고민 중'}</span>
                        <div class="items">{p.items.map((it: any) => <Item key={it.uid} item={it} size={32} />)}</div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
