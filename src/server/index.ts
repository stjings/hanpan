import { CODE_LETTERS, CODE_RE } from '../shared/protocol.ts';
export { room } from './room.ts';

export interface env_vars { ROOM: DurableObjectNamespace<import('./room.ts').room>; ASSETS: Fetcher; TIME_SCALE: string }

const new_code = () => [...crypto.getRandomValues(new Uint8Array(5))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');

export default {
    async fetch(req: Request, env: env_vars): Promise<Response> {
        const url = new URL(req.url);
        // 다른 사이트가 방문자의 브라우저로 방을 만들거나 접속하지 못하게 막는다
        const origin = req.headers.get('Origin');
        if (origin && new URL(origin).host !== url.host) return new Response('forbidden', { status: 403 });

        if (url.pathname === '/api/rooms' && req.method === 'POST') {
            for (let i = 0; i < 5; i++) {
                const code = new_code();
                if (await env.ROOM.get(env.ROOM.idFromName(code)).open(code)) return Response.json({ code });
            }
            return Response.json({ error: '방을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 503 });
        }
        const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]+)\/ws$/);
        if (match && CODE_RE.test(match[1])) {
            if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
            return env.ROOM.get(env.ROOM.idFromName(match[1])).fetch(req);
        }
        return new Response('not found', { status: 404 });
    },
} satisfies ExportedHandler<env_vars>;
