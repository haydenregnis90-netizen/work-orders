const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');
const attached = page => page.getByRole('list', { name: 'Attached files' });
const LINK = /https?:\/\/\S+\?wo=[0-9a-f]{64}/;

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const textFile = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

async function attach(page, files) {
  await page.getByLabel('Attachments').setInputFiles(files);
  for (const f of files) await expect(attached(page).getByRole('listitem').filter({ hasText: f.name })).not.toContainText('Uploading');
}

async function issueWithLink(page) {
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO.');
  await page.getByRole('button', { name: 'Generate Email' }).click();
  const link = (await page.locator('#emailBodyTA').inputValue()).match(LINK)[0];
  await page.locator('#emailOverlay .close-btn').click();
  return link;
}

async function subcontractorOpens(browser, link) {
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await openApp(page, { signedIn: false });
  await page.goto(link);
  await expect(workOrder(page)).toContainText('WORK ORDER NO.');
  return page;
}

test('files can be attached and removed before the Work Order is Issued', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await attach(page, [textFile('earlier-report.txt', 'Compressor replaced in 2024.'), { name: 'room-12.png', mimeType: 'image/png', buffer: PNG_1PX }]);
  await expect(attached(page).getByRole('listitem')).toHaveCount(2);

  await page.getByRole('button', { name: 'Remove room-12.png' }).click();
  await expect(attached(page).getByRole('listitem')).toHaveCount(1);
  await generate(page);

  await expect(workOrder(page)).toContainText('Attachments');
  await expect(workOrder(page)).toContainText('earlier-report.txt');
  await expect(workOrder(page)).not.toContainText('room-12.png');
});

test('the link page lists the attachments, and each one opens', async ({ page, browser }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await attach(page, [
    textFile('earlier-report.txt', 'Compressor replaced in 2024.'),
    { name: 'room-12.png', mimeType: 'image/png', buffer: PNG_1PX },
  ]);
  const link = await issueWithLink(page);

  const sub = await subcontractorOpens(browser, link);
  const report = sub.getByRole('button', { name: 'earlier-report.txt' });
  const photo = sub.getByRole('button', { name: 'room-12.png' });
  await expect(report).toBeVisible();
  await expect(photo).toBeVisible();

  const [reportTab] = await Promise.all([sub.waitForEvent('popup'), report.click()]);
  await expect(reportTab.locator('body')).toContainText('Compressor replaced in 2024.');

  const [photoTab] = await Promise.all([sub.waitForEvent('popup'), photo.click()]);
  await expect.poll(() => photoTab.url()).toMatch(/^blob:/);
  await expect(photoTab.locator('img')).toBeVisible();
});

test('a file that could run as a web page is downloaded, not opened', async ({ page, browser }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await attach(page, [{ name: 'plan.html', mimeType: 'text/html', buffer: Buffer.from('<script>document.title="ran"</script>') }]);
  const link = await issueWithLink(page);

  const sub = await subcontractorOpens(browser, link);
  const download = sub.waitForEvent('download');
  await sub.getByRole('button', { name: 'plan.html' }).click();
  expect((await download).suggestedFilename()).toBe('plan.html');
  await expect.poll(() => sub.context().pages().length).toBe(1);
});

test("a revoked link doesn't open its attachments", async ({ page, browser }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await attach(page, [textFile('earlier-report.txt', 'Compressor replaced in 2024.')]);
  const link = await issueWithLink(page);
  const sub = await subcontractorOpens(browser, link);
  await page.getByRole('button', { name: 'New Work Order' }).click();

  const history = await openHistory(page);
  await history.locator('#historyTbody').getByRole('row', { name: /#1001\b/ }).getByRole('button', { name: 'Revoke link' }).click();
  await expect(history.locator('#historyTbody')).toContainText('Link revoked');

  // The page was already open: the attachment no longer opens.
  await sub.getByRole('button', { name: 'earlier-report.txt' }).click();
  await expect(sub.getByRole('alert').filter({ hasText: 'This attachment is no longer available.' })).toBeVisible();
  await expect.poll(() => sub.context().pages().length).toBe(1);

  await sub.reload();
  await expect(sub.getByRole('heading', { name: 'This Work Order is no longer available' })).toBeVisible();
  await expect(sub.getByRole('button', { name: 'earlier-report.txt' })).toHaveCount(0);
});

test('a file over 10 MB is refused', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Attachments').setInputFiles([{ name: 'huge.zip', mimeType: 'application/zip', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) }]);
  await expect(page.getByRole('alert').filter({ hasText: 'huge.zip is 10.0 MB; files can be up to 10 MB.' })).toBeVisible();
  await expect(attached(page).getByRole('listitem')).toHaveCount(0);
});

test('a large photo is shrunk before it is attached', async ({ page }) => {
  await openApp(page);
  // A 2600 × 2600 photo of random noise, which compresses badly.
  const base64 = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = c.height = 2600;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(2600, 2600);
    for (let i = 0; i < img.data.length; i++) img.data[i] = (i % 4 === 3) ? 255 : Math.random() * 255;
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
  });
  const buffer = Buffer.from(base64, 'base64');
  expect(buffer.length).toBeGreaterThan(10 * 1024 * 1024);

  await page.getByLabel('Attachments').setInputFiles([{ name: 'site-photo.png', mimeType: 'image/png', buffer }]);
  const item = attached(page).getByRole('listitem').filter({ hasText: 'site-photo.jpg' });
  await expect(item).not.toContainText('Uploading', { timeout: 30_000 });
  await expect(item).toContainText('MB');
});

test('loading a Work Order from history brings its attachments; a template starts without them', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await attach(page, [textFile('earlier-report.txt', 'Compressor replaced in 2024.')]);
  await generate(page);
  await expect(workOrder(page)).toContainText('earlier-report.txt');

  await page.getByRole('button', { name: 'Use as Template' }).click();
  await expect(attached(page).getByRole('listitem')).toHaveCount(0);

  const history = await openHistory(page);
  await history.locator('#historyTbody').getByRole('row', { name: /#1001\b/ }).getByRole('button', { name: 'Load' }).click();
  await expect(attached(page).getByRole('listitem').filter({ hasText: 'earlier-report.txt' })).toBeVisible();
});
