import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export const ADMIN = process.env['E2E_ADMIN_URL'] ?? 'http://localhost:4100';

export async function loginAdmin(page: Page, role: 'editor' | 'viewer') {
  await page.goto(`${ADMIN}/login`);
  await page.getByRole('button', { name: `Log in as ${role}` }).click();
  await expect(page.getByRole('link', { name: 'A day with your child' })).toBeVisible();
}

/** Opens a survey as a member, going through the login page like a visitor would. */
export async function openSurvey(page: Page, locale: 'en' | 'id', slug: string, member: string) {
  await page.goto(`/${locale}/surveys/${slug}`);
  await page.getByRole('button', { name: `${locale === 'en' ? 'Continue as' : 'Masuk sebagai'} ${member}` }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/surveys/${slug}`));
}

/** Ant Design draws its dropdowns outside the form, at the end of the page. */
export async function choose(page: Page, select: Locator, option: string) {
  await select.click();
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').getByTitle(option, { exact: true }).click();
}

export async function fillBoth(scope: Locator, label: string, en: string, id: string, nth = 0) {
  await scope.getByLabel(`${label} (English)`).nth(nth).fill(en);
  await scope.getByLabel(`${label} (Indonesian)`).nth(nth).fill(id);
}
