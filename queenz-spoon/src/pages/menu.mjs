// 店内の QR コードから開く多言語メニュー。
// 定番は content/flavors.json、季節は content/news/*.md（category: seasonal）から自動で並びます。
// 表示する季節フレーバーは、見た人の端末の日付で menu_start〜menu_end を判定します。

export const UI = {
  ja: { article: 'お知らせを読む', title: 'メニュー', lead: 'お待ちのあいだに、ゆっくりお選びください。気になる味をタップすると説明が開きます。', signature: '定番', seasonal: '季節のフレーバー', soon: 'まもなく登場', rich: '濃さ', sweet: '甘さ', ingredients: 'おもな原材料', allergens: 'アレルギー物質', allergyNote: 'アレルギーについては、ご注文の前にスタッフへお知らせください。', until: 'まで', from: 'から', close: '閉じる', more: 'くわしく', noSeasonal: '今の季節のフレーバーは店頭でご確認ください。', lang: '言語', order: 'ご注文はカウンターでスタッフにお伝えください。サイズと価格は店頭の表示をご覧ください。', pending: '原材料・アレルギー物質は確認中です。スタッフにおたずねください。', showStaff: '', prices: 'サイズと価格', site: 'ホームページ', value: 'この一杯ができるまで。', valueLink: '素材と手間ひまを見る' },
  en: { article: 'Read the story (Japanese)', title: 'Menu', lead: 'Take your time while you wait. Tap a flavor to read more.', signature: 'Signature', seasonal: 'Seasonal', soon: 'Coming soon', rich: 'Richness', sweet: 'Sweetness', ingredients: 'Main ingredients', allergens: 'Allergens', allergyNote: 'If you have any allergies, please tell our staff before ordering.', until: 'until', from: 'from', close: 'Close', more: 'Details', noSeasonal: 'Please ask our staff about this season’s flavors.', lang: 'Language', order: 'Please order at the counter. Sizes and prices are displayed in the store.', pending: 'Ingredient and allergen details are being confirmed. Please ask our staff.', showStaff: 'Show this to our staff', prices: 'Sizes & prices', site: 'Website', value: 'How each scoop is made.', valueLink: 'How we make it (Japanese)' },
  zh: { article: '阅读详情（日文）', title: '菜单', lead: '等候时请慢慢挑选。点击口味即可查看介绍。', signature: '经典口味', seasonal: '季节限定', soon: '即将推出', rich: '浓郁度', sweet: '甜度', ingredients: '主要原料', allergens: '过敏原', allergyNote: '如有过敏，请在点单前告知店员。', until: '截止', from: '起', close: '关闭', more: '详情', noSeasonal: '本季限定口味请向店员咨询。', lang: '语言', order: '请在柜台点单。规格与价格请参看店内标示。', pending: '原料与过敏原信息正在确认中，请咨询店员。', showStaff: '请将此画面出示给店员', prices: '规格与价格', site: '官网', value: '这一杯是怎样做成的。', valueLink: '我们的制作方式（日文）' },
  tw: { article: '閱讀詳情（日文）', title: '菜單', lead: '等候時請慢慢挑選。點選口味即可查看介紹。', signature: '經典口味', seasonal: '季節限定', soon: '即將推出', rich: '濃郁度', sweet: '甜度', ingredients: '主要原料', allergens: '過敏原', allergyNote: '如有過敏，請在點餐前告知店員。', until: '截止', from: '起', close: '關閉', more: '詳情', noSeasonal: '本季限定口味請向店員詢問。', lang: '語言', order: '請在櫃檯點餐。規格與價格請參看店內標示。', pending: '原料與過敏原資訊確認中，請詢問店員。', showStaff: '請將此畫面出示給店員', prices: '規格與價格', site: '官網', value: '這一杯是怎麼做成的。', valueLink: '我們的製作方式（日文）' },
  ko: { article: '소식 읽기(일본어)', title: '메뉴', lead: '기다리시는 동안 천천히 골라 보세요. 맛을 누르면 설명이 열립니다.', signature: '기본 메뉴', seasonal: '시즌 한정', soon: '곧 출시', rich: '진한 정도', sweet: '단맛', ingredients: '주요 원재료', allergens: '알레르기 유발 물질', allergyNote: '알레르기가 있으시면 주문 전에 직원에게 알려 주세요.', until: '까지', from: '부터', close: '닫기', more: '자세히', noSeasonal: '시즌 메뉴는 직원에게 문의해 주세요.', lang: '언어', order: '주문은 카운터에서 해 주세요. 사이즈와 가격은 매장 안내를 확인해 주세요.', pending: '원재료와 알레르기 정보는 확인 중입니다. 직원에게 문의해 주세요.', showStaff: '이 화면을 직원에게 보여 주세요', prices: '사이즈와 가격', site: '홈페이지', value: '이 한 컵이 만들어지기까지.', valueLink: '만드는 과정 보기(일본어)' },
  es: { article: 'Leer la noticia (en japonés)', title: 'Carta', lead: 'Elige con calma mientras esperas. Toca un sabor para ver más.', signature: 'Clásicos', seasonal: 'De temporada', soon: 'Muy pronto', rich: 'Intensidad', sweet: 'Dulzor', ingredients: 'Ingredientes principales', allergens: 'Alérgenos', allergyNote: 'Si tienes alguna alergia, avísanos antes de pedir.', until: 'hasta', from: 'desde', close: 'Cerrar', more: 'Ver más', noSeasonal: 'Pregunta al personal por los sabores de temporada.', lang: 'Idioma', order: 'Pide en el mostrador. Los tamaños y precios se indican en la tienda.', pending: 'Estamos confirmando ingredientes y alérgenos. Pregunta al personal.', showStaff: 'Muestra esta pantalla al personal', prices: 'Tamaños y precios', site: 'Web', value: 'Así se hace cada bola.', valueLink: 'Cómo lo hacemos (en japonés)' },
  fr: { article: 'Lire l’article (en japonais)', title: 'Carte', lead: 'Prenez le temps de choisir pendant l’attente. Touchez un parfum pour en savoir plus.', signature: 'Classiques', seasonal: 'De saison', soon: 'Bientôt', rich: 'Intensité', sweet: 'Douceur', ingredients: 'Ingrédients principaux', allergens: 'Allergènes', allergyNote: 'En cas d’allergie, merci de le signaler avant de commander.', until: 'jusqu’au', from: 'à partir du', close: 'Fermer', more: 'Détails', noSeasonal: 'Demandez à notre équipe les parfums de saison.', lang: 'Langue', order: 'Commandez au comptoir. Les formats et les prix sont affichés en boutique.', pending: 'Ingrédients et allergènes en cours de vérification. Demandez à notre équipe.', showStaff: 'Montrez cet écran à notre équipe', prices: 'Formats et prix', site: 'Site web', value: 'Comment naît chaque boule.', valueLink: 'Notre façon de faire (en japonais)' },
};

