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
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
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
