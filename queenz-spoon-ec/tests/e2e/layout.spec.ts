// 表示：主要な画面がスマホ・PC で崩れないこと（横はみ出し・アクセシビリティ・スクリーンショット）
import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/collections/all', '/collections/6cups', '/collections/limited', '/products/choose-6', '/products/omakase-6', '/products/gift-6', '/flavors', '/guide', '/news', '/about', '/faq', '/contact', '/account', '/policies/legal-notice', '/cart'];
const SHOTS = process.env.SHOTS_DIR;

for (const path of PAGES) {
  test(`表示 ${path}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const res = await page.goto(path);
    expect(res?.status()).toBeLessThan(400);
    await page.waitForLoadState('networkidle');
    // スマホの模擬では、はみ出すと innerWidth も一緒に広がるので、設定した画面幅と比べる
    const overflow = (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width;
    expect(overflow, '横にはみ出していない').toBeLessThanOrEqual(1);
    await expect(page.locator('h1')).toHaveCount(1);
    // @axe-core/playwright の型は playwright-core の版に依存するため、ここだけ型を合わせる
    const axe = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
    expect(errors).toEqual([]);
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${info.project.name}${path.replace(/\//g, '_') || '_home'}.png`, fullPage: true });
    }
  });
}

// 中身のある画面（商品の入ったカート、チェックアウトへの引き渡し、注文の詳細）
async function check(page: import('@playwright/test').Page, name: string, project: string) {
  await page.waitForLoadState('networkidle');
  // ページの題名は、本文のあとから届くことがある（ストリーミング）。そろってから検査する
  await expect(page).toHaveTitle(/.+/);
  const overflow = (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width;
  expect(overflow, `${name}：横にはみ出していない`).toBeLessThanOrEqual(1);
  const axe = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${project}_${name}.png`, fullPage: true });
}

test('表示：商品の入ったカート（ギフト指定あり）→ チェックアウトへの引き渡し', async ({ page }, info) => {
  await page.goto('/products/gift-12');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByLabel('お届け先の都道府県').selectOption('北海道');
  await page.getByLabel('熨斗').selectOption('uchiiwai');
  await page.getByLabel('包装').selectOption('standard');
  await check(page, 'cart-filled', info.project.name);
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  await expect(page).toHaveURL(/\/demo-checkout/);
  await expect(page.locator('[data-key="gift_noshi"]')).toHaveText('uchiiwai');
  await check(page, 'demo-checkout', info.project.name);
});

test('表示：マイページ（注文履歴）と注文の詳細', async ({ page }, info) => {
  await page.goto('/account/demo-login');
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await check(page, 'account-orders', info.project.name);
  await page.goto('/account/orders/6002');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('#1007');
  await check(page, 'order-detail', info.project.name);
});
