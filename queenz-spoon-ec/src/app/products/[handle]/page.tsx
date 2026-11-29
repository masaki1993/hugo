import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { commerce } from '@/lib/commerce';
import { Gallery, type GalleryItem } from '@/components/Gallery';
import { Media } from '@/components/Media';
import { PurchasePanel } from '@/components/PurchasePanel';
import { RecentlyViewed } from '@/components/RecentlyViewed';
import { breadcrumbCollections } from '@/lib/collections';
import { yen } from '@/lib/money';
import { site } from '@/lib/site';

// 商品ページは作り置きして配る（60秒ごと、または商品・在庫の Webhook で作り直す）。在庫はカートに入れるときにもう一度確かめる
export const revalidate = 60;
export async function generateStaticParams() {
  return (await commerce().getSets().catch(() => [])).map((s) => ({ handle: s.handle }));
}

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const set = await commerce().getSet((await params).handle);
  return set ? { title: set.title, description: set.description, alternates: { canonical: `/products/${set.handle}` } } : {};
}

const SHOTS = ['セットの全体', '箱と同梱のフレーバーガイド', '配送用の箱', 'カップ'];

export default async function ProductPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const c = commerce();
  const [set, flavors] = await Promise.all([c.getSet(handle), c.getFlavors()]);
  if (!set) notFound();
  const crumbs = breadcrumbCollections(set);
  const gallery: GalleryItem[] = set.images?.length
    ? set.images.map((image, i) => ({ image, tone: set.tone, alt: `${set.title} 写真${i + 1}`, label: `写真 ${i + 1}` }))
    : SHOTS.map((label, i) => ({ tone: (['milk', 'store', 'caramel'] as const)[i - 1] ?? set.tone, alt: `${set.title}：${label}`, label }));
  // このセットに入るフレーバー（選べるセットは、選べる味の一覧）
  const included = set.type === 'omakase' ? (set.fixedFlavors ?? []).map((ff) => ({ flavor: flavors.find((f) => f.handle === ff.handle), quantity: ff.quantity })).filter((x) => x.flavor) : flavors.map((f) => ({ flavor: f, quantity: 0 }));
  // 内容量は、このセットに入るフレーバーのもの（全部同じならその値、違えば併記）
  const volume = [...new Set(included.map((x) => x.flavor!.volume).filter(Boolean))].join('／');
  // 検索結果に価格と在庫を出すための構造化データ（Product）
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: set.title,
    description: set.description,
    sku: set.handle,
    brand: { '@type': 'Brand', name: site.name },
    ...(set.images?.length ? { image: set.images.map((im) => im.url) } : {}),
    offers: { '@type': 'Offer', url: `${site.url}/products/${set.handle}`, priceCurrency: 'JPY', price: set.price, availability: `https://schema.org/${set.available ? 'InStock' : 'OutOfStock'}` },
  };
  return (
    <div className="wrap py-8 pb-32 md:pb-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <nav aria-label="パンくず" className="note mb-6">
        <Link href="/">HOME</Link>
        {crumbs.map((cr) => <span key={cr.handle}> ／ <Link href={`/collections/${cr.handle}`}>{cr.title}</Link></span>)}
        <span> ／ {set.title}</span>
      </nav>
      <div className="grid gap-10 md:grid-cols-2">
        <div className="md:sticky md:top-44 md:self-start"><Gallery items={gallery} /></div>
        <div>
          <h1 className="text-2xl text-rose-deep md:text-3xl">{set.title}</h1>
          <p className="mt-4 text-sm leading-loose">{set.description}</p>
          {set.type === 'omakase' && (
            <p className="mt-3 text-sm font-bold leading-loose text-rose" data-testid="flavor-line">
              {included.map((x) => `「${x.flavor!.title}」`).join('')}のセットです。
            </p>
          )}
          <ul className="note mt-4 space-y-0.5">
            <li>※写真はイメージです。</li>
            <li>※冷凍便でお届けします。届いたら、すぐに冷凍庫（−18℃以下）へ入れてください。</li>
            {set.type === 'omakase' && !set.tags.includes('classic') && !set.tags.includes('gift') && <li>※中身は時期によって入れ替わります。お届けした中身は、マイページの注文履歴に残ります。</li>}
          </ul>
          <p className="mt-4 text-sm">内容量：{volume ? `${volume}×${set.size}` : `${set.size}個入り`}</p>
          <p className="mt-3"><a href="#include-flavor" className="inline-flex min-h-11 items-center gap-2 border border-line bg-white px-4 text-sm no-underline hover:border-rose">{set.type === 'choose' ? '選べるフレーバーはこちら' : '含まれているフレーバーはこちら'}<span aria-hidden="true">⌄</span></a></p>
          <p className="mt-6 text-2xl"><span className="text-base">¥</span>{yen(set.price).slice(1)}<span className="note ml-1">（税込）</span></p>
          <div className="mt-6"><PurchasePanel set={set} flavors={flavors} /></div>

          <div className="mt-6 border border-line p-4 text-sm leading-relaxed">
            <p>ご希望により、熨斗（名入れ）とメッセージカードをお付けします。カートの「ギフトの指定」でお選びください。ギフトには、金額のわかる明細を同梱しません。</p>
          </div>
          <section className="mt-8 border-t border-line pt-5" aria-labelledby="ship-title">
            <h2 id="ship-title" className="text-base">送料について</h2>
            <p className="mt-2 text-sm leading-loose">送料は、お届け先の地域とセットの数で決まります。カートで都道府県を選ぶと、送料の目安とお届けできる日が表示されます。<Link href="/guide#shipping">送料の一覧を見る</Link></p>
          </section>
          <section className="mt-6 border-t border-line pt-5" aria-labelledby="pay-title">
            <h2 id="pay-title" className="text-base">お支払いについて</h2>
            <p className="mt-2 text-sm leading-loose">クレジットカード・Apple Pay・Google Pay・Shop Pay がご利用いただけます。<Link href="/guide#payment">くわしく見る</Link></p>
          </section>
        </div>
      </div>

      <section id="include-flavor" className="mt-16 scroll-mt-44" aria-labelledby="include-title">
        <h2 id="include-title" className="text-center text-xl">{set.type === 'choose' ? '選べるフレーバー' : '含まれているフレーバー'}</h2>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" role="list">
          {included.map(({ flavor: f, quantity }) => (
            <li key={f!.handle} className="flex gap-4">
              <Media image={f!.image} tone={f!.tone} alt={f!.title} ratio="1/1" sizes="96px" className="!h-24 !w-24 flex-shrink-0 self-start rounded-full" />
              <div className="min-w-0">
                <p><span className={`tag ${f!.seasonal ? 'tag-rose' : ''}`}>{f!.seasonal ? '季節限定' : '定番'}</span>{quantity > 0 && <span className="note ml-2">× {quantity}</span>}{!f!.available && <span className="tag ml-2">在庫切れ</span>}</p>
                {f!.titleEn && <p className="mt-1 font-[family-name:var(--font-latin)] italic text-ink-soft" lang="en">{f!.titleEn}</p>}
                <h3 className="text-base">{f!.title}</h3>
                <p className="mt-1 text-xs leading-relaxed">{f!.description}</p>
                <p className="note mt-1">【特定原材料】{f!.allergens.join('・') || 'なし'}／{f!.kind}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="note mt-6 text-center">原材料・保存方法は<Link href="/flavors">フレーバーについて</Link>をご覧ください。</p>
      </section>

      <RecentlyViewed current={{ handle: set.handle, title: set.title, price: yen(set.price), tone: set.tone, image: set.image?.url }} />
    </div>
  );
}
