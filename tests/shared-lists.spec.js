const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');

// A second staff member, already signed in on their own computer.
async function secondStaffMember(browser) {
  const page = await (await browser.newContext()).newPage();
  await openApp(page, { reset: false });
  return page;
}

async function issue(page, fields) {
  await fillWorkOrder(page, fields);
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO.');
  await page.getByRole('button', { name: 'New Work Order' }).click();
}

async function openSettings(page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#s_name')).toBeVisible();
}

test('a Subcontractor saved by one staff member is offered to the other', async ({ page, browser }) => {
  await openApp(page);
  const other = await secondStaffMember(browser);
  await issue(page, { subName: 'Coolair Services', subEmail: 'jobs@coolair.example', subState: 'NSW' });

  await other.locator('#f_subName').fill('Coolair Services');
  await expect(other.locator('#f_subEmail')).toHaveValue('jobs@coolair.example');
  await expect(other.locator('#f_subState')).toHaveValue('NSW');
});

test('a Site, its Site Access Details and Equipment saved by one staff member are offered to the other', async ({ page, browser }) => {
  await openApp(page);
  const other = await secondStaffMember(browser);
  await issue(page, {
    siteName: 'Harbour View Hotel', siteAddr: '1 Example Street, Newcastle NSW 2300', siteContact: 'Sam Lee',
    siteAccess: 'Keys at reception. Sign in at the loading dock.',
    equipMake: 'Daikin', equipModel: 'FTXM50', equipLocation: 'Room 12',
  });

  await other.locator('#f_siteName').fill('Harbour View Hotel');
  await expect(other.locator('#f_siteAddr')).toHaveValue('1 Example Street, Newcastle NSW 2300');
  await expect(other.locator('#f_siteContact')).toHaveValue('Sam Lee');
  await expect(other.locator('#f_siteAccess')).toHaveValue('Keys at reception. Sign in at the loading dock.');
  await expect(other.locator('#f_equipSaved option', { hasText: 'Daikin FTXM50' })).toHaveCount(1);
});

test('equipment added by either staff member is remembered for the Site', async ({ page, browser }) => {
  await openApp(page);
  const other = await secondStaffMember(browser);
  await issue(page, { siteName: 'Harbour View Hotel', equipMake: 'Daikin', equipModel: 'FTXM50', equipLocation: 'Room 12' });
  await issue(other, { siteName: 'Harbour View Hotel', equipMake: 'Mitsubishi', equipModel: 'PEA-RP140', equipLocation: 'Roof' });

  await page.locator('#f_siteName').fill('Harbour View Hotel');
  const saved = page.locator('#f_equipSaved');
  await expect(saved.locator('option', { hasText: 'Daikin FTXM50' })).toHaveCount(1);
  await expect(saved.locator('option', { hasText: 'Mitsubishi PEA-RP140' })).toHaveCount(1);
});

test("editing a Subcontractor's email updates it for both staff members", async ({ page, browser }) => {
  await openApp(page);
  const other = await secondStaffMember(browser);
  await issue(page, { subName: 'Coolair Services', subEmail: 'old@coolair.example' });
  await issue(other, { subName: 'Coolair Services', subEmail: 'new@coolair.example' });

  await page.locator('#f_subName').fill('Coolair Services');
  await expect(page.locator('#f_subEmail')).toHaveValue('new@coolair.example');
});

test('a Subcontractor removed by one staff member is no longer offered to the other', async ({ page, browser }) => {
  await openApp(page);
  const other = await secondStaffMember(browser);
  await issue(page, { subName: 'Coolair Services', subEmail: 'jobs@coolair.example' });
  const before = await openHistory(other);
  await expect(before.getByRole('row', { name: /Coolair Services/ })).toBeVisible();
  await other.locator('#historyOverlay .close-btn').click();

  const history = await openHistory(page);
  await history.getByRole('row', { name: /Coolair Services/ }).getByRole('button', { name: 'Remove' }).click();
  await expect(history.getByText('No saved subcontractors yet')).toBeVisible();

  const otherHistory = await openHistory(other);
  await expect(otherHistory.getByText('No saved subcontractors yet')).toBeVisible();
});

test("company Settings changed by one staff member apply to the other's next Work Order", async ({ page, browser }) => {
  await openApp(page);
  const other = await secondStaffMember(browser);

  await openSettings(page);
  await page.locator('#s_name').fill('Summit Air Pty Ltd');
  await page.locator('#s_email1').fill('accounts@summitair.example');
  await page.getByRole('button', { name: 'Save Settings' }).click();
  await expect(page.locator('#s_name')).not.toBeVisible();

  await fillWorkOrder(other);
  await generate(other);
  await expect(workOrder(other)).toContainText('Summit Air Pty Ltd');
  await expect(workOrder(other)).toContainText('accounts@summitair.example');
});

test('the staff list is shared, and the other staff member sees changes in Settings', async ({ page, browser }) => {
  const login = await openApp(page);
  const other = await secondStaffMember(browser);

  await openSettings(page);
  await page.getByRole('button', { name: 'Add staff member' }).click();
  const row = page.locator('.staff-row').last();
  await row.getByPlaceholder('Name').fill('Natalie Jones');
  await row.getByPlaceholder('Phone').fill('0400 111 222');
  await page.getByRole('button', { name: 'Save Settings' }).click();
  await expect(page.locator('#s_name')).not.toBeVisible();

  await openSettings(other);
  await expect(other.locator('.staff-row input[placeholder="Name"]')).toHaveValue('Natalie Jones');
  await other.getByRole('button', { name: 'Cancel' }).click();
  await fillWorkOrder(other, { pm: 'Natalie Jones' });
  await generate(other);
  await expect(workOrder(other)).toContainText('0400 111 222');
});

test('Subcontractors, Sites and Settings saved in a browser before sharing are added on first sign-in', async ({ page, browser }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('hvac_wo_test_seeded')) return;
    localStorage.setItem('hvac_wo_test_seeded', '1');
    localStorage.setItem('hvac_wo_auto', JSON.stringify({
      subs: [{ name: 'Polar Mechanical', email: 'jobs@polar.example', state: 'QLD' }],
      sites: [{ name: 'Riverside Club', address: '5 River Road, Brisbane QLD 4000', contact: '', phone: '', access: 'Gate code 1234', equipment: [] }],
      pms: [], contacts: [],
    }));
    localStorage.setItem('hvac_wo_v1', JSON.stringify({ name: 'Summit Air Pty Ltd', staff: [{ name: 'Natalie Jones', phone: '0400 111 222', email: '' }] }));
  });
  await openApp(page);

  const other = await secondStaffMember(browser);
  await other.locator('#f_subName').fill('Polar Mechanical');
  await expect(other.locator('#f_subEmail')).toHaveValue('jobs@polar.example');
  await other.locator('#f_siteName').fill('Riverside Club');
  await expect(other.locator('#f_siteAccess')).toHaveValue('Gate code 1234');
  await fillWorkOrder(other, { subName: 'Polar Mechanical', siteName: 'Riverside Club' });
  await generate(other);
  await expect(workOrder(other)).toContainText('Summit Air Pty Ltd');
});

test('Settings that can\'t be saved show an error and stay open', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.locator('#s_name').fill('Summit Air Pty Ltd');
  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'Save Settings' }).click();
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't save Settings" })).toBeVisible();
  await expect(page.locator('#s_name')).toBeVisible();
});
