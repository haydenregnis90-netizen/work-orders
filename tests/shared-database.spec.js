const { test, expect } = require('@playwright/test');
const { openApp, signUpStaff, fillWorkOrder, generate, openHistory, saveSettings } = require('./app');

const workOrder = page => page.locator('#wo-document');
const generateButton = page => page.getByRole('button', { name: 'Generate Work Order' });

// A second staff member in their own browser, sharing the same database.
async function secondStaffMember(browser) {
  const page = await (await browser.newContext()).newPage();
  const login = await openApp(page, { reset: false });
  return { page, login };
}

test('the app cannot be used signed out', async ({ page }) => {
  await openApp(page, { signedIn: false });
  await expect(page.getByRole('heading', { name: 'Sign in to issue Work Orders' })).toBeVisible();
  await expect(generateButton(page)).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'History' })).not.toBeVisible();
});

test('staff sign in with their own login, and can sign out', async ({ page }) => {
  await openApp(page, { signedIn: false });
  const login = await signUpStaff(page);
  await page.reload();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to issue Work Orders' })).toBeVisible();

  await page.getByLabel('Email').fill(login.email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'do not match a staff login' })).toBeVisible();

  await page.getByLabel('Password').fill(login.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(generateButton(page)).toBeVisible();
  await expect(page.getByText(`Signed in as ${login.email}`)).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(generateButton(page)).not.toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in to issue Work Orders' })).toBeVisible();
});

test('a Work Order issued by one staff member appears in the other\'s history, showing who issued it', async ({ page, browser }) => {
  const first = await openApp(page);
  await fillWorkOrder(page, { siteName: 'Harbour View Hotel' });
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO. 1001');

  const second = await secondStaffMember(browser);
  const history = await openHistory(second.page);
  const row = history.getByRole('row', { name: /#1001/ });
  await expect(row).toContainText('Harbour View Hotel');
  await expect(row).toContainText(first.email);
});

test('two staff members issuing at the same moment get different Work Order Numbers', async ({ page, browser }) => {
  await openApp(page);
  const second = await secondStaffMember(browser);
  await fillWorkOrder(page, { siteName: 'Harbour View Hotel' });
  await fillWorkOrder(second.page, { siteName: 'Riverside Club' });

  await Promise.all([generate(page), generate(second.page)]);
  const numbers = await Promise.all([page, second.page].map(async p => {
    await expect(workOrder(p)).toContainText('WORK ORDER NO.');
    return (await p.locator('.wo-title').textContent()).trim();
  }));
  expect(numbers.sort()).toEqual(['WORK ORDER NO. 1001', 'WORK ORDER NO. 1002']);
});

test('the next Work Order Number shown follows Work Orders issued by others', async ({ page, browser }) => {
  await openApp(page);
  await expect(page.locator('#woBadge')).toHaveText('WO #1001');
  const second = await secondStaffMember(browser);
  await fillWorkOrder(second.page);
  await generate(second.page);
  await expect(workOrder(second.page)).toContainText('WORK ORDER NO. 1001');

  await fillWorkOrder(page);
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO. 1002');
});

test('the Project Manager defaults to the signed-in staff member and can be changed', async ({ page }) => {
  const login = await openApp(page);
  await expect(page.locator('#f_pm')).toHaveValue(login.email);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Add staff member' }).click();
  const row = page.locator('.staff-row').last();
  await row.getByPlaceholder('Name').fill('Hayden Smith');
  await row.getByPlaceholder('Email').fill(login.email);
  await saveSettings(page);
  await fillWorkOrder(page);
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();
  await expect(page.locator('#f_pm')).toHaveValue('Hayden Smith');

  await fillWorkOrder(page, { pm: 'Natalie Jones' });
  await generate(page);
  await expect(workOrder(page)).toContainText('Natalie Jones');
});

test('issuing while offline shows an error and issues nothing', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await page.context().setOffline(true);
  await generate(page);

  await expect(page.getByRole('alert').filter({ hasText: 'Nothing was issued' })).toBeVisible();
  await expect(page.locator('#previewOverlay')).not.toBeVisible();

  await page.context().setOffline(false);
  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toHaveCount(0);
  await page.locator('#historyOverlay .close-btn').click();
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO. 1001');
});
