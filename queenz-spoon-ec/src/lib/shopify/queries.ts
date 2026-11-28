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
    { namespace: "custom", key: "fixed_flavors" }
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

export const PRODUCTS_BY_TAG = `
  ${PRODUCT_FRAGMENT}
  query ProductsByTag($query: String!, $after: String) {
    products(first: 100, after: $after, query: $query, sortKey: TITLE) { nodes { ...ProductFields } pageInfo { hasNextPage endCursor } }
  }
`;

export const PRODUCT_BY_HANDLE = `
  ${PRODUCT_FRAGMENT}
  query ProductByHandle($handle: String!) {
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
            product { ...ProductFields }
          }
        }
      }
    }
  }
`;

const CART_PAYLOAD = `cart { ...CartFields } userErrors { field message }`;

export const CART_QUERY = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  query Cart($id: ID!) { cart(id: $id) { ...CartFields } }`;

export const CART_CREATE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartCreate($input: CartInput!) { cartCreate(input: $input) { ${CART_PAYLOAD} } }`;

export const CART_LINES_ADD = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $cartId, lines: $lines) { ${CART_PAYLOAD} } }`;

export const CART_LINES_UPDATE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $cartId, lines: $lines) { ${CART_PAYLOAD} } }`;

export const CART_LINES_REMOVE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) { cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { ${CART_PAYLOAD} } }`;

export const CART_ATTRIBUTES_UPDATE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartAttributesUpdate($cartId: ID!, $attributes: [AttributeInput!]!) { cartAttributesUpdate(cartId: $cartId, attributes: $attributes) { ${CART_PAYLOAD} } }`;

export const CART_DISCOUNT_CODES_UPDATE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]) { cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) { ${CART_PAYLOAD} } }`;

export const CART_BUYER_IDENTITY_UPDATE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartBuyerIdentityUpdate($cartId: ID!, $buyerIdentity: CartBuyerIdentityInput!) { cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) { ${CART_PAYLOAD} } }`;

// 配送先の事前入力（Storefront API 2025-10 以降の cartDeliveryAddressesReplace。［要検証］古い版では cartDeliveryAddressesAdd）
export const CART_DELIVERY_ADDRESSES_REPLACE = `${PRODUCT_FRAGMENT} ${CART_FRAGMENT}
  mutation CartDeliveryAddressesReplace($cartId: ID!, $addresses: [CartSelectableAddressInput!]!) { cartDeliveryAddressesReplace(cartId: $cartId, addresses: $addresses) { ${CART_PAYLOAD} } }`;
