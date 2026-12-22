const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory, saveSettings } = require('./app');

// Stands in for Microsoft's sign-in, so no test ever signs in or sends mail.
const FAKE_SIGN_IN = result => `window.msal = { PublicClientApplication: class {
  async initialize() {}
  getAllAccounts() { return []; }
  async acquireTokenPopup({ loginHint }) { ${result} }
} };`;
const SIGNED_IN = "return { accessToken: 'test-token', account: { username: loginHint } };";

// Issues a Work Order and opens its email, with Outlook answering `status`.
async function openEmail(page, { signIn = SIGNED_IN, status = 202 } = {}) {
  await openApp(page, { pdf: true, config: { outlookClientId: 'test-client' } });
  const sent = [];
  await page.route('**/vendor/msal/msal-browser.min.js', route =>
    route.fulfill({ contentType: 'application/javascript', body: FAKE_SIGN_IN(signIn) }));
  await page.route('https://graph.microsoft.com/**', route => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    sent.push({ url: route.request().url(), ...route.request().postDataJSON() });
    if (status === 'dropped') return route.abort();
    return route.fulfill({ status, headers, json: status === 202 ? undefined : { error: { message: 'Mailbox unavailable' } } });
  });
  await fillWorkOrder(page, { subEmail: 'sub@example.com' });
  await generate(page);
  await page.getByRole('button', { name: /Generate Email/ }).click();
  await page.locator('#em_bcc').fill('office@example.com');
  await page.locator('#em_bcc2').fill('job@example.com; OFFICE@example.com');
  return sent;
}

const send = page => page.getByRole('button', { name: /Send email with PDF/ }).click();
const status = page => page.locator('#emailStatus');

async function expectNotLoggedAsSent(page) {
  await page.locator('.email-modal').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /Back to Edit/ }).click();
  const row = (await openHistory(page)).getByRole('row', { name: /#1001/ });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText('Sent');
}

test('Send emails the Subcontractor with the PDF attached and logs it as sent', async ({ page }) => {
  const sent = await openEmail(page);
  await send(page);
  await expect(status(page)).toContainText('Sent to sub@example.com (Cc admin@summitco.net.au) from staff-');
  expect(sent).toHaveLength(1);
  const { url, message, saveToSentItems } = sent[0];
  expect(url).toBe('https://graph.microsoft.com/v1.0/me/sendMail');
  expect(saveToSentItems).toBe(true);
  expect(message.subject).toBe('Work order 1001 – Job #303 Harbour View Hotel');
  expect(message.body.content).toContain('WO: 1001');
  expect(message.toRecipients.map(r => r.emailAddress.address)).toEqual(['sub@example.com']);
  expect(message.ccRecipients.map(r => r.emailAddress.address)).toEqual(['admin@summitco.net.au']);
  expect(message.bccRecipients.map(r => r.emailAddress.address)).toEqual(['office@example.com', 'job@example.com']);
  expect(message.attachments).toHaveLength(1);
  expect(message.attachments[0].name).toMatch(/^WorkOrder_1001_Job303_.*\.pdf$/);
  const pdf = Buffer.from(message.attachments[0].contentBytes, 'base64');
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(5000);

  await page.locator('.email-modal').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /Start next Work Order/ }).click();
  await expect((await openHistory(page)).getByRole('row', { name: /#1001/ })).toContainText('Sent');
});

test('an email Outlook refuses is not logged as sent', async ({ page }) => {
  await openEmail(page, { status: 503 });
  await send(page);
  await expect(status(page)).toContainText('Mailbox unavailable. Nothing was sent.');
  await expectNotLoggedAsSent(page);
});

test('a dropped connection says to check Sent Items', async ({ page }) => {
  await openEmail(page, { status: 'dropped' });
  await send(page);
  await expect(status(page)).toContainText('Check Sent Items');
  await expectNotLoggedAsSent(page);
});

test('nothing is sent when the Microsoft sign-in is closed', async ({ page }) => {
  const sent = await openEmail(page, { signIn: "throw Object.assign(new Error('closed'), { errorCode: 'user_cancelled' });" });
  await send(page);
  await expect(status(page)).toContainText("sign-in wasn't finished");
  expect(sent).toHaveLength(0);
});

test('nothing is sent without a valid Subcontractor email address', async ({ page }) => {
  const sent = await openEmail(page);
  await page.locator('#em_to').fill('');
  await send(page);
  await expect(status(page)).toContainText("Add the Subcontractor's email address");
  await page.locator('#em_to').fill('not-an-address');
  await send(page);
  await expect(status(page)).toContainText("isn't an email address");
  expect(sent).toHaveLength(0);
});

test('opening Outlook logs a Work Order as sent only once staff say so', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { subEmail: 'sub@example.com' });
  await generate(page);
  await page.getByRole('button', { name: /Generate Email/ }).click();
  await expect(page.getByRole('button', { name: /Send email with PDF/ })).not.toBeVisible();
  await page.getByRole('button', { name: /Open Outlook/ }).click();
  await expect(status(page)).toContainText('Not sent yet');
  await expectNotLoggedAsSent(page);
});

