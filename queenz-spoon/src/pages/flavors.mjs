const meter = (label, v) =>
  `<div class="meter" role="img" aria-label="${label} 5段階中${v}"><span class="meter__label" aria-hidden="true">${label}</span><span class="meter__dots" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= v ? 'on' : ''}"></i>`).join('')}</span></div>`;

export default {
  out: 'flavors.html',
  title: '定番フレーバー',
  description: "Queen'z Spoon の定番フレーバー。素材の濃さと、ふわりとした口当たりを、それぞれの味でお楽しみください。",
  nav: 'flavors',
  render: ({ root, flavors, m, esc }) => `
<header class="page-hero page-hero--media">
  ${m('T02', { fill: true, cls: 'page-hero__media', hideLabel: true })}
  <div class="page-hero__body wrap">
    <p class="eyebrow eyebrow--light" lang="en">Signature Flavors</p>
    <h1 class="page-title">定番フレーバー</h1>
  </div>
</header>
<div class="section section--tight flavors-intro">
  <div class="wrap">
    <p class="page-hero__lead">いつ来ても出会える、Queen'z Spoon の定番の味。季節のフレーバーは1〜2週間ごとに入れ替わるので、<a href="${root}news/index.html">ニュース</a>でお知らせしています。</p>
    <nav class="chip-nav" aria-label="フレーバー一覧">
      ${flavors.items.map((f) => `<a class="chip" href="#${f.id}" style="--flavor:${f.color}">${esc(f.ja.name)}</a>`).join('')}
    </nav>
    <p class="lang-note"><a href="${root}menu.html">English・中文・한국어・Español・Français の説明はこちら（店内メニュー）</a></p>
  </div>
</div>


${flavors.items.map((f, i) => `
<section class="flavor${i % 2 ? ' flavor--reverse' : ''}" id="${f.id}" style="--flavor:${f.color}" aria-labelledby="${f.id}-name">
  <div class="wrap flavor__grid">
    <div class="flavor__media reveal">${m(f.shot, { hideLabel: true, alt: f.ja.name })}</div>
    <div class="flavor__body reveal">
      <p class="flavor__no" lang="en">No. ${String(i + 1).padStart(2, '0')}</p>
      <h2 id="${f.id}-name" class="flavor__name">${esc(f.ja.name)}<span lang="en">${esc(f.en.name)}</span></h2>
      <p class="flavor__catch">${esc(f.ja.catch)}</p>
      <p>${esc(f.ja.desc)}</p>
      <div class="flavor__meters">${meter('濃さ', f.rich)}${meter('甘さ', f.sweet)}</div>
      ${flavors.detailsVerified ? `<dl class="flavor__spec">
        <div><dt>おもな原材料</dt><dd>${esc(f.ja.ingredients)}</dd></div>
        <div><dt>アレルギー物質</dt><dd>${f.allergens.map((a) => esc(flavors.allergenNames[a].ja)).join('、')}</dd></div>
      </dl>` : '<p class="flavor__pending">原材料・アレルギー物質は確認中です。店頭のスタッフにおたずねください。</p>'}
    </div>
  </div>
</section>`).join('')}

<section class="texture texture--flavors" aria-labelledby="fl-texture">
  ${m('T01', { fill: true, cls: 'texture__media', hideLabel: true })}
  <div class="texture__body wrap reveal">
    <p class="eyebrow eyebrow--light" lang="en">Texture</p>
    <h2 id="fl-texture" class="display">どの味も、<br>口当たりはふわり。</h2>
    <p>素材は濃く、冷たすぎず、甘すぎず。<br>スプーンがすっと入る、やわらかさです。</p>
  </div>
</section>

<section class="section section--paper center" aria-labelledby="fl-next">
  <div class="wrap wrap--narrow reveal">
    <h2 id="fl-next" class="display display--sm">いまの季節の味は、ニュースで。</h2>
    ${flavors.detailsVerified ? '<p>原材料・アレルギー物質について、くわしくは店頭スタッフにおたずねください。</p>' : ''}
    <a class="btn" href="${root}news/index.html?category=seasonal">季節のフレーバーを見る</a>
  </div>
</section>
`,
};
