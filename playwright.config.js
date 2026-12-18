// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    // Work Orders are issued in Australia; dates and Attend By times are
    // checked in Sydney time so tests give the same result on any machine.
    timezoneId: 'Australia/Sydney',
    locale: 'en-AU',
    trace: 'off',
  },
});
