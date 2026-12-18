// Shared helpers for driving the Work Order Generator the way a Project Manager does.
const path = require('path');
const { pathToFileURL } = require('url');

const APP_URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

// Opens the app in a fresh page. Each Playwright test gets its own browser
// context, so browser storage always starts empty. Requests to other hosts
// (the PDF library on a CDN) are blocked so tests never depend on the network.
async function openApp(page) {
  await page.route(/^https?:\/\//, route => route.abort());
  await page.goto(APP_URL);
}

// Fills in the fields a Work Order needs before it can be generated.
async function fillWorkOrder(page, fields = {}) {
  const values = {
    subName: 'Coolair Services',
    siteName: 'Harbour View Hotel',
    siteAddr: '1 Example Street, Newcastle NSW 2300',
    scope: 'Inspect and repair split system in room 12',
    callType: 'Callout to site for business hours attendance',
    priority: 'Normal',
    ...fields,
  };
  for (const [id, value] of Object.entries(values)) {
    const field = page.locator(`#f_${id}`);
    const isSelect = await field.evaluate(el => el.tagName === 'SELECT');
    if (isSelect) await field.selectOption(value);
    else await field.fill(value);
  }
}

async function generate(page) {
  await page.getByRole('button', { name: 'Generate Work Order' }).click();
}

async function openHistory(page) {
  const history = page.locator('#historyOverlay');
  if (!(await history.getByRole('heading', { name: /Work Order History/ }).isVisible())) {
    await page.getByRole('button', { name: 'History' }).first().click();
  }
  return history;
}

module.exports = { openApp, fillWorkOrder, generate, openHistory };
