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
    desc: 'Split system in room 12 not cooling',
    ...fields,
  };
  for (const [id, value] of Object.entries(values)) {
    await page.locator(`#f_${id}`).fill(value);
  }
}

async function generate(page) {
  await page.getByRole('button', { name: 'Generate Work Order' }).click();
}

async function openHistory(page) {
  await page.getByRole('button', { name: 'History' }).click();
  return page.locator('#historyOverlay');
}

module.exports = { openApp, fillWorkOrder, generate, openHistory };
