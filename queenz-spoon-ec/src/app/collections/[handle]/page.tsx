import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { commerce } from '@/lib/commerce';
import { SetCard } from '@/components/SetCard';
import { getCollection, inCollection, sortSets, type SortKey } from '@/lib/collections';

const SORTS: [SortKey, string][] = [['recommended', 'おすすめ順'], ['price-asc', '価格の安い順'], ['price-desc', '価格の高い順'], ['title', '名前順']];

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const c = getCollection((await params).handle);
  return c ? { title: c.title } : {};
}

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ sort?: string; stock?: string }> }) {
  const c = getCollection((await params).handle);
  if (!c) notFound();
  const { sort, stock } = await searchParams;
  const key = (SORTS.some(([k]) => k === sort) ? sort : 'recommended') as SortKey;
  const all = (await commerce().getSets()).filter((s) => inCollection(s, c));
  const items = sortSets(stock === 'in' ? all.filter((s) => s.available) : all, key);
  return (
    <div className="wrap py-10">
      <nav aria-label="パンくず" className="note mb-6"><Link href="/">HOME</Link> ／ {c.title}</nav>
      <h1 className="text-center">
        <span className="block font-[family-name:var(--font-latin)] text-4xl font-medium tracking-[0.14em]" lang="en">{c.en}</span>
        <span className="note mt-1 block font-[family-name:var(--font-sans)] font-normal">{c.title}</span>
      </h1>
      <form method="get" className="mt-8 flex flex-wrap items-end justify-between gap-4 border-y border-line py-3 text-sm">
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="stock" value="in" defaultChecked={stock === 'in'} className="h-5 w-5 accent-rose" />
          在庫ありのみ
        </label>
        <div className="flex items-center gap-2">
          <label htmlFor="sort">並び替え</label>
          <select id="sort" name="sort" defaultValue={key} className="input !min-h-10 !w-auto !py-1">
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm">適用</button>
        </div>
      </form>
      <p className="note mt-3" data-testid="count">{items.length}個の商品</p>
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4" role="list">
        {items.map((s) => <li key={s.id}><SetCard set={s} /></li>)}
      </ul>
    </div>
  );
}
