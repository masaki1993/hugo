# Queen'z Spoon オンラインショップ（Shopify ヘッドレス）

「自社ブランド・ジェラートECサイト 詳細仕様書（Shopify版）v2.0」にもとづく EC サイトです。
**定期便（仕様 3章・Phase 3）は作っていません**。通常購入とギフト購入（Phase 1・2）と、クーポン（Phase 4 の一部）を実装しています。

方針は仕様どおり「コマース機能は Shopify に任せ、自作はストア（Next.js）と小さなカスタムアプリ（Webhook）だけ」です。

## 画面の構成（参考：打ち合わせで見たジェラートの EC）

打ち合わせでベンチマークにした店の EC と同じ**構成と使い勝手**にしています（ロゴ・写真・文章・配色・価格は Queen'z Spoon のものです）。

- ヘッダー：「本日のご注文の最短お届け日」の帯 → 左にメニュー（商品カテゴリー・ご案内）、中央にロゴ、右に会員とカート → `6 CUPS / 12 CUPS / 18 CUPS` のバー
- トップ：スライド（3枚）→ 季節・数量限定の並び → 6 CUPS / 12 CUPS / 18 CUPS の商品の並びと「商品をもっとみる」→ News → About → メールマガジン
- コレクション（`/collections/*`）：すべて・6個・12個・18個・おまかせ・選べる・数量限定・内祝ギフト。並び替え（選ぶとすぐ反映）、在庫と価格の絞り込み
- 商品ページ：パンくず → 写真（矢印とサムネイル）→ 商品名・説明・入っている味の一行・注意書き・内容量・「含まれているフレーバーはこちら」・価格・数量（− ＋）・「カートに追加する」→ 熨斗とメッセージの案内 → 送料・お支払い → 含まれているフレーバー（定番／季節限定・英語名・説明・特定原材料）→ 最近チェックした商品
- 商品：季節のおまかせ／選べる／定番の組み合わせ／内祝ギフトを 6・12・18 個で（`content/catalog.json`。Shopify では商品タグ `6cups` などで分類）
- ご利用ガイド（`/guide`）：お支払い・送料の表・配送・ギフト・返品・営業時間・注意事項。よくある質問（`/faq`）、お知らせ（`/news`）

仕様 6章の「自宅用／ギフトを最初に選ばせる」は、この構成に合わせて**商品ページでは聞かず**、内祝ギフトセットは最初からギフト扱い、ほかのセットはカートの「ギフトの指定」でギフトにできる形に変えています。

- **Shopify につながなくても動きます**（デモモード）。`.env.local` が空なら、サンプルの商品・在庫・カート・会員で、購入の流れを最後まで試せます。チェックアウトだけは、Shopify の画面の代わりに「Shopify に渡す注文属性」を見せる確認画面になります。
- `SHOPIFY_STORE_DOMAIN` と `SHOPIFY_STOREFRONT_TOKEN` を入れると、Shopify モードに切り替わります（設定手順は [docs/shopify-setup.md](docs/shopify-setup.md)）。
- 写真は、Shopify に商品画像を登録すると表示されます。まだ撮影前なので、色の枠を出しています（AI 生成の画像は使いません）。

## 使い方

```bash
npm install
npm run dev          # http://localhost:3000（デモモード）
# 会員ログイン（Shopify モード）は HTTPS の URL が必要。docs/shopify-setup.md 1章
node tools/setup-store.mjs   # 開発ストアへの初期登録の内容を確かめる（--apply で登録。docs/shopify-setup.md 2章）
npm run lint         # ESLint（Next.js の推奨設定）
npm test             # ユニットテスト（Vitest）
npm run build && npm run e2e   # E2E（Playwright。ビルドしたものを起動して検証）
npm run typecheck
```

## 仕様との対応

