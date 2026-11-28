import { scrolly } from '../partials/scrolly.mjs';


export default {
  out: 'craft.html',
  title: '素材と手間ひま',
  description: '産地から届く素材と、追熟・蒸す・手でくり抜く、という手間ひま。和栗のジェラートができるまでをご紹介します。',
  nav: 'craft',
  render: ({ root, m, media, craft, site, esc, news }) => {
    // 最新の季節フレーバーの記事を自動で差し込む（季節が変わってもページを直さずに済む）
    const latest = news.find((p) => p.category === 'seasonal');
    return `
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
      <p>たとえば和栗は、国内でも数少ない生産者さんから。いちごは、博多のあまおうを産地から直接届けていただく約束をしています。</p>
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
        <tr><th scope="row">仕入れ先</th><td>加工されたピューレを仕入れる</td><td>産地の生産者さんから、素材のまま</td></tr>
        <tr><th scope="row">ピューレにするタイミング</th><td>仕入れた時点で、すでにピューレ</td><td>くり抜いてすぐ、お店でピューレに</td></tr>
        <tr><th scope="row">下ごしらえ</th><td>解凍してそのままマシンへ</td><td>追熟・蒸す・手でくり抜く</td></tr>
      </tbody>
    </table>
    <div class="prose">
      <p>市販の冷凍ピューレを使えば、仕込みはずっと短く済みます。それでも私たちが追熟から手でくり抜くところまで続けるのは、そのぶんだけ素材の香りが残るから。</p>
    </div>
  </div>
</section>

<section class="section price" id="price" aria-labelledby="price-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">About our price</p>
    <h2 id="price-title" class="display display--sm">このお値段の理由</h2>
    <ul class="price-points" role="list">
      <li><span class="price-points__num" lang="en">01</span><strong>産地から届く素材</strong><span>和栗やあまおうなど、産地から直接。</span></li>
      <li><span class="price-points__num" lang="en">02</span><strong>手でかける時間</strong><span>追熟させ、蒸して、ひとつずつ手でくり抜く。</span></li>
      <li><span class="price-points__num" lang="en">03</span><strong>甘さは控えめ、味は濃く</strong><span>甘いものが苦手な人にも食べやすい、満足感のある一杯に。</span></li>
    </ul>
    <p class="price-more"><a class="link-arrow" href="#compare-title">仕込み方のちがいを見る</a></p>
    ${site.craftFacts.length ? `<dl class="spec-list craft-facts">${site.craftFacts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>` : ''}
    <div class="prose">
      <p>手間ひまと、一級品の素材。そのぶん、お値段はチェーン店のアイスクリームと同じにはできません。一杯の価格には、産地から届く素材と、仕込みにかける時間が入っています。ひと口食べて、その理由を感じていただけたらうれしいです。</p>
    </div>
  </div>
</section>

${latest ? `<section class="split section section--paper" aria-labelledby="season-title">
  <div class="wrap split__grid">
    <div class="split__media reveal">${latest.shot ? m(latest.shot, { hideLabel: true, alt: latest.title }) : `<div class="media tone-${esc(latest.tone || 'milk')}" style="--ratio:3/2" aria-hidden="true"><div class="ph"></div></div>`}</div>
    <div class="split__body reveal">
      <p class="eyebrow" lang="en">Seasonal</p>
      <h2 id="season-title" class="display">季節の素材は、<br>いちばんおいしいときに。</h2>
      <div class="prose">
        <p>季節のフレーバーは1〜2週間ごとに入れ替わります。いまの季節の素材と、その産地のお話はニュースで。</p>
        <p class="season-latest"><span class="season-latest__label">最新の季節のお知らせ</span><a href="${root}news/${latest.slug}.html">${esc(latest.title)}</a></p>
      </div>
      <a class="link-arrow" href="${root}news/index.html?category=seasonal">季節のフレーバーを見る</a>
    </div>
  </div>
</section>` : ''}

<section class="section section--rose center" aria-labelledby="craft-next">
  <div class="wrap wrap--narrow reveal">
    <h2 id="craft-next" class="display display--sm">素材ごとの味わいは、フレーバーのページで。</h2>
    <a class="btn btn--light" href="${root}flavors.html">定番フレーバーを見る</a>
  </div>
</section>
`;
  },
};
