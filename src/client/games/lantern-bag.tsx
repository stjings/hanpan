import { useState } from 'preact/hooks';
import { BAG_MAX, COMBOS, type gear_view } from '../../shared/lantern.ts';
import { AUTO_ATTACK, AUTO_DIG, CRAFT_COST, ITEMS, LEVEL_MAX, RARITY, SLOTS, SLOT_NAMES, STAT_NAMES, def_of, type element, gear_stats, memory_stats, salvage_value, skill_power, upgrade_cost, type gear, type stat } from '../../shared/lantern-items.ts';
import { Sprite, draw_hero } from '../sprite.tsx';

export const Icon = ({ id, size = 40 }: { id: string; size?: number }) => <Sprite id={id} size={size} />;
export const ELEMENT_NAMES: Record<element, string> = { none: '없음', fire: '불', ice: '얼음', poison: '독' };
const POWER_TEXT: Record<string, (n: number) => string> = {
    drill: (n) => `${Math.round(n)}칸`, flare: (n) => `${Math.round(n)}초`, turret: (n) => `${Math.round(n)}초`, heal: (n) => `HP ${Math.round(n)}`, shield: (n) => `피해 ${Math.round(n)} 흡수`, frost: (n) => `${n.toFixed(1)}초`, reveal: (n) => `반경 ${Math.round(n)}칸`,
};
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
const auto_text = (id: string) => (AUTO_DIG[id] ? '자동: 벽에 대고 걸으면 저절로 캔다' : AUTO_ATTACK[id] ? '자동: 가까운 적을 저절로 공격한다' : '');

/** 오른쪽에 붙여 연다. 게임은 멈추지 않으므로 왼쪽 화면을 가리면 안 된다 */
export function Bag({ gear, camp, color, act, close, codex }: { gear: gear_view; camp: boolean; color: number; act: (a: unknown) => void; close: () => void; codex: () => void }) {
    const [pick, set_pick] = useState('');
    const set = gear.sets[gear.set], chosen = gear.bag.find((g) => g.uid === pick);
    const worn = SLOTS.map((s) => gear.bag.find((g) => g.uid === set[s]));
    // 누른 단추에 초점이 남으면 스페이스로 싸울 때 그 단추가 또 눌린다
    return <section class="lantern_bag" onClick={(e) => { if (e.detail) (document.activeElement as HTMLElement | null)?.blur(); }}>
        <header><h2>가방</h2><button class="btn tiny" onClick={codex}>도감</button><button class="btn tiny" onClick={close}>닫기 (I)</button></header>
        <div class="bag_sets">{['Z', 'X', 'C'].map((k, n) => <button key={k} class={gear.set === n ? 'is_on' : ''} onClick={() => act({ type: 'set', n })}>{k} 세트</button>)}
            {[0, 1, 2].filter((n) => n !== gear.set).map((n) => <button key={`c${n}`} class="is_copy" onClick={() => act({ type: 'copy', n })}>{'ZXC'[n]}로 복사</button>)}</div>
        <div class="bag_body">
            <img class="sprite" src={draw_hero(worn.filter((g): g is gear => !!g).map((g) => g.id), color)} width={96} height={120} alt="내 모습" />
            <ul class="bag_worn">{SLOTS.map((s, i) => { const g = worn[i]; return <li key={s}><button class={g ? `r${g.rarity}${pick === g.uid ? ' is_on' : ''}` : 'is_empty'} disabled={!g} onClick={() => g && set_pick(g.uid)} aria-label={SLOT_NAMES[s]}>{g && <Icon id={g.id} />}</button><small>{SLOT_NAMES[s]}</small></li>; })}</ul>
            <ul class="bag_stats">{(Object.keys(STAT_NAMES) as stat[]).filter((k) => Math.round(gear.stat[k])).map((k) => <li key={k} class={gear.stat[k] < 0 ? 'is_bad' : ''}>{STAT_NAMES[k]} <b>{sign(Math.round(gear.stat[k]))}</b></li>)}</ul>
        </div>
        <ul class="bag_grid">{Array.from({ length: BAG_MAX }, (_, i) => { const g = gear.bag[i], on = g && SLOTS.some((s) => set[s] === g.uid); return <li key={g?.uid ?? i}>{g ? <button class={`r${g.rarity}${pick === g.uid ? ' is_on' : ''}`} onClick={() => set_pick(g.uid)} onDblClick={() => act({ type: 'equip', uid: g.uid })} aria-label={def_of(g.id).name}><Icon id={g.id} />{g.level > 0 && <b>+{g.level}</b>}{on && <i>입음</i>}</button> : <span />}</li>; })}</ul>
        {chosen ? <Detail g={chosen} gear={gear} camp={camp} act={act} /> : <p class="hint">장비를 누르면 설명이 나와요. 두 번 누르면 바로 입어요.</p>}
        <div class="bag_craft"><b>제작</b><small>광석 {CRAFT_COST.ore} + 수정 {CRAFT_COST.crystal}로 원하는 칸의 희귀 이상 장비를 뽑아요{camp ? '' : ' (쉼터에서)'}</small>
            <div>{SLOTS.map((s) => <button key={s} disabled={!camp || gear.ore < CRAFT_COST.ore || gear.crystal < CRAFT_COST.crystal} onClick={() => act({ type: 'craft', slot: s })}>{SLOT_NAMES[s]}</button>)}</div></div>
        <div class="bag_combo"><b>연계</b><small>동료와 이으면 더 세요. 혼자서도 세트를 바꿔 이을 수 있어요.</small>
            <ul>{Object.values(COMBOS).map((c) => <li key={c.name}><b>{c.name}</b> {c.text}</li>)}</ul></div>
    </section>;
}

