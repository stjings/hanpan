import { GRADES, KINDS, RELICS } from '../shared/relics.ts';
import { get_dex } from './local.ts';
import { Sprite } from './sprite.tsx';

export function dex_page() {
    const mine = get_dex();
    return (
        <section>
            <h1>내 도감 {Object.keys(mine).length} / {RELICS.length}</h1>
            <p>게임을 마칠 때 손에 쥔 유물이 여기에 쌓여요. 이 브라우저에만 저장돼요.</p>
            {Object.entries(KINDS).map(([kind, name]) => (
                <div key={kind}>
                    <h2>{name}</h2>
                    <ul class="dex">
                        {RELICS.filter((r) => r.kind === kind).map((r) => {
                            const got = mine[r.id];
                            return <li key={r.id} class={got ? `is_${got.best}` : 'is_empty'}>
                                <Sprite id={r.id} size={64} />
                                <b>{got ? r.name : '???'}</b>
                                <span>{got ? `${GRADES[got.best].label} · ${got.count}번` : '★'.repeat(r.rarity)}</span>
                            </li>;
                        })}
                    </ul>
                </div>
            ))}
        </section>
    );
}
