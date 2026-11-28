# Shopify 側に入れる拡張（下書き）

| フォルダ | 内容 | 状態 |
|---|---|---|
| `cart-transform/` | 選べるセットを、選んだフレーバーに展開する Cart Transform 関数。フレーバー単位で在庫が減り、注文の明細に構成品が残る。登録済みのフレーバーだけを展開し、合計がセットの価格になるように価格を割り当てる | 下書き。開発ストアで未検証（仕様 8章［要検証］） |
| `shopify.app.toml.example` | アプリの設定の雛形（スコープ、Webhook のトピックと送り先） | 雛形 |

在庫の引当は、次のどちらかを Phase 0 で選びます（`INVENTORY_MODE`）。

- `bundle`（既定）：おまかせ＝固定バンドル、選べる＝この Cart Transform。Shopify が構成品の在庫を減らす。Webhook は在庫を触らない
- `webhook`：バンドルを使わず、注文作成の Webhook（`src/lib/webhook.ts`）がフレーバーの在庫を Admin API で減らし、キャンセルの Webhook で戻す。Functions が使えないプランでも動くが、注文と在庫の間にわずかな時間差がある。二重に減らさないよう、Supabase での重複判定を必須にする

`bundle` のときは、注文の明細がフレーバー（構成品）になります。Webhook は Admin API で明細を読み直し、親のセット（`lineItemGroup`）ごとにまとめて発送フレーバーを記録します。

どちらでも、ストア側（`src/app/actions.ts`）はカートに入れる前と手続きの前に、フレーバーごとの在庫を最新の値で確かめます。

## デプロイの手順（Phase 0）

この下書きは、関数の中身（`src/run.js`）と入力クエリ（`src/run.graphql`）、設定の雛形です。CLI が作るビルド用のファイルは、版によって変わるため入れていません。次の手順で組み込みます。

1. `shopify app init` でアプリを作り、`shopify.app.toml.example` の内容（スコープ・Webhook）を `shopify.app.toml` に写す
2. `shopify app generate extension --template cart_transform --flavor vanilla-js --name bundle-flavors` で雛形を作る
3. 雛形の `src/run.js` と `src/run.graphql` を、このフォルダのものに置き換える（`shopify.extension.toml` の target 名は雛形のものを使う）
4. `shopify app function typegen && shopify app function run < 入力の例.json` で手元で動かす（入力の例は `tests/unit/shopify-adapter.test.ts` の「選べるセットの展開」と同じ形）
5. `shopify app deploy` → ストアにインストール → `cartTransformCreate`（`docs/shopify-setup.md` 2章）

Shopify Bundles アプリの固定バンドル（おまかせ）と、この関数（選べる）を同じストアで併用できるかは、Phase 0 で確かめます。併用できない場合は、おまかせもこの関数で展開する（`_bundle_flavors` を固定の中身で入れる）か、`INVENTORY_MODE=webhook` にします。
