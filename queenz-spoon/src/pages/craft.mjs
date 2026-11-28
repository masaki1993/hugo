import { scrolly } from '../partials/scrolly.mjs';

const STEPS = [
  ['C01', '届く', 'Arrive', '和栗は、国内でも数少ない生産者さんが私たちのために確保してくださったもの。箱を開けた瞬間から、もう香りがちがいます。'],
  ['C02', '追熟させる', 'Ripen', '届いてすぐには使いません。しばらく置いて追熟させ、甘みがのるのを待ちます。'],
  ['C03', '蒸す', 'Steam', '甘みがのったら、蒸し器へ。じっくり蒸して、ほっくりとした栗に。'],
  ['C04', 'ひとつずつ、手でくり抜く', 'Scoop by hand', '蒸しあがった栗を半分に割り、スプーンで中身をひとつずつくり抜きます。いちばん時間のかかる、いちばん大切な工程です。'],
  ['C05', '香りを閉じ込める', 'Purée', '香りが逃げないうちに、すぐにピューレに。ここで閉じ込めた香りが、そのままジェラートの香りになります。'],
  ['C06', 'ジェラートに仕上げる', 'Churn', 'ピューレをミルクと合わせて、ジェラートに。冷たすぎず甘すぎない、ふわりとした口当たりに仕上げます。'],
];

export default {
  out: 'craft.html',
  title: '素材と手間ひま',
  description: '産地から届く素材と、追熟・蒸す・手でくり抜く、という手間ひま。和栗のジェラートができるまでをご紹介します。',
  nav: 'craft',
  render: ({ root, m, media }) => `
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
  ${scrolly({ m, media, label: '和栗のジェラートができるまで', steps: STEPS.map(([id, title, en, text]) => ({ id, title, en, text })) })}
</section>

<section class="section section--paper compare" aria-labelledby="compare-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Why it matters</p>
    <h2 id="compare-title" class="display display--sm">手をかけたぶんだけ、香りが残る。</h2>
    <table class="compare__table">
      <caption class="sr-only">仕込み方のちがい</caption>
      <thead><tr><td></td><th scope="col">よくある方法</th><th scope="col">Queen'z Spoon</th></tr></thead>
      <tbody>
        <tr><th scope="row">素材</th><td>市販の冷凍ピューレ</td><td>産地から届く素材</td></tr>
        <tr><th scope="row">下ごしらえ</th><td>解凍してそのまま</td><td>追熟・蒸す・手でくり抜く</td></tr>
        <tr><th scope="row">香り</th><td>時間とともに抜けやすい</td><td>ピューレにする瞬間に閉じ込める</td></tr>
      </tbody>
    </table>
    <div class="prose">
      <p>市販の冷凍ピューレを使えば、仕込みはずっと短く済みます。それでも私たちが追熟から手でくり抜くところまで続けるのは、そのぶんだけ素材の香りが残るから。</p>
      <p>手間ひまと、一級品の素材。そのぶん、お値段はチェーン店のアイスクリームと同じにはできません。一杯の価格には、産地の素材と、この手間ひまが入っています。ひと口食べて、その理由を感じていただけたらうれしいです。</p>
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
        <p>冬のいちごは、博多のあまおう。香りがいちばん良いうちに仕込めるよう、産地から直接届けていただけることになりました。</p>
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
