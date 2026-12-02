# Shopify 側の設定（Phase 0〜2）

このストアは「コマースの正本は Shopify、自作はストアとカスタムアプリだけ」（仕様 7章）の構成です。
次の設定を Shopify 管理画面で行うと、`.env.local` に値を入れた時点でデモモードから Shopify モードに切り替わります。

> 定期便（仕様 3章・Phase 3）は、今回は作りません。定期購入アプリ・Selling Plan・月別キュレーションは使いません。

## 1. チャネルとトークン

| 何を | どこで | `.env.local` |
|---|---|---|
| Headless チャネルを追加し、Storefront API の公開トークンを発行 | 販売チャネル → Headless | `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_TOKEN` |
| 新顧客アカウントを有効化し、Customer Account API のクライアント（公開クライアント・PKCE）を作成。コールバック URL：`{サイトURL}/account/callback`、ログアウト後の URL：`{サイトURL}/account`、JavaScript オリジン：`{サイトURL}` | Headless チャネル → Customer Account API | `SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID`, `SHOPIFY_SHOP_ID`, `NEXT_PUBLIC_SITE_URL`, `SESSION_SECRET` |
| Admin API を呼ぶアプリを用意（下の「Admin API のアプリ」） | 管理画面または Dev Dashboard | `SHOPIFY_ADMIN_TOKEN` または `SHOPIFY_CLIENT_ID`＋`SHOPIFY_CLIENT_SECRET` |
| Webhook を `{サイトURL}/api/webhooks/shopify` に登録：`orders/create`、`orders/cancelled`、`products/create`、`products/update`、`products/delete`、`inventory_levels/update`、`metaobjects/create`、`metaobjects/update`、`metaobjects/delete`（`extensions/shopify.app.toml.example` と同じ） | アプリの設定（`shopify.app.toml` の `[webhooks]`、または Admin API の `webhookSubscriptionCreate`） | `SHOPIFY_WEBHOOK_SECRET` |

### ログインを試すときの URL（HTTPS が必要）
Customer Account API のコールバック URL・ログアウト後の URL・JavaScript オリジンは **HTTPS** でないと登録できない。`http://localhost:3000` ではログインを試せない（商品・カートまでは localhost で動く）。
- Vercel のプレビュー URL、または HTTPS のトンネル（`cloudflared tunnel --url http://localhost:3000`、`ngrok http 3000` など）の URL を使う
- その URL を `NEXT_PUBLIC_SITE_URL` に入れ、同じ URL でコールバック（`/account/callback`）・ログアウト後（`/account`）・JavaScript オリジンを登録する
- トンネルの URL が変わったら、登録と `NEXT_PUBLIC_SITE_URL` の両方を直す

### Admin API のアプリ［要検証：Phase 0 で最新の公式ドキュメントを確認］
- **管理画面で作るカスタムアプリ**（設定 → アプリと販売チャネル → アプリを開発）：固定のトークン（`shpat_…`）を `SHOPIFY_ADMIN_TOKEN` に入れる。新規作成ができないストアでは次の方法を使う
- **Dev Dashboard のアプリ**：クライアント ID とシークレットを `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET` に入れる。`src/lib/shopify/admin.ts` がクライアント資格情報でトークン（24時間有効）を取り、期限前に取り直す
- スコープ（`extensions/shopify.app.toml.example` と同じ）：`read_orders`, `write_orders`, `read_products`, `read_inventory`（在庫の Webhook `inventory_levels/update` の購読に必要）, `read_legal_policies`（特商法の表記）, `write_customers`（メールマガジンの登録）, `read_metaobjects`（お知らせの更新の Webhook）, `write_cart_transforms`（Cart Transform を使う場合）。`INVENTORY_MODE=webhook` にするなら `write_inventory`, `read_locations` も
- Webhook のトピック：`orders/create`, `orders/cancelled`, `products/create`, `products/update`, `products/delete`, `inventory_levels/update`, `metaobjects/create`, `metaobjects/update`, `metaobjects/delete`（メタオブジェクトのトピックは種類の絞り込みが要ることがある［要検証］）
- Admin API のトークンとシークレットはサーバー側（Vercel の環境変数）にだけ置き、`NEXT_PUBLIC_` を付けない
- 注文の Webhook には顧客の住所などが入るため、Dev Dashboard のアプリでは「保護対象の顧客データ」へのアクセス申請が必要になる場合がある［要検証］。このアプリが使うのは `province_code`・`zip`・注文属性・明細だけ

