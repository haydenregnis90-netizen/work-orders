const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

async function backToEdit(page) {
  await page.getByRole('button', { name: 'Back to Edit' }).click();
}

test('generating again after a correction keeps one history entry, with the correction', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { siteName: 'Harbour Veiw Hotel' });
  await generate(page);
  await backToEdit(page);

  await fillWorkOrder(page, { siteName: 'Harbour View Hotel' });
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('WORK ORDER NO. 1001');
  await backToEdit(page);

  const history = await openHistory(page);
  const rows = history.getByRole('row', { name: /#1001/ });
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Harbour View Hotel');
  await expect(history).not.toContainText('Harbour Veiw Hotel');
});

test('the correction survives reloading the page', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { siteName: 'Harbour Veiw Hotel' });
  await generate(page);
  await page.reload();

  await fillWorkOrder(page, { siteName: 'Harbour View Hotel' });
  await generate(page);
  await backToEdit(page);

  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toHaveCount(1);
  await expect(history.getByRole('row', { name: /#1001/ })).toContainText('Harbour View Hotel');
});

test('New Work Order moves to the next number, and the next Generate adds a new entry', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();

  await fillWorkOrder(page, { siteName: 'Riverside Club' });
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('WORK ORDER NO. 1002');
  await backToEdit(page);

  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toContainText('Harbour View Hotel');
  await expect(history.getByRole('row', { name: /#1002/ })).toContainText('Riverside Club');
});

test('Use as Template moves to the next number, and the next Generate adds a new entry', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);
  await page.getByRole('button', { name: 'Use as Template' }).click();

  await fillWorkOrder(page, { scope: 'Annual service of rooftop unit' });
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('WORK ORDER NO. 1002');
  await backToEdit(page);

  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toHaveCount(1);
  await expect(history.getByRole('row', { name: /#1002/ })).toHaveCount(1);
});
