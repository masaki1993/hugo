// 開発ストア向けの確認（Phase 0）。ふだんは実行しない。
// 使い方：開発ストアの値を .env.local に入れてビルド・起動し、E2E_STORE=1 npx playwright test store.spec.ts
// テスト決済（Bogus Gateway／Shopify Payments のテストモード）を使い、本番ストアでは実行しないこと（仕様 9章）。
import { expect, test } from '@playwright/test';

test.skip(!process.env.E2E_STORE, '開発ストアにつないだときだけ実行する（E2E_STORE=1）');

test('開発ストア：商品とフレーバーのメタフィールドが表示される', async ({ page }) => {
  await page.goto('/collections/all');
  await expect(page.locator('[data-testid^="set-"]').first()).toBeVisible();
  await page.goto('/flavors');
  await expect(page.getByText('種類別').first()).toBeVisible();
  await expect(page.getByText('デモモードで動いています')).toHaveCount(0);
});

test('開発ストア：カートの属性が Shopify のチェックアウトに引き継がれる', async ({ page }) => {
  await page.goto('/collections/omakase');
  await page.locator('[data-testid^="set-"]').first().click();
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  await page.getByRole('checkbox', { name: /ギフトとして贈る/ }).check();
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  // Shopify のチェックアウト（別ドメイン）に移る。ここから先（住所・テスト決済・注文完了）と、
  // 注文の属性・タグ・メタフィールドは、docs/shopify-setup.md の 7章の手順で管理画面から確かめる
  await expect(page).toHaveURL(/checkouts|checkout/);
});
