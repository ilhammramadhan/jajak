import { expect, test } from '@playwright/test';
import { ADMIN, choose, fillBoth, loginAdmin, openSurvey } from './helpers';

test('a survey goes from the editor to members and back as responses', async ({ page: admin, browser }) => {
  await loginAdmin(admin, 'editor');
  const panel = admin.getByRole('complementary', { name: 'Properties' });

  await test.step('build a survey with a condition and a quota for one person', async () => {
    await admin.getByRole('button', { name: 'New survey' }).click();
    await admin.getByLabel('Title in English').fill('Bath time');
    await admin.getByRole('button', { name: 'Create survey' }).click();
    await expect(admin.getByRole('button', { name: 'Survey details' })).toBeVisible();
    await fillBoth(panel, 'Title', 'Bath time', 'Waktu mandi');
    await fillBoth(panel, 'Summary for the survey list', 'Who does it, and how.', 'Siapa dan bagaimana.');
    await fillBoth(panel, 'Introduction', 'Two short questions.', 'Dua pertanyaan singkat.');

    await admin.getByRole('button', { name: 'Add question' }).click();
    await fillBoth(panel, 'Question', 'Who gives the bath?', 'Siapa yang memandikan?');
    await choose(admin, panel.locator('.ant-formily-item', { hasText: 'Type' }).locator('.ant-select'), 'Single choice');
    await panel.getByRole('button', { name: 'Add answer' }).click();
    await panel.getByRole('button', { name: 'Add answer' }).click();
    await fillBoth(panel, 'Answer', 'Me', 'Saya', 0);
    await fillBoth(panel, 'Answer', 'My partner', 'Pasangan saya', 1);

    await admin.getByRole('button', { name: 'Add question' }).click();
    await fillBoth(panel, 'Question', 'What do they play with?', 'Mainannya apa?');
    await panel.getByRole('button', { name: 'Show only if…' }).click();
    await choose(admin, panel.locator('.ant-select[aria-label="Answer"]'), 'Me');

    await admin.getByRole('tab', { name: /Quotas/ }).click();
    await admin.getByRole('button', { name: 'Add quota' }).click();
    await admin.getByRole('spinbutton').fill('1');
    await admin.getByRole('button', { name: 'Add a rule' }).click();
    await choose(admin, admin.locator('.ant-select[aria-label="Answer"]'), 'Me');
  });

  await test.step('publishing waits until everything is filled in', async () => {
    await admin.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(admin.getByText('Name this quota.')).toBeVisible();
    await admin.getByRole('textbox').first().fill('Parents who do it');
    await admin.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(admin.getByText('Version 1 is published.')).toBeVisible();
  });

  await test.step('Sari answers in Indonesian', async () => {
    const sari = await (await browser.newContext()).newPage();
    await openSurvey(sari, 'id', 'bath-time', 'Sari');
    await sari.getByRole('button', { name: 'Mulai survei' }).click();
    await sari.getByRole('radio', { name: 'Pasangan saya' }).check();
    await expect(sari.getByLabel('Mainannya apa?')).toBeHidden();
    await sari.getByRole('radio', { name: 'Saya', exact: true }).check();
    await sari.getByLabel('Mainannya apa?').fill('Bebek karet');
    await sari.getByRole('button', { name: 'Periksa jawaban' }).click();
    await sari.getByRole('button', { name: 'Kirim jawaban' }).click();
    await expect(sari.getByRole('heading', { name: 'Jawaban Anda sudah kami terima. Terima kasih!' })).toBeVisible();
    await sari.context().close();
  });

  await test.step('Budi is stopped, because the quota is full', async () => {
    const budi = await (await browser.newContext()).newPage();
    await openSurvey(budi, 'en', 'bath-time', 'Budi');
    await budi.getByRole('button', { name: 'Start survey' }).click();
    await budi.getByRole('radio', { name: 'Me' }).check();
    await budi.getByLabel('What do they play with?').fill('Cups');
    await budi.getByRole('button', { name: 'Check my answers' }).click();
    await expect(budi.getByRole('heading', { name: 'This survey is full for your group' })).toBeVisible();
    await budi.context().close();
  });

  await test.step('both responses reach the back office', async () => {
    await admin.reload();
    await admin.getByRole('tab', { name: /Quotas/ }).click();
    await expect(admin.getByText('1 of 1 completed, 1 screened out')).toBeVisible();
    await admin.getByRole('tab', { name: 'Responses (1)' }).click();
    await expect(admin.getByRole('row', { name: /Budi Screened out Parents who do it/ })).toBeVisible();
    const sari = admin.getByRole('row', { name: /Sari Completed Parents who do it/ });
    await sari.getByRole('button').click();
    await expect(admin.getByRole('dialog').getByText('Bebek karet')).toBeVisible();
    await admin.getByRole('button', { name: 'Close', exact: true }).click();

    const download = admin.waitForEvent('download');
    await admin.getByRole('link', { name: 'Download CSV' }).click();
    const stream = await (await download).createReadStream();
    const csv = (await stream.toArray()).join('');
    expect(csv).toContain('Bebek karet');
  });
});

test('opening questions without editing leaves nothing to publish', async ({ page }) => {
  await loginAdmin(page, 'editor');
  await page.goto(`${ADMIN}/surveys/day`);
  const panel = page.getByRole('complementary', { name: 'Properties' });
  for (const question of ['Where do you live?', 'At how many months', 'How rested do you feel']) {
    await page.getByRole('navigation', { name: 'Survey outline' }).getByRole('button', { name: question }).click();
    await expect(panel.getByLabel('Question (English)')).toHaveValue(new RegExp(question.replace('?', '\\?')));
  }
  await expect(page.getByText('Draft saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish changes' })).toBeDisabled();
});

test('a viewer can look but not change anything', async ({ page }) => {
  await loginAdmin(page, 'viewer');
  await expect(page.getByRole('button', { name: 'New survey' })).toBeHidden();
  await page.goto(`${ADMIN}/surveys/day`);
  await page.getByRole('navigation', { name: 'Survey outline' }).getByRole('button', { name: 'Where do you live?' }).click();
  await expect(page.getByLabel('Question (English)')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Publish|Add question|Close survey/ })).toHaveCount(0);

  const refused = await page.evaluate(async () => (await fetch('/api/admin/surveys/day/close', { method: 'POST' })).status);
  expect(refused).toBe(403);
});

test('the back office asks visitors to log in', async ({ page }) => {
  await page.goto(`${ADMIN}/surveys/day`);
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email').fill('editor@jajak.test');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByText('That email and password don’t match.')).toBeVisible();
});
