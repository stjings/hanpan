import { useEffect, useState } from 'preact/hooks';
import type { relic_item } from '../shared/types.ts';
import { GRADES, KINDS, get_relic, item_value } from '../shared/relics.ts';
import { play } from './local.ts';
import { Sprite } from './sprite.tsx';

export interface game_props { view: any; you: string; skew: number; act: (a: any) => void; bubbles: Record<string, string> }

/** 서버 시계와 내 컴퓨터 시계의 차이(skew)를 빼서 모두 같은 남은 시간을 본다 */
export function Timer({ deadline, skew }: { deadline: number; skew: number }) {
    const [, tick] = useState(0);
    useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
    const left = Math.max(0, Math.ceil((deadline - Date.now() - skew) / 1000));
    useEffect(() => { if (left > 0 && left <= 5) play('tick'); }, [left]);
    return <span class={`timer${left <= 10 ? ' is_hot' : ''}`} role="timer">{left}초</span>;
}

export function Item({ item, size = 40 }: { item: relic_item; size?: number }) {
    const r = get_relic(item.relic);
    return <span class={`item is_${item.grade}`} title={`${r.name} · ${KINDS[r.kind]} · ${GRADES[item.grade].label} ${item_value(item)}코인`}>
        <Sprite id={r.id} size={size} alt={`${r.name} ${GRADES[item.grade].label}`} dark />
    </span>;
}

export function Who({ p, bubble, size = 40, children }: { p: any; bubble?: string; size?: number; children?: any }) {
    return <span class="who">
        {bubble && <span class="bubble">{bubble}</span>}
        <Sprite id={p.status === 'ghost' ? 'ghost' : p.bot ? 'bot' : 'hero'} color={p.color} size={size} />
        <b>{p.name}</b>{children}
    </span>;
}
