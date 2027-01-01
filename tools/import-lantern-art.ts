/** Gemini 가 그린 등불 그림을 검사해 모은다. 실행: node tools/import-lantern-art.ts 결과1.json 결과2.json ... */
import fs from 'node:fs';
const OUT = 'src/client/lantern-art.json';
const palette = JSON.parse(fs.readFileSync('src/client/sprites.json', 'utf8')).palette;
const art: Record<string, string[]> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
for (const file of process.argv.slice(2)) {
    const raw = fs.readFileSync(file, 'utf8'), from = raw.indexOf('{'), to = raw.lastIndexOf('}');
    if (from < 0) { console.log(`${file}: 결과 없음`); continue; }
    for (const [id, grid] of Object.entries(JSON.parse(raw.slice(from, to + 1))) as [string, string[]][]) {
        const size = id.startsWith('boss_') ? 24 : 16;
        const wrong = grid.filter((r) => r.length !== size).length, unknown = [...new Set(grid.join(''))].filter((c) => c !== '.' && !palette[c]);
        if (wrong || grid.length !== size || unknown.length) console.log(`${id}: 줄 ${grid.length}개, 길이 틀림 ${wrong}줄, 모르는 색 ${unknown.join('') || '없음'}`);
        // 한두 칸 어긋난 줄은 잘라내거나 투명으로 채운다
        art[id] = Array.from({ length: size }, (_, y) => [...(grid[y] ?? '')].map((c) => (unknown.includes(c) ? '.' : c)).join('').padEnd(size, '.').slice(0, size));
    }
}
fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(art).sort())) + '\n');
console.log(`그림 ${Object.keys(art).length}장`);
