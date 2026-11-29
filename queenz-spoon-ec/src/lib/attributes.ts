// 注文属性（カート属性 → 注文属性）のキー名。
// 配送日時アプリ・ギフトアプリ・物流連携と合わせて固定し、変更しない（仕様 8章「属性キーの固定」）。
// 一覧は docs/attribute-keys.md にも載せている。

export const CART_ATTR = {
  /** 配送希望日 YYYY-MM-DD（空＝指定なし） */
  deliveryDate: 'delivery_date',
  /** 配送希望時間帯 ID（content/delivery.json の timeSlots） */
  deliveryTime: 'delivery_time',
  /** 配送先の都道府県（カートで選んだもの。配達日数と送料の計算に使う） */
  deliveryPrefecture: 'delivery_prefecture',
  /** カートで入れた郵便番号（任意。お届けできる地域かの確認用） */
  deliveryPostalCode: 'delivery_postal_code',
  /** ギフト注文か（"true" / "false"） */
  gift: 'gift',
  /** 熨斗の種類 ID */
  giftNoshi: 'gift_noshi',
  /** 熨斗の名入れ */
  giftNoshiName: 'gift_noshi_name',
  /** 包装 ID */
  giftWrapping: 'gift_wrapping',
  /** メッセージカード */
  giftMessage: 'gift_message',
  /** 金額入りの明細を同梱しない（ギフトは必ず "true"） */
  hidePrices: 'hide_prices',
} as const;

/** 行（ライン）の属性。先頭が "_" のキーはチェックアウトで顧客に表示されない */
export const LINE_ATTR = {
  /** 選べるセットで選んだフレーバー（JSON: [{handle, variantId, quantity}]）。Cart Transform で構成品に展開する */
  bundleFlavors: '_bundle_flavors',
  /** 用途（home / gift） */
  purpose: '_purpose',
} as const;

export type CartAttrKey = (typeof CART_ATTR)[keyof typeof CART_ATTR];

export const ALL_CART_ATTR_KEYS: string[] = Object.values(CART_ATTR);
