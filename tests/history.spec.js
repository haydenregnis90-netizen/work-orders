const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');

async function issue(page, fields) {
  await fillWorkOrder(page, fields);
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();
}

async function historyRow(page, number) {
  const history = await openHistory(page);
  return history.getByRole('row', { name: new RegExp(`#${number}\\b`) });
}

test('a past Work Order is reprinted exactly as Issued, under its own number', async ({ page }) => {
  await openApp(page);
  await issue(page, {
    siteName: 'Harbour View Hotel',
    callType: 'Scheduled Preventative Maintenance',
    priority: 'Urgent',
    notes: 'Use the loading dock entrance',
  });
  await issue(page, { siteName: 'Riverside Club' });

  await (await historyRow(page, 1001)).getByRole('button', { name: 'View' }).click();
  await expect(workOrder(page)).toContainText('WORK ORDER NO. 1001');
  await expect(workOrder(page)).toContainText('Harbour View Hotel');
  await expect(workOrder(page)).toContainText('Scheduled Preventative Maintenance');
  await expect(workOrder(page)).toContainText('Priority: Urgent');
  await expect(workOrder(page)).toContainText('Use the loading dock entrance');
  await expect(workOrder(page)).toContainText('Provide a job report');
  await expect(workOrder(page)).not.toContainText('Riverside Club');
});

test('a reprint offers no actions that would issue or email a different Work Order', async ({ page }) => {
  await openApp(page);
  await issue(page);
  await (await historyRow(page, 1001)).getByRole('button', { name: 'View' }).click();

  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Work Order' })).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Use as Template' })).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate Email' })).not.toBeVisible();
});

test('editing the Terms and Conditions does not change a reprinted Work Order', async ({ page }) => {
  await openApp(page);
  await issue(page);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#s_terms').fill('1. Brand new terms.');
  await page.getByRole('button', { name: 'Save Settings' }).click();

  await (await historyRow(page, 1001)).getByRole('button', { name: 'View' }).click();
  await expect(workOrder(page)).toContainText('30 days EOM');
  await expect(workOrder(page)).not.toContainText('Brand new terms');
});

test('Load starts a new Work Order from a past one, under the next number', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { siteName: 'Harbour View Hotel', priority: 'Urgent' });
  await generate(page);
  await page.getByRole('button', { name: 'Back to Edit' }).click();

  await (await historyRow(page, 1001)).getByRole('button', { name: 'Load' }).click();
  await expect(page.locator('#woBadge')).toHaveText('WO #1002');
  await expect(page.locator('#f_siteName')).toHaveValue('Harbour View Hotel');
  await expect(page.locator('#f_priority')).toHaveValue('Urgent');

  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO. 1002');
  await page.getByRole('button', { name: 'Back to Edit' }).click();
  await expect(await historyRow(page, 1001)).toHaveCount(1);
  await expect(await historyRow(page, 1002)).toHaveCount(1);
});

test('history entries saved before this change are labelled incomplete and still load', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openApp(page);
  await page.evaluate(() => {
    localStorage.setItem('hvac_wo_v1', JSON.stringify({ startWO: 1000, currentWO: 1001 }));
    localStorage.setItem('hvac_wo_history', JSON.stringify([{
      woNum: 1000, date: '01/12/2026', subName: 'Old Air Co', subEmail: '', subState: 'NSW',
      siteName: 'Old Site', siteAddr: '2 Old Rd', siteContact: '', sitePhone: '', pm: 'Hayden',
      desc: 'Old job', labour: 100, materials: 50, total: '$165.00',
    }]));
  });
  await page.reload();

  const row = await historyRow(page, 1000);
  await expect(row).toContainText('Incomplete record');
  await expect(row.getByRole('button', { name: 'View' })).toHaveCount(0);
  await row.getByRole('button', { name: 'Load' }).click();
  await expect(page.locator('#f_siteName')).toHaveValue('Old Site');
  await expect(page.locator('#woBadge')).toHaveText('WO #1001');
  expect(errors).toEqual([]);
});
