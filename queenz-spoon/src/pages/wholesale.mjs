export default {
  out: 'wholesale.html',
  title: 'ホテル・レストラン・カフェの方へ',
  description: "ホテル・レストラン・カフェのデザートに。Queen'z Spoon のジェラートの業務用のお届け、季節のフレーバーやコラボレーションのご相談を承っています。",
  nav: 'wholesale',
  render: ({ root, m, site, esc }) => `
<header class="page-hero page-hero--media">
  ${m('B01', { fill: true, cls: 'page-hero__media', hideLabel: true })}
  <div class="page-hero__body wrap">
    <p class="eyebrow eyebrow--light" lang="en">For Hotels, Restaurants &amp; Cafés</p>
    <h1 class="page-title">コースの最後の、<br>ひと皿に。</h1>
    <p class="page-hero__lead page-hero__lead--light">ホテル・レストラン・カフェの皆さまへ。<br>Queen'z Spoon のジェラートを、お店のデザートに取り入れてみませんか。</p>
    <a class="btn btn--light" href="#inquiry">相談する</a>
  </div>
</header>

<section class="section" aria-labelledby="why-title">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">Why Queen'z Spoon</p>
      <h2 id="why-title" class="display">食事の余韻を、<br class="sp">こわさないデザート。</h2>
      <p>コース料理の締めくくりとして取り入れたい、というお声をいただいています。とくに、ホテルや本格的なレストランで喜ばれています。</p>
    </div>
    <ul class="feature-grid" role="list">
      <li class="reveal"><h3>素材が主役の味</h3><p>産地から届く素材を手間ひまかけて仕込むので、季節の素材の香りがそのまま伝わります。</p></li>
      <li class="reveal"><h3>甘すぎない、重すぎない</h3><p>冷たすぎず甘すぎない口当たりは、コースの最後でも軽やかに楽しんでいただけます。</p></li>
      <li class="reveal"><h3>季節に合わせて</h3><p>季節の素材を使ったフレーバーのご提案も、ご相談ください。</p></li>
    </ul>
  </div>
</section>

<section class="section section--paper" aria-labelledby="offer-title">
  <div class="wrap split__grid">
    <div class="split__media reveal">${m('B02', { hideLabel: true, alt: '業務用の容器' })}</div>
    <div class="split__body reveal">
      <p class="eyebrow" lang="en">What we offer</p>
      <h2 id="offer-title" class="display">ご相談いただけること</h2>
      <ul class="check-list">
        <li><strong>まとまった量でのお届け</strong><span>定番・季節のフレーバーを、お店で使いやすい量と形でご用意します（量・形はご相談ください）。</span></li>
        <li><strong>お店の料理に合わせたフレーバー</strong><span>コースの流れや季節の食材に合わせて、一緒に考えます。</span></li>
        <li><strong>コラボレーション・イベント</strong><span>期間限定のメニューやイベントでのご提供もご相談ください。</span></li>
      </ul>
      <p class="small">数量・お届け方法・価格は、お店の規模やご希望をうかがってからご提案します。</p>
    </div>
  </div>
</section>

${site.cases.length || site.draft ? `<section class="section section--tight" aria-labelledby="case-title">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">Our Partners</p>
      <h2 id="case-title" class="display display--sm">取り入れていただいているお店</h2>
    </div>
    <ul class="case-list" role="list">
      ${site.cases.length
        ? site.cases.map((c) => `<li class="case case--real reveal"><h3>${esc(c.name)}</h3><p>${esc(c.text)}</p></li>`).join('')
        : `<li class="case reveal"><h3>導入事例の枠（制作中のみ表示）</h3><p>掲載の許可をいただいたお店を content/site.json の cases に入れると、ここに並びます。公開版では、空のあいだはこの欄ごと表示されません。</p></li>`}
    </ul>
  </div>
</section>` : ''}

<section class="section" aria-labelledby="flow-title">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">How it works</p>
      <h2 id="flow-title" class="display">お取引までの流れ</h2>
    </div>
    <ol class="flow" role="list">
      <li class="reveal"><span class="flow__num" lang="en">01</span><h3>お問い合わせ</h3><p>下のフォームから、お店の情報とご希望をお送りください。</p></li>
      <li class="reveal"><span class="flow__num" lang="en">02</span><h3>お打ち合わせ</h3><p>お店のコースや季節のメニュー、ご希望の量をうかがいます。</p></li>
      <li class="reveal"><span class="flow__num" lang="en">03</span><h3>ご提案</h3><p>フレーバー・数量・お届けの頻度をご提案します。</p></li>
      <li class="reveal"><span class="flow__num" lang="en">04</span><h3>お届け開始</h3><p>季節が変わるごとのご相談も、続けて承ります。</p></li>
    </ol>
  </div>
</section>

<section class="section section--paper" id="inquiry" aria-labelledby="inquiry-title">
  <div class="wrap wrap--narrow">
    <div class="section-head reveal">
      <p class="eyebrow" lang="en">Inquiry</p>
      <h2 id="inquiry-title" class="display">お問い合わせ</h2>
      <p>内容を確認のうえ、担当者からご連絡します。<span class="req-mark" aria-hidden="true">＊</span>は必須項目です。</p>
    </div>
    ${form('b2b')}
  </div>
</section>
`,
};