### Webhook の署名
- アプリが登録した Webhook は、**そのアプリのクライアントシークレット**で署名される（`X-Shopify-Hmac-Sha256`）。この値を `SHOPIFY_WEBHOOK_SECRET` に入れる
- 管理画面の「設定 → 通知 → Webhook」で登録した場合は、その画面に表示される署名用の値を入れる
- 重複の判定は `X-Shopify-Event-Id` で行う。Vercel のように複数台で動く環境では、メモリ内の記録は台ごとに分かれるので、Supabase（6章）を入れて共有する。入れなくても、タグとメタフィールドの書き込みは同じ内容の上書きなので、二重に届いても結果は変わらない（`INVENTORY_MODE=webhook` の在庫だけは二重に減るので、その場合は Supabase を必須にする）

## 2. 商品とメタフィールド

**まとめて登録する（開発ストア向け）**
この章のメタフィールド定義・お知らせのメタオブジェクト定義・サンプルの商品は、`tools/setup-store.mjs` でまとめて登録できる。
```bash
node tools/setup-store.mjs                                   # 内容を確かめるだけ（書き込まない）
SHOPIFY_STORE_DOMAIN=… SHOPIFY_ADMIN_TOKEN=… node tools/setup-store.mjs --apply
```
- 必要なスコープ：`write_products`, `write_metaobject_definitions`（サンプルの在庫数も入れる `--with-stock` では `write_inventory`, `read_locations` と `SHOPIFY_LOCATION_ID`）
- 何度実行してもよい（定義は、すでにあれば飛ばす。商品はハンドルで上書き）
- **実ストアではまだ動かしていない**。入力の項目名に未確認の箇所がある（スクリプト冒頭の［要検証］）。エラーが出たら、その表示と使う版のドキュメントを見比べる
- 販売チャネルへの公開・税率・送料は登録しない（下と 3章のとおり、管理画面で設定する）

**はじめに（ここを忘れると、ストアに何も出ない）**
- フレーバー・セット・ギフト包装の**すべての商品を、販売チャネル「Headless」に公開する**（商品 → 販売チャネルとアプリ → Headless にチェック）。公開していない商品は Storefront API から見えない
- Headless チャネルの Storefront API の権限：`unauthenticated_read_product_listings`（商品）、`unauthenticated_read_product_tags`（商品タグ。フレーバー・セットの見分けと一覧の取得に使うので必須）、`unauthenticated_read_product_inventory`（在庫数）、`unauthenticated_write_checkouts`・`unauthenticated_read_checkouts`（カートとチェックアウト）、`unauthenticated_read_metaobjects`（お知らせ）、`unauthenticated_read_content`（ポリシー）［権限の名前は Phase 0 で画面と照らす］
- メタオブジェクト `news_article` の定義で、「Storefront API でのアクセス」を有効にする

