import { expect, test } from '@playwright/test';

test('category legend matches the cards and works together with the city filter', async ({ page }) => {
  await page.goto('/avoid');
  const main = page.getByRole('main');
  const city = main.getByRole('combobox', { name: '筛选城市' });
  const places = main.getByRole('article');
  const originalCount = await places.count();
  for (const [label, kind] of [['餐厅', 'restaurant'], ['景点', 'attraction']]) {
    const tab = main.getByRole('button', { name: label, exact: true });
    const card = main.locator(`article[data-kind="${kind}"]`).first();
    await expect(tab.locator('svg')).toBeVisible();
    await expect(card.locator('svg')).toHaveAttribute('class', await tab.locator('svg').getAttribute('class') ?? '');
    const titleColor = await card.locator('h2').evaluate(el => getComputedStyle(el).color);
    expect(titleColor).toBe(kind === 'restaurant' ? 'rgb(163, 49, 56)' : 'rgb(29, 53, 87)');
  }
  await main.getByRole('button', { name: '餐厅', exact: true }).click();
  await city.selectOption('Bath');
  await expect(main.getByRole('heading', { name: /Sanremo/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /Sanremo.*投稿图片/ }).first()).toBeVisible();
  await expect(main.getByRole('status')).toHaveText(`${await places.count()} 条记录`);
  await expect(main.locator('article:not([data-kind="restaurant"])')).toHaveCount(0);
  await city.selectOption('all');
  await main.getByRole('button', { name: '全部', exact: true }).click();
  await expect(places).toHaveCount(originalCount);
});

test('mobile first screen shows the filters and first place without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/avoid');
  const main = page.getByRole('main');
  await expect(main.getByRole('group', { name: '条目类型' })).toBeInViewport();
  await expect(main.locator('article h2').first()).toBeInViewport();
  expect(await main.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(390);
});
