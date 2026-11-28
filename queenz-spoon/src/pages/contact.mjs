import { form } from './wholesale.mjs';

export default {
  out: 'contact.html',
  title: 'お問い合わせ',
  description: "Queen'z Spoon へのお問い合わせ。",
  render: ({ root }) => `
<header class="page-hero">
  <div class="wrap wrap--narrow">
    <p class="eyebrow" lang="en">Contact</p>
    <h1 class="page-title">お問い合わせ</h1>
    <p class="page-hero__lead">ホテル・レストラン・カフェでのお取り扱いのご相談は、<a href="${root}wholesale.html#inquiry">専用のフォーム</a>からお送りいただくと、よりスムーズです。</p>
    <p class="page-hero__lead"><span class="req-mark" aria-hidden="true">＊</span>は必須項目です。</p>
  </div>
</header>
<section class="section section--tight">
  <div class="wrap wrap--narrow">
    ${form('general')}
  </div>
</section>
`,
};
