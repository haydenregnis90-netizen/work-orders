const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate } = require('./app');

const workOrder = page => page.locator('#wo-document');

test('photos and the job report have no checkbox and are always on the Work Order', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('checkbox', { name: /photos/i })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /report/i })).toHaveCount(0);

  await fillWorkOrder(page);
  await generate(page);
  await expect(workOrder(page)).toContainText('Provide before-and-after photos');
  await expect(workOrder(page)).toContainText('Provide a job report');
});

test('recommendations and a Subcontractor Quote appear only when ticked', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await page.getByRole('checkbox', { name: /recommendations/i }).uncheck();
  await page.getByRole('checkbox', { name: /quote/i }).uncheck();
  await generate(page);
  await expect(workOrder(page)).not.toContainText('recommendations');
  await expect(workOrder(page)).not.toContainText('Subcontractor Quote');

  await page.getByRole('button', { name: 'Back to Edit' }).click();
  await page.getByRole('checkbox', { name: /recommendations/i }).check();
  await page.getByRole('checkbox', { name: /quote/i }).check();
  await generate(page);
  await expect(workOrder(page)).toContainText('Provide recommendations');
  await expect(workOrder(page)).toContainText('Provide a Subcontractor Quote for any additional work');
});

test('the Work Order states when Deliverables are due, 24 hours by default', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);
  await expect(workOrder(page)).toContainText('Deliverables are due within 24 hours of attending site');
});

test('changing the due time in Settings changes the Work Order', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#s_delivHours')).toHaveValue('24');
  await page.locator('#s_delivHours').fill('48');
  await page.getByRole('button', { name: 'Save Settings' }).click();

  await fillWorkOrder(page);
  await generate(page);
  await expect(workOrder(page)).toContainText('Deliverables are due within 48 hours of attending site');
});
