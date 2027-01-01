import type { game_def } from './types.ts';
import { auction } from './auction.ts';
import { wheel } from './wheel.ts';
import { elevator } from './elevator.ts';

/** 새 게임은 여기에 한 줄 추가하면 방, 타이머, 봇, 채팅이 그대로 붙는다 */
export const GAMES: Record<string, game_def<any>> = { auction, elevator, wheel };
