import art from './sprites.json';
import { CLAUDE_ART } from './claude-art.ts';
import lantern_art from './lantern-art.json';
import wear from './lantern-wear.json';

const SPRITES: Record<string, string[]> = { ...art.sprites, ...CLAUDE_ART, ...lantern_art };
export const has_sprite = (id: string) => !!SPRITES[id];
const PALETTE = art.palette as Record<string, string>;
export const COLORS = [['#D9432F', '#93261C'], ['#2F78C4', '#1D4B80'], ['#3C9A5F', '#22633B'], ['#8A55B8', '#57317A'], ['#E58A1F', '#9C5610'], ['#D65C93', '#93365F']];
const cache = new Map<string, string>();

/** 그림 주소가 아니라 캔버스가 바로 필요할 때 쓴다. 이미지는 늦게 열려서 한 번만 굽는 바닥에는 쓸 수 없다 */
export function paint(id: string, color = 0): HTMLCanvasElement {
    const grid = SPRITES[id] ?? [];
    const c = document.createElement('canvas');
    c.width = c.height = grid.length || 16;
    const g = c.getContext('2d')!;
    grid.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '.') return;
        g.fillStyle = ch === 'A' ? COLORS[color][0] : ch === 'B' ? COLORS[color][1] : PALETTE[ch] ?? '#f0f';
        g.fillRect(x, y, 1, 1);
    }));
    return c;
}
export function draw(id: string, color = 0): string {
    const key = `${id}:${color}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const url = paint(id, color).toDataURL();
    cache.set(key, url);
    return url;
}

/** 옷은 몸 색을, 신발은 발 색을 바꾸고 모자는 머리 위에 덧그린다. 장비마다 사람을 새로 그리지 않아도 된다 */
const SUITS: Record<string, [string, string]> = { s_leather: ['#A86B3C', '#6B3F20'], s_fur: ['#E8F0F5', '#8FB4CC'], s_flame: ['#F08A24', '#B8B4AC'], s_rubber: ['#58B368', '#2A6B45'], s_plate: ['#C9CED6', '#7D8590'],
    s_cloak: ['#6E9A4A', '#3C5E34'], s_stone: ['#8F8B86', '#5A5654'], s_thorn: ['#3F6B3A', '#6B3F20'], s_shell: ['#2F8F6B', '#C98A16'], s_shroud: ['#5B3690', '#2E1A52'] };
const SHOES: Record<string, string> = { b_boots: '#8A5A2B', b_spike: '#7FD0F0', b_lava: '#F0601E', b_feather: '#FFF8E7', b_runner: '#D9432F', b_clog: '#C98A16', b_magnet: '#4A86D8', b_wing: '#A06CD5', b_door: '#4FC3C0' };
/** 머리 위 4줄부터 시작하는 덧그림 */
const HATS: Record<string, string[]> = {
    h_helmet: ['................', '................', '......kkkk......', '....kkywykkk....', '...kyykwkyyYk...', '..kyyykkkyyyYk..', '..kyyyyyyyyyYk..', '.kYYYYYYYYYYYYk.', '..kkkkkkkkkkkk..'],
    h_fur: ['................', '................', '.....kkkkkk.....', '...kknnnnnNkk...', '..knnnnnnnnNNk..', '..kwwwwwwwwlllk.', '.kwwwwwwwwwwllk.', '.knNkkkkkkkknNk.', '.knNk......knNk.', '.knNk......knNk.', '..kk........kk..'],
    h_mush: ['.....kkkkkk.....', '...kkrrwrrrkk...', '..krwrrrrrrwRk..', '.krrrrrwwrrrRRk.', '.krwwrrwwrrrwRk.', 'krrwwrrrrrrrrRRk', 'kRRRRRRRRRRRRRRk', '.kkkkkkkkkkkkkk.'],
    h_horn: ['.k............k.', 'kwk..........kwk', 'kwlk..kkkk..kwlk', 'kwllkkllggkkwllk', '.kwlklllgggklgk.', '..kkllllggggkk..', '..klllllgggggk..', '..kgYYYYYYYYgk..', '..kkkkkkkkkkkk..'],
    h_candle: ['.......oo.......', '......oyyo......', '......kwyk......', '......kwlk......', '....kkwwlwkk....', '...kYwnwlnwNk...', '..kYnnnnwnnNNk..', '.kYYnnnnnnnNNNk.', '..kkkkkkkkkkkk..'],
    h_goggles: ['................', '................', '................', '................', '................', '................', '................', '...yyyYkkyyyY...', '..nkcwtkkcwtkN..', '..nkwctyYwctkN..', '..nkctTkkctTkN..', '...YYYk..YYYk...'],
    h_lucky: ['....kkkkkkk.....', '....keekeek.....', '...kkeeEeEkkk...', '...kYkEEEkNNk...', '...kYeeEeEkNk...', '...kYeekeekNk...', '...kyykkEyyYk...', '.kYYnnnnnnnNNNk.', '..kkkkkkkkkkkk..'],
    h_sun: ['.....y.yy.y.....', '......kyyk......', '...y.kywwok.y...', '..k..kywyok..k..', '..kk.kkookk.kk..', '..kykkyyYkkyYk..', '..kwyyyryyyYYk..', '..kyryyvvyyrYk..', '..kkkkkkkkkkkk..'],
    h_eye: ['......kkkk......', '....kkvvVVkk....', '...kvvVVVVVVk...', '..kvvkkkkkkVVk..', '..kvkwwyywwkVk..', '.kvkwwykkywwkVk.', '.kvvkwwyywwkVVk.', '.kvvvkkkkkkVVVk.', '.kvVkkkkkkkkVVk.', '.kvVk......kVVk.', '.kvVk......kVVk.', '.kvVVk....kVVVk.', '..kyYYkkkkYYYk..'],
    h_crown: ['................', '..k...kk...k....', '.kyk.kyyk.kyk...', '.kyykyyyykyyk...', '.kyyyyryyyyYk...', '.keyyyyyyyeYk...', '.keeYYYYeeeYk...', '..kekkkkekkk....', '...k....k.......'].map((r) => `.${r.slice(0, 15)}`),
};
export const HERO_H = 20;
const WEAR = wear as Record<string, { hat: string[]; body: string[] }>;
/** dress 는 능력치 없는 코스튬. 입으면 모자와 옷 대신 통째로 덧입힌다 */
export function draw_hero(look: string[], color: number, dress = ''): string {
    const key = `hero:${color}:${dress}:${look.filter((id) => 'hsb'.includes(id[0])).join()}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 16; c.height = HERO_H;
    const suit = SUITS[look.find((id) => SUITS[id]) ?? ''] ?? COLORS[color], shoes = SHOES[look.find((id) => SHOES[id]) ?? ''] ?? PALETTE.d;
    const paint = (rows: string[], top: number) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '.') return;
        g.fillStyle = ch === 'A' ? suit[0] : ch === 'B' ? suit[1] : ch === 'd' ? shoes : PALETTE[ch] ?? '#f0f';
        g.fillRect(x, top + y, 1, 1);
    }));
    paint(SPRITES.hero, HERO_H - 16);
    const cos = WEAR[dress];
    // 코스튬의 색은 정해져 있다. 몸 색이나 신발 색으로 바꿔 칠하지 않는다
    if (cos) for (const rows of [cos.body, cos.hat]) rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = PALETTE[ch] ?? '#f0f'; g.fillRect(x, y, 1, 1); } }));
    else paint(HATS[look.find((id) => HATS[id]) ?? ''] ?? [], 0);
    const url = c.toDataURL();
    cache.set(key, url);
    return url;
}

export function Sprite({ id, size = 48, color = 0, alt = '', dark = false }: { id: string; size?: number; color?: number; alt?: string; dark?: boolean }) {
    return <img class={`sprite${dark ? ' is_dark' : ''}`} src={draw(id, color)} width={size} height={size} alt={alt} draggable={false} />;
}
