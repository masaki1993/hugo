import type { Metadata } from 'next';
import Link from 'next/link';
import { commerce } from '@/lib/commerce';
import { Media } from '@/components/Media';

export const metadata: Metadata = { title: 'フレーバー', description: 'フレーバーごとの種類別・原材料・アレルギー物質・内容量・保存方法。' };

function Meter({ label, v }: { label: string; v?: number }) {
  if (!v) return null;
  return (
    <span className="flex items-center gap-2" role="img" aria-label={`${label} 5段階中${v}`}>
      <span className="note w-8" aria-hidden="true">{label}</span>
      <span className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => <i key={i} className={`h-2.5 w-2.5 rounded-full border ${i <= v ? 'border-rose bg-rose' : 'border-ink-soft'}`} />)}
      </span>
    </span>
  );
}

export default async function Flavors() {
  const flavors = await commerce().getFlavors();
  return (
    <div className="wrap py-12">
      <h1 className="text-3xl">フレーバー</h1>
      <p className="mt-3 max-w-2xl text-sm leading-loose">選べるセットに入れられる味の一覧です。季節のフレーバーは入れ替わりが早いため、なくなり次第終了します。アレルギーが心配な方は、ご購入前にお問い合わせください。</p>
      <ul className="mt-10 space-y-6" role="list">
        {flavors.map((f) => (
          <li key={f.id} id={f.handle} className="card grid scroll-mt-44 gap-6 p-5 md:grid-cols-[200px_1fr]">
            <Media image={f.image} tone={f.tone} alt={f.title} ratio="1/1" className="rounded-lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl">{f.title}</h2>
                {f.titleEn && <span className="font-[family-name:var(--font-latin)] italic text-ink-soft" lang="en">{f.titleEn}</span>}
                {f.seasonal && <span className="tag tag-rose">季節</span>}
                {!f.available && <span className="tag">在庫切れ</span>}
              </div>
              <p className="mt-2 text-sm leading-loose">{f.description}</p>
              <div className="mt-3 flex flex-wrap gap-6"><Meter label="濃さ" v={f.rich} /><Meter label="甘さ" v={f.sweet} /></div>
              <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[8em_1fr]">
                <dt className="text-ink-soft">種類別</dt><dd>{f.kind}</dd>
                <dt className="text-ink-soft">原材料</dt><dd>{f.ingredients}</dd>
                <dt className="text-ink-soft">アレルギー物質</dt><dd>{f.allergens.join('、') || 'なし'}</dd>
                <dt className="text-ink-soft">内容量</dt><dd>{f.volume}</dd>
                <dt className="text-ink-soft">保存方法</dt><dd>{f.storage}</dd>
                {f.bestBefore && <><dt className="text-ink-soft">期限</dt><dd>{f.bestBefore}</dd></>}
              </dl>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-10"><Link href="/collections/all" className="btn">商品を見る</Link></p>
    </div>
  );
}
