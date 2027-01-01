import { useState } from 'preact/hooks';
import { BAG_MAX, COMBOS, COSTUMES, DUOS, type gear_view } from '../../shared/lantern.ts';
import { AUTO_ATTACK, AUTO_DIG, CHARGE_TEXT, CRAFT_COST, ITEMS, POWER_LEAD, RARITY, SLOTS, SLOT_NAMES, STAT_NAMES, can_upgrade, def_of, gear_stats, memory_stats, power_of, salvage_value, skill_mana, skill_power, skill_wait, upgrade_cost, type element, type gear, type stat } from '../../shared/lantern-items.ts';
import { Sprite, draw_hero } from '../sprite.tsx';
import { Window } from './lantern-window.tsx';

export const Icon = ({ id, size = 40 }: { id: string; size?: number }) => <Sprite id={id} size={size} />;
export const ELEMENT_NAMES: Record<element, string> = { none: '없음', fire: '불', ice: '얼음', poison: '독' };
const POWER_TEXT: Record<string, (n: number) => string> = {
    drill: (n) => `${Math.round(n)}칸`, flare: (n) => `${Math.round(n)}초`, turret: (n) => `${Math.round(n)}초`, heal: (n) => `HP ${Math.round(n)}`, shield: (n) => `피해 ${Math.round(n)} 흡수`, frost: (n) => `${n.toFixed(1)}초`, reveal: (n) => `반경 ${Math.round(n)}칸`, seek: () => '바로', burst: (n) => `${Math.round(n)}칸`, bore: (n) => `${Math.round(n)}칸`,
};
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
const auto_text = (id: string) => def_of(id).quirk ?? (AUTO_DIG[id] ? '걸으며 벽을 캐는 속도가 빠르다' : AUTO_ATTACK[id] ? '가까운 적을 저절로 공격한다' : '');
const tone = (g: gear) => (def_of(g.id).unique ? 'is_unique' : `r${g.rarity}`);
type tab = 'bag' | 'wear' | 'craft' | 'codex';

