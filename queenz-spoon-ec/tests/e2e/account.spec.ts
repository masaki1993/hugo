// 会員・注文履歴・再注文・アクセス制御・Webhook（デモモード）
import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';

test('ログインしていないと、注文の詳細は見られない', async ({ page }) => {
  await page.goto('/account/orders/6001');
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('link', { name: 'ログイン・会員登録' })).toBeVisible();
});

test('会員：注文履歴で届いたフレーバーを見て、同じ内容でもう一度買える', async ({ page }) => {
  await page.goto('/account');
  await page.getByRole('link', { name: 'ログイン・会員登録' }).click();
  await expect(page).toHaveURL(/demo-login/);
  await page.getByRole('radio', { name: /山田 花子/ }).check();
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: 'マイページ' })).toBeVisible();
  await expect(page.getByText('山田 花子 様')).toBeVisible();
  await expect(page.getByTestId('order-row')).toHaveCount(2);
  await page.getByTestId('order-row').filter({ hasText: '#1001' }).click();
  await expect(page.getByTestId('order-lines')).toContainText('クイーンズミルク × 3');
  await expect(page.getByText('4567-8901-2345')).toBeVisible();
  await page.getByRole('button', { name: '同じ内容でもう一度買う' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId('cart-line').first()).toContainText('ピスタチオ × 3');
});

test('アクセス制御：他の会員の注文は、番号を指定しても見られない', async ({ page }) => {
  await page.goto('/account/demo-login');
  await page.getByRole('radio', { name: /山田 花子/ }).check();
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: 'マイページ' })).toBeVisible();
  await expect(page.getByText('山田 花子 様')).toBeVisible();
  // 自分の注文は見られる
  await page.goto('/account/orders/6001');
  await expect(page.getByRole('heading', { name: 'ご注文 #1001' })).toBeVisible();
  // 佐藤 太郎さんの注文は見られない
  const res = await page.goto('/account/orders/6003');
  expect([200, 404]).toContain(res?.status()); // Next.js はメタデータのストリーミング時に 200 のまま「見つかりません」を返すことがある
  await expect(page.getByText('ページが見つかりません')).toBeVisible();
  await expect(page.getByText('#1004')).toHaveCount(0);
  await expect(page.getByText('大阪府')).toHaveCount(0);
});

test('メールマガジン：メールアドレスの形を確かめて登録する', async ({ page }) => {
  await page.goto('/');
  const form = page.locator('section', { has: page.getByRole('heading', { name: 'Newsletter' }) });
  await form.getByPlaceholder('メールアドレス').fill('hanako@example.com');
  await form.getByRole('button', { name: '登録' }).click();
  await expect(form.getByRole('status')).toHaveText('登録しました。ありがとうございます。');
});

test('改ざんしたセッションでは、ログインできない', async ({ page, context }) => {
  const forged = Buffer.from(JSON.stringify({ kind: 'demo', customerId: 'gid://shopify/Customer/5002' })).toString('base64url');
  await context.addCookies([{ name: 'qs_session', value: `${forged}.invalid`, url: 'http://127.0.0.1:3100' }]);
  await page.goto('/account');
  await expect(page.getByRole('link', { name: 'ログイン・会員登録' })).toBeVisible();
});

test('Webhook：署名が不正なら拒否し、扱わないトピックは何もしない', async ({ request }) => {
  const body = JSON.stringify({ id: 1 });
  const bad = await request.post('/api/webhooks/shopify', { data: body, headers: { 'content-type': 'application/json', 'x-shopify-hmac-sha256': 'bogus', 'x-shopify-topic': 'app/uninstalled', 'x-shopify-event-id': 'e2e-1' } });
  expect(bad.status()).toBe(401);
  const sig = crypto.createHmac('sha256', 'e2e-secret').update(body).digest('base64');
  const headers = { 'content-type': 'application/json', 'x-shopify-hmac-sha256': sig, 'x-shopify-topic': 'app/uninstalled', 'x-shopify-event-id': `e2e-${Date.now()}` };
  const first = await request.post('/api/webhooks/shopify', { data: body, headers });
  expect(await first.json()).toMatchObject({ ok: true, ignored: 'app/uninstalled' });
  const second = await request.post('/api/webhooks/shopify', { data: body, headers });
  // 扱わないトピックは記録しない（同じ出来事の別のトピックを、重複として捨てないため）。重複の判定はユニットテストで確かめている
  expect(await second.json()).toMatchObject({ ok: true, ignored: 'app/uninstalled' });
  // 商品・在庫が変わった知らせでは、商品一覧のキャッシュを捨てる
  const upd = await request.post('/api/webhooks/shopify', { data: body, headers: { ...headers, 'x-shopify-topic': 'products/update', 'x-shopify-event-id': `e2e-p-${Date.now()}` } });
  expect(await upd.json()).toMatchObject({ ok: true, revalidated: 'catalog' });
});