### フレーバー（在庫管理の単位）
- タグ：`flavor`
- 在庫を追跡する。Storefront API の `quantityAvailable` を使うため、Headless チャネルの Storefront API 権限で `unauthenticated_read_product_inventory` を許可する
- 商品メタフィールド（名前空間 `custom`）。**各メタフィールド定義で「Storefront API でのアクセス」を「読み取り」にする**（設定 → カスタムデータ → 商品 → 各定義）。これをしないと、種類別・アレルゲンなどが空で表示される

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
- **セットの商品そのものは「在庫を追跡する」を外す**（または「在庫切れでも販売を続ける」にする）。在庫はフレーバーで管理する。セットの在庫が 0 だと、フレーバーに在庫があっても「Sold out」になる（Shopify Bundles・Cart Transform で構成品の在庫に連動させる場合は、その設定に従う）
- **セットのメタフィールドも、各定義で「Storefront API でのアクセス」を「読み取り」にする**（`set_type`・`set_size`・`fixed_flavors`・`sort_order`・`tone`）。読めないと、すべてのセットが「Sold out」と表示される（困ったとき：全部のセットが Sold out → まずここを確認。サーバーのログに「セット「…」のメタフィールドを確認してください」と出る）
- 商品メタフィールド：`sort_order`（整数。「おすすめ順」とトップでの並び。小さいほど先。空なら後ろ）、`set_type`（`choose` / `omakase`）、`set_size`（6・12 など）、`fixed_flavors`（おまかせの中身。JSON：`[{"handle":"milk","quantity":2}]`）
- 分類用のタグ：`6cups` / `12cups` / `18cups` / `omakase` / `choose` / `classic` / `gift` / `limited`（`content/collections.json` と対応）
- **選べるセット**：カートの行属性 `_bundle_flavors` を Cart Transform（`extensions/cart-transform/`・下書き）で構成品に展開し、フレーバー単位で在庫を引き当てる［要検証：プランと Functions の可否］
- **おまかせセット**：固定バンドル（Shopify Bundles などで構成品を登録）。`fixed_flavors` は表示と発送フレーバーの記録に使う
- Cart Transform を有効にする手順：`extensions/shopify.app.toml.example` をもとにアプリを作り、Shopify CLI で `extensions/cart-transform` を入れて `shopify app deploy` → ストアにインストール → Admin API で `cartTransformCreate(functionId: …, metafields: [{ namespace: "queenz", key: "flavors", type: "json", value: "{\"milk\":\"gid://shopify/ProductVariant/…\", …}" }])` を1回実行（1ストアに1つ）。**フレーバーを追加・削除したら、このメタフィールド（ハンドル → バリアント ID の一覧）も更新する**。関数はこの一覧にあるフレーバーだけを展開し、展開後の合計がセットの価格になるように1個あたりの価格を指定する［要検証：target 名は API バージョンで変わるため、CLI の雛形（`shopify app generate extension`）と見比べる］
- Functions が使えない場合は `INVENTORY_MODE=webhook` にすると、注文作成の Webhook がフレーバーの在庫を減らし、キャンセルで戻す（`extensions/README.md`）
- 行の属性 `_bundle_flavors` は公開トークンから書けるため、個数がセットと合わない注文は Cart Transform が展開せず、Webhook が `bundle-check` のタグを付ける。チェックアウトで止めたい場合は、検証用の Function（Cart and Checkout Validation）を足す［要検証・Plus］

### 注文のメタフィールド
- `custom.shipped_flavors`（JSON）、`custom.hide_prices`（真偽値）、`custom.ship_date`（日付・出荷予定日）、`custom.staff_notes`（複数行テキスト）の定義を作る。`INVENTORY_MODE=webhook` にするなら `custom.inventory_adjusted`（真偽値。在庫を減らし終えた印）も
- `custom.shipped_flavors` は**「顧客アカウント API でのアクセス」を「読み取り」**にする（マイページの注文履歴に発送フレーバーを出すため）

### オプション
- ギフト包装：ハンドル `gift-wrapping`、タグ `option`、価格は税込（税率10%）。**この商品が見つからないと、包装つきの注文は受け付けない**（無料で通さない）。カートに出す包装料は、この商品の価格

## 3. 税・配送
- 商品（フレーバー・セット）は軽減税率8%、送料・ギフト包装は10%（税の上書き設定）。価格は税込で登録
- 配送プロファイル：全商品を冷凍便。Shopify の送料の条件は「重量」か「注文金額」なので、**カップ1個の重量を決めて、重量帯で箱の大きさを表す**
  - 例：フレーバー1個＝0.15kg とし、セット商品（バンドルの親）とギフト包装は 0kg にする（展開しない場合は、セットの重量を 0.15kg × 個数にする）
  - 都道府県ごとのゾーンに、0〜0.9kg（6個まで）／0.9〜1.8kg（12個まで）／1.8〜3.6kg（24個まで）の料金を `content/shipping.json` と同じ値で登録する
  - 24個を超える注文は箱を分ける。3.6〜4.5kg（30個まで）＝100サイズ＋60サイズ、4.5〜5.4kg（36個まで）＝100＋80、5.4〜7.2kg（48個まで）＝100×2 の料金も登録する。カートの目安も同じ計算（`tests/e2e/purchase.spec.ts` の送料のテスト）
  - 1回の注文は48個まで（`content/shipping.json` の `maxCupsPerOrder`。ストア側で止めている）
  - カートの送料の目安（`src/lib/shipping.ts`）は同じ表から計算している。確定額はチェックアウトで Shopify が出す