function Detail({ g, gear, camp, act }: { g: gear; gear: gear_view; camp: boolean; act: (a: unknown) => void }) {
    const d = def_of(g.id), on = gear.sets[gear.set][d.slot] === g.uid, cost = upgrade_cost(g);
    const other = gear.bag.find((x) => x.uid === gear.sets[gear.set][d.slot]), now = other && !on ? Object.fromEntries(gear_stats(other)) : {};
    const mine = Object.fromEntries(gear_stats(g)), keys = [...new Set([...Object.keys(mine), ...Object.keys(now)])] as stat[];
    return <div class={`bag_detail r${g.rarity}`}>
        <h3>{RARITY[g.rarity].name} {d.name}{g.level > 0 ? ` +${g.level}` : ''} <small>{SLOT_NAMES[d.slot]}</small></h3>
        <p>{d.line}</p>
        <ul>{keys.map((k) => { const v = mine[k] ?? 0, diff = v - (now[k] ?? 0); return <li key={k}>{STAT_NAMES[k]} <b class={v < 0 ? 'is_bad' : ''}>{sign(v)}</b>{other && !on && diff !== 0 && <em class={diff < 0 ? 'is_bad' : ''}> ({sign(diff)})</em>}</li>; })}</ul>
        {d.skill && <p><b>{d.skill.name}</b> {d.skill.text} · {(POWER_TEXT[d.skill.kind] ?? ((n: number) => `공격력 ${n.toFixed(1)}배`))(skill_power(g))} · {d.skill.cooldown}초</p>}
        {auto_text(g.id) && <p class="is_auto">{auto_text(g.id)}</p>}
        <div class="row">
            <button class="btn" onClick={() => act(on ? { type: 'strip', slot: d.slot } : { type: 'equip', uid: g.uid })}>{on ? '벗기' : '입기'}</button>
            <button class="btn line" disabled={!camp || g.level >= LEVEL_MAX || gear.ore < cost.ore || gear.crystal < cost.crystal} onClick={() => act({ type: 'upgrade', uid: g.uid })}>{g.level >= LEVEL_MAX ? '강화 끝' : `강화 (광석 ${cost.ore}${cost.crystal ? `, 수정 ${cost.crystal}` : ''})`}</button>
            <button class="btn line" onClick={() => act({ type: 'salvage', uid: g.uid })}>분해 (광석 +{salvage_value(g)})</button>
        </div>
        {!camp && <small>강화는 화로를 켠 쉼터에서 할 수 있어요.</small>}
    </div>;
}

export function Codex({ found, close, back }: { found: string[]; close: () => void; back: () => void }) {
    const sum = memory_stats(found);
    return <section class="lantern_bag">
        <header><h2>도감 {found.length}/{ITEMS.length}</h2><button class="btn tiny" onClick={back}>가방</button><button class="btn tiny" onClick={close}>닫기 (I)</button></header>
        <p>처음 얻은 장비는 여기 새겨지고, 입지 않아도 보너스가 영원히 붙어요.</p>
        <ul class="bag_stats is_row">{(Object.keys(sum) as stat[]).map((k) => <li key={k}>{STAT_NAMES[k]} <b>+{sum[k]}</b></li>)}</ul>
        <ul class="bag_codex">{ITEMS.map((d) => { const has = found.includes(d.id); return <li key={d.id} class={has ? '' : 'is_unknown'}><Icon id={d.id} /><div><b>{has ? d.name : '???'}</b><small>{STAT_NAMES[d.memory.stat]} +{d.memory.value}</small></div></li>; })}</ul>
    </section>;
}
