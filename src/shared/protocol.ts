export const MAX_SEATS = 6;
export const MIN_SEATS = 3;
export const NAME_MAX = 10;
export const CHAT_MAX = 120;
export const EMOTES = ['ㅋㅋㅋ', '헐', '가즈아', '살려줘', '수상해', '인정', '안돼!', '고마워'];
/** 헷갈리는 글자(0/O, 1/I/L)를 뺐다. 음성으로 코드를 불러줄 때 틀리지 않게 하려는 것이다 */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = new RegExp(`^[${CODE_LETTERS}]{5}$`);

export interface member { id: string; name: string; color: number; online: boolean; wins: number; bot: boolean }
export interface room_view {
    t: 'room'; code: string; you: string; host: string; members: member[];
    game: string | null; round: number; view: any | null; playing: boolean;
    results: import('./types.ts').game_results | null; stash: Record<string, number>; now: number;
}
export interface chat_msg { t: 'chat'; id: string; name: string; color: number; text: string }
