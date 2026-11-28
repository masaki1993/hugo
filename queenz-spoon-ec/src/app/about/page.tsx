import type { Metadata } from 'next';
import Link from 'next/link';
import { Media } from '@/components/Media';
import { site } from '@/lib/site';

export const metadata: Metadata = { title: 'ブランドについて' };

export default function About() {
  return (
    <div className="wrap max-w-3xl py-12">
      <p className="eyebrow">Our Story</p>
      <h1 className="text-3xl">ひとさじで、明日も頑張れる。</h1>
      <Media tone="berry" alt="お店とジェラート" ratio="16/9" className="mt-8 rounded-xl" />
      <div className="prose-qs mt-8">
        <p>仕事に、子育てに、学びに。毎日を一生懸命に生きるすべての女性を、私たちは「クイーン」と呼んでいます。ひとさじ口に運んだら、すこし元気になって「明日も頑張ろう」と思える。Queen&apos;z Spoon は、そんな一杯をつくっています。</p>
        <h2>素材は産地から。あとは、手間を惜しまない。</h2>
        <p>素材のほとんどは、産地から直接届けていただいています。和栗は、追熟させ、蒸して、ひとつずつ手でくり抜き、香りを閉じ込めたピューレにしてからジェラートに。市販の冷凍ピューレを使えばずっと短く済む工程に、私たちは時間をかけます。</p>
        <h2>濃いのに、ふわり。</h2>
        <p>素材の味はしっかり濃く、口当たりはふわっと軽く。冷たすぎず、甘すぎず。毎日の仕込みは、レシピと手順を受け継いだお店のスタッフが、ひとつずつ丁寧に行っています。</p>
        <h2>ご自宅でおいしく食べるには</h2>
        <ul>
          <li>届いたら、すぐに冷凍庫（−18℃以下）へ。</li>
          <li>食べる前に少し置いて、表面がやわらかくなったら食べごろです。</li>
          <li>一度溶けたものを再び凍らせると、口当たりが変わります。</li>
        </ul>
      </div>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link href="/collections/all" className="btn">商品を見る</Link>
        {site.homepageUrl && <a href={site.homepageUrl} className="btn btn-ghost">ホームページを見る</a>}
      </div>
    </div>
  );
}
