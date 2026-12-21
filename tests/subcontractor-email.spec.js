const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

test('the email has the agreed subject and one line per field', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, {
    jobNo: '303', subName: 'LP HP Refrigeration', subEmail: 'lp.hprefrigeration@hotmail.com',
    siteName: 'The Dockyard', siteAddr: '13/1 Honeysuckle Drive, Newcastle NSW 2300',
    siteContact: 'Luke Davies', sitePhone: '0403 550 744', priority: 'Urgent',
    scope: 'Bar coolroom not holding temperature', labour: '450',
  });
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('ServiceM8 Job');
  await expect(page.locator('#wo-document')).toContainText('Please quote WO 1001 on your invoice.');

  await page.getByRole('button', { name: /Generate Email/ }).click();
  await expect(page.locator('#em_subject')).toHaveValue('Work order 1001 – Job #303 The Dockyard');
  const body = page.locator('#emailBodyTA');
  for (const line of [
    'WO: 1001',
    'ServiceM8 Job: 303',
    'Subcontractor: LP HP Refrigeration (lp.hprefrigeration@hotmail.com)',
    'Client: The Dockyard',
    'Site: 13/1 Honeysuckle Drive, Newcastle NSW 2300',
    'Site contact: Luke Davies 0403 550 744',
    'Work: Bar coolroom not holding temperature',
    'Equipment: Not stated',
    'Access: None',
    'Agreed value: $450.00 ex GST',
    'Please reply with your ETA and quote WO 1001 on your invoice.',
  ]) await expect(body).toHaveValue(new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  await expect(page.locator('#em_bcc2')).toBeVisible();
});

test('a Work Order without a ServiceM8 job number is not generated', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { jobNo: '' });
  await generate(page);
  await expect(page.locator('#previewOverlay')).not.toBeVisible();
  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toHaveCount(0);
});
