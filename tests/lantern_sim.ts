/** 봇으로 마지막 등불의 난이도를 잰다. 조건마다 프로세스를 나눠 동시에 돌린다. 실행: node tests/lantern_sim.ts [판 수] */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { play_lantern } from './lantern_bot.ts';
const N = Number(process.argv[2] ?? 30), DEEP = 15;
const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const CASES: [string, number, boolean][] = [['1명', 1, true], ['2명 붙어서', 2, true], ['2명 각자', 2, false], ['3명 붙어서', 3, true], ['4명 붙어서', 4, true], ['4명 각자', 4, false]];

function measure([label, n, close]: [string, number, boolean]) {
    const runs = Array.from({ length: N }, (_, i) => play_lantern(n, i, close, { last: DEEP }));
    const reached = (f: number) => `${Math.round(runs.filter((r) => r.floors.length >= f).length / N * 100)}%`;
    const where: Record<string, number> = {};
    for (const r of runs) if (r.deaths) { const k = r.deaths.replace(/\d+층 /, ''); where[k] = (where[k] ?? 0) + 1; }
    const fights = runs.filter((r) => r.floors.length >= 9 && (r.floors[9]?.boss || (r.s.floor === 10 && r.s.boss)));
    console.log(`등불 ${label}: 평균 ${avg(runs.map((r) => r.floors.length)).toFixed(1)}층 | 1층 ${reached(1)} 3층 ${reached(3)} 5층 ${reached(5)} 9층 ${reached(9)} | 보스 ${fights.filter((r) => r.floors[9]).length}/${fights.length} (${avg(fights.filter((r) => r.floors[9]).map((r) => r.floors[9].time)).toFixed(0)}초) | 한 층 ${avg(runs.flatMap((r) => r.floors.map((f) => f.time))).toFixed(0)}초 | 죽은 곳 ${Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, c]) => `${k} ${c}`).join(', ')}`);
}

if (process.argv[3]) measure(CASES[Number(process.argv[3])]);
else {
    const run = promisify(execFile);
    const out = await Promise.all(CASES.map((_, i) => run(process.execPath, [import.meta.filename, String(N), String(i)])));
    for (const o of out) process.stdout.write(o.stdout);
}
