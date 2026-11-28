// 購入の流れ（デモモード）。仕様 9章の自動テスト対象のうち、定期便を除くもの。
import { expect, test, type Page } from '@playwright/test';

async function chooseSix(page: Page, purpose: '自宅用' | 'ギフト', picks: Record<string, number>, sets = 1) {
  await page.goto('/products/choose-6');
  await page.getByText(purpose, { exact: true }).click();
  for (const [title, n] of Object.entries(picks)) {
    for (let i = 0; i < n; i++) await page.getByRole('button', { name: `${title}を1つ増やす` }).click();
  }
  if (sets > 1) await page.getByLabel('3. セットの数').selectOption(String(sets));
  await page.getByRole('button', { name: 'カートに入れる' }).click();
  await expect(page).toHaveURL(/\/cart$/);
}

async function saveTokyo(page: Page, opts: { date?: 'first'; slot?: string } = {}) {
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  if (opts.date === 'first') {
    const first = await page.locator('#date option').nth(1).getAttribute('value');
    await page.getByLabel('お届け希望日').selectOption(first!);
  }
  if (opts.slot) await page.getByLabel('時間帯').selectOption({ label: opts.slot });
  await page.getByRole('button', { name: 'お届け日時を保存' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'お届け日時を保存しました' })).toBeVisible();
}

test('通常購入：トップから選べるセットを選んで、チェックアウトまで進める', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '自宅用に選ぶ' }).click();
  await page.getByTestId('set-choose-6').click();
  await expect(page.getByRole('heading', { level: 1, name: '選べる6個セット' })).toBeVisible();
  // 用途は自宅用が選ばれた状態で開く
  await expect(page.getByRole('radio', { name: /自宅用/ })).toBeChecked();
  const add = page.getByRole('button', { name: 'カートに入れる' });
  await expect(add).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'クイーンズミルクを1つ増やす' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'ピスタチオを1つ増やす' }).click();
  await expect(page.getByTestId('pick-status')).toHaveText('6個そろいました');
  // 6個そろったら、それ以上は増やせない
  await expect(page.getByRole('button', { name: 'ショコラを1つ増やす' })).toBeDisabled();
  await add.click();
  await expect(page).toHaveURL(/\/cart$/);
  const line = page.getByTestId('cart-line').first();
  await expect(line).toContainText('クイーンズミルク × 3');
  await expect(line).toContainText('ピスタチオ × 3');
  await expect(page.getByTestId('cart-count')).toHaveText('1');
  // 都道府県を選ぶまで手続きに進めない
  await expect(page.getByRole('button', { name: 'ご購入手続きへ' })).toBeDisabled();
  await saveTokyo(page, { date: 'first', slot: '18〜20時' });
  await expect(page.getByTestId('shipping')).toHaveText('¥1,600');
  await expect(page.getByTestId('total')).toHaveText('¥6,400');
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  await expect(page).toHaveURL(/\/demo-checkout/);
  const attrs = page.getByTestId('checkout-attributes');
  await expect(attrs.locator('[data-key="delivery_prefecture"]')).toHaveText('東京都');
  await expect(attrs.locator('[data-key="delivery_time"]')).toHaveText('18-20');
  await expect(attrs.locator('[data-key="delivery_date"]')).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
});

test('選べるセット：在庫のない味は選べず、在庫を超える数はカートに入らない', async ({ page }) => {
  await page.goto('/products/choose-6?purpose=home');
  await expect(page.getByRole('button', { name: '抹茶を1つ増やす' })).toBeDisabled();
  await expect(page.getByTestId('pick-matcha')).toContainText('在庫切れ');
  // 和栗は在庫4：4つまでしか増やせない
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '和栗を1つ増やす' }).click();
  await expect(page.getByRole('button', { name: '和栗を1つ増やす' })).toBeDisabled();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'クイーンズミルクを1つ増やす' }).click();
  // 2セットにすると和栗が8個必要になり、在庫を超える
  await page.getByLabel('3. セットの数').selectOption('2');
  await page.getByRole('button', { name: 'カートに入れる' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '和栗' })).toContainText('在庫が足りません');
  await expect(page).toHaveURL(/choose-6/);
});