- 配送日時アプリを使う場合は、休業日・締め時刻・最遠日を `content/delivery.json` と同じ値に。アプリがカート属性を読めない場合は、このストアの計算（`src/lib/delivery.ts`）と注文属性のキー名を物流側に合わせる［要検証］
- 離島など：配送ゾーンから除外し、`content/delivery.json` の `excludedPostalPrefixes` にも登録

## 4. ギフト
- 熨斗・包装・メッセージ・金額非表示は注文属性で受け取る（キーは [attribute-keys.md](attribute-keys.md)）
- 納品書テンプレート：注文メタフィールド `custom.hide_prices` が true のときは金額を出さない（Webhook で自動設定）。注文タグ `gift` で絞り込める

## 5. ポリシー
設定 → ポリシーで登録すると、`/policies/*` に表示されます（1時間ごとに取り直し）。
- プライバシーポリシー・利用規約・配送ポリシー：Storefront API から読む
- 特定商取引法に基づく表記：Storefront API に項目がないため、Admin API（`shop.shopPolicies` の `LEGAL_NOTICE`、スコープ `read_legal_policies`）からサーバー側で読む。読めないときはサーバーのログに出る

## 6. 任意：Supabase
```sql
-- Webhook の重複判定（複数台で共有）
-- status: processing（処理中）→ done（完了）。処理中のまま2分を過ぎたものは、次の再送で引き取ってやり直す
create table webhook_events (event_id text primary key, status text not null default 'processing', claimed_at timestamptz not null default now());

-- 繁忙期の「1日あたりの出荷上限」のための出荷予定。注文ごとに1行なので、同じ Webhook を何度処理しても件数は増えない
create table shipments (order_id text primary key, ship_date date not null);
create view shipments_by_day with (security_invoker = true) as select ship_date, count(*)::int as count from shipments group by ship_date;

-- 公開用のキー（anon）からは読み書きさせない。行レベルセキュリティを有効にし、ポリシーは作らない
-- （このアプリはサーバー側で service_role キーを使うので、影響を受けない）
alter table webhook_events enable row level security;
alter table shipments enable row level security;
```
記録の掃除（毎日1回）：
```sql
delete from webhook_events where status = 'done' and claimed_at < now() - interval '7 days';
delete from shipments where ship_date < current_date - 30;
```

`SUPABASE_URL` と `SUPABASE_SERVICE_ROLE_KEY` を入れると有効になります。入れない場合、重複判定はメモリ内、出荷上限は「上限なし」として動きます（配送日時アプリ側で上限を扱える場合は不要）。注文・顧客の正本は Supabase に持たせません。

## 7. 運用の設定（仕様 5・6・9章）

| 項目 | 設定する場所 | 内容 |
|---|---|---|
| 通知メール | 設定 → 通知 → 「注文の確認」「発送のお知らせ」 | 本文に「冷凍便でお届けします。届いたら、すぐに冷凍庫（−18℃以下）へ入れてください。」を入れる。お届け希望日は `{{ attributes.delivery_date }}` で出せる |
| 納品書 | 設定 → 配送と配達 → 明細表のテンプレート（または Order Printer） | ギフトには金額を出さない。例は下 |
| Shop Pay・Apple Pay・Google Pay | 設定 → 決済 → Shopify Payments | 高速チェックアウトを有効にする |
| 領収書（インボイス対応） | 領収書発行アプリ［要決定］ | 登録番号と、8%・10% の税率ごとの内訳が出ること。顧客アカウントから取得できるものを選ぶ |
| スタッフの権限 | 設定 → ユーザーと権限 | 出荷担当は「注文」「配送」のみ、返金は責任者のみ。全員に二段階認証を必須にする |
| バックアップ | 商品・顧客・注文の CSV エクスポート（週1回）またはバックアップアプリ | メタオブジェクト・メタフィールド定義は `shopify app` の TOML か Admin API でエクスポート。復元の手順を1度試す |
| お届けカレンダーの更新 | `content/delivery.json`（休業日 `closedDates`、繁忙期 `peakPeriods`） | **季節ごと（年末年始・お中元・お歳暮・母の日の前）に、次の期間の休業日と繁忙期の上限を入れる**。古い日付のままだと、休みの日が選べてしまう。メタオブジェクト `delivery_calendar` に移すまでは開発側で更新する（8章） |
| Webhook の記録の掃除 | Supabase の `webhook_events` | 完了した記録は7日で消す（下の SQL を pg_cron などで毎日実行）。Shopify の再送は48時間までなので、それより長く残せば足りる |
| 注文の絞り込み | 注文一覧の保存済みフィルター | タグ `gift`（ギフト）、`delivery-check`・`bundle-check`（要確認）、メタフィールド `custom.ship_date`（出荷予定日）で作る |

