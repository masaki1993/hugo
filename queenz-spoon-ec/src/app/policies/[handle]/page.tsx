import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { storefront, storefrontConfig } from '@/lib/shopify/storefront';
import { adminConfigured, shopPolicy } from '@/lib/shopify/admin';
import { deliveryRules } from '@/lib/delivery';

// ポリシーは Shopify の管理画面（設定 → ポリシー）が正本。
// - プライバシーポリシー・利用規約・配送ポリシー：Storefront API の shop から読む
// - 特定商取引法に基づく表記：Storefront API に項目がないため、サーバー側で Admin API（shopPolicies の LEGAL_NOTICE）から読む
// 1時間ごとに取り直す。Shopify につないでいて読めなかったときは、ログに出して失敗にする（作り置きの前の版を配り続け、下書きを本番に出さない）。
// 下書きの見出しを出すのは、デモモードと、Shopify 側に本文がまだ登録されていないときだけ。

export const revalidate = 3600;

const POLICIES: Record<string, { title: string; field?: string; adminType?: 'LEGAL_NOTICE' }> = {
  'legal-notice': { title: '特定商取引法に基づく表記', adminType: 'LEGAL_NOTICE' },
  'privacy-policy': { title: 'プライバシーポリシー', field: 'privacyPolicy' },
  'terms-of-service': { title: '利用規約', field: 'termsOfService' },
  'shipping-policy': { title: '配送について', field: 'shippingPolicy' },
  'refund-policy': { title: '返品・交換について', field: 'refundPolicy' },
};

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const p = Object.hasOwn(POLICIES, handle) ? POLICIES[handle] : undefined;
  return p ? { title: p.title } : {};
}

export function generateStaticParams() {
  return Object.keys(POLICIES).map((handle) => ({ handle }));
}

const DRAFT: Record<string, string[]> = {
  'legal-notice': ['販売業者', '運営統括責任者', '所在地', '電話番号', 'メールアドレス', '販売価格（各商品ページに税込で表示）', '商品代金以外の必要料金（送料・ギフト包装料）', 'お支払い方法・時期', '商品の引き渡し時期', '返品・交換（食品のため、お客様都合の返品はお受けできません。不良品の場合の対応）'],
  'privacy-policy': ['取得する情報', '利用目的', '第三者提供', '委託（決済・配送）', 'お問い合わせ窓口'],
  'terms-of-service': ['適用', '会員', 'ご注文と契約の成立', 'お支払い', 'お届け', '免責', '準拠法・管轄'],
  'refund-policy': ['食品のため、お客様のご都合による返品・交換はお受けできません', '届いた商品に不備があった場合（溶けていた・破損・内容の違い）は、到着から2日以内に写真を添えてご連絡ください', '確認のうえ、再送または返金で対応します'],
  'shipping-policy': [`冷凍便（−18℃以下）でお届けします`, `ご注文から最短${deliveryRules.prepDays}営業日で出荷（${deliveryRules.cutoffHour}時以降のご注文は翌日扱い）`, `お届け日は${deliveryRules.maxDaysAhead}日先まで指定できます`, '離島など一部の地域へはお届けできません', '届いたらすぐに冷凍庫へ入れてください'],
};

export default async function Policy({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  // 一覧にあるハンドルだけ（'constructor' などの既定の項目名を、ポリシーとして扱わない）
  const p = Object.hasOwn(POLICIES, handle) ? POLICIES[handle] : undefined;
  if (!p) notFound();
  let body: string | null = null;
  try {
    if (p.adminType && adminConfigured()) {
      body = await shopPolicy(p.adminType);
    } else if (p.field && storefrontConfig()) {
      const d = await storefront<{ shop: Record<string, { body: string } | null> }>(`query { shop { ${p.field} { body } } }`, {}, { revalidate: 3600, tags: ['policies'] });
      body = d.shop[p.field]?.body ?? null;
    }
    // Shopify につないでいるのに本文が取れないのは設定もれ（特定商取引法の表記は Admin API のトークンが要る）。下書きのまま公開しないよう、必ずログに残す
    if (storefrontConfig() && !body) console.error(`ポリシー「${p.title}」の本文がありません。Shopify の設定 → ポリシーと、SHOPIFY_ADMIN_TOKEN（read_legal_policies）を確認してください`);
  } catch (e) {
    // 法定表記が出ないのは重大なので、必ずログに残す
    console.error(`ポリシー「${p.title}」を取得できませんでした`, e);
    // Shopify につないでいるときは、失敗したまま下書きを出さない。失敗にすれば、作り置きの前の版（正しい本文）がそのまま配られ続ける
    if (storefrontConfig()) throw e;
  }
  return (
    <div className="wrap max-w-3xl py-12">
      <h1 className="text-3xl">{p.title}</h1>
      {body ? (
        <div className="prose-qs mt-8 text-sm" dangerouslySetInnerHTML={{ __html: body }} />
      ) : (
        <div className="mt-8 text-sm">
          <p className="tag tag-rose">下書き：Shopify の管理画面（設定 → ポリシー）で本文を登録すると、ここに表示されます</p>
          <ul className="mt-6 list-disc space-y-1 pl-5">{(DRAFT[handle] ?? []).map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
