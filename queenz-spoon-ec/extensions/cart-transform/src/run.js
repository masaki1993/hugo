// @ts-check
// 選べるセットの行（属性 _bundle_flavors を持つ行）を、フレーバーの単品に展開する。
// 展開すると、注文の明細にフレーバーが構成品として残り、フレーバー単位で在庫が減る。
// 属性の形：[{ "handle": "milk", "variantId": "gid://shopify/ProductVariant/…", "quantity": 3 }, …]
// 計算のもとは tests/unit/cart-transform.test.ts で確かめている。

/**
 * @param {{ cart: { lines: { id: string, quantity: number, bundleFlavors: { value: string } | null, cost: { amountPerQuantity: { amount: string } }, merchandise: { __typename: string, id?: string, title?: { title: string } } }[] } }} input
 */
export function run(input) {
  /** @type {object[]} */
  const operations = [];
  for (const line of input.cart.lines) {
    const raw = line.bundleFlavors?.value;
    if (!raw || line.merchandise.__typename !== 'ProductVariant') continue;
    let flavors;
    try {
      flavors = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!Array.isArray(flavors) || !flavors.length || flavors.some((f) => !f.variantId || !(f.quantity > 0))) continue;
    const cups = flavors.reduce((s, f) => s + f.quantity, 0);
    // セットの価格を、カップの数で割って構成品に割り当てる（合計がセットの価格になる）
    const perCup = Number(line.cost.amountPerQuantity.amount) / cups;
    operations.push({
      expand: {
        cartLineId: line.id,
        title: line.merchandise.title?.title,
        expandedCartItems: flavors.map((f) => ({
          merchandiseId: f.variantId,
          quantity: f.quantity,
          price: { adjustment: { fixedPricePerUnit: { amount: perCup.toFixed(2) } } },
        })),
      },
    });
  }
  return { operations };
}
