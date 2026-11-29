// @ts-check
// 選べるセットの行（属性 _bundle_flavors を持つ行）を、フレーバーの単品に展開する。
// 展開すると、注文の明細にフレーバーが構成品として残り、フレーバー単位で在庫が減る。
// 属性の形：[{ "handle": "milk", "quantity": 3 }, …]（variantId が入っていても使わない）
// 動きは tests/unit/shopify-adapter.test.ts の「選べるセットの展開」で確かめている。
//
// 版について：target は `cart.transform.run`、展開の操作名は `lineExpand`（2025-07 以降の表記。それ以前は
// `purchase.cart-transform.run` と `expand`）。CLI の雛形（shopify app generate extension）の表記と必ず見比べること。
//
// 行の属性は公開トークンから書き換えられるので、次のものだけ展開する（それ以外は展開せず、Webhook が bundle-check を付ける）：
//  - 個数の合計が、セットの個数（商品メタフィールド custom.set_size）と同じ
//  - フレーバーが、登録済みの一覧（cartTransform のメタフィールド queenz.flavors：{"milk":"gid://…", …}）にある。
//    バリアント ID は属性の値ではなく、この一覧から引く（別の商品を紛れ込ませられない）
// 価格：展開後の合計がセットの価格と同じになるように、1個あたりの価格を指定する
// （指定しないと構成品の単品価格の合計になる）。円は小数がないので、割り切れない分は最後の1個に寄せる。

/** セットの価格を cups 個に割り当てる。[{ quantity, amount }] の合計は必ず total になる */
export function allocate(total, picks) {
  const cups = picks.reduce((s, p) => s + p.quantity, 0);
  const per = Math.floor(total / cups);
  const rest = total - per * cups;
  const items = picks.map((p) => ({ ...p, amount: per }));
  if (rest > 0) {
    // 端数は、1個だけのフレーバーがあればそこに寄せる（同じ商品が2行に分かれないように）
    const single = items.find((it) => it.quantity === 1);
    if (single) single.amount = per + rest;
    else {
      // 全部が2個以上のときだけ、最後のフレーバーから1個を分けて寄せる（同じ商品が2行になる。Phase 0 で受け付けられるか確認）
      const last = items[items.length - 1];
      last.quantity -= 1;
      items.push({ ...last, quantity: 1, amount: per + rest });
    }
  }
  return items;
}

/**
 * @param {{ cartTransform: { flavors: { value: string } | null }, cart: { lines: { id: string, quantity: number, bundleFlavors: { value: string } | null, cost: { amountPerQuantity: { amount: string } }, merchandise: { __typename: string, id?: string, product?: { title: string, setSize: { value: string } | null } } }[] } }} input
 */
export function run(input) {
  /** @type {object[]} */
  const operations = [];
  /** @type {Record<string, string>} */
  let known = {};
  try {
    known = JSON.parse(input.cartTransform?.flavors?.value ?? '{}');
    if (!known || typeof known !== 'object' || Array.isArray(known)) known = {};
  } catch {
    known = {};
  }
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
    // 形の合わない要素（null など）や、一覧にないハンドル（'constructor' のような既定の項目名を含む）は展開しない
    const ok = (f) => !!f && typeof f === 'object' && typeof f.handle === 'string' && Object.prototype.hasOwnProperty.call(known, f.handle) && typeof known[f.handle] === 'string' && Number.isInteger(f.quantity) && f.quantity > 0;
    if (!flavors.every(ok)) continue;
    const size = Number(line.merchandise.product?.setSize?.value);
    const cups = flavors.reduce((s, f) => s + f.quantity, 0);
    if (!size || cups !== size) continue;
    const price = Math.round(Number(line.cost.amountPerQuantity.amount));
    operations.push({
      lineExpand: {
        cartLineId: line.id,
        title: line.merchandise.product?.title,
        expandedCartItems: allocate(price, flavors.map((f) => ({ merchandiseId: known[f.handle], quantity: f.quantity }))).map((it) => ({
          merchandiseId: it.merchandiseId,
          quantity: it.quantity,
          price: { adjustment: { fixedPricePerUnit: { amount: String(it.amount) } } },
        })),
      },
    });
  }
  return { operations };
}
