import { scrolly } from '../partials/scrolly.mjs';


export default {
  out: 'craft.html',
  title: '素材と手間ひま',
  description: '産地から届く素材と、追熟・蒸す・手でくり抜く、という手間ひま。和栗のジェラートができるまでをご紹介します。',
  nav: 'craft',
  render: ({ root, m, media, craft, site, esc }) => `
<header class="page-hero page-hero--media">
  ${m('C00', { fill: true, cls: 'page-hero__media', hideLabel: true })}
  <div class="page-hero__body wrap">
    <p class="eyebrow eyebrow--light" lang="en">Ingredients &amp; Craft</p>
    <h1 class="page-title">素材は産地から。<br>あとは、<span class="nw">手間を惜しまない。</span></h1>
  </div>
</header>

<section class="section" aria-labelledby="source-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Sourcing</p>
    <h2 id="source-title" class="display">ほとんどの素材を、<br>産地から直接。</h2>
    <div class="prose">
      <p>Queen'z Spoon の素材は、そのほとんどを産地から直接届けていただいています。どこで、誰が、どんなふうに育てたのか。無農薬かどうかなども調べながら、使う素材を選んでいます。</p>
      <p>素材がよければ、ジェラートはそれだけでおいしくなる。だから私たちの仕事は、まずいい素材に出会うことから始まります。</p>
    </div>
  </div>
</section>

<section class="steps" aria-labelledby="steps-title">
  <div class="wrap steps__head reveal">
    <p class="eyebrow" lang="en">From Chestnut to Gelato</p>
    <h2 id="steps-title" class="display">和栗のジェラートが、<br>できるまで。</h2>
  </div>
  ${scrolly({ m, media, label: '和栗のジェラートができるまで', steps: craft.steps.map((s) => ({ ...s, text: s.long })) })}
</section>

<section class="section section--paper compare" aria-labelledby="compare-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Why it matters</p>
    <h2 id="compare-title" class="display display--sm">手をかけたぶんだけ、香りが残る。</h2>
    <table class="compare__table">
      <caption class="sr-only">仕込み方のちがい</caption>
      <thead><tr><td></td><th scope="col">市販の冷凍ピューレを使う場合</th><th scope="col">Queen'z Spoon</th></tr></thead>
      <tbody>
        <tr><th scope="row">素材</th><td>仕入れたピューレを使う</td><td>産地から届く素材</td></tr>
        <tr><th scope="row">ピューレにするタイミング</th><td>仕入れた時点で、すでにピューレ</td><td>くり抜いてすぐ、お店でピューレに</td></tr>
        <tr><th scope="row">下ごしらえ</th><td>解凍してそのままマシンへ</td><td>追熟・蒸す・手でくり抜く</td></tr>
      </tbody>
    </table>
    ${site.craftFacts.length ? `<dl class="spec-list craft-facts">${site.craftFacts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>` : ''}
    <div class="prose">
      <p>市販の冷凍ピューレを使えば、仕込みはずっと短く済みます。それでも私たちが追熟から手でくり抜くところまで続けるのは、そのぶんだけ素材の香りが残るから。</p>
      <p>手間ひまと、一級品の素材。そのぶん、お値段はチェーン店のアイスクリームと同じにはできません。一杯の価格には、産地から届く素材と、仕込みにかける時間が入っています。ひと口食べて、その理由を感じていただけたらうれしいです。</p>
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
