import { DurableObject } from 'cloudflare:workers';
import type { env_vars } from './index.ts';

export interface page { found: string[]; bank: number; best: number }

/**
 * 사람마다 영원히 남는 기록(도감, 넘겨받을 광석, 최고 층)을 모아 두는 책. 모든 방이 하나를 같이 쓴다.
 * 브라우저에 저장하면 누구나 고칠 수 있어서 서버에 둔다. 열쇠는 브라우저 토큰의 해시라서 이 책만 봐서는 남인 척할 수 없다.
 */
export class lantern_book extends DurableObject<env_vars> {
    constructor(ctx: DurableObjectState, env: env_vars) {
        super(ctx, env);
        ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS page (who TEXT PRIMARY KEY, bank INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0)');
        ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS memory (who TEXT, item TEXT, PRIMARY KEY (who, item))');
    }
    async read(who: string): Promise<page> {
        const sql = this.ctx.storage.sql;
        const row = sql.exec<{ bank: number; best: number }>('SELECT bank, best FROM page WHERE who = ?', who).toArray()[0];
        return { found: sql.exec<{ item: string }>('SELECT item FROM memory WHERE who = ?', who).toArray().map((r) => r.item), bank: row?.bank ?? 0, best: row?.best ?? 0 };
    }
    async learn(who: string, item: string) { this.ctx.storage.sql.exec('INSERT OR IGNORE INTO memory (who, item) VALUES (?, ?)', who, item); }
    /** 층을 깰 때마다 최고 기록을, 전멸했을 때 넘겨줄 광석을 적는다 */
    async settle(who: string, best: number, bank: number | null) {
        this.ctx.storage.sql.exec('INSERT INTO page (who, bank, best) VALUES (?, ?, ?) ON CONFLICT (who) DO UPDATE SET best = max(best, excluded.best), bank = CASE WHEN ? THEN excluded.bank ELSE bank END', who, bank ?? 0, best, bank === null ? 0 : 1);
    }
}
