// 購入の流れ（デモモード）。仕様 9章の自動テスト対象のうち、定期便を除くもの。
import { expect, test, type Page } from '@playwright/test';

async function addChooseSix(page: Page, picks: Record<string, number>, sets = 1) {
  await page.goto('/products/choose-6');
  for (const [title, n] of Object.entries(picks)) {
    for (let i = 0; i < n; i++) await page.getByRole('button', { name: `${title}を1つ増やす` }).click();
  }
  for (let i = 1; i < sets; i++) await page.getByRole('button', { name: '数量を1つ増やす' }).click();
  await page.getByRole('button', { name: 'カートに追加する' }).click();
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

test('通常購入：トップ → 6 CUPS → 選べるセット → チェックアウトまで進める', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('earliest-bar')).toContainText('最短お届け日');
  await page.getByRole('navigation', { name: 'セットの大きさ' }).getByRole('link', { name: /6 CUPS/ }).click();
  await expect(page).toHaveURL(/\/collections\/6cups/);
  await expect(page.getByTestId('count')).toHaveText('5個の商品');
  await page.getByTestId('set-choose-6').filter({ visible: true }).click(); // 画面の切り替え中は、前のページ（トップ）の同じカードが一瞬残ることがある
  await expect(page.getByRole('heading', { level: 1, name: '選べる6個セット' })).toBeVisible();
  const add = page.getByRole('button', { name: 'カートに追加する' });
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
  // 「保存」を押さなくても、手続きへ進むときに入力中の日時が保存される
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  const first = await page.locator('#date option').nth(1).getAttribute('value');
  await page.getByLabel('お届け希望日').selectOption(first!);
  await page.getByLabel('時間帯').selectOption({ label: '18〜20時' });
  await page.getByLabel(/郵便番号/).fill('150-0001');
  await expect(page.getByTestId('shipping')).toHaveText('¥1,600');
  await expect(page.getByTestId('total')).toHaveText('¥6,800');
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  await expect(page).toHaveURL(/\/demo-checkout/);
  const attrs = page.getByTestId('checkout-attributes');
  await expect(attrs.locator('[data-key="delivery_prefecture"]')).toHaveText('東京都');
  await expect(attrs.locator('[data-key="delivery_time"]')).toHaveText('18-20');
  await expect(attrs.locator('[data-key="delivery_date"]')).toHaveText(first!);
  await expect(attrs.locator('[data-key="delivery_postal_code"]')).toHaveText('150-0001');
});

test('送料：18個セットは1つでも100サイズ、6個セット2つは80サイズで計算される', async ({ page }) => {
  await page.goto('/products/omakase-18');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  await expect(page.getByTestId('shipping')).toHaveText('¥2,300');
  await page.goto('/products/milk-chocolat-6');
  await page.getByRole('button', { name: '数量を1つ増やす' }).click();
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  // 18 ＋ 6×2 ＝ 30個：100サイズ（24個まで）＋60サイズ
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  await expect(page.getByTestId('shipping')).toHaveText('¥3,900');
});

test('コレクション：並び替えと在庫の絞り込み', async ({ page }) => {
  await page.goto('/collections/all');
  await expect(page.getByTestId('count')).toHaveText('11個の商品');
  // 並び替えは選んだらすぐ反映される
  await page.getByLabel('並び替え').selectOption('price-desc');
  await expect(page).toHaveURL(/sort=price-desc/);
  await expect(page.locator('[data-testid^="set-"]').first()).toContainText('選べる18個セット');
  // 価格で絞り込む
  await page.getByLabel('価格（上限）').fill('5000');
  await page.getByRole('button', { name: '適用' }).click();
  await expect(page.getByTestId('count')).toHaveText('3個の商品');
  await page.goto('/collections/limited');
  await expect(page.getByTestId('count')).toHaveText('3個の商品');
  await page.goto('/collections/gift');
  await expect(page.getByTestId('count')).toHaveText('2個の商品');
});

