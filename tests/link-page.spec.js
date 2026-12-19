const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory, saveSettings } = require('./app');

const workOrder = page => page.locator('#wo-document');
const LINK = /https?:\/\/\S+\?wo=[0-9a-f]{64}/;

async function issue(page, fields) {
  await fillWorkOrder(page, fields);
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO.');
}

// The link in the generated email for the Work Order on screen.
async function emailedLink(page) {
  await page.getByRole('button', { name: 'Generate Email' }).click();
  const body = page.locator('#emailBodyTA');
  await expect(body).toHaveValue(LINK);
  const link = (await body.inputValue()).match(LINK)[0];
  await page.locator('#emailOverlay .close-btn').click();
  return link;
}

// A Subcontractor's phone: a separate browser that has never signed in.
async function subcontractorOpens(browser, link) {
  const page = await (await browser.newContext()).newPage();
  await openApp(page, { signedIn: false });
  await page.goto(link);
  return page;
}

test('the generated email contains a link to the Work Order', async ({ page }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel' });
  const link = await emailedLink(page);
  expect(link).toMatch(/^http:\/\/localhost:4173\/index\.html\?wo=[0-9a-f]{64}$/);
});

test('the link opens the Work Order as Issued without signing in', async ({ page, browser }) => {
  await openApp(page);
  await issue(page, {
    subName: 'Coolair Services', siteName: 'Harbour View Hotel',
    siteAccess: 'Keys at reception. Sign in at the loading dock.', scope: 'Replace the faulty fan motor in room 12',
  });
  const link = await emailedLink(page);

  const sub = await subcontractorOpens(browser, link);
  await expect(workOrder(sub)).toContainText('WORK ORDER NO. 1001');
  await expect(workOrder(sub)).toContainText('Harbour View Hotel');
  await expect(workOrder(sub)).toContainText('Keys at reception. Sign in at the loading dock.');
  await expect(workOrder(sub)).toContainText('Replace the faulty fan motor in room 12');
  await expect(sub.getByRole('button', { name: 'Print' })).toBeVisible();

  // Nothing a signed-in staff member can do is offered.
  await expect(sub.getByRole('heading', { name: 'Sign in to issue Work Orders' })).not.toBeVisible();
  await expect(sub.getByRole('button', { name: 'Generate Email' })).not.toBeVisible();
  await expect(sub.getByRole('button', { name: 'Back to Edit' })).not.toBeVisible();
  await expect(sub.getByRole('button', { name: 'History' })).not.toBeVisible();
});

test('the link shows the Work Order as corrected when it is generated again', async ({ page, browser }) => {
  await openApp(page);
  await issue(page, { scope: 'Inspect split system' });
  const first = await emailedLink(page);
  await page.getByRole('button', { name: 'Back to Edit' }).click();
  await page.locator('#f_scope').fill('Inspect and regas split system');
  await generate(page);
  await expect(workOrder(page)).toContainText('Inspect and regas split system');
  expect(await emailedLink(page)).toBe(first);

  const sub = await subcontractorOpens(browser, first);
  await expect(workOrder(sub)).toContainText('Inspect and regas split system');
});

test('changing the token in the link does not reveal any Work Order', async ({ page, browser }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel' });
  await page.getByRole('button', { name: 'New Work Order' }).click();
  await issue(page, { siteName: 'Riverside Club' });
  const link = await emailedLink(page);

  const token = link.split('?wo=')[1];
  const flipped = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0');
  const base = link.split('?wo=')[0];
  for (const bad of [flipped, 'a'.repeat(64), token.slice(0, 32), `${token}' or '1'='1`, '']) {
    const sub = await subcontractorOpens(browser, `${base}?wo=${encodeURIComponent(bad)}`);
    await expect(sub.getByRole('heading', { name: 'This Work Order is no longer available' })).toBeVisible();
    await expect(workOrder(sub)).not.toBeVisible();
    await expect(sub.locator('body')).not.toContainText('Harbour View Hotel');
    await expect(sub.locator('body')).not.toContainText('Riverside Club');
    await sub.context().close();
  }
});

test('a revoked link shows "no longer available", and can be restored', async ({ page, browser }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel' });
  const link = await emailedLink(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();

  const history = await openHistory(page);
  const row = history.locator('#historyTbody').getByRole('row', { name: /#1001\b/ });
  await row.getByRole('button', { name: 'Revoke link' }).click();
  await expect(row).toContainText('Link revoked');

  const sub = await subcontractorOpens(browser, link);
  await expect(sub.getByRole('heading', { name: 'This Work Order is no longer available' })).toBeVisible();
  await expect(workOrder(sub)).not.toBeVisible();
  await expect(sub.locator('body')).not.toContainText('Harbour View Hotel');

  await row.getByRole('button', { name: 'Restore link' }).click();
  await expect(row).not.toContainText('Link revoked');
  await sub.reload();
  await expect(workOrder(sub)).toContainText('Harbour View Hotel');
});

test('the link uses the web address set in Settings', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '⚙ Settings' }).click();
  await page.getByLabel(/Web Address of This App/).fill('ftp://nope');
  await page.getByRole('button', { name: 'Save Settings' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'starting with https://' })).toBeVisible();

  await page.getByLabel(/Web Address of This App/).fill('https://workorders.example.com/');
  await saveSettings(page);
  await issue(page);
  const link = await emailedLink(page);
  expect(link).toMatch(/^https:\/\/workorders\.example\.com\/\?wo=[0-9a-f]{64}$/);
});
