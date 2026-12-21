// Shared helpers for driving the Work Order Generator the way a Project Manager does.

// Served by tests/serve.js, started by playwright.config.js.
const path = require('path');
const APP_URL = 'http://localhost:4173/index.html';
const TEST_PROJECT = require('./test-project');
const SUPABASE_LIBRARY = require.resolve('@supabase/supabase-js/dist/umd/supabase.js');
const PDF_LIBRARIES = {
  'jspdf.umd.min.js': path.join(__dirname, '../node_modules/jspdf/dist/jspdf.umd.min.js'),
  'html2canvas.min.js': path.join(__dirname, '../node_modules/html2canvas/dist/html2canvas.min.js'),
};

// Opens the app in a fresh page, connected to the test Supabase project.
//
// Each Playwright test gets its own browser context, so browser storage always
// starts empty. The Supabase library is served from node_modules instead of
// its CDN, the test project is reachable, and every other request to another
// host (such as the PDF library) is blocked so tests don't depend on them.
//
// By default it signs up a new throwaway staff login, empties the test
// database so Work Orders start again at 1001, and reloads signed in. Pass
// { reset: false } for a second staff member in the same test, or
// { signedIn: false } to stay on the sign-in screen. { config } adds to the
// app's config, and { pdf: true } serves the PDF libraries from node_modules.
async function openApp(page, { signedIn = true, reset = true, config = {}, pdf = false } = {}) {
  await page.addInitScript(config => {
    Object.defineProperty(window, 'WO_CONFIG', { value: config, writable: false });
  }, { ...TEST_PROJECT, ...config });
  await page.route(/^https?:\/\//, route => {
    const url = route.request().url();
    if (url.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js')) {
      return route.fulfill({ path: SUPABASE_LIBRARY, contentType: 'application/javascript' });
    }
    const library = pdf && PDF_LIBRARIES[url.split('/').pop()];
    if (library) return route.fulfill({ path: library, contentType: 'application/javascript' });
    if (url.startsWith(TEST_PROJECT.supabaseUrl) || url.startsWith('http://localhost:4173/')) return route.continue();
    return route.abort();
  });
  await page.goto(APP_URL);
  if (!signedIn) return null;

  const login = await signUpStaff(page);
  if (reset) {
    await page.evaluate(async () => {
      const { error } = await db.rpc('reset_for_tests');
      if (error) throw new Error(error.message);
    });
  }
  await page.reload();
  await page.locator('body.signed-in').waitFor();
  return login;
}

// Creates a new staff login in the test project and signs the page in with it.
async function signUpStaff(page) {
  const login = {
    email: `staff-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    password: `pw-${Math.random().toString(36).slice(2)}-${Date.now()}`,
  };
  await page.evaluate(async ({ email, password }) => {
    const { error } = await db.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
  }, login);
  return login;
}

// Fills in the fields a Work Order needs before it can be generated.
async function fillWorkOrder(page, fields = {}) {
  const values = {
    jobNo: '303',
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

// Saves Settings and waits for the Settings window to close.
async function saveSettings(page) {
  await page.getByRole('button', { name: 'Save Settings' }).click();
  await page.locator('#settingsOverlay').waitFor({ state: 'hidden' });
}

module.exports = { openApp, signUpStaff, fillWorkOrder, generate, openHistory, saveSettings };
