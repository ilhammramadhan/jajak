import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openSurvey } from './helpers';

async function expectAccessible(page: Page) {
  // Measured on the finished page: text that is fading in has too little contrast for a moment.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

for (const path of ['/en', '/id', '/en/login', '/en/campaign/snack-box', '/en/nope']) {
  test(`${path} has no accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await expectAccessible(page);
  });
}

test('the survey itself has no accessibility violations', async ({ page }) => {
  await openSurvey(page, 'en', 'a-day-with-your-child', 'Sari');
  await page.goto('/en/surveys/a-day-with-your-child?step=child');
  const start = page.getByRole('button', { name: 'Start survey' });
  if (await start.isVisible()) await start.click();
  await expectAccessible(page);
  await page.getByRole('radio', { name: 'Under 1 year' }).check();
  await page.getByLabel('Where do you live?').selectOption('');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('1 question needs your attention.')).toBeVisible();
  await expectAccessible(page);
});
