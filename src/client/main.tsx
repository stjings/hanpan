import './style.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { home } from './home.tsx';
import { room_page } from './room.tsx';
import { dex_page } from './dex.tsx';
import { lantern_home, lantern_page } from './games/lantern.tsx';
import { doc_list, doc_page } from './docs.tsx';

export function go(path: string) {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
    scrollTo(0, 0);
}

function app() {
    const [path, set_path] = useState(location.pathname);
    useEffect(() => {
        const sync = () => set_path(location.pathname);
        // 사이트 안 링크는 새로고침 없이 이동한다
        const click = (e: MouseEvent) => {
            const a = (e.target as Element).closest?.('a');
            if (!a || a.target || a.origin !== location.origin || e.metaKey || e.ctrlKey || e.shiftKey || a.hash) return;
            e.preventDefault();
            go(a.pathname + a.search);
        };
        addEventListener('popstate', sync);
        document.addEventListener('click', click);
        return () => { removeEventListener('popstate', sync); document.removeEventListener('click', click); };
    }, []);

    const Home = home, Room = room_page, Dex = dex_page, List = doc_list, Doc = doc_page, Lantern = lantern_page, Lantern_home = lantern_home;
    const room = path.match(/^\/r\/([A-Za-z0-9]{5})$/);
    if (room) return <Room key={room[1]} code={room[1].toUpperCase()} />;
    const mine = path.match(/^\/lantern\/([A-Za-z0-9]{5})$/);
    if (mine) return <Lantern key={mine[1]} code={mine[1].toUpperCase()} />;
    if (path === '/lantern') return <Lantern_home />;
    const doc = path.match(/^\/(log|notes)\/([\w-]+)$/);
    return (
        <>
            <header class="top">
                <a class="logo" href="/">한판</a>
                <nav>
                    <a href="/" aria-current={path === '/' ? 'page' : undefined}>놀기</a>
                    <a href="/dex" aria-current={path === '/dex' ? 'page' : undefined}>도감</a>
                    <a href="/log" aria-current={path.startsWith('/log') ? 'page' : undefined}>제작 일지</a>
                    <a href="/notes" aria-current={path.startsWith('/notes') ? 'page' : undefined}>지식 노트</a>
                </nav>
            </header>
            <main class="page">
                {doc ? <Doc kind={doc[1]} slug={doc[2]} /> : path === '/log' ? <List kind="log" /> : path === '/notes' ? <List kind="notes" /> : path === '/dex' ? <Dex /> : <Home />}
            </main>
        </>
    );
}
const App = app;
render(<App />, document.getElementById('app')!);
