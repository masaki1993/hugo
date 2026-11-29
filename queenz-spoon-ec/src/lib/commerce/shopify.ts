// Shopify モード：Storefront API で商品とカートを扱う。チェックアウトは Shopify の画面に移る。

import { assertNoUserErrors, storefront } from '../shopify/storefront';
import * as Q from '../shopify/queries';
import { mapCart, mapFlavor, mapOption, mapSet, type SfCart, type SfProduct } from '../shopify/map';
import type { CartResult, CommerceAdapter, LineInput } from './types';
import type { Flavor, SetProduct } from '../types';
import { sortSets } from '../collections';

export const CATALOG_TAG = 'catalog';
const CATALOG = { revalidate: 60, tags: [CATALOG_TAG] };

/** fresh=true は在庫確認用（キャッシュを使わない） */
async function productsByTag(tag: string, fresh = false): Promise<SfProduct[]> {
  const all: SfProduct[] = [];
  let after: string | null = null;
  // 100件を超えても取りこぼさない（上限10ページ）
  for (let page = 0; page < 10; page++) {
    const data: { products: { nodes: SfProduct[]; pageInfo?: { hasNextPage: boolean; endCursor: string | null } } } = await storefront(Q.PRODUCTS_BY_TAG, { query: `tag:${tag}`, after }, fresh ? {} : CATALOG);
    all.push(...data.products.nodes);
    if (!data.products.pageInfo?.hasNextPage) break;
    after = data.products.pageInfo.endCursor;
  }
  return all;
}

/** フレーバーの名前。商品一覧と同じキャッシュ（60秒・Webhook で即時更新）を使う */
async function flavorTitles(): Promise<Record<string, string>> {
  const flavors = (await productsByTag('flavor')).map(mapFlavor);
  return Object.fromEntries(flavors.map((f: Flavor) => [f.handle, f.title]));
}

/**
 * セットが買えるかを、フレーバーの在庫からも決める（Shopify 側でセットの在庫がフレーバーと連動しない設定でも、売り切れを表示できる）。
 * おまかせ：入っているフレーバーが全部そろう。選べる：在庫の合計がセットの個数以上
 */
function withFlavorStock(set: SetProduct, flavors: Flavor[]): SetProduct {
  if (!set.available) return set;
  const stock = (handle: string) => {
    const f = flavors.find((x) => x.handle === handle);
    return f && f.available ? f.quantityAvailable : 0;
  };
  const available = set.type === 'omakase' ? (set.fixedFlavors ?? []).every((ff) => stock(ff.handle) >= ff.quantity) : flavors.reduce((s, f) => s + stock(f.handle), 0) >= set.size;
  return { ...set, available };
}

type Payload = { cart: SfCart | null; userErrors: { message: string; field?: string[] | null; code?: string | null }[]; warnings?: { code: string; message: string }[] };

async function cartResult(payload: Payload): Promise<CartResult> {
  assertNoUserErrors(payload);
  if (!payload.cart) throw new Error('カートを取得できませんでした');
  const stockWarning = (payload.warnings ?? []).some((x) => /OUT_OF_STOCK|NOT_ENOUGH_STOCK/.test(x.code));
  return { token: payload.cart.id, cart: mapCart(payload.cart, await flavorTitles()), ...(stockWarning ? { stockWarning } : {}) };
}

