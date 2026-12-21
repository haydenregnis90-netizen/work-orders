const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('on a phone the page fits the screen and every header button can be tapped', async ({ page }) => {
  await openApp(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for (const name of ['History', 'Settings', 'Sign out']) {
    const button = page.locator('.header-btns button', { hasText: name });
    await expect(button).toBeInViewport();
  }
});

test('on a phone History shows each Work Order as a card with labels', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);
  await page.getByRole('button', { name: 'Back to Edit' }).click();
  const history = await openHistory(page);
  const row = history.getByRole('row', { name: /#1001/ });
  await expect(row).toBeVisible();
  const box = await row.boundingBox();
  expect(box.width).toBeLessThanOrEqual(390);
  await expect(history.locator('.history-table thead')).toBeHidden();
});
