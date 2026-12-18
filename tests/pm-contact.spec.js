const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');

async function openSettings(page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  return page.locator('#settingsOverlay');
}

async function saveSettings(page) {
  await page.getByRole('button', { name: 'Save Settings' }).click();
}

async function addStaff(page, { name, phone, email }) {
  const settings = await openSettings(page);
  await settings.getByRole('button', { name: 'Add staff member' }).click();
  const row = settings.locator('.staff-row').last();
  await row.getByPlaceholder('Name').fill(name);
  await row.getByPlaceholder('Phone').fill(phone);
  await row.getByPlaceholder('Email').fill(email);
  await saveSettings(page);
}

const HAYDEN = { name: 'Hayden Smith', phone: '0400 111 222', email: 'hayden@summit.example' };

test('staff can be added, edited and removed in Settings', async ({ page }) => {
  await openApp(page);
  await addStaff(page, HAYDEN);
  await addStaff(page, { name: 'Natalie Jones', phone: '0400 333 444', email: 'natalie@summit.example' });

  let settings = await openSettings(page);
  await expect(settings.locator('.staff-row')).toHaveCount(2);
  await settings.locator('.staff-row').first().getByPlaceholder('Phone').fill('0400 999 999');
  await settings.locator('.staff-row').last().getByRole('button', { name: 'Remove' }).click();
  await saveSettings(page);

  settings = await openSettings(page);
  await expect(settings.locator('.staff-row')).toHaveCount(1);
  await expect(settings.locator('.staff-row').first().getByPlaceholder('Phone')).toHaveValue('0400 999 999');
});

test('the Work Order shows the chosen Project Manager\'s name, phone and email', async ({ page }) => {
  await openApp(page);
  await addStaff(page, HAYDEN);
  await fillWorkOrder(page, { pm: 'Hayden Smith' });
  await generate(page);

  await expect(workOrder(page)).toContainText('Hayden Smith');
  await expect(workOrder(page)).toContainText('0400 111 222');
  await expect(workOrder(page)).toContainText('hayden@summit.example');
});

test('the generated email is signed with the Project Manager\'s details', async ({ page }) => {
  await openApp(page);
  await addStaff(page, HAYDEN);
  await fillWorkOrder(page, { pm: 'Hayden Smith' });
  await generate(page);
  await page.getByRole('button', { name: 'Generate Email' }).click();

  const body = page.locator('#emailBodyTA');
  await expect(body).toHaveValue(/Regards,\nHayden Smith\n/);
  await expect(body).toHaveValue(/0400 111 222/);
  await expect(body).toHaveValue(/hayden@summit\.example/);
});

test('the Work Order shows the invoicing instruction with details filled in', async ({ page }) => {
  await openApp(page);
  const settings = await openSettings(page);
  await settings.locator('#s_email1').fill('accounts@summit.example');
  await saveSettings(page);

  await fillWorkOrder(page, { siteName: 'Harbour View Hotel' });
  await generate(page);
  await expect(workOrder(page)).toContainText(
    'Send Subcontractor Invoices to accounts@summit.example, quoting Work Order Number 1001 and Site Harbour View Hotel.');
});

test('the invoicing instruction can be reworded in Settings', async ({ page }) => {
  await openApp(page);
  const settings = await openSettings(page);
  await settings.locator('#s_email1').fill('accounts@summit.example');
  await settings.locator('#s_invoiceText').fill('Invoices to {invoice email} with WO {number} for {site} only.');
  await saveSettings(page);

  await fillWorkOrder(page, { siteName: 'Riverside Club' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Invoices to accounts@summit.example with WO 1001 for Riverside Club only.');
});

test('contact details and the invoicing instruction are reprinted as Issued', async ({ page }) => {
  await openApp(page);
  await addStaff(page, HAYDEN);
  let settings = await openSettings(page);
  await settings.locator('#s_email1').fill('accounts@summit.example');
  await saveSettings(page);
  await fillWorkOrder(page, { pm: 'Hayden Smith' });
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();

  settings = await openSettings(page);
  await settings.locator('.staff-row').first().getByPlaceholder('Phone').fill('0499 000 000');
  await settings.locator('#s_email1').fill('new-accounts@summit.example');
  await saveSettings(page);

  const history = await openHistory(page);
  await history.getByRole('row', { name: /#1001/ }).getByRole('button', { name: 'View' }).click();
  await expect(workOrder(page)).toContainText('0400 111 222');
  await expect(workOrder(page)).toContainText('accounts@summit.example');
  await expect(workOrder(page)).not.toContainText('0499 000 000');
  await expect(workOrder(page)).not.toContainText('new-accounts');
});
