/** AI 가 그린 글자 격자를 검사해 sprites.json 으로 모은다. 실행: node tools/import-sprites.ts 색상표.json 결과1.log 결과2.log ... */
import fs from 'node:fs';
const OUT = 'src/client/sprites.json';
const [palette_file, ...logs] = process.argv.slice(2);
const art = JSON.parse(fs.readFileSync(OUT, 'utf8'));
art.palette = JSON.parse(fs.readFileSync(palette_file, 'utf8'));
const notes: string[] = [];
for (const log of logs) {
    const raw = fs.readFileSync(log, 'utf8');
    const from = raw.indexOf('{'), to = raw.lastIndexOf('}');
    if (from < 0) { notes.push(`${log}: 아직 결과 없음`); continue; }
    for (const [id, grid] of Object.entries(JSON.parse(raw.slice(from, to + 1))) as [string, string[]][]) {
        const wrong = grid.filter((r) => r.length !== 16).length;
        const unknown = [...new Set(grid.join(''))].filter((c) => c !== '.' && !art.palette[c]);
        if (wrong || grid.length !== 16 || unknown.length) notes.push(`${id}: 줄 ${grid.length}개, 길이 틀림 ${wrong}줄, 모르는 색 ${unknown.join('') || '없음'}`);
        // 한두 칸 어긋난 줄은 잘라내거나 투명으로 채운다
        art.sprites[id] = Array.from({ length: 16 }, (_, y) => [...(grid[y] ?? '')].map((c) => (unknown.includes(c) ? '.' : c)).join('').padEnd(16, '.').slice(0, 16));
    }
}
art.sprites = Object.fromEntries(Object.entries(art.sprites).sort());
fs.writeFileSync(OUT, JSON.stringify(art) + '\n');
console.log(`스프라이트 ${Object.keys(art.sprites).length}장`, notes.length ? `\n${notes.join('\n')}` : '모두 정상');
