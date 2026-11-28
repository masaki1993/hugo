import type { Attribute, Cart, Flavor, OptionProduct, SetProduct } from '../types';

export interface LineInput {
  merchandiseId: string;
  quantity: number;
  attributes?: Attribute[];
}

/** カートの持ち方：Shopify ならカート ID、デモならカートの中身そのもの（Cookie に入れる文字列） */
export interface CartResult {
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
  setAttributes(token: string, attrs: Record<string, string>): Promise<CartResult>;
  setDiscountCodes(token: string, codes: string[]): Promise<CartResult>;
}