| 仕様 | 実装 | 場所 |
|---|---|---|
| 2-1 通常購入（6個・12個、選べる／おまかせ、数量変更、カート保存、クーポン、ゲスト購入） | ✅ | `src/app/products`, `src/components/PurchasePanel.tsx`, `src/app/cart` |
| 2-1 ギフト購入（別の配送先、熨斗・名入れ、包装、メッセージ、日時、金額なしの明細） | ✅ 別の配送先は Shopify チェックアウトで入力 | `src/components/CartView.tsx`, `src/lib/gift.ts` |
| 2-1 おまかせ定期便 | ❌ 今回は対象外 | — |
| 2-2 会員（新顧客アカウント・ワンタイムコード、住所帳、購入履歴＋発送フレーバー、再注文） | ✅ 住所帳・カードの変更・領収書は Shopify のアカウント画面へリンク。ログイン中はカートと会員を結び付ける | `src/lib/customer.ts`, `src/app/account` |
| 2-3 決済（カード・Apple Pay・Google Pay・Shop Pay） | ✅ Shopify Checkout | — |
| 4 冷凍配送・配送日時のルール（準備日数・締め時刻・休業日・都道府県別の配達日数・最遠日・時間帯・繁忙期の上限・離島） | ✅ | `src/lib/delivery.ts`, `content/delivery.json` |
| 4 送料（地域×箱の大きさ・クール料金込み）をカートで表示 | ✅ 目安。確定はチェックアウト | `src/lib/shipping.ts`, `content/shipping.json` |
| 1 税（商品8%・送料と包装10%）とインボイスの内訳 | ✅ | `src/lib/money.ts` |
| 1 種類別・アレルゲン・原材料・内容量・保存方法をフレーバーごとに | ✅ 商品メタフィールド | `src/app/flavors`, `src/lib/shopify/map.ts` |
| 6 送料と配送可能日をカートで示す／届いたらすぐ冷凍庫へ（「自宅用／ギフトを最初に選ぶ」は上記のとおり変更） | ✅ | 各画面 |
| 7 フロントは Storefront API と Customer Account API だけ。Admin API はサーバー側だけ | ✅ | `src/lib/shopify/*` |
| 7・8 カスタムアプリ：Webhook の署名検証・重複防止（X-Shopify-Event-Id）・失敗時の再処理・ギフトの印付け・発送フレーバーの記録・配送指定の再確認・商品キャッシュの更新 | ✅ | `src/app/api/webhooks/shopify`, `src/lib/webhook.ts`, `src/lib/shopify/admin.ts` |
| 8 フレーバー単位の在庫引当 | ✅ ストア側で最新の在庫を確認。Shopify 側は Cart Transform（下書き）か、Webhook での在庫調整（`INVENTORY_MODE`） | `src/app/actions.ts`, `extensions/`, `src/lib/webhook.ts` |
| 4 繁忙期の1日あたりの出荷上限 | ✅ Supabase に出荷日ごとの件数を持つ（任意。なければ上限なし） | `src/lib/booked.ts` |
| 8 属性キーの固定 | ✅ | `src/lib/attributes.ts`, [docs/attribute-keys.md](docs/attribute-keys.md) |
| 5 コンテンツ管理（お知らせをメタオブジェクトで） | ✅ お知らせは実装済み（登録がなければリポジトリの内容）。よくある質問・スライド・休業日は定義と移行の順番を文書化 | `src/lib/content.ts`, docs/shopify-setup.md 8章 |
| 7 セキュリティ：応答ヘッダー（CSP・HSTS・フレーム禁止など）、Server Actions の引数の検査、操作の回数制限、プライベートトークン＋買い物客の IP | ✅ | `next.config.ts`, `src/app/actions.ts`, `src/lib/request.ts`, `src/lib/shopify/storefront.ts` |
| 7 表示速度・SEO：トップ・商品・案内ページは作り置きして配信（商品は60秒／Webhook で更新）、画像は CDN で幅ごとに縮小、サイトマップ・robots・商品の構造化データ、エラー画面 | ✅ | `src/components/HeaderLive.tsx`, `src/components/Media.tsx`, `src/app/sitemap.ts`, `src/app/error.tsx` |
| 9 自動テスト | ✅ ユニット118件・E2E 90件（定期便を除く）＋開発ストア用の2件（ふだんはスキップ） | `tests/` |

## 自動テスト（仕様 9章）

| 仕様のテスト対象 | テスト |
|---|---|
| 通常購入：商品選択からチェックアウトまで | `tests/e2e/purchase.spec.ts`「通常購入」 |
| 選べるセット：選んだフレーバーが注文明細に残り、フレーバー別に在庫が減る | E2E「選べるセット」・ユニット「選べるセット」・Webhook「発送フレーバーを注文に残す」 |
| ギフト購入：熨斗・メッセージが注文属性に残る、金額非表示フラグ | E2E「ギフト購入」「ギフトをやめると」・Webhook「ギフト注文には…」 |
| 配送日時：休業日・締め時刻後・配送不可地域の日時が選べない | ユニット `delivery.test.ts`（10件）・E2E「配送日時」 |
| 決済失敗：注文が作られない | Shopify Checkout が担当（自作部分なし） |
| Webhook 重複受信・署名不正の拒否 | ユニット `webhook.test.ts`・`webhook-route.test.ts`（受け口を Shopify を差し替えて通す：注文作成・失敗時の再処理・途中で止まったイベントの引き取り・トピック別の重複判定・キャンセル・在庫調整の冪等キー）・E2E「Webhook」 |
| Shopify との通信（実ストアなしで、要求と応答の扱いを確認） | ユニット `shopify-adapter.test.ts`（fetch を差し替え：キャッシュの使い分け、カートの各操作と属性の合わせ込み、会員との結び付け、エラーの扱い、Admin API の在庫・メール登録・明細の読み直し、ログインのトークン交換と更新、Cart Transform の展開） |
| 外から直接呼ばれる Server Actions：型どおりでない引数・一覧にない都道府県・多すぎる操作を受け付けない | ユニット `hardening.test.ts`（入力の検査、回数制限、包装の数の合わせ直し、割引の割り当て、プライベートトークンと IP） |
| アクセス制御：他の顧客の注文・住所を見られない | E2E「アクセス制御」「改ざんしたセッション」 |
| 在庫切れのフレーバーを買えない | E2E「選べるセット」・ユニット |
| スマホで表示が崩れない | E2E `layout.spec.ts`（16画面＋商品の入ったカート・チェックアウトへの引き渡し・マイページ・注文の詳細 × スマホ・PC：横はみ出し・axe・JS エラー。`SHOTS_DIR` を指定するとスクリーンショットを保存）と `visual.spec.ts`（トップ・商品・選べるセット・コレクション・ご利用ガイド・商品の入ったカートのスクリーンショットを、スマホと PC で基準の画像と比較。許す差は 0.5%） |
| 開発ストア＋テスト決済での確認 | `tests/e2e/store.spec.ts`（`E2E_STORE=1` のときだけ実行。手順は docs/shopify-setup.md 7章。注文の中身は `tools/verify-order.mjs` で確認） |
| ロット単位の賞味期限の管理（仕様 5章・任意） | アイスクリーム類は期限表示を省略できるため、ストアでは持たない。製造ロットは出荷側の記録で管理する |
| スタッフの操作履歴（仕様 5章） | Shopify の注文タイムラインとスタッフのアクティビティログを使う（自前では持たない）。Webhook が付けた確認事項は `custom.staff_notes` に残る |
| 定期便・月別構成 | 対象外 |

