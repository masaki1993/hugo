import type { Metadata } from 'next';
import Link from 'next/link';
import { commerce } from '@/lib/commerce';
import { SetCard } from '@/components/SetCard';

export const metadata: Metadata = { title: 'セットを選ぶ' };

export default async function Products({ searchParams }: { searchParams: Promise<{ purpose?: string }> }) {
  const { purpose: p } = await searchParams;
  const purpose = p === 'gift' ? 'gift' : p === 'home' ? 'home' : undefined;
  const sets = await commerce().getSets();
  const groups = [
    { type: 'choose' as const, title: '味を選べるセット', lead: '好きなフレーバーを自分で選べます。同じ味をいくつ選んでも構いません。' },
    { type: 'omakase' as const, title: 'お店におまかせのセット', lead: 'その時期いちばんおいしい味を中心に、お店が詰め合わせます。' },
  ];
  return (
    <div className="wrap py-12">
      <h1 className="text-3xl">セットを選ぶ</h1>
      <div className="mt-6 inline-flex rounded-full border border-line bg-white p-1" role="group" aria-label="用途">
        {[
          ['home', '自宅用'],
          ['gift', 'ギフト'],
        ].map(([k, label]) => (
          <Link
            key={k}
            href={`/products?purpose=${k}`}
            aria-current={purpose === k ? 'true' : undefined}
            className={`rounded-full px-5 py-2 text-sm no-underline ${purpose === k ? 'bg-ink text-white' : 'hover:text-rose'}`}
          >
            {label}
          </Link>
        ))}
      </div>
      {purpose === 'gift' && <p className="note mt-3">ギフトは、カートで熨斗・包装・メッセージを選べます。金額のわかる明細は同梱しません。</p>}
      {groups.map((g) => (
        <section key={g.type} className="mt-12" aria-labelledby={`g-${g.type}`}>
          <h2 id={`g-${g.type}`} className="text-xl">{g.title}</h2>
          <p className="note mt-1">{g.lead}</p>
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4" role="list">
            {sets.filter((s) => s.type === g.type).map((s) => <li key={s.id}><SetCard set={s} purpose={purpose} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