納品書テンプレートで、ギフトのときに金額を出さない例（Liquid）：

```liquid
{% comment %} 注文属性 gift（カートで付けた値）で判定する。メタフィールド custom.hide_prices が使えるテンプレートなら、そちらの .value でもよい {% endcomment %}
{% assign hide_prices = false %}
{% if order.attributes.gift == 'true' or order.metafields.custom.hide_prices.value == true %}{% assign hide_prices = true %}{% endif %}
{% for line_item in line_items %}
  {{ line_item.title }} × {{ line_item.quantity }}
  {% unless hide_prices %}{{ line_item.final_line_price | money }}{% endunless %}
{% endfor %}
{% unless hide_prices %}合計 {{ order.total_price | money }}{% endunless %}
{% if order.attributes.gift_message != blank %}メッセージ：{{ order.attributes.gift_message }}{% endif %}
```

［要検証］明細表（packing slip）のテンプレートでは、注文のメタフィールドや `line_item.final_line_price` が使えないことがある（使える変数は Shopify の「明細表テンプレートの変数」で確かめ、なければ `line_item.price` などに置き換える）。そのときは上のとおり注文属性 `gift` だけで判定する（Order Printer では両方使える）。

### 開発ストアでの E2E（テスト決済）
1. 開発ストアを作り、決済を「テストモード（Bogus Gateway または Shopify Payments のテストモード）」にする
2. この文書の 1〜5章を設定し、`.env.local` に開発ストアの値を入れる
3. `npm run build` のあと、`E2E_STORE=1 npx playwright test store.spec.ts`（Playwright が自分でポート 3100 にサーバーを立てるので、`npm run start` は不要）（商品の表示と、チェックアウトへの引き渡しまで）
4. チェックアウトから先は手で進め、テスト用のカード番号で注文する。管理画面の注文で、注文属性（[attribute-keys.md](attribute-keys.md)）、タグ、`custom.shipped_flavors`・`custom.ship_date`・`custom.hide_prices` を確かめる
5. 本番ストアでは実行しない

## 8. コンテンツの管理とアプリの選定（仕様 5・11章）

### 運営担当が管理画面から直す内容（メタオブジェクト）
いまは `content/*.json` に置いている内容を、公開前にメタオブジェクトへ移す。定義は下のとおり。読み込みは `src/lib/content.ts` にまとめる（お知らせは実装済み。5分キャッシュ、Webhook `metaobjects/*` を登録すると即時更新）。残りは同じ形で足す。

| 種類（type） | 項目 | いまの置き場所 |
|---|---|---|
| `news_article` | `title`（1行）、`published_at`（日付）、`body`（複数行テキスト）。Storefront API からの読み取りを有効にする | **実装済み**（`src/lib/content.ts`）。登録が1件もなければ `content/news.json` を出す |
| `faq_item` | `question`（1行）、`answer`（リッチテキスト）、`group`（選択：注文／配送／ギフト／商品）、`order`（整数） | `src/app/faq/page.tsx` の配列 |
| `hero_slide` | `image`（ファイル）、`heading`、`sub`、`link`（URL）、`order`（整数） | `src/app/page.tsx` |
| `delivery_calendar` | `closed_days`（日付の一覧）、`peak_caps`（JSON：日付 → 上限件数） | `content/delivery.json` |

