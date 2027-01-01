import { GAMES } from '../src/shared/games.ts';
import { team_rank } from '../src/shared/elevator.ts';
import { item_value } from '../src/shared/relics.ts';
import { play_bots, seeded } from './helpers.ts';

const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const GAMES_PER = 2000;
for (const n of [2, 3, 4, 6]) {
    const a = Array.from({ length: GAMES_PER }, (_, i) => play_bots(GAMES.auction, n, seeded(i)));
    const profit = a.flatMap((g) => g.state.history.filter((h: any) => h.winner).map((h: any) => item_value(h.lot) - h.price));
    const e = Array.from({ length: GAMES_PER }, (_, i) => play_bots(GAMES.elevator, n, seeded(i)));
    const ranks: Record<string, number> = {};
    for (const g of e) ranks[team_rank(g.state)] = (ranks[team_rank(g.state)] ?? 0) + 1;
    console.log(`${n}명 | 경매 평균점수 ${mean(a.flatMap((g) => g.results.rows.map((r) => r.score))).toFixed(0)}`,
        `1·2등 차 ${mean(a.map((g) => g.results.rows[0].score - g.results.rows[1].score)).toFixed(0)}`,
        `낙찰 이익 ${mean(profit).toFixed(1)} 손해비율 ${(100 * profit.filter((p) => p < 0).length / profit.length).toFixed(0)}%`,
        `유찰 ${(100 * mean(a.map((g) => g.state.history.filter((h: any) => !h.winner).length / g.state.history.length))).toFixed(0)}%`,
        `\n     | 엘리베이터 탈출 ${(100 * e.filter((g) => g.state.outcome === 'escaped').length / GAMES_PER).toFixed(0)}%`,
        `평균 ${mean(e.map((g) => g.state.floor)).toFixed(1)}층 유령 ${mean(e.map((g) => g.state.seats.filter((p: any) => p.status === 'ghost').length)).toFixed(2)}명`,
        `단계수 ${mean(e.map((g) => g.turns)).toFixed(0)} 등급 ${['S', 'A', 'B', 'C', 'F'].map((r) => r + Math.round(100 * (ranks[r] ?? 0) / GAMES_PER) + '%').join(' ')}`);
}
