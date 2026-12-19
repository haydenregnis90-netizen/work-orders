const { test, expect } = require('@playwright/test');
const { openApp, fillWorkOrder, generate, openHistory } = require('./app');

const workOrder = page => page.locator('#wo-document');
const section = (page, heading) => workOrder(page).locator('.wo-section', { has: page.getByText(heading, { exact: true }) });

const UNIT = { equipMake: 'Daikin', equipModel: 'FTXM50', equipLocation: 'Room 12, wall-mounted above the door' };

async function issue(page, fields) {
  await fillWorkOrder(page, fields);
  await generate(page);
  await page.getByRole('button', { name: 'New Work Order' }).click();
}

test('the Work Order prints the Reported Fault, Scope of Work and Exclusions as separate sections', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, {
    fault: 'Guest reports unit blowing warm air',
    scope: 'Diagnose and repair the split system',
    exclusions: 'Replacing the outdoor unit',
  });
  await generate(page);

  await expect(section(page, 'Reported Fault')).toContainText('Guest reports unit blowing warm air');
  await expect(section(page, 'Scope of Work')).toContainText('Diagnose and repair the split system');
  await expect(section(page, 'Exclusions')).toContainText('Replacing the outdoor unit');
});

test('Scope of Work is required', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, { scope: '' });
  await generate(page);
  await expect(page.locator('#previewOverlay')).not.toBeVisible();
});

test('an empty Reported Fault or Exclusions prints no section', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page);
  await generate(page);
  await expect(section(page, 'Scope of Work')).toHaveCount(1);
  await expect(section(page, 'Reported Fault')).toHaveCount(0);
  await expect(section(page, 'Exclusions')).toHaveCount(0);
});

test('Equipment prints with its make, model and location', async ({ page }) => {
  await openApp(page);
  await fillWorkOrder(page, UNIT);
  await generate(page);
  const equipment = section(page, 'Equipment');
  await expect(equipment).toContainText('Daikin FTXM50');
  await expect(equipment).toContainText('Room 12, wall-mounted above the door');
});

test('Equipment entered for a Site is offered on the next Work Order for that Site', async ({ page }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel', ...UNIT });
  await issue(page, { siteName: 'Riverside Club', equipMake: 'Mitsubishi', equipModel: 'PEA-RP140', equipLocation: 'Roof' });

  await page.locator('#f_siteName').fill('Harbour View Hotel');
  const saved = page.locator('#f_equipSaved');
  await expect(saved).toBeVisible();
  await expect(saved.locator('option', { hasText: 'Daikin FTXM50' })).toHaveCount(1);
  await expect(saved.locator('option', { hasText: 'Mitsubishi' })).toHaveCount(0);

  await saved.selectOption({ label: 'Daikin FTXM50 – Room 12, wall-mounted above the door' });
  await expect(page.locator('#f_equipMake')).toHaveValue('Daikin');
  await expect(page.locator('#f_equipModel')).toHaveValue('FTXM50');
  await expect(page.locator('#f_equipLocation')).toHaveValue('Room 12, wall-mounted above the door');
});

test('a Site with no saved Equipment shows no saved list', async ({ page }) => {
  await openApp(page);
  await page.locator('#f_siteName').fill('Brand New Site');
  await expect(page.locator('#f_equipSaved')).not.toBeVisible();
});

test('the same unit is remembered once, however many Work Orders use it', async ({ page }) => {
  await openApp(page);
  await issue(page, { siteName: 'Harbour View Hotel', ...UNIT });
  await issue(page, { siteName: 'Harbour View Hotel', ...UNIT });

  await page.locator('#f_siteName').fill('Harbour View Hotel');
  await expect(page.locator('#f_equipSaved option', { hasText: 'Daikin FTXM50' })).toHaveCount(1);
});

test('fault, scope, exclusions and Equipment are saved in history and reprinted as Issued', async ({ page }) => {
  await openApp(page);
  await issue(page, { fault: 'Blowing warm air', scope: 'Repair split system', exclusions: 'Outdoor unit', ...UNIT });

  const history = await openHistory(page);
  await history.getByRole('row', { name: /#1001/ }).getByRole('button', { name: 'View' }).click();
  await expect(section(page, 'Reported Fault')).toContainText('Blowing warm air');
  await expect(section(page, 'Scope of Work')).toContainText('Repair split system');
  await expect(section(page, 'Exclusions')).toContainText('Outdoor unit');
  await expect(section(page, 'Equipment')).toContainText('Daikin FTXM50');
});
