const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

// December is daylight saving time in Sydney (UTC+11).
const WED_10AM = new Date('2026-12-16T10:00:00+11:00');
const FRI_3PM = new Date('2026-12-18T15:00:00+11:00');

const workOrder = page => page.locator('#wo-document');

async function openAt(page, time) {
  await page.clock.setFixedTime(time);
  await openApp(page);
}

test.describe('default timings', () => {
  const cases = [
    { priority: 'Emergency', callType: 'Emergency Callout', expected: 'Wed 16/12/2026, 2:00 pm' },
    { priority: 'Urgent', expected: 'Thu 17/12/2026, 10:00 am' },
    { priority: 'Normal', expected: 'Wed 23/12/2026, 10:00 am' },
  ];
  for (const { priority, callType, expected } of cases) {
    test(`${priority} priority issued Wednesday 10 am must attend by ${expected}`, async ({ page }) => {
      await openAt(page, WED_10AM);
      await fillWorkOrder(page, { priority, ...(callType && { callType }) });
      await generate(page);
      await expect(workOrder(page)).toContainText(`Attend By${expected}`);
    });
  }
});

test('Normal priority counts Monday to Friday across a weekend, without skipping public holidays', async ({ page }) => {
  await openAt(page, FRI_3PM);
  await fillWorkOrder(page, { priority: 'Normal' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Attend ByFri 25/12/2026, 3:00 pm');
});

test('Urgent priority counts hours straight through a weekend', async ({ page }) => {
  await openAt(page, FRI_3PM);
  await fillWorkOrder(page, { priority: 'Urgent' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Attend BySat 19/12/2026, 3:00 pm');
});

test('changing a timing in Settings changes the Attend By on new Work Orders', async ({ page }) => {
  await openAt(page, WED_10AM);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#s_attendUrgentHours')).toHaveValue('24');
  await page.locator('#s_attendUrgentHours').fill('48');
  await page.getByRole('button', { name: 'Save Settings' }).click();

  await fillWorkOrder(page, { priority: 'Urgent' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Attend ByFri 18/12/2026, 10:00 am');
});

test('an Attend By set by the Project Manager is kept and printed', async ({ page }) => {
  await openAt(page, WED_10AM);
  await fillWorkOrder(page, { priority: 'Normal', attendBy: '2026-12-17T07:30' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Attend ByThu 17/12/2026, 7:30 am');
});

test('Attend By is saved in history and reprinted as Issued', async ({ page }) => {
  await openAt(page, WED_10AM);
  await fillWorkOrder(page, { priority: 'Normal' });
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#s_attendNormalDays').fill('2');
  await page.getByRole('button', { name: 'Save Settings' }).click();

  const history = await openHistory(page);
  await history.getByRole('row', { name: /#1001/ }).getByRole('button', { name: 'View' }).click();
  await expect(workOrder(page)).toContainText('Attend ByWed 23/12/2026, 10:00 am');
});
