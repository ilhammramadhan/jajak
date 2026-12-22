import { expect, test } from '@playwright/test';
import { openSurvey } from './helpers';

const DAY = 'a-day-with-your-child';
// Nobody submits here, but progress is saved, so each project gets its own member.
const memberFor = (project: string) => (project === 'phone' ? 'Budi' : 'Sari');

test('answers survive a refresh, the back button and a change of language', async ({ page }, { project }) => {
  await openSurvey(page, 'en', DAY, memberFor(project.name));
  await page.getByRole('button', { name: 'Start survey' }).click();

  await test.step('mistakes are explained before moving on', async () => {
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('2 questions need your attention.')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Under 1 year' })).toBeFocused();
  });

  await page.getByRole('radio', { name: '4 to 6 years' }).check();
  await page.getByLabel('Where do you live?').selectOption({ label: 'Bandung' });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Meals' })).toBeVisible();
  await page.getByRole('radio').first().check();
  // Switching at once, before the autosave has run.
  await page.getByRole('link', { name: 'Language: ID, Indonesia' }).click();
  await expect(page).toHaveURL(/\/id\//);
  await expect(page.getByRole('radio').first()).toBeChecked();
  await expect(page.getByText('Jawaban tersimpan')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('radio').first()).toBeChecked();

  await page.getByRole('button', { name: 'Lanjut' }).click();
  await expect(page.getByRole('heading', { name: 'Tidur dan gawai' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('radio').first()).toBeChecked();

  await page.getByRole('link', { name: 'Survei saya' }).click();
  await expect(page.getByText('Belum selesai')).toBeVisible();
});

test('the campaign page leads into its survey with the answer filled in', async ({ page }, { project }) => {
  await page.goto('/en/campaign/snack-box');
  await page.getByText('Biscuits or sweets').click();
  await page.getByRole('button', { name: `Continue as ${memberFor(project.name)}` }).click();
  await expect(page.getByRole('radio', { name: 'Biscuits or sweets' })).toBeChecked();
});

test('an unknown page says so', async ({ page }) => {
  expect((await page.goto('/id/surveys/nope'))?.status()).toBe(404);
  expect((await page.goto('/id/nope'))?.status()).toBe(404);
});