export default {
  out: 'menu.html',
  title: 'メニュー / Menu',
  description: "Queen'z Spoon の店内メニュー。日本語・English・简体中文・繁體中文・한국어・Español・Français で定番と季節のフレーバーをご覧いただけます。",
  bodyClass: 'page-menu',
  bare: true,
  head: '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500;600&display=swap">',
  render: ({ root, site, flavors, seasonalMenu, m, esc }) => {
    const data = {
      ui: UI,
      verified: !!flavors.detailsVerified,
      prices: site.prices || [],
      languages: flavors.languages,
      allergenNames: flavors.allergenNames,
      signature: flavors.items.map(({ id, shot, color, rich, sweet, allergens, ...rest }) => {
        const langs = {};
        for (const { code } of flavors.languages) langs[code] = rest[code];
        return { id, shot, color, rich, sweet, allergens, ...langs };
      }),
      seasonal: seasonalMenu().map((s) => ({ ...s, url: root + s.url })),
    };
    // 写真枠は JS からも使えるように、id → HTML の対応表を埋め込む
    const shots = {};
    // 一覧のボタンの中では飾り（読み上げない）、詳細シートでは写真として扱う
    // 写真枠（shot）のない季節フレーバーは、tone の色だけの枠にする
    const toneBox = (tone, inline) => inline
      ? `<span class="media media--photo tone-${esc(tone)}" style="--ratio:1/1" aria-hidden="true"><span class="ph"></span></span>`
      : `<div class="media media--photo tone-${esc(tone)}" style="--ratio:3/2" aria-hidden="true"><div class="ph"></div></div>`;
    for (const it of [...data.signature, ...data.seasonal]) {
      if (!it.shot) {
        it.shot = `tone:${it.tone}`;
        shots[it.shot] = toneBox(it.tone, true);
        shots[it.shot + ':full'] = toneBox(it.tone, false);
        continue;
      }
      shots[it.shot] = m(it.shot, { hideLabel: true, inline: true, decorative: true });
      shots[it.shot + ':full'] = m(it.shot, { hideLabel: true, alt: it.ja.name });
    }
    const json = JSON.stringify({ ...data, shots }).replace(/</g, '\\u003c');
    const card = (it) => `<li><button class="menu-item" type="button" data-item="${esc(it.id)}" style="--flavor:${it.color}">
        ${shots[it.shot]}
        <span class="menu-item__text"><span class="menu-item__name">${esc(it.ja.name)}</span><span class="menu-item__catch">${esc(it.ja.catch || '')}</span></span>
      </button></li>`;
    return `
<div class="menu-app" data-menu-app>
  <div class="menu-app__bar">
    <div class="wrap">
      <div class="lang-switch" role="group" aria-label="言語 / Language" data-lang-switch>
        ${flavors.languages.map((l) => `<button type="button" lang="${l.code}" data-lang="${l.code}" aria-pressed="${l.code === 'ja'}">${esc(l.label)}</button>`).join('')}
      </div>
    </div>
  </div>
  <div class="wrap menu-app__body" data-menu-body>
    <h1 class="page-title page-title--sm" data-ui="title">メニュー</h1>
    <p class="menu-app__lead" data-ui="lead">${UI.ja.lead}</p>
    <div class="menu-order" data-order><p data-ui="order">${UI.ja.order}</p></div>
    <h2 class="menu-sec" data-ui="signature">定番</h2>
    <ul class="menu-grid" role="list" data-list="signature">${data.signature.map(card).join('')}</ul>
    <h2 class="menu-sec" data-ui="seasonal">季節のフレーバー</h2>
    <ul class="menu-grid" role="list" data-list="seasonal">${(() => {
      // JS が動かないときの初期表示：確定済みはビルドした日の日付で、未確定は menu_active で判定
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const now = data.seasonal.filter((s) => (s.confirmed ? s.start <= today && (!s.end || today <= s.end) : s.active));
      return now.length ? now.map(card).join('') : `<li class="menu-empty">${UI.ja.noSeasonal}</li>`;
    })()}</ul>
    <p class="menu-app__note" data-ui="allergyNote">${UI.ja.allergyNote}</p>
    <p class="menu-value"><span data-ui="value">${UI.ja.value}</span> <a href="${root}craft.html#price-title" data-ui="valueLink">${UI.ja.valueLink}</a></p>
  </div>
</div>
<dialog class="sheet" data-sheet aria-labelledby="sheet-title">
  <div class="sheet__inner" data-sheet-body></div>
</dialog>
<script type="application/json" id="menu-data">${json}</script>
`;
  },
};