test('ギフト購入：熨斗・包装・メッセージが注文属性に残り、金額非表示のフラグが立つ', async ({ page }) => {
  await chooseSix(page, 'ギフト', { 'クイーンズミルク': 6 }, 2);
  await expect(page).toHaveURL(/\/cart$/);
  // ギフトで選んだので、ギフトの指定が最初から有効
  await expect(page.getByRole('checkbox', { name: /ギフトとして贈る/ })).toBeChecked();
  await page.getByLabel('熨斗').selectOption({ label: '御祝' });
  await page.getByLabel(/名入れ/).fill('山田');
  await page.getByLabel('包装').selectOption('standard');
  await page.getByRole('button', { name: '文例1' }).click();
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'ギフトの指定を保存しました' })).toBeVisible();
  // 包装はセットの数（2）だけ入る
  await expect(page.getByTestId('cart-line').filter({ hasText: 'ギフト包装' })).toContainText('¥660');
  await saveTokyo(page);
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  const attrs = page.getByTestId('checkout-attributes');
  await expect(attrs.locator('[data-key="gift"]')).toHaveText('true');
  await expect(attrs.locator('[data-key="hide_prices"]')).toHaveText('true');
  await expect(attrs.locator('[data-key="gift_noshi"]')).toHaveText('oiwai');
  await expect(attrs.locator('[data-key="gift_noshi_name"]')).toHaveText('山田');
  await expect(attrs.locator('[data-key="gift_wrapping"]')).toHaveText('standard');
  await expect(attrs.locator('[data-key="gift_message"]')).toContainText('いつもありがとう');
});

test('ギフトをやめると、包装とギフトの指定が外れる', async ({ page }) => {
  await chooseSix(page, 'ギフト', { 'ピスタチオ': 6 });
  await page.getByLabel('包装').selectOption('standard');
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  await expect(page.getByTestId('cart-line').filter({ hasText: 'ギフト包装' })).toBeVisible();
  await page.getByRole('checkbox', { name: /ギフトとして贈る/ }).uncheck();
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  await expect(page.getByTestId('cart-line').filter({ hasText: 'ギフト包装' })).toHaveCount(0);
});

test('配送日時：選べるのはルールに合う日だけ。お届けできない郵便番号は先に進めない', async ({ page }) => {
  await chooseSix(page, '自宅用', { 'ショコラ': 6 });
  await page.getByLabel('お届け先の都道府県').selectOption('北海道');
  const dates = await page.locator('#date option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  expect(dates.length).toBeGreaterThan(10);
  // 北海道は配達2日＋準備2日：今日から4日以上先
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const diff = (Date.parse(dates[0]) - Date.parse(today)) / 864e5;
  expect(diff).toBeGreaterThanOrEqual(4);
  for (const closed of ['2026-12-31', '2027-01-01', '2027-01-02']) expect(dates).not.toContain(closed);
  // 時間帯は冷凍便の区分
  await expect(page.locator('#slot option')).toHaveText(['指定なし', '午前中', '14〜16時', '16〜18時', '18〜20時', '19〜21時']);
  await page.getByLabel(/郵便番号/).fill('100-0101');
  await expect(page.getByText('この地域へは冷凍便でお届けできません')).toBeVisible();
  await expect(page.getByRole('button', { name: 'お届け日時を保存' })).toBeDisabled();
});

test('おまかせセット：中身が決まっていて、そのままカートに入る', async ({ page }) => {
  await page.goto('/products/omakase-6');
  await expect(page.getByRole('heading', { name: '2. 今回のセットの中身' })).toBeVisible();
  await page.getByText('自宅用', { exact: true }).click();
  await page.getByRole('button', { name: 'カートに入れる' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId('cart-line').first()).toContainText('和栗 × 2');
});

test('クーポン：使えるコードは割引され、使えないコードは知らせる', async ({ page }) => {
  await chooseSix(page, '自宅用', { '塩キャラメル': 6 });
  await page.getByLabel('クーポンコード').fill('NOPE');
  await page.getByRole('button', { name: '適用' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'クーポン' })).toHaveText('このクーポンは使えません');
  await page.getByLabel('クーポンコード').fill('WELCOME10');
  await page.getByRole('button', { name: '適用' }).click();
  await expect(page.getByText('クーポン割引')).toBeVisible();
  await expect(page.getByText('−¥480')).toBeVisible();
});

test('カートの数量変更と削除', async ({ page }) => {
  await chooseSix(page, '自宅用', { 'クイーンズミルク': 6 });
  await page.getByLabel('数量').selectOption('2');
  await expect(page.getByTestId('subtotal')).toHaveText('¥9,600');
  await page.getByRole('button', { name: '削除' }).click();
  await expect(page.getByText('カートは空です。')).toBeVisible();
});
