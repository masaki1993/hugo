import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { commerce } from '@/lib/commerce';
import { Media } from '@/components/Media';
import { PurchasePanel } from '@/components/PurchasePanel';
import { yen } from '@/lib/money';

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const set = await commerce().getSet((await params).handle);
  return set ? { title: set.title, description: set.description } : {};
}

export default async function ProductPage({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ purpose?: string }> }) {
  const { handle } = await params;
  const { purpose } = await searchParams;
  const c = commerce();
  const [set, flavors] = await Promise.all([c.getSet(handle), c.getFlavors()]);
  if (!set) notFound();
  return (
    <div className="wrap py-10">
      <nav aria-label="パンくず" className="note mb-6"><Link href="/products">セットを選ぶ</Link> ／ {set.title}</nav>
      <div className="grid gap-10 md:grid-cols-[1fr_1.1fr]">
        <div className="md:sticky md:top-24 md:self-start">
          <Media image={set.image} tone={set.tone} alt={set.title} ratio="4/3" className="rounded-xl md:hidden" />
          <Media image={set.image} tone={set.tone} alt={set.title} className="hidden rounded-xl md:block" />
        </div>
        <div>
          <span className={`tag ${set.type === 'choose' ? 'tag-ok' : 'tag-rose'}`}>{set.type === 'choose' ? '味を選べる' : 'お店におまかせ'}</span>
          <h1 className="mt-2 text-3xl">{set.title}</h1>
          <p className="mt-2 text-2xl font-bold">{yen(set.price)}<span className="note ml-1 font-normal">（税込・送料別）</span></p>
          <p className="mt-4 leading-loose">{set.description}</p>
          <ul className="note mt-4 list-disc space-y-1 pl-5">
            <li>1個 120ml・冷凍便でお届けします</li>
            <li>届いたら、すぐに冷凍庫（−18℃以下）へ入れてください</li>
            <li>フレーバーごとの種類別・原材料・アレルギー物質は<Link href="/flavors">フレーバーのページ</Link>にあります</li>
          </ul>
          <div className="mt-10">
            <PurchasePanel set={set} flavors={flavors} initialPurpose={purpose === 'gift' ? 'gift' : purpose === 'home' ? 'home' : null} />
          </div>
        </div>
      </div>
    </div>
  );
}
