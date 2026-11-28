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
  getFlavors(): Promise<Flavor[]>;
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
