// @ts-check
const { defineConfig } = require('@playwright/test');

// Where outbound HTTPS has to go through a proxy (as in a cloud session),
// send the browser's traffic through it too.
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;

module.exports = defineConfig({
  testDir: './tests',
  // Every test resets the shared test database before it starts, so tests
  // run one at a time.
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 45_000,
  // Issuing a Work Order waits on the hosted database, which can be slow.
  expect: { timeout: 15_000 },
  webServer: {
    command: 'node tests/serve.js',
    url: 'http://localhost:4173/index.html',
    reuseExistingServer: true,
  },
  use: {
    browserName: 'chromium',
    // Work Orders are issued in Australia; dates and Attend By times are
    // checked in Sydney time so tests give the same result on any machine.
    timezoneId: 'Australia/Sydney',
    locale: 'en-AU',
    trace: 'off',
    ...(proxy && { launchOptions: { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } }),
  },
});
