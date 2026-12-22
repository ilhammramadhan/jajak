import { answersSchema, findSurveyProblems, LOCALES, problemText, surveyDraftSchema } from '@jajak/survey-schema';
import type {
  AdminSurvey,
  AdminSurveyRow,
  AdminUser,
  AnswerProblem,
  Member,
  ResponsePage,
  SubmitResult,
  SurveyDraft,
  SurveyListItem,
  SurveyPayload,
  SurveyVersion,
} from '@jajak/survey-schema';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import type { Core } from './core';
import type { components } from './core-api';
import { toCsv } from './csv';
import { Sessions } from './session';
import type { SessionStore } from './session';

// The login page offers these two, without a password.
const demoMembers = z.enum(['sari', 'budi']);

const progressBody = z.object({ answers: answersSchema });
const submitBody = z.object({ answers: answersSchema, locale: z.enum(LOCALES) });
const loginBody = z.object({ email: z.string(), password: z.string() });
const createBody = z.object({ title: z.string().trim().min(1).max(120) });
const responsesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  state: z.enum(['in_progress', 'completed', 'screened_out']).exactOptional(),
  quotaId: z.string().exactOptional(),
});

function fail(status: ContentfulStatusCode, code: string): never {
  throw new HTTPException(status, { res: Response.json({ code }, { status }) });
}

async function readBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : fail(400, 'BAD_REQUEST');
}

/** An error from the Java service, sent as problem+json. */
interface CoreProblem {
  code?: string;
  problems?: Record<string, AnswerProblem>;
}
type CoreResult<T> = Promise<{ data?: T; error?: unknown; response: Response }>;

/** No answer, or a crash, means "try again later". Anything else has a code the apps understand. */
async function ask<T>(call: CoreResult<T>): Promise<{ data: T } | { status: ContentfulStatusCode; problem: CoreProblem }> {
  const { data, error, response } = await call.catch((e: unknown) => {
    console.error('The core service did not answer:', e);
    return fail(503, 'UNAVAILABLE');
  });
  if (response.ok) return { data: data as T };
  if (response.status >= 500) {
    console.error('The core service failed:', response.status, error);
    fail(503, 'UNAVAILABLE');
  }
  return { status: response.status as ContentfulStatusCode, problem: (error ?? {}) as CoreProblem };
}

async function get<T>(call: CoreResult<T>): Promise<T> {
  const result = await ask(call);
  return 'data' in result ? result.data : fail(result.status, result.problem.code ?? 'BAD_REQUEST');
}

const toAdminSurvey = ({ survey, draft, hasUnpublishedChanges }: components['schemas']['SurveyDetail']) =>
  ({ ...survey, draft, hasUnpublishedChanges }) as unknown as AdminSurvey;

interface AppOptions {
  core: Core;
  sessions: SessionStore;
  /** The addresses of our own apps. */
  origins: string[];
  /** Vercel sends this with its scheduled calls. Without one, nobody can reset the demo. */
  cronSecret?: string | undefined;
}