export const shopifyAdapter: CommerceAdapter = {
  mode: 'shopify',
  async getFlavors(opts) {
    return (await productsByTag('flavor', opts?.fresh)).map(mapFlavor);
  },
  async getSets() {
    const [sets, flavors] = await Promise.all([productsByTag('set'), productsByTag('flavor')]);
    const fl = flavors.map(mapFlavor);
    // 並びは、お店が決めた順（custom.sort_order）。トップと一覧の「おすすめ順」に使う
    return sortSets(sets.map((p) => withFlavorStock(mapSet(p), fl)), 'recommended');
  },
  async getSet(handle) {
    const [data, flavors] = await Promise.all([storefront<{ product: SfProduct | null }>(Q.PRODUCT_BY_HANDLE, { handle }, CATALOG), productsByTag('flavor')]);
    return data.product && data.product.tags.includes('set') ? withFlavorStock(mapSet(data.product), flavors.map(mapFlavor)) : null;
  },
  async getOptions() {
    return (await productsByTag('option')).map(mapOption);
  },
  async getCart(token) {
    if (!token) return null;
    const data = await storefront<{ cart: SfCart | null }>(Q.CART_QUERY, { id: token });
    return data.cart ? mapCart(data.cart, await flavorTitles()) : null;
  },
  async addLines(token, lines: LineInput[]) {
    if (!token) {
      const data = await storefront<{ cartCreate: Payload }>(Q.CART_CREATE, { input: { lines } });
      return cartResult(data.cartCreate);
    }
    const data = await storefront<{ cartLinesAdd: Payload }>(Q.CART_LINES_ADD, { cartId: token, lines });
    // 確認から追加までの間にカートがなくなった（注文が完了した）ときは、新しいカートを作って入れる
    // （在庫切れなど、ほかの理由のエラーはそのまま知らせる）
    const errs = data.cartLinesAdd.userErrors ?? [];
    const gone = !data.cartLinesAdd.cart && (errs.length === 0 || errs.some((e) => (e.field ?? []).includes('cartId') || /cart.*(does not exist|not found)|カート.*(存在しません|見つかりません)/i.test(e.message)));
    if (gone) {
      const created = await storefront<{ cartCreate: Payload }>(Q.CART_CREATE, { input: { lines } });
      return cartResult(created.cartCreate);
    }
    return cartResult(data.cartLinesAdd);
  },
  async updateLine(token, lineId, quantity) {
    const data = await storefront<{ cartLinesUpdate: Payload }>(Q.CART_LINES_UPDATE, { cartId: token, lines: [{ id: lineId, quantity }] });
    return cartResult(data.cartLinesUpdate);
  },
  async removeLines(token, lineIds) {
    const data = await storefront<{ cartLinesRemove: Payload }>(Q.CART_LINES_REMOVE, { cartId: token, lineIds });
    return cartResult(data.cartLinesRemove);
  },
  async setAttributes(token, attrs) {
    // cartAttributesUpdate は属性を丸ごと置き換えるので、いまの属性を読んでから合わせて送る
    // （お届け日時を保存したらギフトの指定が消える、ということが起きないように）
    const current = await storefront<{ cart: { attributes: { key: string; value: string }[] } | null }>(`query($id: ID!) { cart(id: $id) { attributes { key value } } }`, { id: token });
    const merged = { ...Object.fromEntries((current.cart?.attributes ?? []).map((a) => [a.key, a.value])), ...attrs };
    const attributes = Object.entries(merged).filter(([, value]) => value !== '').map(([key, value]) => ({ key, value }));
    const data = await storefront<{ cartAttributesUpdate: Payload }>(Q.CART_ATTRIBUTES_UPDATE, { cartId: token, attributes });
    return cartResult(data.cartAttributesUpdate);
  },
  async setBuyer(token, customerAccessToken) {
    const buyerIdentity = { countryCode: 'JP', ...(customerAccessToken ? { customerAccessToken } : {}) };
    const data = await storefront<{ cartBuyerIdentityUpdate: Payload }>(Q.CART_BUYER_IDENTITY_UPDATE, { cartId: token, buyerIdentity });
    return cartResult(data.cartBuyerIdentityUpdate);
  },
  async setDeliveryAddress(token, address) {
    // 配送先を1件だけにして選択状態にする（国は日本）。氏名・番地はチェックアウトで入力してもらう
    const addresses = [{ selected: true, address: { deliveryAddress: { countryCode: 'JP', provinceCode: address.provinceCode, ...(address.zip ? { zip: address.zip } : {}) } } }];
    const data = await storefront<{ cartDeliveryAddressesReplace: Payload }>(Q.CART_DELIVERY_ADDRESSES_REPLACE, { cartId: token, addresses });
    return cartResult(data.cartDeliveryAddressesReplace);
  },
  async setDiscountCodes(token, codes) {
    const data = await storefront<{ cartDiscountCodesUpdate: Payload }>(Q.CART_DISCOUNT_CODES_UPDATE, { cartId: token, discountCodes: codes });
    return cartResult(data.cartDiscountCodesUpdate);
  },
};
