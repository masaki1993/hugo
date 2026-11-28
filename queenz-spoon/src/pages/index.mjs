import { scrolly } from '../partials/scrolly.mjs';

export default {
  out: 'index.html',
  title: '',
  heroHeader: true,
  bodyClass: 'page-home',
  render: ({ root, site, flavors, news, media, m, esc, fmtDate, CATEGORY }) => {
    // 横の動画がまだなく、撮影済みの縦型動画だけあるときは、PC でも縦の動画を中央に置き、まわりをぼかして画面を埋める
    const tallOnly = !media.H01.src && !!media.H02.src;
    return `
<section class="hero${tallOnly ? ' hero--tall-only' : ''}" aria-labelledby="hero-title">
  <div class="hero__media">
    ${tallOnly ? `<div class="hero__blur" aria-hidden="true">${m('H02', { fill: true, decorative: true, hideLabel: true })}</div>` : m('H01', { fill: true, cls: 'hero__wide', eager: true, hideLabel: true })}
    ${m('H02', { fill: true, cls: 'hero__tall', eager: true, hideLabel: true })}
  </div>
  <div class="hero__body">
    <p class="hero__en" lang="en">${esc(site.taglineEn)}</p>
    <h1 id="hero-title" class="hero__title">頑張るクイーンに、<br>ひとさじの元気を。</h1>
    <p class="hero__lead">産地から届く素材を、手間ひまかけて。<br>素材は濃く、口当たりはふわりと。</p>
  </div>
  <a class="hero__scroll" href="#concept"><span>Scroll</span></a>
</section>

<section class="concept section" id="concept" aria-labelledby="concept-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Our Concept</p>
    <h2 id="concept-title" class="display">毎日を頑張るあなたは、<br class="pc">みんなクイーン。</h2>
    <div class="prose prose--center">
      <p>仕事に、子育てに、学びに。毎日を一生懸命に生きるすべての女性を、私たちは「クイーン」と呼んでいます。</p>
      <p>一日の終わりや、ほっとひと息つきたいときに。ひとさじ口に運んだら、すこし元気になって「明日も頑張ろう」と思える。Queen'z Spoon は、そんな一杯をつくっています。</p>
    </div>
    <a class="link-arrow" href="${root}story.html">ブランドについて</a>
  </div>
</section>

<section class="craft-teaser" aria-labelledby="craft-title">
  <div class="craft-teaser__head wrap reveal">
    <p class="eyebrow" lang="en">Ingredients &amp; Craft</p>
    <h2 id="craft-title" class="display">素材は産地から。<br>あとは、手間を惜しまない。</h2>
    <p class="craft-teaser__lead">たとえば、和栗。届いた栗を追熟させ、蒸して、ひとつずつ手でくり抜き、香りを閉じ込めたピューレにしてから、ジェラートに仕込みます。</p>
  </div>
  ${scrolly({ m, media, compact: true, label: '和栗のジェラートができるまで', steps: [
    { id: 'C01', title: '届く', en: 'Arrive', text: '数少ない和栗の生産者さんから、私たちのために確保していただいた栗が届きます。' },
    { id: 'C02', title: '追熟させる', en: 'Ripen', text: 'すぐには使わず、甘みがのるのを待ちます。' },
    { id: 'C03', title: '蒸す', en: 'Steam', text: 'じっくり蒸して、ほっくりと。' },
    { id: 'C04', title: 'ひとつずつ、手でくり抜く', en: 'Scoop by hand', text: '半分に割って、スプーンでひとつずつ。いちばん手間のかかる工程です。' },
    { id: 'C05', title: '香りを閉じ込める', en: 'Purée', text: '香りが逃げないうちに、ピューレにします。' },
    { id: 'C06', title: 'ジェラートへ', en: 'Churn', text: '冷たすぎず、甘すぎず、ふわりとした口当たりに仕上げます。' },
  ] })}
  <div class="wrap craft-teaser__foot reveal">
    <a class="link-arrow" href="${root}craft.html">素材と手間ひまについて</a>
    <a class="link-arrow" href="${root}craft.html#compare-title">お値段の理由</a>
  </div>
</section>

<section class="texture" aria-labelledby="texture-title">
  ${m('T01', { fill: true, cls: 'texture__media', hideLabel: true })}
  <div class="texture__body wrap reveal">
    <p class="eyebrow eyebrow--light" lang="en">Texture</p>
    <h2 id="texture-title" class="display">クリームと見まがう、<br>やわらかさ。</h2>
    <ul class="texture__points">
      <li><strong>素材は濃く</strong><span>ひと口目から、素材そのものの香り。</span></li>
      <li><strong>口当たりはふわり</strong><span>なめらかで、すっと溶けていく。</span></li>
      <li><strong>冷たすぎず、甘すぎず</strong><span>甘いものが苦手な人にも食べやすく。</span></li>
    </ul>
  </div>
</section>

<section class="section flavors-teaser" aria-labelledby="flavors-title">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">Signature Flavors</p>
      <h2 id="flavors-title" class="display">いつでも出会える、定番の味。</h2>
      <p>季節のフレーバーは1〜2週間ごとに入れ替わります。最新の味は <a href="${root}news/index.html">ニュース</a> と Instagram で。</p>
    </div>
    <ul class="flavor-cards" role="list">
      ${flavors.items.map((f) => `<li class="flavor-card reveal" style="--flavor:${f.color}">
        <a href="${root}flavors.html#${f.id}">
          ${m(f.shot, { hideLabel: true, alt: f.ja.name })}
          <span class="flavor-card__name">${esc(f.ja.name)}</span>
          <span class="flavor-card__en" lang="en">${esc(f.en.name)}</span>
        </a>
      </li>`).join('')}
    </ul>
    <p class="center reveal"><a class="btn btn--ghost" href="${root}flavors.html">定番フレーバーを見る</a></p>
  </div>
</section>

<section class="section section--paper news-teaser" aria-labelledby="news-title">
  <div class="wrap">
    <div class="section-head section-head--row reveal">
      <div>
        <p class="eyebrow" lang="en">News</p>
        <h2 id="news-title" class="display">ニュース</h2>
      </div>
      <a class="link-arrow" href="${root}news/index.html">すべて見る</a>
    </div>
    <ul class="news-cards" role="list">
      ${news.slice(0, 3).map((p) => `<li class="news-card reveal">
        <a href="${root}news/${p.slug}.html">
          ${p.shot ? m(p.shot, { hideLabel: true, alt: p.title }) : ''}
          <span class="news-card__meta"><time datetime="${p.date}">${fmtDate(p.date)}</time><span class="tag tag--${esc(p.category)}">${CATEGORY[p.category] || 'お知らせ'}</span></span>
          <span class="news-card__title">${esc(p.title)}</span>
        </a>
      </li>`).join('')}
    </ul>
  </div>
</section>

<section class="b2b-band" aria-labelledby="b2b-title">
  ${m('B01', { fill: true, cls: 'b2b-band__media', hideLabel: true })}
  <div class="b2b-band__body wrap reveal">
    <p class="eyebrow eyebrow--light" lang="en">For Hotels &amp; Restaurants</p>
    <h2 id="b2b-title" class="display">コースの最後の、<br>ひと皿に。</h2>
    <p>ホテル・レストラン・カフェのデザートとして、Queen'z Spoon のジェラートをお届けしています。</p>
    <a class="btn btn--light" href="${root}wholesale.html">ホテル・レストランの方へ</a>
  </div>
</section>

<section class="section shop-teaser" aria-labelledby="shop-title">
  <div class="wrap shop-teaser__grid">
    <div class="shop-teaser__media reveal">${m('E01', { hideLabel: true, alt: '季節のおまかせ6個セット' })}</div>
    <div class="shop-teaser__body reveal">
      <p class="eyebrow" lang="en">Online Shop</p>
      <h2 id="shop-title" class="display">おうちにも、<br>ひとさじの元気を。</h2>
      <p>季節のおまかせセットや、好きな味を選べるセットを、冷凍便でお届けする予定です。</p>
      <a class="btn" href="${root}shop.html">オンラインショップへ</a>
    </div>
  </div>
</section>

<section class="section section--paper store" aria-labelledby="store-title">
  <div class="wrap split__grid split__grid--reverse">
    <div class="split__media reveal">${m('S01', { hideLabel: true, alt: '店内の様子' })}</div>
    <div class="split__body reveal">
      <p class="eyebrow" lang="en">Our Store</p>
      <h2 id="store-title" class="display">お店で、<br>できたての一杯を。</h2>
      <p>ショーケースに並ぶのは、お店で仕込んだジェラート。混み合う時間も、メニューを読みながらゆっくり選んでいただけるように、日本語・English・中文・한국어・Español・Français のメニューを用意しています。</p>
      ${site.store.address ? `<p class="small">${esc(site.store.address)}${site.store.hours ? `<br>営業時間 ${esc(site.store.hours)}` : ''}</p>` : '<p class="small">住所・営業時間は確定後に掲載します。</p>'}
      <a class="link-arrow" href="${root}menu.html">店内メニューを見る</a>
    </div>
  </div>
</section>

<section class="section section--rose insta" aria-labelledby="insta-title">
  <div class="wrap wrap--narrow center reveal">
    <p class="eyebrow eyebrow--light" lang="en">Instagram</p>
    <h2 id="insta-title" class="display">今日の味は、Instagram で。</h2>
    <p>季節のフレーバーの入れ替わりや、お店の毎日をお届けしています。<br>Uber Eats でのお届けも始めました。ご注文ページへは Instagram のストーリーズから。</p>
    ${site.instagramUrl
      ? `<a class="btn btn--light" href="${esc(site.instagramUrl)}" target="_blank" rel="noopener">Instagram を見る<span class="sr-only">（新しいタブで開きます）</span></a>`
      : `<p class="btn btn--light is-disabled" aria-disabled="true">Instagram（アカウント設定後にリンク）</p>`}
  </div>
</section>
`;
  },
};
