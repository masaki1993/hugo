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
