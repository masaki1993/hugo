export default {
  out: 'privacy.html',
  title: '個人情報の取り扱い',
  description: "Queen'z Spoon の個人情報の取り扱いについて。",
  render: ({ site, esc }) => `
<header class="page-hero">
  <div class="wrap wrap--narrow">
    <p class="eyebrow" lang="en">Privacy</p>
    <h1 class="page-title">個人情報の取り扱い</h1>
    ${site.draft ? '<p class="notice-inline">この内容は仮の文案です。公開前に、運営会社の情報とあわせて確定してください。</p>' : ''}
  </div>
</header>
<section class="section section--tight">
  <div class="wrap wrap--narrow prose">
    <h2>お預かりする情報</h2>
    <p>お問い合わせフォームでご入力いただいた、お名前・店舗名・メールアドレス・電話番号・お問い合わせ内容をお預かりします。</p>
    <h2>使う目的</h2>
    <ul>
      <li>お問い合わせへのご返信とご連絡</li>
      <li>ホテル・レストラン・カフェとのお取引のご相談</li>
    </ul>
    <h2>第三者への提供</h2>
    <p>法令にもとづく場合をのぞき、ご本人の同意なく第三者に提供することはありません。</p>
    <h2>お問い合わせ窓口</h2>
    <p>${site.contactEmail ? `メール：${esc(site.contactEmail)}` : 'お問い合わせ窓口は確定後に掲載します。'}</p>
  </div>
</section>
`,
};
