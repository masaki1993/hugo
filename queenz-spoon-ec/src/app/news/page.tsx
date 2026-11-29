import type { Metadata } from 'next';
import { getNews, newsAnchor } from '@/lib/content';

export const metadata: Metadata = { title: 'お知らせ' };

export default async function News() {
  const items = await getNews();
  return (
    <div className="wrap max-w-3xl py-12">
      <h1 className="text-center font-[family-name:var(--font-latin)] text-4xl font-medium tracking-[0.14em]"><span lang="en">News</span><span className="sr-only">お知らせ</span></h1>
      <ul className="mt-10 divide-y divide-line border-y border-line" role="list">
        {items.map((n, i) => (
          <li key={n.date + n.title} id={newsAnchor(items, i)} className="scroll-mt-40 py-6">
            <time dateTime={n.date} className="note">{n.date.replace(/-/g, '.')}</time>
            <h2 className="mt-1 text-lg">{n.title}</h2>
            <p className="mt-2 text-sm leading-loose">{n.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
