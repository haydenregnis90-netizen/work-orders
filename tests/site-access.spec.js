const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');
const LOCKBOX = 'Keys in lockbox at loading dock, code 1234. Induction required. Asbestos in plant room ceiling.';

async function issue(page, fields) {
  await fillWorkOrder(page, fields);
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();
}

test('Site Access Details print on the Work Order', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { siteAccess: LOCKBOX });
  await generate(page);
  await expect(workOrder(page)).toContainText('Site Access Details');
  await expect(workOrder(page)).toContainText(LOCKBOX);
});

test('entering a saved Site fills in its Site Access Details', async ({ page }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel', siteAccess: LOCKBOX });

  await page.locator('#f_siteName').fill('Harbour View Hotel');
  await expect(page.locator('#f_siteAccess')).toHaveValue(LOCKBOX);
});

test('updating a Site\'s details reaches its future Work Orders', async ({ page }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel', siteAccess: LOCKBOX });
  await issue(page, { siteName: 'Harbour View Hotel', siteAccess: 'Lockbox code changed to 5678.' });

  await page.locator('#f_siteName').fill('Harbour View Hotel');
  await expect(page.locator('#f_siteAccess')).toHaveValue('Lockbox code changed to 5678.');
});

test('one-off access notes print on that Work Order only and do not change the saved Site', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { siteName: 'Harbour View Hotel', siteAccess: LOCKBOX, accessNotes: 'Lift out of service this week, use the stairs.' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Lift out of service this week, use the stairs.');
  await page.getByRole('button', { name: 'New Work Order' }).click();

  await expect(page.locator('#f_accessNotes')).toHaveValue('');
  await page.locator('#f_siteName').fill('Harbour View Hotel');
  await expect(page.locator('#f_siteAccess')).toHaveValue(LOCKBOX);
  await expect(page.locator('#f_accessNotes')).toHaveValue('');
});

test('Site Access Details and notes are saved in history and reprinted as Issued', async ({ page }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel', siteAccess: LOCKBOX, accessNotes: 'Lift out of service.' });
  await issue(page, { siteName: 'Harbour View Hotel', siteAccess: 'Lockbox code changed to 5678.' });

  const history = await openHistory(page);
  await history.getByRole('row', { name: /#1001/ }).getByRole('button', { name: 'View' }).click();
  await expect(workOrder(page)).toContainText(LOCKBOX);
  await expect(workOrder(page)).toContainText('Lift out of service.');
  await expect(workOrder(page)).not.toContainText('5678');
});

test('a Work Order without Site Access Details prints no empty section', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);
  await expect(workOrder(page)).not.toContainText('Site Access Details');
});