## フォルダ

```
src/app/            画面（App Router）と Server Actions（actions.ts）、Webhook の受け口
src/lib/            ルール（配送・送料・税・セット・ギフト）、Shopify との接続、会員
src/lib/commerce/   Shopify とデモの切り替え（同じインターフェース）
src/middleware.ts   マイページを開くときに、ログインのトークンを取り直す
extensions/         Shopify 側に入れる拡張（Cart Transform の下書き）
content/            デモ用の商品・会員、配送・送料・ギフトの設定値（［要決定］の値は仮）
docs/               Shopify の設定手順、注文属性キー一覧
tests/unit, tests/e2e
```

## 要決定・要検証（仕様 12章から、定期便を除く）

- 販売するセット数（いまは 6個・12個・18個）と商品の顔ぶれ、価格（いまは仮）
- 配送範囲、出荷準備日数・締め時刻・最遠日・繁忙期の上限（`content/delivery.json`）、送料表（`content/shipping.json`）
- ヘッドレスかテーマか：このリポジトリはヘッドレス（A）。**配送日時アプリ・ギフトアプリがカート属性を読めるか**は Phase 0 で確認（読めなければ、このストアの計算と属性キーを物流側に合わせる）
- 選べるセットの在庫引当（Cart Transform）が使えるプランか。使えなければ `INVENTORY_MODE=webhook`
- 実ストアでの確認項目は [docs/shopify-setup.md](docs/shopify-setup.md) の 9章にまとめています（このリポジトリの Shopify 側のコードは、実ストアではまだ動かしていません）
- コンビニ払い・QR 決済、配送業者・3PL の連携、賞味期限の表示
- ホームページ（`NEXT_PUBLIC_HOMEPAGE_URL`）とのつなぎ方
- お知らせ（`content/news.json`）とよくある質問は、いまはこのリポジトリの中にある。運営担当が管理画面から直せるようにするなら、Shopify のメタオブジェクトに移す（定義と移行の順番は docs/shopify-setup.md 8章。アプリの評価表も同じ章）


## 置き場所と CI

このフォルダは `masaki1993/hugo` リポジトリの中にあります（ホームページのプロトタイプ `queenz-spoon/` と同じリポジトリ）。
コレクションのページ（`/collections/*`）は、並べ替え・絞り込みを URL の値で行うため、表示のたびにサーバーで組み立てます（商品のデータは60秒キャッシュ）。トップ・商品・案内のページは作り置きです。ヘッダーの「最短お届け日（目安）」は休業日と締め時刻だけで計算し、繁忙期の出荷上限はカートで都道府県を選んだときに反映します。

見た目の比較（`visual.spec.ts`）の基準の画像は、開発用のコンテナで作ったものです。文字の描き方が環境で少し変わるため、CI では既定で実行しません。CI と同じ環境（`mcr.microsoft.com/playwright` のイメージなど）で `npx playwright test visual.spec.ts --update-snapshots` を実行して基準をコミットし、ワークフローの `VISUAL` を `1` にすると有効になります。

CI はリポジトリ直下の `.github/workflows/queenz-spoon-ec.yml` で、このフォルダが変わったときだけ型チェック・ESLint・ユニットテスト・ビルド・E2E を実行します。
独立したリポジトリに移すときは、このフォルダをそのままコピーし、ワークフローの `working-directory` を外してください。
