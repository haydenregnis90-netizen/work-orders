const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const MAINTENANCE = 'Scheduled Preventative Maintenance';
const EMERGENCY_CALLOUT = 'Emergency Callout';

async function expectNothingIssued(page) {
  await expect(page.locator('#previewOverlay')).not.toBeVisible();
  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toHaveCount(0);
}

test('a Work Order with no Priority is refused', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { priority: '' });
  await generate(page);

  await expect(page.getByRole('alert')).toContainText('Choose a Priority');
  await expectNothingIssued(page);
});

test('choosing Emergency Callout sets Priority to Emergency', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { priority: 'Normal' });
  await page.locator('#f_callType').selectOption(EMERGENCY_CALLOUT);

  await expect(page.locator('#f_priority')).toHaveValue('Emergency');
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('Priority: Emergency');
});

test('Emergency priority on any other Call Type is refused', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { callType: MAINTENANCE, priority: 'Emergency' });
  await generate(page);

  await expect(page.getByRole('alert')).toContainText('Emergency priority is only for an Emergency Callout');
  await expectNothingIssued(page);
});

test('an Emergency Callout below Emergency priority is refused', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { callType: EMERGENCY_CALLOUT, priority: 'Urgent' });
  await generate(page);

  await expect(page.getByRole('alert')).toContainText('An Emergency Callout must have Emergency priority');
  await expectNothingIssued(page);
});

test('other pairings are issued normally', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { callType: MAINTENANCE, priority: 'Urgent' });
  await generate(page);

  const workOrder = page.locator('#wo-document');
  await expect(workOrder).toContainText(MAINTENANCE);
  await expect(workOrder).toContainText('Priority: Urgent');
});

test('the error clears once the mistake is fixed', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { callType: MAINTENANCE, priority: 'Emergency' });
  await generate(page);
  await expect(page.getByRole('alert')).toBeVisible();

  await page.locator('#f_priority').selectOption('Urgent');
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('WORK ORDER NO. 1001');
  await page.getByRole('button', { name: 'Back to Edit' }).click();
  await expect(page.getByRole('alert')).not.toBeVisible();
});
