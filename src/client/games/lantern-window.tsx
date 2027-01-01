import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { read_setting, sound, toggle_sound, write_setting } from '../local.ts';
import { music_setting, sfx, toggle_music } from '../lantern-audio.ts';
import { SAYS } from '../../shared/lantern.ts';
import { Sprite } from '../sprite.tsx';
import { screen_setting, set_shake } from './lantern-draw.ts';

const PLACE_KEY = 'hanpan_mine_windows';
type place = { x: number; y: number };

/** 게임 위에 떠 있는 창. 제목을 잡아 끌면 옮겨지고, 옮긴 자리는 다음에도 기억한다 */
export function Window({ id, title, width, close, children }: { id: string; title: string; width: number; close: () => void; children: ComponentChildren }) {
    const box = useRef<HTMLElement>(null), grab = useRef<place | null>(null);
    const [at, set_at] = useState<place | null>(() => {
        const old = read_setting<Record<string, place>>(PLACE_KEY, {})[id];
        // 창 크기를 줄인 뒤에도 제목은 잡을 수 있어야 한다
        return old ? { x: Math.max(0, Math.min(innerWidth - 120, old.x)), y: Math.max(0, Math.min(innerHeight - 60, old.y)) } : null;
    });
    const down = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('button')) return; const r = box.current!.getBoundingClientRect(); grab.current = { x: e.clientX - r.left, y: e.clientY - r.top }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { const g = grab.current; if (g) set_at({ x: Math.max(0, Math.min(innerWidth - 120, e.clientX - g.x)), y: Math.max(0, Math.min(innerHeight - 60, e.clientY - g.y)) }); };
    const up = () => { if (!grab.current) return; grab.current = null; if (at) write_setting(PLACE_KEY, { ...read_setting<Record<string, place>>(PLACE_KEY, {}), [id]: at }); };
    // 누른 단추에 초점이 남으면 스페이스로 싸울 때 그 단추가 또 눌린다
    return <section ref={box} class={`mine_window${at ? '' : ' is_center'}`} role="dialog" aria-label={title} style={{ width, left: at?.x, top: at?.y }} onClick={(e) => { if (e.detail) (document.activeElement as HTMLElement | null)?.blur(); }}>
        <header onPointerDown={down} onPointerMove={move} onPointerUp={up}><h2>{title}</h2><button class="mine_close" onClick={close} aria-label="닫기">✕</button></header>
        <div class="mine_body">{children}</div>
    </section>;
}

const AUTO_KEY = 'hanpan_mine_auto';
export interface auto { fight: boolean; use: boolean }
export const read_auto = () => read_setting<auto>(AUTO_KEY, { fight: true, use: true });
export const KEYS: [string, string][] = [['W A S D', '이동'], ['Shift', '달리기'], ['스페이스', '공격·채굴'], ['E', '꽃·수직굴·스위치·수레·접수방'], ['Q', '횃불 놓기'], ['T', '횃불 종류'], ['R', '물약'], ['1 2 3', '스킬'], ['F', '유니크'], ['G', '등불 메기'], ['V', '짓기'], ['B', '지을 것 고르기'], ['4~9', '빠른 말'], ['Enter', '말하기와 기록'], ['Z X C', '장비 세트'], ['I', '가방'], ['Esc', '설정']];

export function Settings({ close, auto, set_auto, host, finish, relearn }: { close: () => void; auto: auto; set_auto: (a: auto) => void; host: boolean; finish: () => void; relearn: () => void }) {
    const [, redraw] = useState(0), [sure, set_sure] = useState(false), [told, set_told] = useState(false);
    const row = (name: string, text: string, on: boolean, flip: () => void) => <button class={`mine_switch${on ? ' is_on' : ''}`} role="switch" aria-checked={on} onClick={() => { flip(); redraw((n) => n + 1); }}><span><b>{name}</b><small>{text}</small></span><i>{on ? '켜짐' : '꺼짐'}</i></button>;
    const change = (next: auto) => { write_setting(AUTO_KEY, next); set_auto(next); };
    return <Window id="settings" title="설정" width={460} close={close}>
        {row('자동 공격', '적이 닿으면 저절로 싸운다', auto.fight, () => change({ ...auto, fight: !auto.fight }))}
        {row('자동 상호작용', '상자·금고·화로·구조에 다가가면 저절로', auto.use, () => change({ ...auto, use: !auto.use }))}
        {row('효과음', '', sound.on, () => { toggle_sound(); sfx('gain'); })}
        {row('배경음악', '', music_setting.on, toggle_music)}
        {row('화면 흔들림', '어지러우면 꺼 주세요', screen_setting.shake, () => set_shake(!screen_setting.shake))}
        <ul class="mine_keys">{KEYS.map(([k, text]) => <li key={k}><kbd>{k}</kbd>{text}</li>)}</ul>
        <div class="row">
            <button class="btn line" onClick={() => { relearn(); set_told(true); }}>{told ? '처음부터 다시 알려 줄게요' : '도움말 다시 보기'}</button>
            <a class="btn line" href="/lantern">나가기 (나중에 이어하기)</a>
        </div>
        {host && (sure ? <div class="mine_warn"><p>이 광산을 마치면 장비와 지도가 사라져요. 도감 보너스와 광석 일부만 남아요.</p><div class="row"><button class="btn" onClick={() => { finish(); close(); }}>네, 마칠게요</button><button class="btn line" onClick={() => set_sure(false)}>계속 할래요</button></div></div>
            : <button class="btn line" onClick={() => set_sure(true)}>이 광산 마치고 새로 시작</button>)}
    </Window>;
}

/** 한 줄 기록. 시각과 이름이 함께 있어야 멀리 있던 사람도 무슨 일이 있었는지 안다 */
export interface line { key: number; at: string; ms: number; name: string; color: string; text: string; icon?: string; tone: '' | 'good' | 'bad' | 'call' }
export const Line = ({ x }: { x: line }) => <li class={`is_${x.tone || 'plain'}`}><time>{x.at}</time>{x.icon && <Sprite id={x.icon} size={20} />}<span>{x.name && <b style={{ color: x.color }}>{x.name}</b>} {x.text}</span></li>;

/** 준비된 말과 지난 기록 */
export function Talk({ log, say, close }: { log: line[]; say: (n: number) => void; close: () => void }) {
    const list = useRef<HTMLUListElement>(null);
    const end = (el: HTMLUListElement | null) => { list.current = el; if (el) el.scrollTop = el.scrollHeight; };
    return <Window id="talk" title="말하기와 기록" width={520} close={close}>
        <p class="mine_tip">누르면 모두에게 보여요. <kbd>4</kbd>~<kbd>9</kbd>는 이 창을 열지 않아도 바로 나가요.</p>
        <div class="mine_says">{SAYS.map((w, n) => <button key={w.id} class={w.loud ? 'is_loud' : ''} onClick={() => { say(n); close(); }}><Sprite id={`f_${w.id}`} size={32} /><span>{w.text}</span>{w.key && <kbd>{w.key}</kbd>}</button>)}</div>
        <ul class="mine_log is_full" ref={end}>{log.length ? log.map((x) => <Line key={x.key} x={x} />) : <li>아직 아무 일도 없었어요.</li>}</ul>
    </Window>;
}
