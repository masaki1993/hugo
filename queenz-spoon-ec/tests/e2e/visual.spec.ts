// スクリーンショットの比較（仕様 9章「主要画面のスクリーンショット比較」）。
// 基準の画像は tests/e2e/visual.spec.ts-snapshots/ にある。見た目を意図して変えたときは
//   npx playwright test visual.spec.ts --update-snapshots
// で作り直す。日付で変わる部分（最短お届け日の帯）は隠して比べる。
import { expect, test } from '@playwright/test';

// 基準の画像は、開発用のコンテナ（Linux・Playwright 同梱の Chromium）で作ったもの。文字の描き方は環境で少し変わるので、
// CI では、同じ環境で基準を作り直したとき（VISUAL=1）だけ比べる。作り直し方：npx playwright test visual.spec.ts --update-snapshots
test.skip(!!process.env.CI && process.env.VISUAL !== '1', 'CI では、基準の画像をその環境で作り直してから有効にする（VISUAL=1）');

const SCREENS: [string, string][] = [
  ['home', '/'],
  ['product', '/products/omakase-6'],
  ['product-choose', '/products/choose-6'],
  ['collection', '/collections/6cups'],
  ['guide', '/guide'],
];

for (const [name, path] of SCREENS) {
  test(`見た目 ${name}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: true,
      mask: [page.getByTestId('earliest-bar')],
      maxDiffPixelRatio: 0.005,
      animations: 'disabled',
    });
  });
}

test('見た目 cart（商品とギフト指定あり）', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/products/gift-6');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  // 都道府県を選ぶ前の状態で比べる（選ぶと、日付の選択肢が日によって変わるため）
  await expect(page).toHaveScreenshot('cart-filled.png', { fullPage: true, mask: [page.getByTestId('earliest-bar')], maxDiffPixelRatio: 0.005, animations: 'disabled' });
});
