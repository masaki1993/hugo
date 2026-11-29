// ストア全体で使う型。Shopify のデータもデモ用データも、この形にそろえてから画面に渡す。

export type Tone = 'milk' | 'pistachio' | 'cocoa' | 'matcha' | 'caramel' | 'chestnut' | 'berry' | 'store';

export interface Image {
  url: string;
  altText: string | null;
  width?: number;
  height?: number;
}

/** フレーバー（単品商品＝在庫管理の単位）。種類別・原材料などは商品メタフィールド */
export interface Flavor {
  id: string;
  variantId: string;
  handle: string;
  title: string;
  titleEn?: string;
  description: string;
  tone: Tone;
  color: string;
  kind: string; // 種類別（アイスクリーム／アイスミルク／ラクトアイス／氷菓）
  ingredients: string;
  allergens: string[];
  volume: string;
  storage: string;
  bestBefore?: string; // 期限表示（表示するかは［要決定］）
  quantityAvailable: number;
  available: boolean;
  seasonal?: boolean;
  rich?: number;
  sweet?: number;
  image?: Image | null;
}

export interface FixedFlavor {
  handle: string;
  quantity: number;
}

/** セット商品（バンドル）。choose＝カスタマイズバンドル、omakase＝固定バンドル */
export interface SetProduct {
  id: string;
  /** 「おすすめ順」の並び（小さいほど先）。Shopify では商品メタフィールド custom.sort_order。なければ後ろ */
  sortOrder?: number;
  variantId: string;
  handle: string;
  title: string;
  type: 'choose' | 'omakase';
  size: number;
  price: number; // 税込（軽減税率 8%）
  description: string;
  tone: Tone;
  fixedFlavors?: FixedFlavor[];
  available: boolean;
  image?: Image | null;
  /** ギャラリー用（Shopify の商品画像。なければ色の枠を4枚出す） */
  images?: Image[];
  /** 分類タグ（6cups / 12cups / 18cups / omakase / choose / classic / gift） */
  tags: string[];
}

export interface OptionProduct {
  id: string;
  variantId: string;
  handle: string;
  title: string;
  price: number; // 税込（10%）
  taxRate: number;
}

export interface Attribute {
  key: string;
  value: string;
}

export interface CartLine {
  id: string;
  /** この行に Shopify が割り当てた割引（行ごとの割引）。カート全体の割引は Cart.discount に含まれる */
  discount?: number;
  merchandiseId: string;
  quantity: number;
  title: string;
  kind: 'set' | 'option';
  set?: SetProduct;
  unitPrice: number;
  totalPrice: number;
  taxRate: number;
  attributes: Attribute[];
  /** このセットで送るフレーバー（選べるセットは選んだもの、おまかせは固定の構成） */
  flavors: { handle: string; title: string; quantity: number }[];
}

export interface Cart {
  id: string;
  lines: CartLine[];
  attributes: Record<string, string>;
  discountCodes: { code: string; applicable: boolean }[];
  /** セットの数 */
  totalQuantity: number;
  /** カップの数（Σ セットの個数 × 数量）。送料の箱の大きさはこれで決める */
  totalCups: number;
  subtotal: number;
  discount: number;
  checkoutUrl: string;
}

export interface OrderSummary {
  id: string;
  /** 発送フレーバーの記録がまだなく、明細がセットの単位になっていない（注文の処理中）。再注文はまだできない */
  recordPending?: boolean;
  name: string; // #1001
  processedAt: string;
  total: number;
  financialStatus: string;
  fulfillmentStatus: string;
  trackingNumbers: string[];
  isGift: boolean;
  lines: {
    title: string;
    quantity: number;
    merchandiseId: string;
    attributes: Attribute[];
    flavors: { handle: string; title: string; quantity: number }[];
  }[];
  shippingAddress?: string;
  deliveryDate?: string;
  deliveryTime?: string;
}

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  addresses: { id: string; formatted: string; isDefault: boolean }[];
}
