/** 봇으로 마지막 등불의 난이도를 잰다. 조건마다 프로세스를 나눠 동시에 돌린다. 실행: node tests/lantern_sim.ts [판 수] */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { play_lantern } from './lantern_bot.ts';
const N = Number(process.argv[2] ?? 200);
const pct = (n: number) => `${Math.round(n * 100)}%`;
const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const CASES: [string, number, boolean][] = [['1명', 1, true], ['2명 붙어서', 2, true], ['2명 각자', 2, false], ['3명 붙어서', 3, true], ['4명 붙어서', 4, true], ['4명 각자', 4, false]];

function measure([label, n, close]: [string, number, boolean]) {
    const runs = Array.from({ length: N }, (_, i) => play_lantern(n, i, close));
    const won = runs.filter((s) => s.phase === 'clear');
    console.log(`등불 ${label}: 클리어 ${pct(won.length / N)}, 시간 초과 ${pct(runs.filter((s) => s.phase === 'play').length / N)}, 클리어 시간 ${avg(won.map((s) => s.time)).toFixed(0)}초, 1인 광석 ${avg(won.map((s) => avg(s.miners.map((m) => m.ore)))).toFixed(0)}, 구조 ${avg(runs.map((s) => s.miners.reduce((a, m) => a + m.stats.rescued, 0))).toFixed(2)}번, 쓴 횃불 ${avg(runs.map((s) => s.torches.length)).toFixed(1)}개, 처치 ${avg(runs.map((s) => s.miners.reduce((a, m) => a + m.stats.kills, 0))).toFixed(1)}`);
}

if (process.argv[3]) measure(CASES[Number(process.argv[3])]);
else {
    const run = promisify(execFile);
    const out = await Promise.all(CASES.map((_, i) => run(process.execPath, [import.meta.filename, String(N), String(i)])));
    for (const o of out) process.stdout.write(o.stdout);
}