test("\"I've sent it\" logs the Work Order as sent", async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { subEmail: 'sub@example.com' });
  await generate(page);
  await page.getByRole('button', { name: /Generate Email/ }).click();
  await page.getByRole('button', { name: /Open Outlook/ }).click();
  await page.getByRole('button', { name: /I've sent it/ }).click();
  await expect(status(page)).toContainText('Logged as sent');
});

test('the Cc addresses come from Settings, and nobody gets the email twice', async ({ page }) => {
  const sent = await openEmail(page);
  await page.locator('.email-modal').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /Back to Edit/ }).click();
  await page.getByRole('button', { name: /Settings/ }).first().click();
  await expect(page.locator('#s_emailCc')).toHaveValue('admin@summitco.net.au');
  await page.locator('#s_emailCc').fill('one@example.com, two@example.com, sub@example.com');
  await saveSettings(page);
  await generate(page);
  await page.getByRole('button', { name: /Generate Email/ }).click();
  await expect(page.locator('#em_cc')).toHaveValue('one@example.com, two@example.com, sub@example.com');
  await page.locator('#em_bcc').fill('TWO@example.com');
  await send(page);
  await expect(status(page)).toContainText('Sent to sub@example.com');
  const { message } = sent[0];
  expect(message.ccRecipients.map(r => r.emailAddress.address)).toEqual(['one@example.com', 'two@example.com']);
  expect(message.bccRecipients).toEqual([]);
});

test('sending uses up the number, and the next Work Order starts fresh', async ({ page }) => {
  await openEmail(page);
  await send(page);
  await expect(status(page)).toContainText('Sent to sub@example.com');
  await page.locator('.email-modal').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /Start next Work Order/ }).click();
  await expect(page.locator('#f_jobNo')).toHaveValue('');
  await expect(page.locator('#f_scope')).toHaveValue('');
  await expect(page.locator('#woBadge')).toContainText('1002');

  await fillWorkOrder(page, { jobNo: '307', siteName: 'Riverside Club' });
  await generate(page);
  await expect(page.locator('#wo-document')).toContainText('WORK ORDER NO. 1002');
  await page.getByRole('button', { name: /Back to Edit/ }).click();
  await expect(page.locator('#f_jobNo')).toHaveValue('307');
  const history = await openHistory(page);
  await expect(history.getByRole('row', { name: /#1001/ })).toContainText('Harbour View Hotel');
  await expect(history.getByRole('row', { name: /#1002/ })).toContainText('Riverside Club');
});

test('a Work Order sent in one tab is not overwritten from another', async ({ page, context }) => {
  await openEmail(page);
  const other = await context.newPage();
  await openApp(other, { signedIn: false });
  await other.locator('body.signed-in').waitFor();
  await send(page);
  await expect(status(page)).toContainText('Sent to sub@example.com');
  await fillWorkOrder(other, { siteName: 'Riverside Club' });
  await generate(other);
  await expect(other.locator('#wo-document')).toContainText('WORK ORDER NO. 1002');
});

test('closing a sent Work Order opened from History keeps the form being filled in', async ({ page }) => {
  await openEmail(page);
  await send(page);
  await expect(status(page)).toContainText('Sent to sub@example.com');
  await page.locator('.email-modal').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /Start next Work Order/ }).click();
  await page.locator('#f_jobNo').fill('555');
  await (await openHistory(page)).getByRole('row', { name: /#1001/ }).getByRole('button', { name: /View/ }).click();
  await page.getByRole('button', { name: /Back to Edit/ }).click();
  await expect(page.locator('#f_jobNo')).toHaveValue('555');
});