export function form(kind) {
  const b2b = kind === 'b2b';
  const field = (id, label, input, { req = false, hint = '' } = {}) => `
    <div class="field">
      <label for="${id}">${label}${req ? '<span class="req-mark" aria-hidden="true">＊</span><span class="sr-only">（必須）</span>' : ''}</label>
      ${hint ? `<p class="field__hint" id="${id}-hint">${hint}</p>` : ''}
      ${input}
      <p class="field__error" id="${id}-error" data-error-for="${id}" hidden></p>
    </div>`;
  const attrs = (id, extra = '') => `id="${id}" name="${id}" ${extra} aria-describedby="${id}-error"`;
  return `
<form class="form" data-form="${kind}" novalidate>
  ${b2b ? '' : field('topic', 'お問い合わせの種類', `<select ${attrs('topic', 'required')}><option value="">選んでください</option><option>ホテル・レストラン・カフェでのお取り扱い</option><option>オンラインショップのご注文について</option><option>取材・撮影のご依頼</option><option>その他</option></select>`, { req: true })}
  ${b2b ? field('company', '店舗名・会社名', `<input type="text" ${attrs('company', 'required autocomplete="organization"')}>`, { req: true }) : ''}
  ${b2b ? field('type', 'お店の種類', `<select ${attrs('type', 'required')}><option value="">選んでください</option><option>ホテル</option><option>レストラン</option><option>カフェ</option><option>その他</option></select>`, { req: true }) : ''}
  ${field('name', 'お名前', `<input type="text" ${attrs('name', 'required autocomplete="name"')}>`, { req: true })}
  ${field('email', 'メールアドレス', `<input type="email" ${attrs('email', 'required autocomplete="email" inputmode="email"')}>`, { req: true })}
  ${field('tel', '電話番号', `<input type="tel" ${attrs('tel', 'autocomplete="tel" inputmode="tel"')}>`)}
  ${b2b ? field('area', 'お店の地域', `<input type="text" ${attrs('area', 'autocomplete="address-level1" placeholder="例：○○市○○区"')}>`) : ''}
  ${b2b ? field('volume', 'ご希望の量の目安', `<input type="text" ${attrs('volume', 'placeholder="例：週に1回、コース30名分ほど"')}>`) : ''}
  ${b2b ? `<div class="field field--check"><input type="checkbox" id="tasting" name="tasting" value="希望する"><label for="tasting">試食・サンプルを希望する</label></div>` : ''}
  ${b2b ? field('start', 'ご希望の開始時期', `<input type="text" ${attrs('start', 'placeholder="例：2月のコースから"')}>`) : ''}
  ${field('message', b2b ? 'ご相談内容' : 'お問い合わせ内容', `<textarea rows="6" ${attrs('message', 'required')}${b2b ? ' placeholder="例：コースのデザートとして、月に◯回ほど。季節のフレーバーで検討しています。"' : ''}></textarea>`, { req: true })}
  <div class="field field--check">
    <input type="checkbox" id="agree" name="agree" required aria-describedby="agree-error">
    <label for="agree">入力した内容を、お問い合わせへの返信のために使うことに同意します（<a href="privacy.html" target="_blank" rel="noopener">個人情報の取り扱い<span class="sr-only">（新しいタブで開きます）</span></a>）</label>
    <p class="field__error" id="agree-error" data-error-for="agree" hidden></p>
  </div>
  <div class="hp-field" aria-hidden="true"><label for="hp_url-${kind}">この欄は空のままにしてください</label><input type="text" id="hp_url-${kind}" name="hp_url" tabindex="-1" autocomplete="off"></div>
  <button class="btn btn--wide" type="submit">送信する</button>
  <div class="form__done" data-form-done tabindex="-1" hidden></div>
</form>`;
}
