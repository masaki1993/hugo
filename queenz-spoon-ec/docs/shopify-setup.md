# Shopify 側の設定（Phase 0〜2）

このストアは「コマースの正本は Shopify、自作はストアとカスタムアプリだけ」（仕様 7章）の構成です。
次の設定を Shopify 管理画面で行うと、`.env.local` に値を入れた時点でデモモードから Shopify モードに切り替わります。

> 定期便（仕様 3章・Phase 3）は、今回は作りません。定期購入アプリ・Selling Plan・月別キュレーションは使いません。

## 1. チャネルとトークン

| 何を | どこで | `.env.local` |
|---|---|---|
| Headless チャネルを追加し、Storefront API の公開トークンを発行 | 設定 → アプリと販売チャネル → Headless | `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_TOKEN` |
| 新顧客アカウントを有効化し、Customer Account API のクライアントを作成（コールバック URL：`{サイトURL}/account/callback`） | 設定 → 顧客アカウント／Headless チャネル | `SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID`, `SHOPIFY_SHOP_ID` |
| カスタムアプリを作成（Admin API スコープ：`read_orders`, `write_orders`, `read_products`） | 設定 → アプリ開発 | `SHOPIFY_ADMIN_TOKEN` |
| Webhook `orders/create` を `{サイトURL}/api/webhooks/shopify` に登録 | カスタムアプリの設定 | `SHOPIFY_WEBHOOK_SECRET` |

Admin API のトークンはサーバー側（Vercel の環境変数）にだけ置き、`NEXT_PUBLIC_` を付けないこと。

## 2. 商品とメタフィールド

### フレーバー（在庫管理の単位）
- タグ：`flavor`
- 在庫を追跡する（Storefront API の `quantityAvailable` を使うため、Headless チャネルで在庫数の公開を許可）
- 商品メタフィールド（名前空間 `custom`）

| キー | 型 | 例 |
|---|---|---|
| `kind` | 1行テキスト | アイスクリーム／アイスミルク／ラクトアイス／氷菓 |
| `ingredients` | 複数行テキスト | 牛乳、生クリーム、砂糖 |
| `allergens` | 1行テキスト（リスト） | 乳、大豆 |
| `volume` | 1行テキスト | 120ml |
| `storage` | 1行テキスト | −18℃以下で保存してください |
| `best_before` | 1行テキスト（任意） | 期限を表示するかは［要決定］ |
| `title_en` | 1行テキスト | Queen'z Milk |
| `tone` / `color` | 1行テキスト | milk / #E9DFCF（写真がないときの色） |
| `rich` / `sweet` | 整数 | 1〜5 |
| `seasonal` | 真偽値 | 季節フレーバー |

### セット（バンドル）
- タグ：`set`
- 商品メタフィールド：`set_type`（`choose` / `omakase`）、`set_size`（6・12 など）、`fixed_flavors`（おまかせの中身。JSON：`[{"handle":"milk","quantity":2}]`）
- **選べるセット**：カスタマイズバンドル。カートの行属性 `_bundle_flavors` を Cart Transform（Shopify Functions）で構成品に展開し、フレーバー単位で在庫を引き当てる［要検証：プランと Functions の可否］
- **おまかせセット**：固定バンドル（Shopify Bundles などで構成品を登録）

### オプション
- タグ：`option`、ハンドル `gift-wrapping`（ギフト包装・税率10%の商品として登録）

## 3. 税・配送
- 商品（フレーバー・セット）は軽減税率8%、送料・ギフト包装は10%（税の上書き設定）。価格は税込で登録
- 配送プロファイル：全商品を冷凍便。都道府県ゾーン × 個数（箱の大きさ）の料金表を `content/shipping.json` と同じ値に
- 配送日時アプリを使う場合は、休業日・締め時刻・最遠日を `content/delivery.json` と同じ値に。アプリがカート属性を読めない場合は、このストアの計算（`src/lib/delivery.ts`）と注文属性のキー名を物流側に合わせる［要検証］
- 離島など：配送ゾーンから除外し、`content/delivery.json` の `excludedPostalPrefixes` にも登録

## 4. ギフト
- 熨斗・包装・メッセージ・金額非表示は注文属性で受け取る（キーは [attribute-keys.md](attribute-keys.md)）
- 納品書テンプレート：注文メタフィールド `custom.hide_prices` が true のときは金額を出さない（Webhook で自動設定）。注文タグ `gift` で絞り込める

## 5. ポリシー
設定 → ポリシーで、特定商取引法に基づく表記・プライバシーポリシー・利用規約・配送ポリシーを登録すると、`/policies/*` に表示されます。

## 6. 任意：Supabase（Webhook の重複判定）
```sql
create table webhook_events (event_id text primary key, received_at timestamptz default now());
```
`SUPABASE_URL` と `SUPABASE_SERVICE_ROLE_KEY` を入れると、重複判定がサーバーをまたいで効きます（入れないとメモリ内。1台なら十分）。注文・顧客の正本は Supabase に持たせません。
