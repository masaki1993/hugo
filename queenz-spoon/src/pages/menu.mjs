// 店内の QR コードから開く多言語メニュー。
// 定番は content/flavors.json、季節は content/news/*.md（category: seasonal）から自動で並びます。
// 表示する季節フレーバーは、見た人の端末の日付で menu_start〜menu_end を判定します。

export const UI = {
  ja: { title: 'メニュー', lead: 'お待ちのあいだに、ゆっくりお選びください。気になる味をタップすると説明が開きます。', signature: '定番', seasonal: '季節のフレーバー', soon: 'まもなく登場', rich: '濃さ', sweet: '甘さ', ingredients: 'おもな原材料', allergens: 'アレルギー物質', allergyNote: 'アレルギーについては、ご注文の前にスタッフへお知らせください。', until: 'まで', from: 'から', close: '閉じる', more: 'くわしく', noSeasonal: '今の季節のフレーバーは店頭でご確認ください。', lang: '言語' },
  en: { title: 'Menu', lead: 'Take your time while you wait. Tap a flavor to read more.', signature: 'Signature', seasonal: 'Seasonal', soon: 'Coming soon', rich: 'Richness', sweet: 'Sweetness', ingredients: 'Main ingredients', allergens: 'Allergens', allergyNote: 'If you have any allergies, please tell our staff before ordering.', until: 'until', from: 'from', close: 'Close', more: 'Details', noSeasonal: 'Please ask our staff about this season’s flavors.', lang: 'Language' },
  zh: { title: '菜单', lead: '等候时请慢慢挑选。点击口味即可查看介绍。', signature: '经典口味', seasonal: '季节限定', soon: '即将推出', rich: '浓郁度', sweet: '甜度', ingredients: '主要原料', allergens: '过敏原', allergyNote: '如有过敏，请在点单前告知店员。', until: '截止', from: '起', close: '关闭', more: '详情', noSeasonal: '本季限定口味请向店员咨询。', lang: '语言' },
  es: { title: 'Carta', lead: 'Elige con calma mientras esperas. Toca un sabor para ver más.', signature: 'Clásicos', seasonal: 'De temporada', soon: 'Muy pronto', rich: 'Intensidad', sweet: 'Dulzor', ingredients: 'Ingredientes principales', allergens: 'Alérgenos', allergyNote: 'Si tienes alguna alergia, avísanos antes de pedir.', until: 'hasta', from: 'desde', close: 'Cerrar', more: 'Ver más', noSeasonal: 'Pregunta al personal por los sabores de temporada.', lang: 'Idioma' },
  fr: { title: 'Carte', lead: 'Prenez le temps de choisir pendant l’attente. Touchez un parfum pour en savoir plus.', signature: 'Classiques', seasonal: 'De saison', soon: 'Bientôt', rich: 'Intensité', sweet: 'Douceur', ingredients: 'Ingrédients principaux', allergens: 'Allergènes', allergyNote: 'En cas d’allergie, merci de le signaler avant de commander.', until: 'jusqu’au', from: 'à partir du', close: 'Fermer', more: 'Détails', noSeasonal: 'Demandez à notre équipe les parfums de saison.', lang: 'Langue' },
};

export default {
  out: 'menu.html',
  title: 'メニュー / Menu',
  description: "Queen'z Spoon の店内メニュー。日本語・English・中文・Español・Français で定番と季節のフレーバーをご覧いただけます。",
  bodyClass: 'page-menu',
  head: '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500;600&display=swap">',
  render: ({ root, flavors, seasonalMenu, m, esc }) => {
    const data = {
      ui: UI,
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
    for (const it of [...data.signature, ...data.seasonal]) {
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
    <h2 class="menu-sec" data-ui="signature">定番</h2>
    <ul class="menu-grid" role="list" data-list="signature">${data.signature.map(card).join('')}</ul>
    <h2 class="menu-sec" data-ui="seasonal">季節のフレーバー</h2>
    <ul class="menu-grid" role="list" data-list="seasonal">${data.seasonal.map(card).join('')}</ul>
    <p class="menu-app__note" data-ui="allergyNote">${UI.ja.allergyNote}</p>
  </div>
</div>
<dialog class="sheet" data-sheet aria-labelledby="sheet-title">
  <div class="sheet__inner" data-sheet-body></div>
</dialog>
<script type="application/json" id="menu-data">${json}</script>
`;
  },
};
