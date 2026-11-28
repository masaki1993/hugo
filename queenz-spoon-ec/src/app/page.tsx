import Link from 'next/link';
import { commerce } from '@/lib/commerce';
import { SetCard } from '@/components/SetCard';
import { Media } from '@/components/Media';
import { site } from '@/lib/site';

export default async function Home() {
  const c = commerce();
  const [sets, flavors] = await Promise.all([c.getSets(), c.getFlavors()]);
  return (
    <>
      <section className="relative overflow-hidden" aria-labelledby="hero-title">
        <Media tone="milk" alt="キービジュアル：ジェラートとお店の箱" ratio="auto" className="absolute inset-0 h-full" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/55 via-ink/20 to-transparent" aria-hidden="true" />
        <div className="wrap relative flex min-h-[72svh] flex-col justify-end py-16 text-white md:min-h-[78vh]">
          <p className="eyebrow !text-white">Online Shop</p>
          <h1 id="hero-title" className="mt-2 text-3xl leading-snug drop-shadow md:text-5xl">おうちにも、<br />ひとさじの元気を。</h1>
          <p className="mt-4 max-w-md drop-shadow">お店で仕込んだジェラートを、冷凍便でお届けします。素材は濃く、口当たりはふわりと。</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/products?purpose=home" className="btn">自宅用に選ぶ</Link>
            <Link href="/products?purpose=gift" className="btn btn-ghost !border-white !text-white hover:!bg-white hover:!text-rose-deep">ギフトで贈る</Link>
          </div>
        </div>
      </section>

      <section className="wrap py-16" aria-labelledby="purpose-title">
        <h2 id="purpose-title" className="text-2xl">どちらで選びますか？</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Link href="/products?purpose=home" className="card block p-6 no-underline hover:border-rose">
            <p className="eyebrow">For Home</p>
            <h3 className="text-xl">自宅用</h3>
            <p className="mt-2 text-sm text-ink-soft">好きな味を選んで、ご自宅に。届いたらすぐ冷凍庫へ。</p>
          </Link>
          <Link href="/products?purpose=gift" className="card block p-6 no-underline hover:border-rose">
            <p className="eyebrow">For Gift</p>
            <h3 className="text-xl">ギフト</h3>
            <p className="mt-2 text-sm text-ink-soft">熨斗・ギフト包装・メッセージカードに対応。金額のわかる明細は入れません。</p>
          </Link>
        </div>
      </section>

      <section className="bg-paper py-16" aria-labelledby="sets-title">
        <div className="wrap">
          <p className="eyebrow">Sets</p>
          <h2 id="sets-title" className="text-2xl">セットを選ぶ</h2>
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4" role="list">
            {sets.map((s) => <li key={s.id}><SetCard set={s} /></li>)}
          </ul>
        </div>
      </section>

      <section className="wrap py-16" aria-labelledby="arrive-title">
        <p className="eyebrow">Delivery</p>
        <h2 id="arrive-title" className="text-2xl">冷凍便で、お届けします</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3" role="list">
          {[
            ['01', '日時を選べる', 'カートで都道府県を選ぶと、お届けできる日と時間帯、送料の目安がわかります。'],
            ['02', '冷凍便で届く', 'ジェラートは温度の変化に弱いので、すべて冷凍便（−18℃以下）でお送りします。'],
            ['03', '届いたらすぐ冷凍庫へ', '少し置いてやわらかくなったら食べごろ。お店と同じ、ふわりとした口当たりに。'],
          ].map(([n, t, d]) => (
            <li key={n} className="border-t border-ink pt-4">
              <span className="font-[family-name:var(--font-latin)] text-3xl italic text-rose">{n}</span>
              <h3 className="mt-2 text-lg">{t}</h3>
              <p className="mt-1 text-sm text-ink-soft">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-paper py-16" aria-labelledby="flavors-title">
        <div className="wrap">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Flavors</p>
              <h2 id="flavors-title" className="text-2xl">いま選べるフレーバー</h2>
            </div>
            <Link href="/flavors" className="text-sm">すべて見る</Link>
          </div>
          <ul className="mt-8 grid grid-cols-3 gap-4 md:grid-cols-6" role="list">
            {flavors.map((f) => (
              <li key={f.id}>
                <Link href={`/flavors#${f.handle}`} className="block no-underline">
                  <Media image={f.image} tone={f.tone} alt={f.title} ratio="1/1" className="rounded-full" />
                  <p className="mt-2 text-center text-sm">{f.title}</p>
                  {!f.available && <p className="note text-center">在庫切れ</p>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="wrap py-16" aria-labelledby="brand-title">
        <div className="grid items-center gap-8 md:grid-cols-2">
          <Media tone="chestnut" alt="和栗をひとつずつ手でくり抜く様子" ratio="4/3" className="rounded-lg" />
          <div>
            <p className="eyebrow">Our Story</p>
            <h2 id="brand-title" className="text-2xl">素材は産地から。<br />あとは、手間を惜しまない。</h2>
            <p className="mt-4 text-sm leading-loose">たとえば和栗は、追熟させ、蒸して、ひとつずつ手でくり抜き、香りを閉じ込めたピューレにしてから仕込みます。頑張るすべての女性に、食べて元気になれる一杯を。</p>
            <div className="mt-6 flex flex-wrap gap-4 text-sm">
              <Link href="/about">ブランドについて</Link>
              {site.homepageUrl && <a href={site.homepageUrl}>ホームページを見る</a>}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
