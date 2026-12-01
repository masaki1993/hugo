import type { Metadata } from 'next';
import Link from 'next/link';
import shipping from '@content/shipping.json';
import { PREFECTURES, deliveryRules } from '@/lib/delivery';
import { yen } from '@/lib/money';

export const metadata: Metadata = { title: 'ご利用ガイド' };

const REGION_LABEL: Record<string, string> = { hokkaido: '北海道', tohoku: '東北', kanto: '関東', shinetsu: '信越', hokuriku: '北陸', chubu: '中部', kansai: '関西', chugoku: '中国', shikoku: '四国', kyushu: '九州', okinawa: '沖縄' };

const SECTIONS = [
  ['payment', 'お支払い方法'],
  ['shipping', '送料'],
  ['delivery', '配送について'],
  ['gift', 'ギフトについて'],
  ['returns', '返品・キャンセルについて'],
  ['hours', '営業時間・お問い合わせ'],
  ['notes', 'ご注文の際の注意事項'],
] as const;

export default function Guide() {
  const fees = shipping.fees as Record<string, Record<string, number>>;
  return (
    <div className="wrap py-12">
      <h1 className="text-center text-3xl">ご利用ガイド</h1>
      <div className="mt-10 grid gap-10 md:grid-cols-[220px_1fr]">
        <nav aria-label="ガイドの目次" className="md:sticky md:top-44 md:self-start">
          <ul className="divide-y divide-line border-y border-line text-sm">
            {SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`} className="block py-3 no-underline hover:text-rose">{label}</a></li>)}
          </ul>
        </nav>
        <div className="prose-qs min-w-0 space-y-12 text-sm">
          <section id="payment" className="scroll-mt-44">
            <h2 className="!mt-0">お支払い方法</h2>
            <p>クレジットカード（Visa / Mastercard / JCB / American Express）、Apple Pay、Google Pay、Shop Pay がご利用いただけます。お支払いは、Shopify の安全なチェックアウト画面で行います。カード情報を当店が保持することはありません。</p>
            <p>インボイス制度に対応した領収書を発行します（商品は軽減税率8%、送料・ギフト包装料は10%）。</p>
          </section>
          <section id="shipping" className="scroll-mt-44">
            <h2>送料</h2>
            <p>冷凍便（クール料金込み・税込）の送料です。カートで都道府県を選ぶと、目安が表示されます。</p>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="送料の表（横にスクロールできます）">
              <table className="w-full border-collapse text-left text-sm sm:text-base">
                <caption className="sr-only">地域と個数ごとの送料</caption>
                <thead><tr className="border-b border-ink"><th scope="col" className="py-2 pr-3">地域</th>{shipping.boxes.map((b) => <th key={b.id} scope="col" className="py-2 pr-3">{b.maxItems}個まで</th>)}</tr></thead>
                <tbody>
                  {Object.keys(fees).map((r) => (
                    <tr key={r} className="border-b border-line">
                      <th scope="row" className="py-2 pr-3 font-normal">{REGION_LABEL[r]}<span className="note block max-w-[11em] sm:max-w-none">{PREFECTURES.filter((p) => p.region === r).map((p) => p.name).join('・')}</span></th>
                      {shipping.boxes.map((b) => <td key={b.id} className="py-2 pr-3 align-top">{yen(fees[r][b.id])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note">{shipping.boxes[shipping.boxes.length - 1].maxItems}個を超えるご注文は、箱を分けてお届けします（送料は箱ごとの合計。カートに目安が出ます）。1回のご注文は{shipping.maxCupsPerOrder}個までです。</p>
          </section>
          <section id="delivery" className="scroll-mt-44">
            <h2>配送について</h2>
            <ul>
              <li>すべて冷凍便（−18℃以下）でお届けします。届いたら、すぐに冷凍庫へ入れてください。</li>
              <li>ご注文から最短{deliveryRules.prepDays}営業日で出荷します（{deliveryRules.cutoffHour}時以降のご注文は翌日の扱い）。</li>
              <li>お届け希望日は{deliveryRules.maxDaysAhead}日先まで、時間帯は{deliveryRules.timeSlots.map((t) => t.label).join('・')}から選べます。</li>
              <li>離島など一部の地域へはお届けできません。カートで郵便番号を入れると確認できます。</li>
            </ul>
          </section>
          <section id="gift" className="scroll-mt-44">
            <h2>ギフトについて</h2>
            <ul>
              <li>熨斗（名入れ）、メッセージカード、ギフト包装は、カートの「ギフトの指定」で選べます。ご注文後の追加はできません。</li>
              <li>ギフトのご注文には、金額のわかる明細を同梱しません。</li>
              <li>ご注文者と別のお届け先は、ご購入手続きの画面で入力できます。</li>
            </ul>
          </section>
          <section id="returns" className="scroll-mt-44">
            <h2>返品・キャンセルについて</h2>
            <p>冷凍の食品のため、お客様のご都合による返品・交換はお受けできません。届いた商品に不備があった場合は、到着後すみやかに<Link href="/contact">お問い合わせ</Link>ください。</p>
          </section>
          <section id="hours" className="scroll-mt-44">
            <h2>営業時間・お問い合わせ</h2>
            <p>オンラインショップのご注文は24時間受け付けています。出荷とお問い合わせへのお返事は、営業日に行います（休業日はカートのお届け日に反映されます）。</p>
            <p><Link href="/contact">お問い合わせはこちら</Link></p>
          </section>
          <section id="notes" className="scroll-mt-44">
            <h2>ご注文の際の注意事項</h2>
            <ul>
              <li>長期のご不在などで受け取れなかった場合の再配送料は、お客様のご負担となります。</li>
              <li>季節のフレーバーは数に限りがあり、なくなり次第終了します。</li>
              <li>アレルギーが心配な方は、<Link href="/flavors">フレーバーについて</Link>をご確認のうえ、ご不明な点はお問い合わせください。</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