export function createApp({ core, sessions, origins, cronSecret }: AppOptions) {
  const memberSessions = new Sessions<Member>(sessions, 'jajak_member');
  const adminSessions = new Sessions<AdminUser>(sessions, 'jajak_admin');

  const app = new Hono().basePath('/api');

  // Browsers always send Origin on writes, so another site can't act as a logged-in user.
  app.use(async (c, next) => {
    const isWrite = !['GET', 'HEAD'].includes(c.req.method);
    if (isWrite && !origins.includes(c.req.header('Origin') ?? '')) fail(403, 'BAD_ORIGIN');
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return c.json({ code: 'INTERNAL' }, 500);
  });

  app.get('/cron/reset-demo', async (c) => {
    if (!cronSecret || c.req.header('Authorization') !== `Bearer ${cronSecret}`) fail(401, 'UNAUTHENTICATED');
    await get(core.POST('/demo/reset'));
    return c.body(null, 204);
  });

  // Public site

  const requireMember = createMiddleware<{ Variables: { member: Member } }>(async (c, next) => {
    c.set('member', (await memberSessions.user(c)) ?? fail(401, 'UNAUTHENTICATED'));
    await next();
  });

  app.get('/web/me', async (c) => c.json(await memberSessions.user(c)));
  app.get('/web/surveys', async (c) => {
    const member = await memberSessions.user(c);
    const surveys = await get(core.GET('/open-surveys', { params: { query: member ? { memberId: member.id } : {} } }));
    return c.json(surveys as unknown as SurveyListItem[]);
  });

  // Plain form posts, so logging in works before any JavaScript has loaded.
  app.post('/web/login', async (c) => {
    const form = await c.req.formData();
    const id = demoMembers.safeParse(form.get('member')).data ?? fail(400, 'BAD_REQUEST');
    await memberSessions.start(c, await get(core.GET('/members/{id}', { params: { path: { id } } })));
    return c.redirect(ownPage(form.get('next')), 303);
  });
  app.post('/web/logout', async (c) => {
    await memberSessions.end(c);
    return c.redirect(ownPage((await c.req.formData()).get('next')), 303);
  });

  app.get('/web/surveys/:slug', requireMember, async (c) => {
    const member = c.get('member');
    const params = { path: { slug: c.req.param('slug') }, query: { memberId: member.id } };
    const page = await get(core.GET('/open-surveys/{slug}', { params }));
    return c.json({ ...page, member } as unknown as SurveyPayload);
  });
  app.put('/web/surveys/:slug/progress', requireMember, async (c) => {
    const body = await readBody(c, progressBody);
    const params = { path: { slug: c.req.param('slug'), memberId: c.get('member').id } };
    return c.json(await get(core.PUT('/open-surveys/{slug}/responses/{memberId}', { params, body })));
  });
  app.post('/web/surveys/:slug/submit', requireMember, async (c) => {
    const { answers, locale } = await readBody(c, submitBody);
    const params = { path: { slug: c.req.param('slug'), memberId: c.get('member').id } };
    const result = await ask(core.POST('/open-surveys/{slug}/responses/{memberId}/submit', { params, body: { answers } }));
    if ('data' in result) return c.json(result.data as SubmitResult);
    const { code, problems } = result.problem;
    if (code === 'VALIDATION_FAILED' && problems) {
      const fieldErrors = Object.fromEntries(Object.entries(problems).map(([id, problem]) => [id, problemText(problem, locale)]));
      return c.json<SubmitResult>({ code, fieldErrors }, 422);
    }
    return fail(result.status, code ?? 'BAD_REQUEST');
  });

  // Back office

  app.post('/admin/login', async (c) => {
    const user = await get(core.POST('/admin-login', { body: await readBody(c, loginBody) }));
    await adminSessions.start(c, user);
    return c.json(user);
  });
  app.post('/admin/logout', async (c) => {
    await adminSessions.end(c);
    return c.json(null);
  });
  app.get('/admin/me', async (c) => c.json(await adminSessions.user(c)));

  app.use('/admin/surveys/*', async (c, next) => {
    const user = (await adminSessions.user(c)) ?? fail(401, 'UNAUTHENTICATED');
    if (c.req.method !== 'GET' && user.role !== 'editor') fail(403, 'READ_ONLY');
    await next();
  });

  const pathId = (c: Context) => ({ path: { id: c.req.param('id') ?? '' } });
  const getSurvey = async (c: Context) => get(core.GET('/surveys/{id}', { params: pathId(c) }));

  app.get('/admin/surveys', async (c) => c.json((await get(core.GET('/surveys'))) as unknown as AdminSurveyRow[]));
  app.post('/admin/surveys', async (c) => {
    const { title } = await readBody(c, createBody);
    const body = { title, draft: { ...blankDraft(title) } };
    return c.json(toAdminSurvey(await get(core.POST('/surveys', { body }))), 201);
  });
  app.get('/admin/surveys/:id', async (c) => c.json(toAdminSurvey(await getSurvey(c))));
  app.put('/admin/surveys/:id/draft', async (c) => {
    const body = { ...(await readBody(c, surveyDraftSchema)) };
    return c.json(toAdminSurvey(await get(core.PUT('/surveys/{id}/draft', { params: pathId(c), body }))));
  });
  app.post('/admin/surveys/:id/publish', async (c) => {
    const { draft, revision } = await getSurvey(c);
    const problems = findSurveyProblems(draft as unknown as SurveyDraft);
    if (problems.length > 0) return c.json({ code: 'INVALID_SURVEY', problems }, 422);
    // The revision stops a draft saved since this check from going live unchecked.
    return c.json(toAdminSurvey(await get(core.POST('/surveys/{id}/publish', { params: pathId(c), body: { revision } }))));
  });
  app.post('/admin/surveys/:id/close', async (c) =>
    c.json(toAdminSurvey(await get(core.POST('/surveys/{id}/close', { params: pathId(c) })))),
  );

  const getVersion = async (id: string, version: number) =>
    (await get(core.GET('/surveys/{id}/versions/{version}', { params: { path: { id, version } } }))) as unknown as SurveyVersion;

  app.get('/admin/surveys/:id/versions/:version{[0-9]+}', async (c) =>
    c.json(await getVersion(c.req.param('id'), Number(c.req.param('version')))),
  );
  app.get('/admin/surveys/:id/responses', async (c) => {
    const { data: query } = responsesQuery.safeParse(c.req.query());
    if (!query) return fail(400, 'BAD_REQUEST');
    return c.json(await get(core.GET('/surveys/{id}/responses', { params: { ...pathId(c), query } })));
  });
  app.get('/admin/surveys/:id/responses.csv', async (c) => {
    const id = c.req.param('id');
    const { items } = (await get(core.GET('/surveys/{id}/responses', { params: pathId(c) }))) as unknown as ResponsePage;
    const versions = await Promise.all([...new Set(items.map((r) => r.version))].map((version) => getVersion(id, version)));
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', 'attachment; filename="responses.csv"');
    // The mark at the start makes Excel read accented letters correctly.
    return c.body(`\uFEFF${toCsv(items, versions)}`);
  });

  return app;
}

function blankDraft(title: string): SurveyDraft {
  const blank = { en: '', id: '' };
  const pages = [{ id: 'page-1', questions: [] }];
  return { title: { en: title, id: '' }, summary: blank, intro: blank, minutes: 2, pages, quotas: [] };
}

/** Only ever send people back to one of our own pages. */
function ownPage(next: FormDataEntryValue | null): string {
  return typeof next === 'string' && /^\/(en|id)(\/[\w\-/?=&]*)?$/.test(next) ? next : '/en';
}
