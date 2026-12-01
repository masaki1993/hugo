import type { Attribute, Cart, Flavor, OptionProduct, SetProduct } from '../types';

export interface LineInput {
  merchandiseId: string;
  quantity: number;
  attributes?: Attribute[];
}

/** カートの持ち方：Shopify ならカート ID、デモならカートの中身そのもの（Cookie に入れる文字列） */
export interface CartResult {
  /** 在庫切れ・在庫不足で、頼んだ数が入らなかったとき true（Shopify が行を外した／数を減らした） */
  stockWarning?: boolean;
  token: string;
  cart: Cart;
}

export interface CommerceAdapter {
  mode: 'shopify' | 'demo';
  /** fresh: true で、キャッシュを使わずに最新の在庫を取る（カートに入れる前・手続きの前の確認用） */
  getFlavors(opts?: { fresh?: boolean }): Promise<Flavor[]>;
  getSets(): Promise<SetProduct[]>;
  getSet(handle: string): Promise<SetProduct | null>;
  getOptions(): Promise<OptionProduct[]>;
  getCart(token: string | undefined): Promise<Cart | null>;
  addLines(token: string | undefined, lines: LineInput[]): Promise<CartResult>;
  updateLine(token: string, lineId: string, quantity: number): Promise<CartResult>;
  removeLines(token: string, lineIds: string[]): Promise<CartResult>;
  /** 渡したキーだけを書き換える（ほかの属性は残す）。値が空のキーは消す */
  setAttributes(token: string, attrs: Record<string, string>): Promise<CartResult>;
  /** ログイン中の会員とカートを結び付ける（チェックアウトで住所帳が使える）。国は日本 */
  setBuyer(token: string, customerAccessToken: string | null): Promise<CartResult>;
  setDiscountCodes(token: string, codes: string[]): Promise<CartResult>;
  /** カートで選んだ都道府県と郵便番号を、チェックアウトの配送先に先に入れておく（違う県を入れて日付と送料がずれるのを防ぐ） */
  setDeliveryAddress(token: string, address: { provinceCode: string; zip?: string }): Promise<CartResult>;
}
