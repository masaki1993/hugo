# 注文属性キー一覧（変更しない）

カートで選んだ内容は、Storefront API のカート属性 → 注文属性（`note_attributes`）として注文に残ります。
配送日時アプリ・ギフトアプリ・物流連携（送り状システム・3PL）と合わせるため、キー名は変えません（仕様 8章）。
定義は `src/lib/attributes.ts`、変わっていないことは `tests/unit/rules.test.ts` で確かめています。

## カート属性（注文属性）

| キー | 値 | 例 |
|---|---|---|
| `delivery_date` | 配送希望日 `YYYY-MM-DD`。空＝指定なし（最短） | `2026-12-02` |
| `delivery_time` | 時間帯 ID（`am` / `14-16` / `16-18` / `18-20` / `19-21`）。空＝指定なし | `18-20` |
| `delivery_prefecture` | カートで選んだ都道府県（配達日数・送料の計算用） | `福岡県` |
| `delivery_postal_code` | カートで入れた郵便番号（任意。お届けできる地域かの確認用） | `810-0001` |
| `gift` | ギフト注文か | `true` / `false` |
| `gift_noshi` | 熨斗の種類 ID（`none` / `uchiiwai` / `oseibo` / `ochugen` / `oiwai` / `orei` / `sunshi` / `plain`） | `oiwai` |
| `gift_noshi_name` | 名入れ（20文字まで） | `山田` |
| `gift_wrapping` | 包装 ID（`none` / `standard`） | `standard` |
| `gift_message` | メッセージカード（120文字まで） | |
| `hide_prices` | 金額入りの明細を同梱しない。ギフトは必ず `true` | `true` |

## 行属性（注文の明細プロパティ）

| キー | 値 |
|---|---|
| `_bundle_flavors` | 選べるセットで選んだフレーバー（JSON：`[{"handle":"milk","variantId":"gid://shopify/ProductVariant/…","quantity":3}]`）。Cart Transform で構成品に展開する |
| `_purpose` | カートに入れた時点の用途（`home` / `gift`）。参考値。**ギフトかどうかは、注文属性 `gift` で判断する**（カートでギフトの指定を外すと、`gift` は `false` になるが、この値は変わらない） |

先頭が `_` のキーは、チェックアウトで顧客に表示されません。

## Webhook が書き込むもの（orders/create）

| 種類 | キー | 内容 |
|---|---|---|
| 注文タグ | `gift`, `hide-prices` | ギフト注文 |
| 注文タグ | `bundle-check` | 選べるセットの中身が、セットの個数と合わない・取り扱いのないフレーバーが入っている（スタッフが確認） |
| 注文タグ | `delivery-check` | カートの都道府県と配送先（`province_code`）が違う、選べない日が指定されている、お届けできない郵便番号（スタッフが確認） |
| 注文メタフィールド | `custom.hide_prices` | 納品書で金額を出さない |
| 注文メタフィールド | `custom.shipped_flavors` | 発送したフレーバー（JSON：`[{"line":"商品名","variantId":"…","quantity":セットの数,"flavors":[{"handle":"milk","title":"注文時点の名前","quantity":合計}]}]`）。マイページの注文履歴と再注文に使う。中身を確かめられなかったセット（`bundle-check` の対象）には `"skipInventory":true` が付き、在庫の調整には使わない |
| 在庫 | フレーバーの在庫 | `INVENTORY_MODE=webhook` のときだけ、発送フレーバーの数ぶん減らす。`orders/cancelled` で戻す |
| 注文メタフィールド | `custom.inventory_adjusted` | `INVENTORY_MODE=webhook` で在庫を減らし終えた印（真偽値）。キャンセルのとき、この印がある注文だけ在庫を戻す |
| 注文メタフィールド | `custom.ship_date` | 出荷予定日（お届け希望日 − 配達日数。指定がなければいちばん早い出荷日） |
| 注文メタフィールド | `custom.staff_notes` | 確認が必要な理由 |
