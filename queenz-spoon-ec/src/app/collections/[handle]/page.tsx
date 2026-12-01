import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { commerce } from '@/lib/commerce';
import { SetCard } from '@/components/SetCard';
import { CollectionFilters } from '@/components/CollectionFilters';
import { filterSets, getCollection, inCollection, sortSets, type SortKey } from '@/lib/collections';

const SORTS: [SortKey, string][] = [['recommended', 'おすすめ順'], ['price-asc', '価格の安い順'], ['price-desc', '価格の高い順'], ['title', '名前順']];

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const c = getCollection((await params).handle);
  return c ? { title: c.title } : {};
}

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ sort?: string; stock?: string; min?: string; max?: string }> }) {
  const c = getCollection((await params).handle);
  if (!c) notFound();
  const { sort, stock, min, max } = await searchParams;
  const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
  const minN = num(min);
  const maxN = num(max);
  const key = (SORTS.some(([k]) => k === sort) ? sort : 'recommended') as SortKey;
  const all = (await commerce().getSets()).filter((s) => inCollection(s, c));
  const items = sortSets(filterSets(all, { inStock: stock === 'in', min: minN, max: maxN }), key);
  return (
    <div className="wrap py-10">
      <nav aria-label="パンくず" className="note mb-6"><Link href="/">HOME</Link> ／ {c.title}</nav>
      <h1 className="text-center">
        <span className="block font-[family-name:var(--font-latin)] text-4xl font-medium tracking-[0.14em]" lang="en">{c.en}</span>
        <span className="note mt-1 block font-[family-name:var(--font-sans)] font-normal">{c.title}</span>
      </h1>
      <CollectionFilters sorts={SORTS} sort={key} stock={stock === 'in'} min={minN} max={maxN} />
      <p className="note mt-3" data-testid="count">{items.length}個の商品</p>
      {items.length === 0 && <p className="mt-6">条件に合う商品がありません。</p>}
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4" role="list">
        {items.map((s) => <li key={s.id}><SetCard set={s} /></li>)}
      </ul>
    </div>
  );
}
