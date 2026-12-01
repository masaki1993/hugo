import type { Metadata } from 'next';
import { site } from '@/lib/site';

export const metadata: Metadata = { title: 'お問い合わせ' };

export default function Contact() {
  return (
    <div className="wrap max-w-2xl py-12">
      <h1 className="text-3xl">お問い合わせ</h1>
      <div className="prose-qs mt-6 text-sm">
        <p>ご注文・お届け・ギフトについてのご質問は、下記までご連絡ください。ご注文についてのお問い合わせには、注文番号（例：#1001）を添えてください。</p>
        {site.contactEmail ? (
          <p><a className="btn" href={`mailto:${site.contactEmail}`}>メールで問い合わせる</a></p>
        ) : (
          <p className="tag">お問い合わせ先のメールアドレスは確定後に掲載します（NEXT_PUBLIC_CONTACT_EMAIL）</p>
        )}
        <p>ホテル・レストラン・カフェでのお取り扱いのご相談は、{site.homepageUrl ? <a href={`${site.homepageUrl}wholesale.html`}>ホームページの専用フォーム</a> : 'ホームページの専用フォーム'}からお願いします。</p>
      </div>
    </div>
  );
}
