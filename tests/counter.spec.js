const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

async function issueWorkOrder(page) {
  await fillWorkOrder(page);
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();
}

async function setStartingNumber(page, number) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#s_startWO').fill(String(number));
  await page.getByRole('button', { name: 'Save Settings' }).click();
}

const nextNumber = page => page.locator('#woBadge');

test('Settings no longer offers to reset the counter', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: /Reset counter/ })).toHaveCount(0);
});

test('a starting number above the highest used becomes the next Work Order Number', async ({ page }) => {
  await openApp(page);
  await issueWorkOrder(page);
  await setStartingNumber(page, 13708);

  await expect(nextNumber(page)).toHaveText('WO #13708');
  await fillWorkOrder(page);
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('WORK ORDER NO. 13708');
});

for (const number of [1002, 1001]) {
  test(`a starting number of ${number}, at or below the highest used, is refused and changes nothing`, async ({ page }) => {
    await openApp(page);
    await setStartingNumber(page, 1000);
    await issueWorkOrder(page);
    await issueWorkOrder(page);
    await issueWorkOrder(page);

    await setStartingNumber(page, number);
    const settings = page.locator('#settingsOverlay');
    await expect(settings).toContainText('Starting number must be above 1002');
    await page.getByRole('button', { name: '✕' }).first().click();
    await expect(nextNumber(page)).toHaveText('WO #1003');
  });
}

test('saving Settings with the starting number unchanged still works', async ({ page }) => {
  await openApp(page);
  await issueWorkOrder(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#s_name').fill('Summit Air');
  await page.getByRole('button', { name: 'Save Settings' }).click();

  await expect(page.locator('#settingsOverlay')).not.toBeVisible();
  await expect(nextNumber(page)).toHaveText('WO #1002');
});

test('a used number is still refused after history is cleared', async ({ page }) => {
  await openApp(page);
  await issueWorkOrder(page);
  page.on('dialog', dialog => dialog.accept());
  await openHistory(page);
  await page.getByRole('button', { name: 'Clear History' }).click();
  await page.reload();

  await setStartingNumber(page, 1000);
  await expect(page.locator('#settingsOverlay')).toContainText('Starting number must be above 1001');
});

test('on a fresh install any starting number can be chosen', async ({ page }) => {
  await openApp(page);
  await setStartingNumber(page, 500);
  await expect(nextNumber(page)).toHaveText('WO #500');
});
