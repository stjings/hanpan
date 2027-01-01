import art from './sprites.json';
import { CLAUDE_ART } from './claude-art.ts';

const SPRITES: Record<string, string[]> = { ...art.sprites, ...CLAUDE_ART };
const PALETTE = art.palette as Record<string, string>;
export const COLORS = [['#D9432F', '#93261C'], ['#2F78C4', '#1D4B80'], ['#3C9A5F', '#22633B'], ['#8A55B8', '#57317A'], ['#E58A1F', '#9C5610'], ['#D65C93', '#93365F']];
const cache = new Map<string, string>();

export function draw(id: string, color = 0): string {
    const key = `${id}:${color}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const grid = SPRITES[id] ?? [];
    const c = document.createElement('canvas');
    c.width = c.height = grid.length || 16;
    const g = c.getContext('2d')!;
    grid.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '.') return;
        g.fillStyle = ch === 'A' ? COLORS[color][0] : ch === 'B' ? COLORS[color][1] : PALETTE[ch] ?? '#f0f';
        g.fillRect(x, y, 1, 1);
    }));
    const url = c.toDataURL();
    cache.set(key, url);
    return url;
}

export function Sprite({ id, size = 48, color = 0, alt = '', dark = false }: { id: string; size?: number; color?: number; alt?: string; dark?: boolean }) {
    return <img class={`sprite${dark ? ' is_dark' : ''}`} src={draw(id, color)} width={size} height={size} alt={alt} draggable={false} />;
}
