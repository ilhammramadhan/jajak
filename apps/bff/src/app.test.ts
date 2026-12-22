import type { SurveyDraft } from '@jajak/survey-schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import day from '../../../services/core/src/main/resources/demo/day.json';
import { createApp } from './app';
import { createCore } from './core';
import type { SessionStore } from './session';

/* The Java service is played by `answer` here; its own behaviour is tested in services/core. */

const ORIGIN = 'http://app.test';
let core: Record<string, () => Response>;
let calls: { route: string; body: unknown }[];
let app: ReturnType<typeof createApp>;

const json = (body: unknown, status = 200) => () => Response.json(body, { status });
const down = () => {
  throw new TypeError('fetch failed');
};

function memorySessions(): SessionStore {
  const saved = new Map<string, unknown>();
  return {
    get: (id) => Promise.resolve(saved.get(id) ?? null),
    set: (id, user) => Promise.resolve(void saved.set(id, user)),
    delete: (id) => Promise.resolve(void saved.delete(id)),
  };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  calls = [];
  core = {
    'GET /members/sari': json({ id: 'sari', name: 'Sari' }),
    'GET /surveys': json([]),
  };
  const send = async (input: RequestInfo | URL) => {
    const request = input as Request;
    const { pathname, search } = new URL(request.url);
    const route = `${request.method} ${pathname}${search}`;
    calls.push({ route, body: request.body ? await request.json() : undefined });
    return (core[route] ?? json({ code: 'NOT_FOUND' }, 404))();
  };
  app = createApp({ core: createCore('http://core.test', send), sessions: memorySessions(), origins: [ORIGIN], cronSecret: 'secret' });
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
  return { status: res.status, cookie: cookieOf(res), location: res.headers.get('Location') };
}
async function loginAdmin(role: 'editor' | 'viewer') {
  core['POST /admin-login'] = json({ email: `${role}@jajak.test`, name: 'X', role });
  return cookieOf(await call('', 'POST', '/admin/login', { email: `${role}@jajak.test`, password: 'x' }));
}

const submit = 'POST /open-surveys/day/responses/sari/submit';

describe('public site', () => {
  it('asks for a login before showing a survey', async () => {
    expect((await call('', 'GET', '/web/surveys/day')).status).toBe(401);
  });

  it('refuses writes from another site', async () => {
    const { cookie } = await loginMember();
    const res = await app.request('/api/web/surveys/day/submit', { method: 'POST', headers: { Origin: 'http://evil.test', Cookie: cookie } });
    expect(res.status).toBe(403);
    expect(calls.map((c) => c.route)).not.toContain(submit);
  });

  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/en/../..//evil.test'])('never redirects to %s', async (next) => {
    expect((await loginMember('sari', next)).location).toBe('/en');
  });

  it('only logs in the two demo members without a password', async () => {
    expect((await loginMember('seed-1')).status).toBe(400);
  });

  it('answers for the member in the session, whatever the browser sends', async () => {
    core[submit] = json({ state: 'completed' });
    const { cookie } = await loginMember();
    const res = await call(cookie, 'POST', '/web/surveys/day/submit', { locale: 'en', answers: { a: 1 }, memberId: 'budi' });
    expect(await res.json()).toEqual({ state: 'completed' });
    expect(calls.at(-1)).toEqual({ route: submit, body: { answers: { a: 1 } } });
  });

  it('explains invalid answers in the member’s language', async () => {
    core[submit] = json({ code: 'VALIDATION_FAILED', problems: { screens: { code: 'max', limit: 24 } } }, 422);
    const { cookie } = await loginMember();
    const res = await call(cookie, 'POST', '/web/surveys/day/submit', { locale: 'id', answers: {} });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: 'VALIDATION_FAILED', fieldErrors: { screens: 'Isi 24 atau kurang.' } });
  });

  it('passes on that the member has already answered', async () => {
    core[submit] = json({ code: 'ALREADY_RESPONDED' }, 409);
    const { cookie } = await loginMember();
    const res = await call(cookie, 'POST', '/web/surveys/day/submit', { locale: 'en', answers: {} });
    expect([res.status, await res.json()]).toEqual([409, { code: 'ALREADY_RESPONDED' }]);
  });

  it('forgets the session on logout', async () => {
    const { cookie } = await loginMember();
    expect(await (await call(cookie, 'GET', '/web/me')).json()).toEqual({ id: 'sari', name: 'Sari' });
    await app.request('/api/web/logout', { method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie }, body: new URLSearchParams({ next: '/id' }) });
    expect(await (await call(cookie, 'GET', '/web/me')).json()).toBeNull();
  });
});

