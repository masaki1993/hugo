// @ts-check
// 選べるセットの行（属性 _bundle_flavors を持つ行）を、フレーバーの単品に展開する。
// 展開すると、注文の明細にフレーバーが構成品として残り、フレーバー単位で在庫が減る。
// 属性の形：[{ "handle": "milk", "variantId": "gid://shopify/ProductVariant/…", "quantity": 3 }, …]
// 動きは tests/unit/shopify-adapter.test.ts の「選べるセットの展開」で確かめている。
//
// - 価格は指定しない（展開後もセットの価格のまま。構成品への割り当ては Shopify に任せる。円は小数がないので自分で割らない）
// - 行の属性は公開トークンから書き換えられるので、個数の合計がセットの個数（custom.set_size）と合わないものは展開しない
//   （展開されなかった注文は、Webhook が bundle-check のタグを付けてスタッフに知らせる）

/**
 * @param {{ cart: { lines: { id: string, quantity: number, bundleFlavors: { value: string } | null, merchandise: { __typename: string, id?: string, product?: { title: string, setSize: { value: string } | null } } }[] } }} input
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
    if (!Array.isArray(flavors) || !flavors.length) continue;
    if (flavors.some((f) => typeof f.variantId !== 'string' || !Number.isInteger(f.quantity) || f.quantity <= 0)) continue;
    const size = Number(line.merchandise.product?.setSize?.value);
    const cups = flavors.reduce((s, f) => s + f.quantity, 0);
    if (!size || cups !== size) continue;
    operations.push({
      expand: {
        cartLineId: line.id,
        title: line.merchandise.product?.title,
        expandedCartItems: flavors.map((f) => ({ merchandiseId: f.variantId, quantity: f.quantity })),
      },
    });
  }
  return { operations };
}
