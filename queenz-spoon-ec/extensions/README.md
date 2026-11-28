# Shopify 側に入れる拡張（下書き）

| フォルダ | 内容 | 状態 |
|---|---|---|
| `cart-transform/` | 選べるセットを、選んだフレーバーに展開する Cart Transform 関数。フレーバー単位で在庫が減り、注文の明細に構成品が残る | 下書き。開発ストアで未検証（仕様 8章［要検証］） |

在庫の引当は、次のどちらかを Phase 0 で選びます（`INVENTORY_MODE`）。

- `bundle`（既定）：おまかせ＝固定バンドル、選べる＝この Cart Transform。Shopify が構成品の在庫を減らす。Webhook は在庫を触らない
- `webhook`：バンドルを使わず、注文作成の Webhook（`src/lib/webhook.ts`）がフレーバーの在庫を Admin API で減らす。Functions が使えないプランでも動くが、注文と在庫の間にわずかな時間差がある

どちらでも、ストア側（`src/app/actions.ts`）はカートに入れる前と手続きの前に、フレーバーごとの在庫を最新の値で確かめます。
