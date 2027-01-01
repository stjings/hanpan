import { marked } from 'marked';

const FILES = import.meta.glob('../../content/{log,notes}/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export interface doc { kind: string; slug: string; title: string; summary: string; body: string }

/** 글의 첫 줄은 제목(#), 그다음 인용(>)은 목록에 보일 요약으로 쓴다 */
const DOCS: doc[] = Object.entries(FILES).map(([path, raw]) => {
    const [, kind, slug] = path.match(/(log|notes)\/(.+)\.md$/)!;
    return { kind, slug, title: raw.match(/^# (.+)$/m)?.[1] ?? slug, summary: raw.match(/^> (.+)$/m)?.[1] ?? '', body: raw };
});
export const docs_of = (kind: string) => DOCS.filter((d) => d.kind === kind).sort((a, b) => (kind === 'log' ? b.slug.localeCompare(a.slug) : a.slug.localeCompare(b.slug)));
const NAMES: Record<string, string[]> = { log: ['제작 일지', '무엇을 왜 만들었고 어디서 막혔는지 남긴 기록'], notes: ['지식 노트', '이 게임에 실제로 쓰인 기술과 말을 풀어 쓴 글'] };

export function doc_list({ kind }: { kind: string }) {
    return <section class="narrow"><h1>{NAMES[kind][0]}</h1><p>{NAMES[kind][1]}</p>
        <ul class="doc_list">{docs_of(kind).map((d) => <li key={d.slug}><a href={`/${kind}/${d.slug}`}><b>{d.title}</b><span>{d.summary}</span></a></li>)}</ul></section>;
}
export function doc_page({ kind, slug }: { kind: string; slug: string }) {
    const d = DOCS.find((x) => x.kind === kind && x.slug === slug);
    if (!d) return <section class="narrow"><h1>글을 찾지 못했어요</h1><p><a href={`/${kind}`}>{NAMES[kind][0]} 목록으로</a></p></section>;
    return <article class="narrow prose"><p><a href={`/${kind}`}>← {NAMES[kind][0]}</a></p><div dangerouslySetInnerHTML={{ __html: marked.parse(d.body) as string }} /></article>;
}
