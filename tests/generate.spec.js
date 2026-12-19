const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

test('generating a Work Order shows its number on the document and in history', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);

  const workOrder = page.locator('#wo-document');
  await expect(workOrder).toContainText('WORK ORDER NO. 1001');
  await expect(workOrder).toContainText('Coolair Services');
  await expect(workOrder).toContainText('Harbour View Hotel');

  await page.getByRole('button', { name: 'Back to Edit' }).click();
  const history = await openHistory(page);
  const row = history.getByRole('row', { name: /#1001/ });
  await expect(row).toContainText('Coolair Services');
  await expect(row).toContainText('Harbour View Hotel');
});

test('a Work Order without a Subcontractor is not generated', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { subName: '' });
  await generate(page);

  await expect(page.locator('#previewOverlay')).not.toBeVisible();
  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toHaveCount(0);
});
