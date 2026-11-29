// Storefront API のクエリ。すべて日本のマーケット・日本語で問い合わせる（@inContext）。英語版を足すときは、ここを引数にする。
// Storefront API のクエリ。メタフィールドの定義は docs/shopify-setup.md を参照。
// フレーバー：タグ "flavor" の商品。セット：タグ "set" の商品（custom.set_type / custom.set_size / custom.fixed_flavors）。

const METAFIELDS = `
  metafields(identifiers: [
    { namespace: "custom", key: "kind" },
    { namespace: "custom", key: "ingredients" },
    { namespace: "custom", key: "allergens" },
    { namespace: "custom", key: "volume" },
    { namespace: "custom", key: "storage" },
    { namespace: "custom", key: "best_before" },
    { namespace: "custom", key: "tone" },
    { namespace: "custom", key: "color" },
    { namespace: "custom", key: "title_en" },
    { namespace: "custom", key: "rich" },
    { namespace: "custom", key: "sweet" },
    { namespace: "custom", key: "seasonal" },
    { namespace: "custom", key: "set_type" },
    { namespace: "custom", key: "set_size" },
    { namespace: "custom", key: "fixed_flavors" },
    { namespace: "custom", key: "sort_order" }
  ]) { key value }
`;

export const PRODUCT_FRAGMENT = `
  fragment ProductFields on Product {
    id
    handle
    title
    description
    tags
    availableForSale
    featuredImage { url altText width height }
    images(first: 8) { nodes { url altText width height } }
    variants(first: 1) {
      nodes { id availableForSale quantityAvailable price { amount currencyCode } }
    }
    ${METAFIELDS}
  }
`;

// カートの行に付ける商品の項目（軽いもの）。カートは最大100行なので、画像の一覧や説明文は付けない（問い合わせが重くなりすぎないように）
export const CART_PRODUCT_FRAGMENT = `
  fragment CartProductFields on Product {
    id
    handle
    title
    tags
    availableForSale
    variants(first: 1) {
      nodes { id availableForSale quantityAvailable price { amount currencyCode } }
    }
    metafields(identifiers: [
      { namespace: "custom", key: "tone" },
      { namespace: "custom", key: "set_type" },
      { namespace: "custom", key: "set_size" },
      { namespace: "custom", key: "fixed_flavors" }
    ]) { key value }
  }
`;

export const PRODUCTS_BY_TAG = `
  ${PRODUCT_FRAGMENT}
  query ProductsByTag($query: String!, $after: String) @inContext(country: JP, language: JA) {
    products(first: 50, after: $after, query: $query, sortKey: TITLE) { nodes { ...ProductFields } pageInfo { hasNextPage endCursor } }
  }
`;

export const PRODUCT_BY_HANDLE = `
  ${PRODUCT_FRAGMENT}
  query ProductByHandle($handle: String!) @inContext(country: JP, language: JA) {
    product(handle: $handle) { ...ProductFields }
  }
`;

export const CART_FRAGMENT = `
  fragment CartFields on Cart {
    id
    checkoutUrl
    totalQuantity
    attributes { key value }
    discountCodes { code applicable }
    discountAllocations { discountedAmount { amount } }
    cost { subtotalAmount { amount } totalAmount { amount } }
    lines(first: 100) {
      nodes {
        id
        quantity
        attributes { key value }
        discountAllocations { discountedAmount { amount } }
        cost { amountPerQuantity { amount } totalAmount { amount } }
        merchandise {
          ... on ProductVariant {
            id
            product { ...CartProductFields }
          }
        }
      }
    }
  }
`;

// warnings：在庫切れ・在庫不足のとき、Shopify はエラーにせず、行を外す／数を減らして warnings で知らせる
const CART_PAYLOAD = `cart { ...CartFields } userErrors { field message code } warnings { code message }`;

export const CART_QUERY = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  query Cart($id: ID!) @inContext(country: JP, language: JA) { cart(id: $id) { ...CartFields } }`;

export const CART_CREATE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartCreate($input: CartInput!) @inContext(country: JP, language: JA) { cartCreate(input: $input) { ${CART_PAYLOAD} } }`;

export const CART_LINES_ADD = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) @inContext(country: JP, language: JA) { cartLinesAdd(cartId: $cartId, lines: $lines) { ${CART_PAYLOAD} } }`;

export const CART_LINES_UPDATE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) @inContext(country: JP, language: JA) { cartLinesUpdate(cartId: $cartId, lines: $lines) { ${CART_PAYLOAD} } }`;

export const CART_LINES_REMOVE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) @inContext(country: JP, language: JA) { cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { ${CART_PAYLOAD} } }`;

export const CART_ATTRIBUTES_UPDATE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartAttributesUpdate($cartId: ID!, $attributes: [AttributeInput!]!) @inContext(country: JP, language: JA) { cartAttributesUpdate(cartId: $cartId, attributes: $attributes) { ${CART_PAYLOAD} } }`;

export const CART_DISCOUNT_CODES_UPDATE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!) @inContext(country: JP, language: JA) { cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) { ${CART_PAYLOAD} } }`;

export const CART_BUYER_IDENTITY_UPDATE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartBuyerIdentityUpdate($cartId: ID!, $buyerIdentity: CartBuyerIdentityInput!) @inContext(country: JP, language: JA) { cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) { ${CART_PAYLOAD} } }`;

// 配送先の事前入力（Storefront API 2025-10 以降の cartDeliveryAddressesReplace。［要検証］古い版では cartDeliveryAddressesAdd）
export const CART_DELIVERY_ADDRESSES_REPLACE = `${CART_PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartDeliveryAddressesReplace($cartId: ID!, $addresses: [CartSelectableAddressInput!]!) @inContext(country: JP, language: JA) { cartDeliveryAddressesReplace(cartId: $cartId, addresses: $addresses) { ${CART_PAYLOAD} } }`;
