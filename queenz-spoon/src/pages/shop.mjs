export default {
  out: 'shop.html',
  title: 'オンラインショップ',
  description: "Queen'z Spoon のジェラートを、ご自宅へ冷凍便でお届けします。季節のおまかせ6個セット、選べる6個セット。",
  nav: 'shop',
  render: ({ root, site, m, esc }) => {
    const open = !!site.ecUrl;
    const cta = open
      ? `<a class="btn" href="${esc(site.ecUrl)}">オンラインショップで選ぶ</a>`
      : `<p class="btn is-disabled" aria-disabled="true">まもなくオープン</p>`;
    return `
<header class="page-hero page-hero--media">
  ${m('E03', { fill: true, cls: 'page-hero__media', hideLabel: true })}
  <div class="page-hero__body wrap">
    <p class="eyebrow eyebrow--light" lang="en">Online Shop</p>
    <h1 class="page-title">おうちにも、<br>ひとさじの元気を。</h1>
    <p class="page-hero__lead page-hero__lead--light">お店のジェラートを、冷凍便でご自宅へお届けします。</p>
  </div>
</header>

${open ? '' : `<div class="notice wrap wrap--narrow" role="status">
  <p><strong>オンラインショップは準備中です。</strong>オープンの日は、このページと Instagram でお知らせします。</p>
</div>`}

<section class="section" aria-labelledby="sets-title">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">Gift &amp; Home</p>
      <h2 id="sets-title" class="display">お届けするセット</h2>
    </div>
    <ul class="set-grid" role="list">
      <li class="set reveal">
        ${m('E01', { hideLabel: true, alt: '季節のおまかせ6個セット' })}
        <h3 class="set__name">季節のおまかせ6個セット</h3>
        <p>その時期いちばんおいしい季節のフレーバーを中心に、お店がおまかせで6個詰め合わせます。何が届くかは、開けてからのお楽しみ。</p>
      </li>
      <li class="set reveal">
        ${m('E02', { hideLabel: true, alt: '選べる6個セット' })}
        <h3 class="set__name">選べる6個セット</h3>
        <p>定番フレーバーから、お好きな味を6個お選びいただけます。はじめての方や、贈りものにも。</p>
      </li>
    </ul>
    <div class="center reveal">${cta}</div>
  </div>
</section>

<section class="section section--paper" aria-labelledby="ship-title">
  <div class="wrap wrap--narrow reveal">
    <h2 id="ship-title" class="display display--sm">お届けについて</h2>
    <dl class="spec-list">
      <div><dt>お届け方法</dt><dd>冷凍便でお届けする予定です。</dd></div>
      <div><dt>同封物</dt><dd>フレーバーガイド（それぞれの味と、おいしく食べるためのひと手間をご紹介。いま製作中です）</dd></div>
      <div><dt>食べごろ</dt><dd>冷凍庫から出して、少し置いてやわらかくなってから。お店と同じ、ふわりとした口当たりになります。</dd></div>
      <div><dt>価格・送料</dt><dd>オープン時にオンラインショップでご案内します。</dd></div>
    </dl>
    <p class="small">ホテル・レストランなど業務用のご注文は <a href="${root}wholesale.html">こちら</a> からご相談ください。</p>
  </div>
</section>
`;
  },
};