- コレクション（6個・12個・18個・おまかせ・選べる・限定・ギフト）は、メタオブジェクトではなく Shopify の**自動コレクション**（条件：商品タグ）にする。タグは `content/collections.json` と同じ
- 送料表・リードタイム・締め時刻は、動きが少ないので `content/` に残し、変更は開発側で行う（変更時は 3章の Shopify 側の料金表も同時に直す）
- 移行の順番：お知らせ → よくある質問 → 休業日。スライドは写真の撮影後

### アプリの評価表（Phase 0 で埋める）
候補を開発ストアに入れ、下の観点で ○／△／× を付けて決める。「必須」が × のものは採用しない。

| 用途 | 候補［要決定］ | 必須の確認 | あると良い | 月額 | 結果 |
|---|---|---|---|---|---|
| 配送日時指定 | 配送日時指定系アプリ 2〜3 種 | カート属性 `delivery_date`・`delivery_time` を注文に残せる／ヘッドレス（Storefront API のカート）で動く／休業日と締め時刻を設定できる | 配送会社の CSV に日時を出せる | | |
| ギフト（熨斗・メッセージ） | ギフト系アプリ、または自前（現状） | 注文属性 `gift_*` を納品書に出せる／金額を隠せる | 複数配送先 | | |
| 領収書 | 領収書発行アプリ | 登録番号、8%・10% の内訳、顧客が自分で発行できる | 宛名の変更 | | |
| 出荷（送り状） | 配送会社の公式連携、または出荷管理アプリ | クール便（冷凍）の指定／お届け希望日時の取り込み | 追跡番号の自動反映 | | |
| レビュー | レビューアプリ | Storefront API かメタフィールドで表示できる | 写真つき | | |
| バックアップ | バックアップアプリ | 商品・メタオブジェクト・注文を復元できる | 日次 | | |

必須をすべて満たした候補が複数あるときは、仕様 11章の重みで点を付ける（各項目 0〜5 点 × 重み。定期便に関する観点は対象外）。

| 評価項目 | 重み | 見るところ |
|---|---|---|
| 必須要件を標準機能で満たすか（日時指定、休業日、締め時刻、離島除外など） | 25% | 上の表の「必須の確認」 |
| ヘッドレス対応（Storefront API・カート属性で動くか、テーマに依存しないか） | 20% | 開発ストアで、このリポジトリのカートから注文して確かめる |
| 他アプリとの併用（冷凍配送＋日時指定、バンドル・Cart Transform との互換性） | 20% | 選べるセットの注文で、明細と在庫が崩れないか |
| API・Webhook の公開範囲（自作部分から操作できるか） | 15% | 注文属性・メタフィールドを読み書きできるか |
| 日本語サポートと国内実績 | 10% | 管理画面・問い合わせ窓口が日本語か |
| 月額費用・手数料 | 10% | 月額、注文ごとの手数料 |

自前の実装（このリポジトリのカート）で足りる用途は、アプリを入れない。

### Shopify プランの判断（仕様 11章）
通常プラン（Basic / Grow / Advanced）で始める。次のどれかが必要になったら Plus を検討する。

| きっかけ | このリポジトリでの扱い | Phase 0 で決めること |
|---|---|---|
| チェックアウトの画面の中で、配送日時やギフトを入力させたい（チェックアウト UI 拡張） | カートで入力して注文属性で渡しているので、いまは不要 | チェックアウトで別の県に変えた注文が多いなら検討（`delivery-check` タグの件数で見る） |
| 自社専用アプリで Shopify Functions（カート変換・チェックアウト検証）を使いたい | 選べるセットの在庫引当に Cart Transform を使う（`INVENTORY_MODE=bundle`）。使えないプランなら `INVENTORY_MODE=webhook` で動く | 契約するプランで、カスタムアプリの Functions が使えるか［要検証］ |
| 注文が増え、決済手数料の差が Plus の月額を上回る | — | 月の売上と手数料率から、損益分岐を計算する |