/** 가방·제작·도감을 창 하나에 모은다. 창이 여러 개 뜨면 어느 것을 닫아야 할지부터 헷갈린다 */
export function Bag({ gear, camp, color, dress, floor, wait, act, close }: { gear: gear_view; camp: boolean; color: number; dress: string; floor: number; wait: number; act: (a: unknown) => void; close: () => void }) {
    const [pick, set_pick] = useState(''), [tab, set_tab] = useState<tab>('bag');
    const set = gear.sets[gear.set], chosen = gear.bag.find((g) => g.uid === pick), worn = SLOTS.map((s) => gear.bag.find((g) => g.uid === set[s]));
    const gap = (n: number) => (n >= floor ? 'is_good' : n >= floor - 3 ? '' : 'is_bad');
    return <Window id="bag" title="가방" width={820} close={close}>
        <nav class="mine_tabs">{([['bag', '장비와 강화'], ['wear', `코스튬 ${gear.costumes.length}/${COSTUMES.length}`], ['craft', '제작과 연계'], ['codex', `장비 도감 ${gear.found.length}/${ITEMS.length}`]] as [tab, string][]).map(([k, name]) => <button key={k} class={tab === k ? 'is_on' : ''} onClick={() => set_tab(k)}>{name}</button>)}
            <span>광석 <b>{gear.ore}</b> · 수정 <b>{gear.crystal}</b></span></nav>
        {tab === 'bag' && <div class="mine_split">
            <div>
                <div class="bag_sets">{['Z', 'X', 'C'].map((k, n) => <button key={k} class={gear.set === n ? 'is_on' : ''} onClick={() => act({ type: 'set', n })}><kbd>{k}</kbd> 세트 {n + 1}</button>)}</div>
                <div class="bag_body">
                    <img class="sprite" src={draw_hero(worn.filter((g): g is gear => !!g).map((g) => g.id), color, dress)} width={64} height={80} alt="내 모습" />
                    <ul class="bag_worn">{SLOTS.map((s, i) => { const g = worn[i]; return <li key={s}><button class={g ? `${tone(g)}${pick === g.uid ? ' is_on' : ''}` : 'is_empty'} disabled={!g} onClick={() => g && set_pick(g.uid)} aria-label={SLOT_NAMES[s]}>{g && <Icon id={g.id} />}</button><small>{SLOT_NAMES[s]}</small></li>; })}</ul>
                </div>
                <ul class="bag_might">
                    <li class={gap(gear.might)}><b>공격 위력 {gear.might}</b><small>이 층({floor})에서 주는 피해 {Math.round(gear.deal * 100)}%</small></li>
                    <li class={gap(gear.guard)}><b>방어 위력 {gear.guard}</b><small>이 층({floor})에서 받는 피해 {Math.round(gear.take * 100)}%</small></li>
                </ul>
                <ul class="bag_stats"><li>공격 속도 <b>초당 {(1 / wait).toFixed(1)}번</b></li>{(Object.keys(STAT_NAMES) as stat[]).filter((k) => k !== 'swing' && Math.round(gear.stat[k])).map((k) => <li key={k} class={gear.stat[k] < 0 ? 'is_bad' : ''}>{STAT_NAMES[k]} <b>{sign(Math.round(gear.stat[k]))}</b></li>)}</ul>
            </div>
            <div>
                <ul class="bag_grid">{Array.from({ length: BAG_MAX }, (_, i) => { const g = gear.bag[i], on = g && SLOTS.some((s) => set[s] === g.uid); return <li key={g?.uid ?? i}>{g ? <button class={`${tone(g)}${pick === g.uid ? ' is_on' : ''}`} onClick={() => set_pick(g.uid)} onDblClick={() => act({ type: 'equip', uid: g.uid })} aria-label={def_of(g.id).name}><Icon id={g.id} /><b>{power_of(g)}</b>{on && <i aria-label="입고 있음">✔</i>}</button> : <span />}</li>; })}</ul>
                {chosen ? <Detail g={chosen} gear={gear} camp={camp} act={act} /> : <p class="hint">장비를 누르면 설명과 강화가 나와요. 두 번 누르면 바로 입어요.<br />칸의 숫자는 위력이에요. 지금 층보다 낮으면 버거워요.</p>}
            </div>
        </div>}
        {tab === 'wear' && <>
            <p>코스튬은 능력치가 없는 겉모습이에요. 상자, 금고, 보스, 접수방에서 나오고 한번 얻으면 다음 광산에서도 입을 수 있어요.</p>
            <ul class="bag_wear"><li><button class={dress ? '' : 'is_on'} onClick={() => act({ type: 'dress', id: '' })}><img class="sprite" src={draw_hero(worn.filter((g): g is gear => !!g).map((g) => g.id), color)} width={64} height={80} alt="" /><b>장비 그대로</b></button></li>
                {COSTUMES.map((c) => { const has = gear.costumes.includes(c.id); return <li key={c.id}><button class={`c${c.rare}${dress === c.id ? ' is_on' : ''}${has ? '' : ' is_unknown'}`} disabled={!has} onClick={() => act({ type: 'dress', id: c.id })}><img class="sprite" src={draw_hero([], color, c.id)} width={64} height={80} alt="" /><b>{has ? c.name : '???'}</b></button></li>; })}</ul>
        </>}
        {tab === 'craft' && <div class="mine_split">
            <div class="bag_craft"><b>새 장비 만들기</b><small>희귀 등급 이상이 나와요. 광석 {gear.ore}/{CRAFT_COST.ore}, 수정 {gear.crystal}/{CRAFT_COST.crystal}{camp ? '' : ' · 불 켜진 화로 곁에서 할 수 있어요'}</small>
                <div>{SLOTS.map((s) => <button key={s} disabled={!camp || gear.ore < CRAFT_COST.ore || gear.crystal < CRAFT_COST.crystal} onClick={() => act({ type: 'craft', slot: s })}>{SLOT_NAMES[s]}</button>)}</div>
                <b>세트 복사</b><small>지금 입은 것을 다른 세트에 옮겨 놓고 바꿀 것만 바꾸면 편해요.</small>
                <div>{[0, 1, 2].filter((n) => n !== gear.set).map((n) => <button key={n} onClick={() => act({ type: 'copy', n })}>세트 {n + 1}({'ZXC'[n]})로 복사</button>)}</div></div>
            <div class="bag_combo"><b>연계 공격</b><ul>{Object.values(COMBOS).map((c) => <li key={c.name}><b>{c.name}</b> {c.text}</li>)}</ul>
                <b>유니크 협동</b><small>동료와 6초 안에 이어서 F를 누르세요.</small><ul>{Object.values(DUOS).map((d) => <li key={d.name}><Icon id={d.pair[0]} size={24} /><Icon id={d.pair[1]} size={24} /> <b>{d.name}</b> {d.text}</li>)}</ul></div>
        </div>}
        {tab === 'codex' && <Codex found={gear.found} />}
    </Window>;
}

