/** 봇으로 마지막 등불의 난이도를 잰다. 판을 잘게 나눠 놀고 있는 CPU 에 나눠 준다. 실행: node tests/lantern_sim.ts [판 수] [boss|kit|dive] [몇 분] */
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { KITS, power_of } from '../src/shared/lantern-items.ts';
import { worn, type boss_kind } from '../src/shared/lantern.ts';
import { play_lantern, type style } from './lantern_bot.ts';
const N = Number(process.argv[2] ?? 20), MINUTES = Number(process.argv[4] ?? 20), CHUNK = 2;
const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
interface test_case { label: string; n: number; close: boolean; style?: style; boss?: boss_kind; kit?: number }
/** 아래로만 파는 봇이 옆으로 도는 봇보다 깊이 가면 탐험할 이유가 없는 설계다 */
const DIVES: test_case[] = (['dive', 'roam'] as const).flatMap((style) => [['1명', 1, true], ['2명 붙어서', 2, true], ['2명 각자', 2, false], ['4명 붙어서', 4, true]].map(([label, n, close]) => ({ label: `${label} ${style === 'dive' ? '아래로만' : '옆으로도'}`, n, close, style }) as test_case));
const BOSSES: test_case[] = [1, 2, 3, 4].flatMap((n) => (['boss_slime', 'boss_furnace', 'boss_warden'] as const).map((boss) => ({ label: `${n}명`, n, close: true, boss })));
/** 혼자일 때 꾸러미끼리 차이가 크면 고르는 것이 아니라 정답 찾기가 된다 */
const SOLO: test_case[] = KITS.map((k, kit) => ({ label: `1명 ${k.name}`, n: 1, close: true, kit, style: 'roam' }));
const CASES = process.argv[3] === 'boss' ? BOSSES : process.argv[3] === 'kit' ? SOLO : process.argv[3] === 'dive' ? DIVES : [...DIVES, ...BOSSES];
interface row { deep: number; big: number; lit: number; deaths: number; time: number; rooms: number; power: number; curses: number }

if (process.argv[5]) {
    const c = CASES[Number(process.argv[5])], from = Number(process.argv[6]);
    process.stdout.write(JSON.stringify(Array.from({ length: Math.min(CHUNK, N - from) }, (_, i): row => {
        const r = play_lantern(c.n, from + i, c.close, c.boss ? { boss: c.boss, last: c.boss === 'boss_warden' ? 20 : 10, deaths: c.n, limit: 420 } : { limit: MINUTES * 60, kit: c.kit, style: c.style });
        return { deep: r.s.deepest, big: r.s.big, lit: r.s.hearths.filter((h) => h.lit).length, deaths: r.deaths, time: r.s.total, rooms: r.s.rooms.size, power: avg(r.s.miners.map((m) => avg(worn(m).map(power_of)))), curses: avg(r.s.miners.map((m) => m.fate.curses.length)) };
    })));
} else {
    const run = promisify(execFile), rows: row[][] = CASES.map(() => []);
    // 사람 수가 많은 판이 오래 걸린다. 먼저 시작해야 마지막에 하나만 남아 기다리는 일이 없다
    const jobs = CASES.flatMap((c, k) => Array.from({ length: Math.ceil(N / CHUNK) }, (_, i) => ({ k, from: i * CHUNK, n: c.boss ? 0 : c.n }))).sort((a, b) => b.n - a.n);
    await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => {
        for (let job = jobs.shift(); job; job = jobs.shift()) rows[job.k].push(...JSON.parse((await run(process.execPath, [import.meta.filename, String(N), process.argv[3] ?? 'all', String(MINUTES), String(job.k), String(job.from)])).stdout));
    }));
    CASES.forEach((c, k) => {
        const r = rows[k], mean = (f: (x: row) => number) => avg(r.map(f)).toFixed(1);
        if (c.boss) { const won = r.filter((x) => x.lit); return console.log(`보스만 ${c.label} ${c.boss}: ${won.length}/${r.length} 승리, ${avg(won.map((x) => x.time)).toFixed(0)}초, 죽음 ${mean((x) => x.deaths)}`); }
        console.log(`${c.label} ${MINUTES}분: 가장 깊은 층 평균 ${mean((x) => x.deep)}, 큰 화로 ${mean((x) => x.big)}층, 켠 화로 ${mean((x) => x.lit)}, 죽음 ${mean((x) => x.deaths)}, 연 방 ${mean((x) => x.rooms)}, 장비 위력 ${mean((x) => x.power)}, 변이 ${mean((x) => x.curses)}`);
    });
}