test('商品ページ：写真の切り替え、含まれているフレーバー、パンくず', async ({ page }) => {
  await page.goto('/products/omakase-6');
  await expect(page.getByRole('navigation', { name: 'パンくず' })).toContainText('HOME ／ 6個セット ／ おまかせセット ／ 季節のおまかせ6個セット');
  await expect(page.getByTestId('flavor-line')).toContainText('「和栗」');
  await page.getByRole('button', { name: '次の写真' }).click();
  await expect(page.getByRole('button', { name: /^写真 2/ })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('link', { name: '含まれているフレーバーはこちら' }).click();
  await expect(page.getByRole('heading', { name: '含まれているフレーバー' })).toBeInViewport();
  await expect(page.locator('#include-flavor')).toContainText('【特定原材料】乳');
  await expect(page.locator('#include-flavor')).toContainText('季節限定');
});

test('選べるセット：在庫のない味は選べず、在庫を超える数はカートに入らない', async ({ page }) => {
  await page.goto('/products/choose-6');
  await expect(page.getByRole('button', { name: '抹茶を1つ増やす' })).toBeDisabled();
  await expect(page.getByTestId('pick-matcha')).toContainText('在庫切れ');
  // 和栗は在庫4：4つまでしか増やせない
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '和栗を1つ増やす' }).click();
  await expect(page.getByRole('button', { name: '和栗を1つ増やす' })).toBeDisabled();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'クイーンズミルクを1つ増やす' }).click();
  // 2セットにすると和栗が8個必要になり、在庫を超える。選んだ数を在庫に収まる数（1セットあたり2個）に合わせ直し、足りない分を選び直してもらう
  await page.getByRole('button', { name: '数量を1つ増やす' }).click();
  await expect(page.getByTestId('qty')).toHaveText('2');
  await expect(page.getByLabel('和栗の数')).toHaveText('2');
  await expect(page.getByTestId('pick-status')).toContainText('あと2個選べます');
  await expect(page.getByRole('button', { name: '和栗を1つ増やす' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'カートに追加する' })).toBeDisabled();
  // サーバー側でも在庫を確かめている（画面を通さない呼び出しはユニットテスト hardening / rules で確認）
  await expect(page).toHaveURL(/choose-6/);
});

test('ギフト購入：内祝ギフトセットは最初からギフト扱い。熨斗・包装・メッセージが注文属性に残り、金額非表示のフラグが立つ', async ({ page }) => {
  await page.goto('/products/gift-6');
  await page.getByRole('button', { name: '数量を1つ増やす' }).click();
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('checkbox', { name: /ギフトとして贈る/ })).toBeChecked();
  await page.getByLabel('熨斗').selectOption({ label: '御祝' });
  await page.getByLabel(/名入れ/).fill('山田');
  await page.getByLabel('包装').selectOption('standard');
  await page.getByRole('button', { name: '文例1' }).click();
  // 「ギフトの指定を保存」を押さずに手続きへ進んでも、入力した内容が消えない
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  await expect(page).toHaveURL(/\/demo-checkout/);
  // 包装はセットの数（2）だけ入る
  await expect(page.getByTestId('checkout-lines')).toContainText('ギフト包装 × 2');
  const attrs = page.getByTestId('checkout-attributes');
  await expect(attrs.locator('[data-key="gift"]')).toHaveText('true');
  await expect(attrs.locator('[data-key="hide_prices"]')).toHaveText('true');
  await expect(attrs.locator('[data-key="gift_noshi"]')).toHaveText('oiwai');
  await expect(attrs.locator('[data-key="gift_noshi_name"]')).toHaveText('山田');
  await expect(attrs.locator('[data-key="gift_wrapping"]')).toHaveText('standard');
  await expect(attrs.locator('[data-key="gift_message"]')).toContainText('いつもありがとう');
});

test('ふつうのセットも、カートでギフトにできる。やめると包装とギフトの指定が外れる', async ({ page }) => {
  await addChooseSix(page, { 'ピスタチオ': 6 });
  const gift = page.getByRole('checkbox', { name: /ギフトとして贈る/ });
  await expect(gift).not.toBeChecked();
  await gift.check();
  await page.getByLabel('包装').selectOption('standard');
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  await expect(page.getByTestId('cart-line').filter({ hasText: 'ギフト包装' })).toBeVisible();
  await gift.uncheck();
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  await expect(page.getByTestId('cart-line').filter({ hasText: 'ギフト包装' })).toHaveCount(0);
});

test('配送日時：選べるのはルールに合う日だけ。お届けできない郵便番号は先に進めない', async ({ page }) => {
  await addChooseSix(page, { 'ショコラ': 6 });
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
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId('cart-line').first()).toContainText('和栗 × 2');
});

test('クーポン：使えるコードは割引され、使えないコードは知らせる', async ({ page }) => {
  await addChooseSix(page, { '塩キャラメル': 6 });
  await page.getByLabel('クーポンコード').fill('NOPE');
  await page.getByRole('button', { name: '適用' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'クーポン' })).toHaveText('このクーポンは使えません');
  await page.getByLabel('クーポンコード').fill('WELCOME10');
  await page.getByRole('button', { name: '適用' }).click();
  await expect(page.getByText('クーポン割引')).toBeVisible();
  await expect(page.getByText('−¥520')).toBeVisible();
});

test('カートの数量変更と削除', async ({ page }) => {
  await addChooseSix(page, { 'クイーンズミルク': 6 });
  await page.getByLabel('数量').selectOption('2');
  await expect(page.getByTestId('subtotal')).toHaveText('¥10,400');
  await page.getByRole('button', { name: '削除' }).click();
  await expect(page.getByText('カートは空です。')).toBeVisible();
});