describe('when the Java service is down', () => {
  it('tries a read twice, then says to come back later', async () => {
    core['GET /open-surveys'] = down;
    const res = await call('', 'GET', '/web/surveys');
    expect([res.status, await res.json()]).toEqual([503, { code: 'UNAVAILABLE' }]);
    expect(calls).toHaveLength(2);
  });

  it('recovers when the second read works', async () => {
    let tries = 0;
    core['GET /open-surveys'] = () => (++tries === 1 ? down() : Response.json([]));
    expect((await call('', 'GET', '/web/surveys')).status).toBe(200);
  });

  it('never repeats a write', async () => {
    const { cookie } = await loginMember();
    core[submit] = json({}, 500);
    calls = [];
    expect((await call(cookie, 'POST', '/web/surveys/day/submit', { locale: 'en', answers: {} })).status).toBe(503);
    expect(calls).toHaveLength(1);
  });
});

describe('the nightly reset', () => {
  it('only runs for the scheduler', async () => {
    core['POST /demo/reset'] = () => new Response(null, { status: 204 });
    const reset = (headers: Record<string, string>) => app.request('/api/cron/reset-demo', { headers });
    expect((await reset({})).status).toBe(401);
    expect((await reset({ Authorization: 'Bearer undefined' })).status).toBe(401);
    expect(calls).toEqual([]);
    expect((await reset({ Authorization: 'Bearer secret' })).status).toBe(204);
    expect(calls).toHaveLength(1);
  });
});

describe('back office', () => {
  const detail = (draft: unknown) => ({ survey: { id: 'day', title: { en: 'Day', id: 'Hari' } }, draft, revision: 7, hasUnpublishedChanges: true });

  it('needs a login, and an editor for changes', async () => {
    expect((await call('', 'GET', '/admin/surveys')).status).toBe(401);
    const viewer = await loginAdmin('viewer');
    expect((await call(viewer, 'GET', '/admin/surveys')).status).toBe(200);
    expect((await call(viewer, 'POST', '/admin/surveys', { title: 'X' })).status).toBe(403);
    expect((await call(viewer, 'POST', '/admin/surveys/day/publish')).status).toBe(403);
  });

  it('does not accept a member session, even under the admin cookie’s name', async () => {
    const { cookie } = await loginMember();
    expect((await call(cookie, 'GET', '/admin/surveys')).status).toBe(401);
    expect((await call(cookie.replace('jajak_member', 'jajak_admin'), 'GET', '/admin/surveys')).status).toBe(401);
  });

  it('publishes exactly the draft it checked', async () => {
    const editor = await loginAdmin('editor');
    core['GET /surveys/day'] = json(detail(day.draft));
    core['POST /surveys/day/publish'] = json(detail(day.draft));
    expect((await call(editor, 'POST', '/admin/surveys/day/publish')).status).toBe(200);
    expect(calls.at(-1)).toEqual({ route: 'POST /surveys/day/publish', body: { revision: 7 } });
  });

  it('doesn’t publish a survey with problems', async () => {
    const editor = await loginAdmin('editor');
    core['GET /surveys/day'] = json(detail({ ...(day.draft as unknown as SurveyDraft), title: { en: 'Day', id: '' } }));
    const res = await call(editor, 'POST', '/admin/surveys/day/publish');
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: 'INVALID_SURVEY', problems: [{ message: 'Write the survey title in both languages.' }] });
    expect(calls.map((c) => c.route)).not.toContain('POST /surveys/day/publish');
  });

  it('passes filters on to the Java service', async () => {
    const viewer = await loginAdmin('viewer');
    core['GET /surveys/day/responses?page=2&pageSize=5&quotaId=surabaya'] = json({ total: 6, items: [] });
    expect((await call(viewer, 'GET', '/admin/surveys/day/responses?page=2&pageSize=5&quotaId=surabaya')).status).toBe(200);
    expect((await call(viewer, 'GET', '/admin/surveys/day/responses?pageSize=9999')).status).toBe(400);
  });

  it('exports text that spreadsheets will not run as a formula', async () => {
    const answers = { hardest: '=HYPERLINK("http://evil")' };
    core['GET /surveys/day/responses'] = json({ total: 1, items: [{ id: 'R-1', respondent: 'Sari', version: 1, state: 'completed', answers, updatedAt: '' }] });
    core['GET /surveys/day/versions/1'] = json(day.draft);
    const csv = await (await call(await loginAdmin('viewer'), 'GET', '/admin/surveys/day/responses.csv')).text();
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});
