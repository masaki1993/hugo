import Link from 'next/link';
import { commerce } from '@/lib/commerce';
import { SetCard } from '@/components/SetCard';
import { Media } from '@/components/Media';
import { HeroSlider, type Slide } from '@/components/HeroSlider';
import { Newsletter } from '@/components/Newsletter';
import { getCollection, inCollection, sizeCollections } from '@/lib/collections';
import { getNews, newsAnchor } from '@/lib/content';
import { site } from '@/lib/site';

const SLIDES: Slide[] = [
  { tone: 'milk', eyebrow: 'Online Shop', title: 'おうちにも、\nひとさじの元気を。', text: 'お店で仕込んだジェラートを、冷凍便でお届けします。', href: '/collections/all', cta: '商品を見る', alt: 'ジェラートとお店の箱' },
  { tone: 'chestnut', eyebrow: 'Seasonal', title: '季節の味を、\nおまかせで。', text: 'その時期いちばんおいしいフレーバーを中心に、お店が詰め合わせます。', href: '/collections/omakase', cta: 'おまかせセット', alt: '季節のおまかせセット' },
  { tone: 'berry', eyebrow: 'Gift', title: '内祝いや、\nお返しに。', text: '熨斗と名入れ、メッセージに対応。金額のわかる明細は同梱しません。', href: '/collections/gift', cta: '内祝ギフト', alt: '内祝ギフトセット' },
];

export default async function Home() {
  const [sets, news] = await Promise.all([commerce().getSets(), getNews()]);
  return (
    <>
      <HeroSlider slides={SLIDES} />

      {(() => {
        const c = getCollection('limited');
        const items = c ? sets.filter((s) => inCollection(s, c)).slice(0, 6) : [];
        if (!c || !items.length) return null;
        return (
          <section className="bg-rose-soft/50 py-14" aria-labelledby="sec-limited">
            <div className="wrap">
              <h2 id="sec-limited" className="text-center">
                <span className="block font-[family-name:var(--font-latin)] text-3xl font-medium tracking-[0.14em]" lang="en">Seasonal</span>
                <span className="note mt-1 block font-[family-name:var(--font-sans)] font-normal">季節のフレーバーが入った、数量限定のセット</span>
              </h2>
              <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3" role="list">
                {items.map((s) => <li key={s.id}><SetCard set={s} /></li>)}
              </ul>
              <p className="mt-8 text-center"><Link href="/collections/limited" className="btn btn-ghost btn-sm">商品をもっとみる</Link></p>
            </div>
          </section>
        );
      })()}

      {sizeCollections.map((c, n) => {
        const items = sets.filter((s) => inCollection(s, c)).slice(0, 5);
        if (!items.length) return null;
        return (
          <section key={c.handle} className={`py-14 ${n % 2 ? 'bg-paper' : ''}`} aria-labelledby={`sec-${c.handle}`}>
            <div className="wrap">
              <h2 id={`sec-${c.handle}`} className="text-center">
                <span className="block font-[family-name:var(--font-latin)] text-3xl font-medium tracking-[0.14em]" lang="en">{c.en}</span>
                <span className="note mt-1 block font-[family-name:var(--font-sans)] font-normal">{c.title}</span>
              </h2>
              <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-5" role="list">
                {items.map((s) => <li key={s.id}><SetCard set={s} /></li>)}
              </ul>
              <p className="mt-8 text-center"><Link href={`/collections/${c.handle}`} className="btn btn-ghost btn-sm">商品をもっとみる</Link></p>
            </div>
          </section>
        );
      })}

      <section className="wrap py-14" aria-labelledby="news-title">
        <h2 id="news-title" className="text-center font-[family-name:var(--font-latin)] text-3xl font-medium tracking-[0.14em]" lang="en">News</h2>
        <ul className="mx-auto mt-6 max-w-2xl divide-y divide-line border-y border-line" role="list">
          {news.slice(0, 5).map((n, i) => (
            <li key={n.date + n.title}>
              <Link href={`/news#${newsAnchor(news, i)}`} className="grid gap-1 py-4 no-underline hover:text-rose sm:grid-cols-[7em_1fr]">
                <time dateTime={n.date} className="note">{n.date.replace(/-/g, '.')}</time>
                <span>{n.title}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center"><Link href="/news" className="text-sm">もっと見る</Link></p>
      </section>

      <section className="bg-paper py-14" aria-labelledby="about-title">
        <div className="wrap grid items-center gap-8 md:grid-cols-2">
          <Media tone="chestnut" alt="和栗をひとつずつ手でくり抜く様子" ratio="4/3" />
          <div>
            <p className="eyebrow" lang="en">About</p>
            <h2 id="about-title" className="text-2xl">素材は産地から。<br />あとは、手間を惜しまない。</h2>
            <p className="mt-4 text-sm leading-loose">たとえば和栗は、追熟させ、蒸して、ひとつずつ手でくり抜き、香りを閉じ込めたピューレにしてから仕込みます。頑張るすべての女性に、食べて元気になれる一杯を。</p>
            <p className="mt-6 flex flex-wrap gap-4 text-sm">
              <Link href="/about" className="btn btn-ghost btn-sm">くわしくはこちら</Link>
              {site.homepageUrl && <a href={site.homepageUrl} className="self-center">ホームページを見る</a>}
            </p>
          </div>
        </div>
      </section>

      <section className="wrap max-w-xl py-14" aria-labelledby="nl-title">
        <h2 id="nl-title" className="text-center font-[family-name:var(--font-latin)] text-3xl font-medium tracking-[0.14em]" lang="en">Newsletter</h2>
        <div className="mt-6"><Newsletter id="home-nl" /></div>
      </section>
    </>
  );
}
