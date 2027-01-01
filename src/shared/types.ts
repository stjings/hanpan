export type rng = () => number;
export type grade = 'fake' | 'normal' | 'real' | 'master';
export interface relic_item { uid: string; relic: string; grade: grade }
export interface player { id: string; name: string; bot: boolean; color: number }

/** 시간과 난수를 밖에서 넣는다. 그래야 테스트에서 같은 판을 똑같이 재현할 수 있다. */
export interface game_ctx { now: number; rng: rng; scale: number }

export interface base_state { phase: string; deadline: number; over: boolean }
export interface result_row { id: string; name: string; score: number; detail: string; items: relic_item[] }
export interface game_results { title: string; rows: result_row[]; stash: Record<string, relic_item[]> }

export interface game_def<S extends base_state = base_state> {
    id: string;
    /** 사람이 이보다 적으면 봇으로 채운다 (기본 3) */
    min_seats?: number;
    /** 사람이 충분하면 봇을 앉히지 않는다 */
    bots_only_to_fill?: boolean;
    /** 출품할 유물(stash)은 앞선 게임에서 가져온 것이다 */
    create(players: player[], ctx: game_ctx, stash: Record<string, relic_item[]>): S;
    /** 잘못된 행동이면 사용자에게 보여줄 문장을, 정상이면 null 을 돌려준다 */
    act(state: S, player_id: string, action: any, ctx: game_ctx): string | null;
    timeout(state: S, ctx: game_ctx): void;
    /** 그 사람이 봐도 되는 정보만 담는다. 숨은 정보를 지키는 유일한 관문이다 */
    view(state: S, player_id: string | null): any;
    bot(state: S, player_id: string, ctx: game_ctx): any | null;
    results(state: S): game_results;
}
