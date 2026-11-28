export default {
  out: 'story.html',
  title: 'ブランドについて',
  description: "Queen'z Spoon のコンセプト。仕事・子育て・学びを頑張るすべての女性（クイーン）に、食べて元気になれる一杯を。",
  nav: 'story',
  render: ({ root, m, site, esc }) => `
<header class="page-hero page-hero--media">
  ${m('Q01', { fill: true, cls: 'page-hero__media', hideLabel: true })}
  <div class="page-hero__body wrap">
    <p class="eyebrow eyebrow--light" lang="en">Our Story</p>
    <h1 class="page-title">ひとさじで、<br>明日も頑張れる。</h1>
  </div>
</header>

<section class="section" aria-labelledby="queen-title">
  <div class="wrap wrap--narrow reveal">
    <p class="eyebrow" lang="en">Who is the Queen?</p>
    <h2 id="queen-title" class="display">クイーンは、あなたのこと。</h2>
    <div class="prose">
      <p>朝から仕事に向かう人。子どもを抱えて走りまわる人。夜おそくまで机に向かう人。</p>
      <p>私たちは、毎日を一生懸命に生きるすべての女性を「クイーン」と呼んでいます。誰かのために頑張るその人にこそ、自分のためのごほうびがあっていい。そう思って、この店の名前を Queen'z Spoon としました。</p>
      <p>ひとさじ口に運んだら、肩の力がふっと抜けて、すこし元気になる。食べ終わるころには「明日も頑張ろう」と思える。私たちがつくりたいのは、そんな一杯です。</p>
    </div>
  </div>
</section>

<section class="split section section--paper" aria-labelledby="taste-title">
  <div class="wrap split__grid">
    <div class="split__media reveal">${m('T02', { hideLabel: true, alt: 'カップに盛ったジェラートの断面' })}</div>
    <div class="split__body reveal">
      <p class="eyebrow" lang="en">Our Gelato</p>
      <h2 id="taste-title" class="display">濃いのに、ふわり。</h2>
      <div class="prose">
        <p>Queen'z Spoon のジェラートは、素材の味がしっかり濃いのに、口当たりはふわっと軽く、なめらかです。</p>
        <p>冷たすぎず、甘すぎず。甘いものが少し苦手な人にも「これなら食べられる」と言っていただけるように、甘さはいつも控えめにしています。</p>
        <p>スプーンを入れるとすっと沈み、クリームと見まがうほどのやわらかさ。その一瞬まで、おいしさのうちだと考えています。</p>
      </div>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="promise-title">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">Our Promise</p>
      <h2 id="promise-title" class="display">私たちが大切にしている、3つのこと。</h2>
    </div>
    <ol class="promise" role="list">
      <li class="reveal"><span class="promise__num" lang="en">01</span><h3>素材は、産地から</h3><p>できるだけ産地から直接届けていただき、無農薬かどうかなども調べながら選んでいます。</p></li>
      <li class="reveal"><span class="promise__num" lang="en">02</span><h3>手間は、惜しまない</h3><p>追熟させ、蒸して、手でくり抜く。できあいのものでは出せない香りのために。</p></li>
      <li class="reveal"><span class="promise__num" lang="en">03</span><h3>甘さは、控えめに</h3><p>冷たすぎず、甘すぎず。甘いものが少し苦手な人にも「これなら食べられる」と言ってもらえる一杯に。</p></li>
    </ol>
  </div>
</section>

<section class="section section--paper" aria-labelledby="team-title">
  <div class="wrap split__grid split__grid--reverse">
    <div class="split__media reveal">${m('S02', { hideLabel: true, alt: '仕込みをするスタッフ' })}</div>
    <div class="split__body reveal">
      <p class="eyebrow" lang="en">The Team</p>
      <h2 id="team-title" class="display">毎日の一杯は、<br>店のみんなで。</h2>
      <div class="prose">
        <p>レシピの考え方と味の基準は、シェフ${site.chef.name ? `の${esc(site.chef.name)}` : ''}とともにつくりました。</p>
        <p>そして毎日の仕込みは、そのレシピと手順を受け継いだお店のスタッフが、ひとつずつ丁寧に行っています。毎日同じ手順で。いつ来ても同じ「ふわり」に出会えるように。</p>
      </div>
      <div class="chef-note">
        ${m('S03', { hideLabel: true, alt: 'シェフ' })}
        <p><span class="chef-note__label">レシピ監修</span><span>シェフ${site.chef.name ? `　${esc(site.chef.name)}` : (site.draft ? '（お名前は確定後に掲載）' : '')}</span></p>
      </div>
    </div>
  </div>
</section>

<section class="section center" aria-labelledby="next-title">
  <div class="wrap wrap--narrow reveal">
    <h2 id="next-title" class="display display--sm">素材と、その手間ひまについて。</h2>
    <a class="btn" href="${root}craft.html">素材と手間ひまを見る</a>
  </div>
</section>
`,
};
