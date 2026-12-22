import type { AdminSurvey, ResponsePage, SurveyListItem, SurveyPayload } from '@jajak/survey-schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';

const ORIGIN = 'http://app.test';
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  app = createApp([ORIGIN]);
});

const call = (cookie: string, method: string, path: string, body?: unknown) =>
  app.request(`/api${path}`, {
    method,
    headers: { Origin: ORIGIN, Cookie: cookie, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const cookieOf = (res: Response) => (res.headers.get('Set-Cookie') ?? '').split(';')[0] ?? '';

async function loginMember(member = 'sari', next = '/en') {
  const res = await app.request('/api/web/login', { method: 'POST', headers: { Origin: ORIGIN }, body: new URLSearchParams({ member, next }) });
  return { cookie: cookieOf(res), location: res.headers.get('Location') };
}
const loginAdmin = async (role: 'editor' | 'viewer') =>
  cookieOf(await call('', 'POST', '/admin/login', { email: `${role}@jajak.test`, password: 'demo1234' }));

const day = '/web/surveys/a-day-with-your-child';
const complete = { childAge: 'preschool', city: 'bandung', breakfast: 'me', screens: 1, rested: 5 };

describe('public site', () => {
  it('asks for a login before showing a survey', async () => {
    expect((await call('', 'GET', day)).status).toBe(401);
  });

  it('refuses writes from another site', async () => {
    const { cookie } = await loginMember();
    const res = await app.request(`/api${day}/submit`, { method: 'POST', headers: { Origin: 'http://evil.test', Cookie: cookie } });
    expect(res.status).toBe(403);
  });

  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/en/../..//evil.test'])('never redirects to %s', async (next) => {
    expect((await loginMember('sari', next)).location).toBe('/en');
  });

  it('saves progress and returns it with the survey', async () => {
    const { cookie } = await loginMember();
    await call(cookie, 'PUT', `${day}/progress`, { answers: { childAge: 'baby' } });
    const payload = (await (await call(cookie, 'GET', day)).json()) as SurveyPayload;
    expect(payload).toMatchObject({ answers: { childAge: 'baby' }, state: 'in_progress', fullQuotaIds: ['surabaya'] });
  });

  it('checks answers again on the server, in the member’s language', async () => {
    const { cookie } = await loginMember();
    const res = await call(cookie, 'POST', `${day}/submit`, { locale: 'id', answers: { ...complete, screens: 99 } });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: 'VALIDATION_FAILED', fieldErrors: { screens: 'Isi 24 atau kurang.' } });
  });

  it('takes one response per member', async () => {
    const { cookie } = await loginMember();
    const send = () => call(cookie, 'POST', `${day}/submit`, { locale: 'en', answers: complete });
    expect(await (await send()).json()).toEqual({ state: 'completed' });
    expect((await send()).status).toBe(409);
  });

  it('screens out a group that is full', async () => {
    const { cookie } = await loginMember();
    const res = await call(cookie, 'POST', `${day}/submit`, { locale: 'en', answers: { childAge: 'baby', city: 'surabaya' } });
    expect(await res.json()).toEqual({ state: 'screened_out' });
  });

  it('never fills a quota past its limit', async () => {
    const editor = await loginAdmin('editor');
    const { quotas } = (await (await call(editor, 'GET', '/admin/surveys/day')).json()) as AdminSurvey;
    expect(quotas.find((q) => q.id === 'surabaya')).toMatchObject({ cap: 12, completed: 12 });
    expect(quotas.every((q) => q.completed <= q.cap)).toBe(true);
  });
});

describe('back office', () => {
  it('needs a login, and an editor for changes', async () => {
    expect((await call('', 'GET', '/admin/surveys')).status).toBe(401);
    const viewer = await loginAdmin('viewer');
    expect((await call(viewer, 'GET', '/admin/surveys')).status).toBe(200);
    expect((await call(viewer, 'POST', '/admin/surveys', { title: 'X' })).status).toBe(403);
    expect((await call(viewer, 'POST', '/admin/surveys/day/publish')).status).toBe(403);
  });

  it('does not accept a member session', async () => {
    const { cookie } = await loginMember();
    expect((await call(cookie, 'GET', '/admin/surveys')).status).toBe(401);
  });

  it('publishes a new survey to the public site once it is complete', async () => {
    const editor = await loginAdmin('editor');
    const created = (await (await call(editor, 'POST', '/admin/surveys', { title: 'Bath time' })).json()) as AdminSurvey;
    const path = `/admin/surveys/${created.id}`;
    expect((await call(editor, 'POST', `${path}/publish`)).status).toBe(422);

    const text = { en: 'Bath time', id: 'Waktu mandi' };
    const question = { id: 'q1', type: 'number', label: text, required: true };
    const draft = { ...created.draft, title: text, summary: text, intro: text, pages: [{ id: 'p', questions: [question] }] };
    expect((await call(editor, 'PUT', `${path}/draft`, draft)).status).toBe(200);
    expect((await call(editor, 'POST', `${path}/publish`)).status).toBe(200);

    const open = (await (await call('', 'GET', '/web/surveys')).json()) as SurveyListItem[];
    expect(open.map((s) => s.slug)).toContain('bath-time');
  });

  it('keeps draft edits away from members until they are published', async () => {
    const editor = await loginAdmin('editor');
    const { draft } = (await (await call(editor, 'GET', '/admin/surveys/snack')).json()) as AdminSurvey;
    const title = { en: 'New name', id: 'Nama baru' };
    const saved = (await (await call(editor, 'PUT', '/admin/surveys/snack/draft', { ...draft, title })).json()) as AdminSurvey;
    expect(saved.hasUnpublishedChanges).toBe(true);
    const titles = async () => ((await (await call('', 'GET', '/web/surveys')).json()) as SurveyListItem[]).map((s) => s.title.en);
    expect(await titles()).not.toContain('New name');
    await call(editor, 'POST', '/admin/surveys/snack/publish');
    expect(await titles()).toContain('New name');
  });

  it('pages and filters responses', async () => {
    const viewer = await loginAdmin('viewer');
    const res = await call(viewer, 'GET', '/admin/surveys/day/responses?pageSize=5&quotaId=surabaya&state=completed');
    const page = (await res.json()) as ResponsePage;
    expect(page.total).toBe(12);
    expect(page.items).toHaveLength(5);
  });

  it('exports text that spreadsheets will not run as a formula', async () => {
    const { cookie } = await loginMember();
    await call(cookie, 'POST', `${day}/submit`, { locale: 'en', answers: { ...complete, hardest: '=HYPERLINK("http://evil")' } });
    const csv = await (await call(await loginAdmin('viewer'), 'GET', '/admin/surveys/day/responses.csv')).text();
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});
