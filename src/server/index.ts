import { CODE_LETTERS, CODE_RE } from '../shared/protocol.ts';
export { room } from './room.ts';
export { lantern_room } from './lantern_room.ts';
export { lantern_book } from './lantern_book.ts';

export interface env_vars { ROOM: DurableObjectNamespace<import('./room.ts').room>; LANTERN: DurableObjectNamespace<import('./lantern_room.ts').lantern_room>; BOOK: DurableObjectNamespace<import('./lantern_book.ts').lantern_book>; ASSETS: Fetcher; TIME_SCALE: string; DEV?: string }

const new_code = () => [...crypto.getRandomValues(new Uint8Array(5))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');

export default {
    async fetch(req: Request, env: env_vars): Promise<Response> {
        const url = new URL(req.url);
        // 다른 사이트가 방문자의 브라우저로 방을 만들거나 접속하지 못하게 막는다
        const origin = req.headers.get('Origin');
        if (origin && new URL(origin).host !== url.host) return new Response('forbidden', { status: 403 });

        if (url.pathname === '/api/lantern/hall' && req.method === 'GET') return Response.json(await env.BOOK.get(env.BOOK.idFromName('book')).hall(), { headers: { 'Cache-Control': 'public, max-age=15' } });

        // 마지막 등불은 실시간으로 도는 서버가 따로 있어 방 종류를 주소에서 나눈다
        const match = url.pathname.match(/^\/api\/(rooms|lantern)(?:\/([A-Z0-9]+)\/ws)?$/);
        if (!match) return new Response('not found', { status: 404 });
        const [, kind, code] = match;
        const stub_of = (c: string) => (kind === 'lantern' ? env.LANTERN.get(env.LANTERN.idFromName(c)) : env.ROOM.get(env.ROOM.idFromName(c)));
        if (!code && req.method === 'POST') {
            for (let i = 0; i < 5; i++) {
                const fresh = new_code();
                if (await stub_of(fresh).open(fresh)) return Response.json({ code: fresh });
            }
            return Response.json({ error: '방을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 503 });
        }
        if (code && CODE_RE.test(code)) {
            if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
            return stub_of(code).fetch(req);
        }
        return new Response('not found', { status: 404 });
    },
} satisfies ExportedHandler<env_vars>;
