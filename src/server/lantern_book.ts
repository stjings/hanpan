import { DurableObject } from 'cloudflare:workers';
import type { env_vars } from './index.ts';

import type { hall_row, hall_size } from '../shared/lantern.ts';

export interface page { found: string[]; bank: number; best: number }

const HALL_ROWS = 20;

/**
 * 사람마다 영원히 남는 기록(도감, 넘겨받을 광석, 최고 층)을 모아 두는 책. 모든 방이 하나를 같이 쓴다.
 * 브라우저에 저장하면 누구나 고칠 수 있어서 서버에 둔다. 열쇠는 브라우저 토큰의 해시라서 이 책만 봐서는 남인 척할 수 없다.
 */
export class lantern_book extends DurableObject<env_vars> {
    constructor(ctx: DurableObjectState, env: env_vars) {
        super(ctx, env);
        ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS page (who TEXT PRIMARY KEY, bank INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0)');
        ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS memory (who TEXT, item TEXT, PRIMARY KEY (who, item))');
        ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS run (id TEXT PRIMARY KEY, size INTEGER NOT NULL, floor INTEGER NOT NULL, seconds INTEGER NOT NULL, names TEXT NOT NULL)');
        ctx.storage.sql.exec('CREATE INDEX IF NOT EXISTS run_rank ON run (size, floor DESC, seconds)');
    }
    async read(who: string): Promise<page> {
        const sql = this.ctx.storage.sql;
        const row = sql.exec<{ bank: number; best: number }>('SELECT bank, best FROM page WHERE who = ?', who).toArray()[0];
        return { found: sql.exec<{ item: string }>('SELECT item FROM memory WHERE who = ?', who).toArray().map((r) => r.item), bank: row?.bank ?? 0, best: row?.best ?? 0 };
    }
    /** 남은 광석을 꺼내면서 비운다. 읽기와 비우기를 나누면 두 방에서 같은 광석을 꺼낼 수 있다 */
    async take(who: string): Promise<number> {
        const sql = this.ctx.storage.sql, bank = sql.exec<{ bank: number }>('SELECT bank FROM page WHERE who = ?', who).toArray()[0]?.bank ?? 0;
        if (bank) sql.exec('UPDATE page SET bank = 0 WHERE who = ?', who);
        return bank;
    }
    async learn(who: string, item: string) { this.ctx.storage.sql.exec('INSERT OR IGNORE INTO memory (who, item) VALUES (?, ?)', who, item); }
    /** 층을 깰 때마다 최고 기록을, 전멸했을 때 넘겨줄 광석을 적는다 */
    async settle(who: string, best: number, bank: number) {
        this.ctx.storage.sql.exec('INSERT INTO page (who, bank, best) VALUES (?, ?, ?) ON CONFLICT (who) DO UPDATE SET best = max(best, excluded.best), bank = bank + excluded.bank', who, bank, best);
    }
    /** 층을 깰 때마다 같은 판의 줄을 고쳐 쓴다. 전멸하지 않고 그만둔 판도 마지막으로 깬 층이 남는다 */
    async record(id: string, size: hall_size, floor: number, seconds: number, names: string[]): Promise<number> {
        const sql = this.ctx.storage.sql;
        sql.exec('INSERT INTO run (id, size, floor, seconds, names) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET size = excluded.size, floor = excluded.floor, seconds = excluded.seconds, names = excluded.names', id, size, floor, seconds, JSON.stringify(names));
        return sql.exec<{ n: number }>('SELECT count(*) AS n FROM run WHERE size = ? AND (floor > ? OR (floor = ? AND seconds < ?))', size, floor, floor, seconds).one().n + 1;
    }
    async hall(): Promise<hall_row[][]> {
        return [1, 2, 3].map((size) => this.ctx.storage.sql.exec<{ floor: number; seconds: number; names: string }>('SELECT floor, seconds, names FROM run WHERE size = ? ORDER BY floor DESC, seconds LIMIT ?', size, HALL_ROWS).toArray().map((x) => ({ ...x, names: JSON.parse(x.names) })));
    }
}
