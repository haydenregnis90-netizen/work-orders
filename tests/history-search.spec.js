const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');
const rows = page => page.locator('#historyTbody tr');
const row = (page, number) => page.locator('#historyTbody').getByRole('row', { name: new RegExp(`#${number}\\b`) });

// Work Orders as a browser saved them before they were shared.
function oldWorkOrder(woNum, fields = {}) {
  return { woNum, date: '01/12/2026', subName: 'Polar Mechanical', siteName: 'Riverside Club', pm: 'Natalie Jones', total: '$330.00', ...fields };
}

// Gives the browser data saved before Work Orders were shared, once.
async function seedBrowser(page, { history = [], settings = {}, auto } = {}) {
  await page.addInitScript(({ history, settings, auto }) => {
    if (localStorage.getItem('test_seeded')) return;
    localStorage.setItem('test_seeded', '1');
    localStorage.setItem('hvac_wo_history', JSON.stringify(history));
    localStorage.setItem('hvac_wo_v1', JSON.stringify(settings));
    if (auto) localStorage.setItem('hvac_wo_auto', JSON.stringify(auto));
  }, { history, settings, auto });
}

async function issue(page, fields) {
  await fillWorkOrder(page, fields);
  await generate(page);
  await expect(workOrder(page)).toContainText('WORK ORDER NO.');
  await page.getByRole('button', { name: 'New Work Order' }).click();
}

async function search(page, text) {
  await page.getByRole('searchbox', { name: 'Search Work Orders' }).fill(text);
}

test('history keeps more than 50 Work Orders, a page at a time', async ({ page }) => {
  const history = Array.from({ length: 60 }, (_, i) => oldWorkOrder(1001 + i));
  await seedBrowser(page, { history, settings: { currentWO: 1061, startWO: 1001 } });
  await openApp(page);

  await openHistory(page);
  await expect(rows(page)).toHaveCount(50);
  await expect(row(page, 1060)).toBeVisible();
  await expect(row(page, 1001)).toHaveCount(0);

  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(rows(page)).toHaveCount(60);
  await expect(row(page, 1001)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show more' })).not.toBeVisible();
});

test('history can be searched by Work Order Number, Subcontractor or Site', async ({ page }) => {
  await openApp(page);
  await issue(page, { subName: 'Coolair Services', siteName: 'Harbour View Hotel' });
  await issue(page, { subName: 'Polar Mechanical', siteName: 'Riverside Club' });
  await issue(page, { subName: 'Coolair Services', siteName: 'Riverside Club' });
  await openHistory(page);
  await expect(rows(page)).toHaveCount(3);

  await search(page, '1002');
  await expect(rows(page)).toHaveCount(1);
  await expect(row(page, 1002)).toContainText('Polar Mechanical');

  await search(page, 'coolair');
  await expect(rows(page)).toHaveCount(2);
  await expect(row(page, 1001)).toBeVisible();
  await expect(row(page, 1003)).toBeVisible();

  await search(page, 'Riverside');
  await expect(rows(page)).toHaveCount(2);
  await expect(row(page, 1002)).toBeVisible();
  await expect(row(page, 1003)).toBeVisible();

  await search(page, 'Nowhere Towers');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText('No Work Orders match your search.')).toBeVisible();

  await search(page, '');
  await expect(rows(page)).toHaveCount(3);
});

test("importing brings across a browser's history, Subcontractors and Sites, and numbering carries on above it", async ({ page, browser }) => {
  await seedBrowser(page, {
    history: [oldWorkOrder(1003, { subName: 'Polar Mechanical' }), oldWorkOrder(1002, { siteName: 'Harbour View Hotel' })],
    settings: { currentWO: 1008, startWO: 1001, highestIssuedWO: 1007 },
    auto: {
      subs: [{ name: 'Polar Mechanical', email: 'jobs@polar.example', state: 'QLD' }],
      sites: [{ name: 'Riverside Club', address: '5 River Road, Brisbane QLD 4000', contact: '', phone: '', access: 'Gate code 1234', equipment: [] }],
    },
  });
  await openApp(page);
  await expect(page.getByRole('status')).toContainText('2 Work Orders were brought across');

  // Another staff member sees them too.
  const other = await (await browser.newContext()).newPage();
  await openApp(other, { reset: false });
  await openHistory(other);
  await expect(rows(other)).toHaveCount(2);
  await expect(row(other, 1003)).toContainText('Polar Mechanical');
  await expect(row(other, 1003)).toContainText('Imported by');
  await expect(row(other, 1003)).toContainText('Incomplete record');
  await other.locator('#historyOverlay .close-btn').click();

  await other.locator('#f_subName').fill('Polar Mechanical');
  await expect(other.locator('#f_subEmail')).toHaveValue('jobs@polar.example');
  await other.locator('#f_siteName').fill('Riverside Club');
  await expect(other.locator('#f_siteAccess')).toHaveValue('Gate code 1234');

  // The browser had used numbers up to 1007, so the next is 1008.
  await expect(other.locator('#woBadge')).toHaveText('WO #1008');
  await fillWorkOrder(other);
  await generate(other);
  await expect(workOrder(other)).toContainText('WORK ORDER NO. 1008');
});

test('importing again adds nothing twice', async ({ page }) => {
  const history = [oldWorkOrder(1001), oldWorkOrder(1002)];
  await seedBrowser(page, { history, settings: { currentWO: 1003, startWO: 1001 } });
  // As if the import had to run again on every visit.
  await page.addInitScript(() => localStorage.removeItem('hvac_wo_imported'));
  await openApp(page);
  await expect(page.getByRole('status')).toContainText('2 Work Orders were brought across');

  await page.reload();
  await expect(page.getByRole('status')).toContainText('already in the shared history');
  await openHistory(page);
  await expect(rows(page)).toHaveCount(2);
  await page.locator('#historyOverlay .close-btn').click();
  await expect(page.locator('#woBadge')).toHaveText('WO #1003');
});

test('a Work Order Number already used by a different Work Order is not overwritten, and staff are told', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await openApp(other);
  await issue(other, { subName: 'Coolair Services', siteName: 'Harbour View Hotel' });

  await seedBrowser(page, { history: [oldWorkOrder(1001), oldWorkOrder(1002)], settings: { currentWO: 1003, startWO: 1001 } });
  await openApp(page, { reset: false });
  await expect(page.getByRole('status')).toContainText('1 Work Order was brought across');
  await expect(page.getByRole('status')).toContainText('#1001 was not brought across because another Work Order already uses that number');

  await openHistory(page);
  await expect(row(page, 1001)).toContainText('Coolair Services');
  await expect(row(page, 1002)).toContainText('Polar Mechanical');
});

test('a browser with nothing saved before sharing shows no import message', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#importNotice')).not.toBeVisible();
  await expect(page.locator('#woBadge')).toHaveText('WO #1001');
});