function Detail({ g, gear, camp, act }: { g: gear; gear: gear_view; camp: boolean; act: (a: unknown) => void }) {
    const d = def_of(g.id), on = gear.sets[gear.set][d.slot] === g.uid, cost = upgrade_cost(g), room = can_upgrade(g, gear.deepest), rich = gear.ore >= cost.ore && gear.crystal >= cost.crystal;
    const other = gear.bag.find((x) => x.uid === gear.sets[gear.set][d.slot]), now = other && !on ? Object.fromEntries(gear_stats(other)) : {}, lift = other && !on ? power_of(g) - power_of(other) : 0;
    const mine = Object.fromEntries(gear_stats(g)), keys = [...new Set([...Object.keys(mine), ...Object.keys(now)])] as stat[];
    return <div class={`bag_detail ${tone(g)}`}>
        <h3>{d.unique ? '유니크' : RARITY[g.rarity].name} {d.name}{g.level > 0 ? ` +${g.level}` : ''} <small>{SLOT_NAMES[d.slot]} · 위력 {power_of(g)}{lift ? ` (${sign(lift)})` : ''}</small></h3>
        <p>{d.line}</p>
        {d.unique && <p class="is_auto"><kbd>F</kbd> <b>{d.unique.name}</b> {d.unique.text}<br />다시 쓰려면: {CHARGE_TEXT[d.unique.charge]} {d.unique.need}번</p>}
        <ul>{keys.map((k) => { const v = mine[k] ?? 0, diff = v - (now[k] ?? 0); return <li key={k}>{STAT_NAMES[k]} <b class={v < 0 ? 'is_bad' : ''}>{sign(v)}</b>{other && !on && diff !== 0 && <em class={diff < 0 ? 'is_bad' : ''}> ({sign(diff)})</em>}</li>; })}</ul>
        {d.skill && <p><b>{d.skill.name}</b> {d.skill.text} · {(POWER_TEXT[d.skill.kind] ?? ((n: number) => `공격력 ${n.toFixed(1)}배`))(skill_power(g))} · {skill_wait(g, gear.stat.cool).toFixed(0)}초 · 마력 {skill_mana(g.id)}</p>}
        {auto_text(g.id) && <p class="is_auto">{auto_text(g.id)}</p>}
        <div class="row">
            <button class="btn" onClick={() => act(on ? { type: 'strip', slot: d.slot } : { type: 'equip', uid: g.uid })}>{on ? '벗기' : '입기'}</button>
            <button class="btn line" disabled={!camp || !room || !rich} onClick={() => act({ type: 'upgrade', uid: g.uid })}>강화 · 광석 {gear.ore}/{cost.ore}{cost.crystal ? ` 수정 ${gear.crystal}/${cost.crystal}` : ''}</button>
            <button class="btn line" onClick={() => act({ type: 'salvage', uid: g.uid })}>분해 (광석 +{salvage_value(g)})</button>
        </div>
        <small>{!room ? `지금 깊이(${gear.deepest}층)에서는 위력 ${gear.deepest + POWER_LEAD}까지예요. 더 내려가면 다시 강화할 수 있어요.` : !camp ? '강화는 불 켜진 화로 곁에서 할 수 있어요.' : !rich ? '재료가 모자라요.' : '강화할 수 있어요!'}</small>
    </div>;
}

function Codex({ found }: { found: string[] }) {
    const sum = memory_stats(found);
    return <>
        <p>처음 얻은 장비는 여기 새겨지고, 입지 않아도 보너스가 영원히 붙어요.</p>
        <ul class="bag_stats is_row">{(Object.keys(sum) as stat[]).map((k) => <li key={k}>{STAT_NAMES[k]} <b>+{sum[k]}</b></li>)}</ul>
        <ul class="bag_codex">{ITEMS.map((d) => { const has = found.includes(d.id); return <li key={d.id} class={`${has ? '' : 'is_unknown'}${d.unique ? ' is_unique' : ''}`} title={has ? d.quirk ?? d.unique?.text ?? d.line : '아직 얻지 못했어요'}><Icon id={d.id} /><div><b>{has ? d.name : '???'}</b><small>{STAT_NAMES[d.memory.stat]} +{d.memory.value}</small></div></li>; })}</ul>
    </>;
}
