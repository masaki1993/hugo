const STEPS = [
  ['C01', '届く', 'Arrive', '和栗は、国内でも数少ない生産者さんが私たちのために確保してくださったもの。箱を開けた瞬間から、もう香りがちがいます。'],
  ['C02', '追熟させる', 'Ripen', '届いてすぐには使いません。しばらく置いて追熟させ、でんぷんが甘みに変わるのを待ちます。'],
  ['C03', '蒸す', 'Steam', '甘みがのったら、蒸し器へ。ゆでずに蒸すことで、水っぽくならず、ほっくりとした味が残ります。'],
  ['C04', 'ひとつずつ、ほじる', 'Scoop by hand', '蒸しあがった栗を半分に割り、スプーンで中身をひとつずつほじり出します。いちばん時間のかかる、いちばん大切な工程です。'],
  ['C05', '香りを閉じ込める', 'Purée', '香りが逃げないうちに、すぐにピューレに。ここで閉じ込めた香りが、そのままジェラートの香りになります。'],
  ['C06', 'ジェラートに仕上げる', 'Churn', 'ピューレをミルクと合わせて、ジェラートに。冷たすぎず甘すぎない、ふわりとした口当たりに仕上げます。'],
];

export default {
  out: 'craft.html',
  title: '素材と手間ひま',
  description: '産地から届く素材と、追熟・蒸す・手でほじる、という手間ひま。和栗のジェラートができるまでをご紹介します。',
  nav: 'craft',
  render: ({ root, m }) => `
<header class="page-hero page-hero--media">
  ${m('C04', { fill: true, cls: 'page-hero__media', hideLabel: true })}
  <div class="page-hero__body wrap">
    <p class="eyebrow eyebrow--light" lang="en">Ingredients &amp; Craft</p>
    <h1 class="page-title">素材は産地から。<br>あとは、手間を惜しまない。</h1>
  </div>
</header>

<section class="section" aria-labelledby="source-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Sourcing</p>
    <h2 id="source-title" class="display">ほとんどの素材を、<br>産地から直接。</h2>
    <div class="prose">
      <p>Queen'z Spoon の素材は、そのほとんどを産地から直接届けていただいています。どこで、誰が、どんなふうに育てたのか。農薬を使っているかどうかまで調べてから、使う素材を決めています。</p>
      <p>素材がよければ、ジェラートはそれだけでおいしくなる。だから私たちの仕事は、まずいい素材に出会うことから始まります。</p>
    </div>
  </div>
</section>

<section class="steps" aria-labelledby="steps-title">
  <div class="wrap steps__head reveal">
    <p class="eyebrow" lang="en">From Chestnut to Gelato</p>
    <h2 id="steps-title" class="display">和栗のジェラートが、<br>できるまで。</h2>
  </div>
  <ol class="steps__list" role="list">
    ${STEPS.map(([id, t, en, d], i) => `<li class="step reveal">
      <div class="step__media">${m(id, { hideLabel: true, alt: t })}</div>
      <div class="step__body">
        <p class="step__num" lang="en"><span>${String(i + 1).padStart(2, '0')}</span>${en}</p>
        <h3 class="step__title">${t}</h3>
        <p>${d}</p>
      </div>
    </li>`).join('')}
  </ol>
</section>

<section class="section section--paper compare" aria-labelledby="compare-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Why it matters</p>
    <h2 id="compare-title" class="display display--sm">手をかけたぶんだけ、香りが残る。</h2>
    <div class="compare__table" role="table" aria-label="仕込み方のちがい">
      <div role="row" class="compare__row compare__row--head"><span role="columnheader"><span class="sr-only">項目</span></span><span role="columnheader">よくある方法</span><span role="columnheader">Queen'z Spoon</span></div>
      <div role="row" class="compare__row"><span role="rowheader">素材</span><span role="cell">市販の冷凍ピューレ</span><span role="cell">産地から届く素材</span></div>
      <div role="row" class="compare__row"><span role="rowheader">下ごしらえ</span><span role="cell">解凍してそのまま</span><span role="cell">追熟・蒸す・手でほじる</span></div>
      <div role="row" class="compare__row"><span role="rowheader">香り</span><span role="cell">時間とともに抜けやすい</span><span role="cell">ピューレにする瞬間に閉じ込める</span></div>
    </div>
    <div class="prose">
      <p>市販の冷凍ピューレを使えば、仕込みは一日で終わります。それでも私たちが何倍もの時間をかけるのは、そのぶんだけ素材の香りが残るから。</p>
      <p>手間ひまと、一級品の素材。そのぶん、お値段はチェーン店のアイスクリームより少しだけ高くなります。ひと口食べて、その理由を感じていただけたらうれしいです。</p>
    </div>
  </div>
</section>

<section class="split section" aria-labelledby="amaou-title">
  <div class="wrap split__grid">
    <div class="split__media reveal">${m('C07', { hideLabel: true, alt: 'あまおうの産地' })}</div>
    <div class="split__body reveal">
      <p class="eyebrow" lang="en">Next Season</p>
      <h2 id="amaou-title" class="display">次は、博多のあまおう。</h2>
      <div class="prose">
        <p>冬のいちごは、博多のあまおう。産地から直接届けていただけることになりました。市場を通さないぶん、摘んでからお店に届くまでが短く、香りのいちばん良いうちに仕込めます。</p>
      </div>
      <a class="link-arrow" href="${root}news/2026-11-27-amaou.html">お知らせを読む</a>
    </div>
  </div>
</section>

<section class="section section--rose center" aria-labelledby="craft-next">
  <div class="wrap wrap--narrow reveal">
    <h2 id="craft-next" class="display display--sm">素材ごとの味わいは、フレーバーのページで。</h2>
    <a class="btn btn--light" href="${root}flavors.html">定番フレーバーを見る</a>
  </div>
</section>
`,
};
