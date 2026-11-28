import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { storefront, storefrontConfig } from '@/lib/shopify/storefront';
import { deliveryRules } from '@/lib/delivery';

// 特定商取引法に基づく表記・プライバシーポリシー・利用規約・配送ポリシーは Shopify のポリシー（管理画面の「ポリシー」）が正本。
// Shopify 接続時はそこから読み込み、デモでは下書きの見出しだけを出す。

const POLICIES: Record<string, { title: string; field: string }> = {
  'legal-notice': { title: '特定商取引法に基づく表記', field: 'legalNoticePolicy' },
  'privacy-policy': { title: 'プライバシーポリシー', field: 'privacyPolicy' },
  'terms-of-service': { title: '利用規約', field: 'termsOfService' },
  'shipping-policy': { title: '配送について', field: 'shippingPolicy' },
};

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const p = POLICIES[(await params).handle];
  return p ? { title: p.title } : {};
}

export function generateStaticParams() {
  return Object.keys(POLICIES).map((handle) => ({ handle }));
}

const DRAFT: Record<string, string[]> = {
  'legal-notice': ['販売業者', '運営統括責任者', '所在地', '電話番号', 'メールアドレス', '販売価格（各商品ページに税込で表示）', '商品代金以外の必要料金（送料・ギフト包装料）', 'お支払い方法・時期', '商品の引き渡し時期', '返品・交換（食品のため、お客様都合の返品はお受けできません。不良品の場合の対応）'],
  'privacy-policy': ['取得する情報', '利用目的', '第三者提供', '委託（決済・配送）', 'お問い合わせ窓口'],
  'terms-of-service': ['適用', '会員', 'ご注文と契約の成立', 'お支払い', 'お届け', '免責', '準拠法・管轄'],
  'shipping-policy': [`冷凍便（−18℃以下）でお届けします`, `ご注文から最短${deliveryRules.prepDays}営業日で出荷（${deliveryRules.cutoffHour}時以降のご注文は翌日扱い）`, `お届け日は${deliveryRules.maxDaysAhead}日先まで指定できます`, '離島など一部の地域へはお届けできません', '届いたらすぐに冷凍庫へ入れてください'],
};

export default async function Policy({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const p = POLICIES[handle];
  if (!p) notFound();
  let body: string | null = null;
  if (storefrontConfig()) {
    const d = await storefront<{ shop: Record<string, { body: string } | null> }>(`query { shop { ${p.field} { body } } }`, {}, { cache: 'force-cache' }).catch(() => null);
    body = d?.shop[p.field]?.body ?? null;
  }
  return (
    <div className="wrap max-w-3xl py-12">
      <h1 className="text-3xl">{p.title}</h1>
      {body ? (
        <div className="prose-qs mt-8 text-sm" dangerouslySetInnerHTML={{ __html: body }} />
      ) : (
        <div className="mt-8 text-sm">
          <p className="tag tag-rose">下書き：Shopify の管理画面（設定 → ポリシー）で本文を登録すると、ここに表示されます</p>
          <ul className="mt-6 list-disc space-y-1 pl-5">{DRAFT[handle].map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
