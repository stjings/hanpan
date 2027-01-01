import { useState } from 'preact/hooks';
import { CODE_RE } from '../shared/protocol.ts';
import { GAME_INFO } from './info.ts';
import { Sprite } from './sprite.tsx';
import { docs_of } from './docs.tsx';
import { go } from './main.tsx';

export function home() {
    const [code, set_code] = useState('');
    const [error, set_error] = useState('');
    const [busy, set_busy] = useState(false);

    async function create() {
        set_busy(true); set_error('');
        try {
            const r = await fetch('/api/rooms', { method: 'POST' });
            const d = await r.json() as { code?: string; error?: string };
            if (d.code) return go(`/r/${d.code}`);
            set_error(d.error ?? '방을 만들지 못했어요.');
        } catch { set_error('서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.'); }
        set_busy(false);
    }
    function enter(e: Event) {
        e.preventDefault();
        if (CODE_RE.test(code)) go(`/r/${code}`);
        else set_error('방 코드는 영문과 숫자 5글자예요.');
    }

    return (
        <>
            <section class="hero">
                <div>
                    <h1>진짜<br />딱 한 판만.</h1>
                    <p>링크를 보내면 바로 모여요. 설치도 가입도 없어요.</p>
                    <div class="hero_act">
                        <button class="btn big" onClick={create} disabled={busy}>{busy ? '방 여는 중' : '방 만들기'}</button>
                        <form onSubmit={enter}>
                            <label class="sr" for="code">방 코드</label>
                            <input id="code" value={code} maxLength={5} placeholder="방 코드" autoComplete="off" onInput={(e) => set_code(e.currentTarget.value.toUpperCase())} />
                            <button class="btn line">입장</button>
                        </form>
                    </div>
                    {error && <p class="error" role="alert">{error}</p>}
                </div>
                <div class="hero_art" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} class={`mat m${i}`}><Sprite id={i === 4 ? 'bot' : i === 2 ? 'ghost' : 'hero'} color={i} size={80} /></span>)}
                    <span class="mat_center"><Sprite id="r12" size={112} /></span>
                </div>
            </section>

            <section>
                <h2>지금 할 수 있는 게임</h2>
                <div class="games">
                    {GAME_INFO.filter((g) => g.ready).map((g) => (
                        <article key={g.id} class={`game g_${g.id}`}>
                            <Sprite id={g.relic} size={96} dark />
                            <div>
                                <h3>{g.name}</h3>
                                <p>{g.pitch}</p>
                                <p class="meta">{g.kind} · 2~6명 · {g.time}<br />만든 이 {g.by}</p>
                            </div>
                        </article>
                    ))}
                    {GAME_INFO.filter((g) => g.trial).map((g) => (
                        <article key={g.id} class={`game g_${g.id}`}>
                            <Sprite id={g.relic} size={96} dark />
                            <div>
                                <h3>{g.name}</h3>
                                <p>{g.pitch}</p>
                                <p class="meta">{g.kind} · 1~4명 · {g.time}<br />만든 이 {g.by}</p>
                                {/* 실시간이라 방이 따로 있다. 위의 방 만들기로는 들어갈 수 없다 */}
                                <a class="btn line" href={g.trial}>광산으로 가기</a>
                            </div>
                        </article>
                    ))}
                </div>
                <h2>만드는 중</h2>
                <ul class="soon">
                    {GAME_INFO.filter((g) => !g.ready && !g.trial).map((g) => <li key={g.id}><Sprite id={g.relic} size={32} /><b>{g.name}</b><span>{g.pitch}</span><em>{g.by}</em></li>)}
                </ul>
            </section>

            <section>
                <h2>최근 제작 일지</h2>
                <ul class="doc_list">{docs_of('log').slice(0, 3).map((d) => <li key={d.slug}><a href={`/log/${d.slug}`}><b>{d.title}</b><span>{d.summary}</span></a></li>)}</ul>
            </section>
        </>
    );
}