test('メニュー：左のメニューから商品カテゴリーとご利用ガイドに行ける', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'メニューを開く' }).click();
  const menu = page.getByRole('dialog', { name: 'メニュー' });
  await expect(menu.getByRole('link', { name: '内祝ギフト' })).toBeVisible();
  await menu.getByRole('link', { name: 'ご利用ガイド' }).click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByRole('heading', { level: 1, name: 'ご利用ガイド' })).toBeVisible();
  await expect(page.getByRole('table')).toContainText('北海道');
});

test('1回の注文は48個まで：超える分はカートに入らない', async ({ page }) => {
  for (const handle of ['milk-chocolat-12', 'gift-12']) {
    await page.goto(`/products/${handle}`);
    await page.getByRole('button', { name: '数量を1つ増やす' }).click();
    await page.getByRole('button', { name: 'カートに追加する' }).click();
    await expect(page).toHaveURL(/\/cart$/);
  }
  // ここまでで 48 個。もう1セットは入らない
  await page.goto('/products/milk-chocolat-6');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '48個まで' })).toBeVisible();
  await page.goto('/cart');
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  // 48個：100サイズ × 2
  await expect(page.getByTestId('shipping')).toHaveText('¥4,600');
});

test('応答ヘッダー：CSP・HSTS・フレーム禁止などが付く。サイトマップと robots がある', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain("object-src 'none'");
  expect(h['strict-transport-security']).toContain('max-age=');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['x-powered-by']).toBeUndefined();
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/products/omakase-6');
  // デモモードは検索に載せない
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});

test('ギフト包装：選んだ時点で合計に入り、手続きに進んでも金額が変わらない', async ({ page }) => {
  await page.goto('/products/gift-6');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await saveTokyo(page);
  const yenOf = async (id: string) => Number((await page.getByTestId(id).innerText()).replace(/[^\d]/g, ''));
  const before = await yenOf('total');
  await page.getByLabel('包装', { exact: true }).selectOption('standard');
  // まだ保存していなくても、包装料（1セット 330円）が合計に入る
  await expect(page.getByTestId('wrap-pending')).toContainText('330');
  expect(await yenOf('total')).toBe(before + 330);
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  // 保存すると包装がカートの行になり、「あとで追加」の表示は消える。合計は同じ
  await expect(page.getByTestId('wrap-pending')).toHaveCount(0);
  expect(await yenOf('total')).toBe(before + 330);
});

test('カートに入れても、ほかの人に配る作り置きのページ（トップ・商品・ガイド）は捨てない', async ({ page, request }) => {
  const paths = ['/', '/products/omakase-6', '/guide'];
  // 1回読んで、作り置きから配られる状態にする
  for (const p of paths) await request.get(p);
  for (const p of paths) expect((await request.get(p)).headers()['x-nextjs-cache'], p).toBe('HIT');
  await page.goto('/products/omakase-6');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId('cart-line')).toHaveCount(1);
  await page.getByLabel('数量').selectOption('2');
  await expect(page.getByTestId('subtotal')).toHaveText('¥9,600');
  for (const p of paths) expect((await request.get(p)).headers()['x-nextjs-cache'], p).toBe('HIT');
});

test('ないページは 404 を返す（商品・コレクション・ポリシー。constructor のような名前でもエラーにしない）', async ({ request }) => {
  for (const p of ['/products/nope', '/collections/nope', '/policies/nope', '/policies/constructor', '/policies/__proto__', '/policies/toString', '/nope']) {
    expect((await request.get(p)).status(), p).toBe(404);
  }
  expect((await request.get('/products/omakase-6')).status()).toBe(200);
  expect((await request.get('/policies/refund-policy')).status()).toBe(200);
});

test('ギフト：熨斗を選んで名前を入れたあと「なし」に戻しても、保存と購入手続きに進める', async ({ page }) => {
  await page.goto('/products/gift-6');
  await page.getByRole('button', { name: 'カートに追加する' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByLabel('お届け先の都道府県').selectOption('東京都');
  await page.getByLabel('熨斗').selectOption('uchiiwai');
  await page.getByLabel(/名入れ/).fill('山田');
  await page.getByLabel('熨斗').selectOption('none');
  // 名入れの欄は使えなくなり、入れた名前も消える
  await expect(page.getByLabel(/名入れ/)).toBeDisabled();
  await expect(page.getByLabel(/名入れ/)).toHaveValue('');
  await page.getByRole('button', { name: 'ギフトの指定を保存' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'ギフトの指定を保存しました' })).toBeVisible();
  await page.getByRole('button', { name: 'ご購入手続きへ' }).click();
  await expect(page).toHaveURL(/\/demo-checkout/);
  // 注文に渡る名入れは空（前に入れた名前が残らない）
  expect((await page.locator('[data-key="gift_noshi_name"]').allInnerTexts()).join('')).not.toContain('山田');
  await expect(page.locator('[data-key="gift_noshi"]')).toHaveText('none');
});
