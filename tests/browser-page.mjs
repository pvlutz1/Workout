// Opens the site in a real browser, at iPhone size, for the tests that import
// this. It needs Playwright, which isn't part of this project.
import { createRequire } from 'node:module';
import { after, before, beforeEach } from 'node:test';
import { server } from '../tools/serve.mjs';

let playwright = null;
try {
  playwright = createRequire(import.meta.url)('playwright');
} catch {
  // Skipped below.
}
export const options = { skip: playwright ? false : 'Playwright is not installed' };

// These are new for each test.
export let browser;
export let page;
export let address;
export let errors;

before(async () => {
  if (!playwright) return;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${server.address().port}/`;
  browser = await playwright.chromium.launch();
});

after(async () => {
  await browser?.close();
  server.close();
});

beforeEach(async () => {
  if (!playwright) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(address);
});

export const tap = (name, role = 'button') => page.getByRole(role, { name, exact: true }).tap();
export const heading = (name) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
