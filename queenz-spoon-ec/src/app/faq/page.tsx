import type { Metadata } from 'next';
import Link from 'next/link';
import { deliveryRules } from '@/lib/delivery';

export const metadata: Metadata = { title: 'よくある質問' };

const FAQ: { q: string; a: React.ReactNode }[] = [
  { q: 'いつ届きますか？', a: <>ご注文から最短{deliveryRules.prepDays}営業日で出荷します（{deliveryRules.cutoffHour}時を過ぎたご注文は翌日の扱い）。お届けできる日は、カートで都道府県を選ぶと表示されます。{deliveryRules.maxDaysAhead}日先まで指定できます。</> },
  { q: '日時は指定できますか？', a: <>カートでお届け希望日と時間帯（{deliveryRules.timeSlots.map((t) => t.label).join('・')}）を選べます。</> },
  { q: '送料はいくらですか？', a: <>冷凍便の送料は、お届け先の地域とセットの数で決まります。カートで都道府県を選ぶと目安が表示され、チェックアウトで確定します。</> },
  { q: '届けられない地域はありますか？', a: <>冷凍便の都合で、離島など一部の地域にはお届けできません。カートで郵便番号を入れると確認できます。</> },
  { q: 'ギフトにできますか？', a: <>熨斗（名入れ可）、ギフト包装、メッセージカードに対応しています。ギフトのご注文には、金額のわかる明細を同梱しません。ご注文者と別のお届け先も指定できます。</> },
  { q: '会員登録は必要ですか？', a: <>会員登録をしなくてもご購入いただけます。会員になると、注文履歴（届いたフレーバー）の確認や、同じ内容での再注文ができます。ログインはメールに届くワンタイムコードで行います（パスワードは不要です）。</> },
  { q: '支払い方法は？', a: <>クレジットカード、Apple Pay、Google Pay、Shop Pay がご利用いただけます。</> },
  { q: '領収書はもらえますか？', a: <>インボイス制度に対応した領収書を発行します（商品は軽減税率8%、送料・包装料は10%）。</> },
  { q: '賞味期限は？', a: <>アイスクリーム類は、冷凍（−18℃以下）で保存すれば品質の変化がきわめて少ないため、期限の表示を省略しています。おいしく召し上がっていただくため、お早めにどうぞ。</> },
  { q: '熨斗やメッセージは、注文のあとから追加できますか？', a: <>ご注文後の追加・変更はできません。カートの「ギフトの指定」で、ご注文の前にお選びください。</> },
  { q: '注文のあとで、お届け先や日時を変更できますか？', a: <>出荷の準備に入る前であれば対応できる場合があります。注文番号を添えて、お早めに<Link href="/contact">お問い合わせ</Link>ください。</> },
  { q: '注文をキャンセルできますか？', a: <>冷凍の食品のため、出荷の準備に入ったあとのキャンセルはお受けできません。くわしくは<Link href="/guide#returns">ご利用ガイド</Link>をご覧ください。</> },
  { q: '不在で受け取れなかった場合は？', a: <>配送業者の不在票から、再配達をご依頼ください。保管期間を過ぎて戻ってきた場合の再配送料は、お客様のご負担となります。</> },
  { q: '複数のお届け先に送れますか？', a: <>1回のご注文につき、お届け先は1か所です。お届け先ごとにご注文ください。</> },
  { q: 'どのくらいの冷凍庫のスペースが必要ですか？', a: <>1個は120mlのカップです。6個セットは60サイズ、12個セットは80サイズの箱でお届けします。</> },
  { q: 'アレルギーの情報はどこで見られますか？', a: <>フレーバーごとの特定原材料・原材料・種類別は<Link href="/flavors">フレーバーについて</Link>に載せています。</> },
  { q: '定期便はありますか？', a: <>いまは定期便のお取り扱いはありません。季節のフレーバーは「季節のおまかせセット」でお楽しみください。</> },
];

export default function Faq() {
  return (
    <div className="wrap max-w-3xl py-12">
      <h1 className="text-3xl">よくある質問</h1>
      <div className="mt-8 divide-y divide-line border-y border-line">
        {FAQ.map((f) => (
          <details key={f.q} className="group py-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
              {f.q}
              <span aria-hidden="true" className="text-rose transition group-open:rotate-45">＋</span>
            </summary>
            <div className="mt-2 text-sm leading-loose text-ink-soft">{f.a}</div>
          </details>
        ))}
      </div>
      <p className="mt-8 text-sm">ほかにご不明な点は <Link href="/contact">お問い合わせ</Link> からどうぞ。</p>
    </div>
  );
}
