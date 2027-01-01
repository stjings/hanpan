/** 봇으로 마지막 등불의 난이도를 잰다. 판을 잘게 나눠 놀고 있는 CPU 에 나눠 준다. 실행: node tests/lantern_sim.ts [판 수] [boss|kit|dive] */
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { KITS } from '../src/shared/lantern-items.ts';
import { play_lantern } from './lantern_bot.ts';
const N = Number(process.argv[2] ?? 30), DEEP = 15, CHUNK = 5;
const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
interface test_case { label: string; n: number; close: boolean; boss?: 'boss_slime' | 'boss_furnace'; kit?: number }
const DIVES: test_case[] = [['1명', 1, true], ['2명 붙어서', 2, true], ['2명 각자', 2, false], ['3명 붙어서', 3, true], ['4명 붙어서', 4, true], ['4명 각자', 4, false]].map(([label, n, close]) => ({ label, n, close }) as test_case);
const BOSSES: test_case[] = [1, 2, 3, 4].flatMap((n) => (['boss_slime', 'boss_furnace'] as const).map((boss) => ({ label: `${n}명`, n, close: true, boss })));
/** 혼자일 때 꾸러미끼리 차이가 크면 고르는 것이 아니라 정답 찾기가 된다 */
const SOLO: test_case[] = KITS.map((k, kit) => ({ label: `1명 ${k.name}`, n: 1, close: true, kit }));
const CASES = process.argv[3] === 'boss' ? BOSSES : process.argv[3] === 'kit' ? SOLO : process.argv[3] === 'dive' ? DIVES : [...DIVES, ...BOSSES];
interface row { floors: { time: number; boss: boolean }[]; deaths: string; at_boss: boolean; down: number }

if (process.argv[4]) {
    const c = CASES[Number(process.argv[4])], from = Number(process.argv[5]);
    const rows: row[] = Array.from({ length: Math.min(CHUNK, N - from) }, (_, i) => {
        const r = play_lantern(c.n, from + i, c.close, c.boss ? { boss: c.boss, last: 10 } : { last: DEEP, kit: c.kit });
        return { floors: r.floors, deaths: r.deaths, at_boss: !!r.s.plan[10] && r.s.cleared >= 9 && r.s.deepest >= 10, down: avg(r.s.miners.map((m) => m.stats.rescued)) };
    });
    process.stdout.write(JSON.stringify(rows));
} else {
    const run = promisify(execFile), rows: row[][] = CASES.map(() => []);
    // 사람 수가 많은 판이 오래 걸린다. 먼저 시작해야 마지막에 하나만 남아 기다리는 일이 없다
    const jobs = CASES.flatMap((c, k) => Array.from({ length: Math.ceil(N / CHUNK) }, (_, i) => ({ k, from: i * CHUNK, n: c.boss ? 0 : c.n }))).sort((a, b) => b.n - a.n);
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => {
        for (let job = jobs.shift(); job; job = jobs.shift()) rows[job.k].push(...JSON.parse((await run(process.execPath, [import.meta.filename, String(N), process.argv[3] ?? 'all', String(job.k), String(job.from)])).stdout));
    }));
    CASES.forEach((c, k) => {
        const runs = rows[k];
        if (c.boss) {
            const won = runs.filter((r) => r.floors.length);
            return console.log(`보스만 ${c.label} ${c.boss}: ${won.length}/${runs.length} 승리, ${avg(won.map((r) => r.floors[0].time)).toFixed(0)}초, 한 사람이 구해 준 횟수 ${avg(won.map((r) => r.down)).toFixed(1)}`);
        }
        const reached = (f: number) => `${Math.round(runs.filter((r) => r.floors.length >= f).length / N * 100)}%`, where: Record<string, number> = {};
        for (const r of runs) if (r.deaths) { const kind = r.deaths.replace(/\d+층 /, ''); where[kind] = (where[kind] ?? 0) + 1; }
        const fights = runs.filter((r) => r.floors[9]?.boss || r.at_boss), won = fights.filter((r) => r.floors[9]);
        console.log(`등불 ${c.label}: 평균 ${avg(runs.map((r) => r.floors.length)).toFixed(1)}층 | 1층 ${reached(1)} 3층 ${reached(3)} 5층 ${reached(5)} 9층 ${reached(9)} | 보스 ${won.length}/${fights.length} (${avg(won.map((r) => r.floors[9].time)).toFixed(0)}초) | 한 층 ${avg(runs.flatMap((r) => r.floors.map((f) => f.time))).toFixed(0)}초 | 죽은 곳 ${Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w, n]) => `${w} ${n}`).join(', ')}`);
    });
}