### Basic プランで始める場合の構成（2026-12 時点の方針）
- React の画面（Headless チャネル・Storefront API）、会員（Customer Account API）、Webhook は Basic でも使える想定［開発ストアで確認する］
- **自作アプリの Shopify Functions（Cart Transform）は Plus が必要**という情報がある（公式の Cart Transform のページに、開発ストアか Plus でのみ使える操作があると書かれている）。そのため Basic では、選べるセットのフレーバー在庫は **`INVENTORY_MODE=webhook`**（注文後に Webhook で減らす）で運用する。この方式は Supabase（`webhook_events`・`shipments`）が必須（6章）
- 開発ストアでは Cart Transform も動くので、`bundle` と `webhook` の両方を試せる。本番のプランが決まったら、そのプランで使える方に固定する
- おまかせ（固定）のセットは、どちらの方式でもストア側でフレーバーの在庫を確かめてからカートに入れる

## 9. Phase 0 で確かめること（このリポジトリの［要検証］）
- [ ] Storefront API：商品・メタフィールド・在庫数が読める／カートの作成・属性・クーポンが通る（`src/lib/shopify/queries.ts`）
- [ ] Customer Account API：ログイン・トークンの更新・ログアウト、注文と `custom.shipped_flavors` が読める、明細の `group` の形（`src/lib/customer.ts`）
- [ ] カートと会員の結び付け（`cartBuyerIdentityUpdate` に Customer Account API のトークンを渡す）で、チェックアウトがログイン済みになるか
- [ ] 設定 → 顧客アカウント／通知で「メール登録の確認（ダブルオプトイン）」を有効にする（メールマガジンの登録は確認待ちで記録する）
- [ ] Webhook：`orders/create` の中身（`note_attributes`、`shipping_address.province_code`、明細の `properties`）が `tests/unit/webhook.test.ts` の形と合っている。バンドルを展開した注文で、Admin API の `lineItemGroup` から親のセットが取れる
- [ ] 配送日時アプリ・ギフトアプリが、カート属性（[attribute-keys.md](attribute-keys.md)）を読めるか
- [ ] Cart Transform が使えるプランか（使えなければ `INVENTORY_MODE=webhook`）。展開後の合計がセットの価格と同じになるか、フレーバー単位で在庫が減るか
- [ ] 個数の合わない `_bundle_flavors` を公開トークンから書いた場合に、展開されず `bundle-check` が付くか。チェックアウトで止める必要があれば検証用の Function を足す
- [ ] Admin API のアプリの作り方（固定トークンか、クライアント資格情報か）
- [ ] 決済が失敗したとき、注文が作られず `orders/create` の Webhook も届かないこと（テスト決済の「失敗するカード番号」で確認）
- [ ] Shopify Bundles の固定バンドル（おまかせ）と、自作の Cart Transform（選べる）を同じストアで併用できるか。`fixedPricePerUnit` での価格の指定が使えるプランか（`extensions/README.md`）
- [ ] キャンセルしたときに、在庫（`INVENTORY_MODE=webhook`）と出荷件数が戻ること。一部返金・注文の編集は Webhook では扱わないので、管理画面で在庫を直す運用にする
- [ ] ログインの Cookie（暗号化したアクセストークン＋リフレッシュトークン）が 4KB を超えないこと。超える場合は、トークンをサーバー側（Supabase など）に置いて Cookie には ID だけを入れる
- [ ] API のバージョン（`src/lib/shopify/version.ts`、`extensions/` の `api_version`）が、いまサポートされている版か。四半期に一度上げて、この一覧をやり直す
- [ ] Cart Transform の target（`cart.transform.run`）と操作名（`lineExpand`）が、Shopify CLI の雛形と同じか
- [ ] `cartDeliveryAddressesReplace` で、チェックアウトの配送先に都道府県と郵便番号が先に入るか。チェックアウトで別の県に変えた注文に `delivery-check` が付くか
- [ ] テスト注文のあと `node tools/verify-order.mjs '#1001'` を実行し、「要確認 0 件」になるか（注文属性・タグ・メタフィールド・明細を読むだけで、何も書き換えない）（固定のトークン `SHOPIFY_ADMIN_TOKEN` がなければ、`SHOPIFY_CLIENT_ID`・`SHOPIFY_CLIENT_SECRET` でトークンを取る）
- [ ] Webhook の応答が5秒以内か（Vercel のログで確認。超えるなら、受け取りだけ先に返してキューで処理する）
- [ ] Headless チャネルのプライベートアクセストークン（`SHOPIFY_STOREFRONT_PRIVATE_TOKEN`）を設定し、`Shopify-Storefront-Buyer-IP` を添えた呼び出しが通るか。続けて操作しても 430（ボット対策）が返らないか
- [ ] `inventoryAdjustQuantities`（`INVENTORY_MODE=webhook` のときだけ）：2026-04 以降の版で必須の冪等キー（`@idempotent`）と `changeFromQuantity` を渡している（公式ドキュメント 2026-10 版で確認済み）。同じ注文の Webhook を2回送って、在庫が1回だけ減ることを確かめる
- [ ] Cart Transform：全部のフレーバーが2個以上で価格が割り切れないとき、同じ商品が2行（端数の1個）になる。この形が受け付けられるか
- [ ] 応答ヘッダー（CSP の `form-action`）で、チェックアウト・ログイン・**ログアウト**の画面へ移れるか（顧客アカウントに独自ドメインを使う場合は `CSP_FORM_ACTION_HOSTS` に足す）。ブラウザのコンソールに CSP の違反が出ないか
- [ ] Vercel の Firewall でレート制限を設定する（`/cart` への POST、`/api/webhooks/` 以外の POST 全般）。アプリ内の制限（`src/lib/request.ts`）は1台ごとの歯止め
- [ ] `NEXT_PUBLIC_SITE_URL` を本番の URL にし、`/sitemap.xml` と `/robots.txt` を Search Console に登録する
- [ ] Webhook を処理の途中で止めた場合（関数の時間切れを想定）に、2分後の再送で処理し直されるか（`webhook_events.status` が `processing` → `done`）
- [ ] Customer Account API の URL の版を `SHOPIFY_API_VERSION` に固定している（`src/lib/customer.ts` の `customerApiUrl`）。その版で注文の項目（`ORDER_FIELDS`）が通るか
- [ ] 注文履歴が11件以上ある会員で、「前の注文を見る」で続きが出るか
- [ ] カートの割引額は、Shopify が返す割引の割り当て（`discountAllocations`）の合計で表示している。カート全体のクーポン・商品ごとの割引・送料無料クーポンのそれぞれで、表示とチェックアウトの金額が合うか（`src/lib/shopify/map.ts`）
- [ ] 最初の処理が終わる前に同じ Webhook が再送された場合に 503 を返す。Shopify が時間をおいて再送し、最終的に 200（処理済み）になるか
- [ ] Storefront API の問い合わせに `@inContext(country: JP, language: JA)` を付けている。日本のマーケットの価格・在庫が返るか
- [ ] 注文を完了したあと、同じブラウザでもう一度カートに入れられるか（完了したカートの ID は使えなくなる。新しいカートが作られること）
- [ ] メールマガジン：Admin API で「確認待ち（PENDING）」として作った顧客に、Shopify から確認メールが届くか。届かない場合は、同意の文言を登録欄に出したうえで `SUBSCRIBED`・`SINGLE_OPT_IN` で記録するか、Shopify Forms に置き換える（`src/lib/shopify/admin.ts` の `subscribeNewsletter`）
- [ ] 問い合わせの重さ：商品一覧（50件ずつ）・カート（最大100行、軽い商品項目）・注文履歴（10件ずつ、軽い項目）が、Storefront API／Customer Account API の上限（複雑さ・コスト）に収まるか。エラーになる場合は件数を下げる（`src/lib/shopify/queries.ts`、`src/lib/customer.ts` の `ORDER_LIST_FIELDS`）
- [ ] クーポンの変数の型（`cartDiscountCodesUpdate` の `$discountCodes: [String!]!`）が、使う版のスキーマと合っているか
- [ ] ログアウトすると、カートを手放す（Cookie を消す）。共用の端末で、次の人のチェックアウトに前の会員の情報が出ないこと
- [ ] `cartTransformCreate` の引数（`functionId` か `functionHandle` か）を、使う版のドキュメントで確かめる
- [ ] 会員ログイン：HTTPS の URL（Vercel のプレビューかトンネル）で、ログイン → マイページ → ログアウトまで通るか（localhost では試せない。1章）
