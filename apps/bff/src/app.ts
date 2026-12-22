import { answersSchema, LOCALES, surveyDraftSchema } from '@jajak/survey-schema';
import type { AdminUser, Member, SubmitResult } from '@jajak/survey-schema';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { toCsv } from './csv';
import { Sessions } from './session';
import { Store } from './store';

// Demo accounts, shown on the login pages on purpose.
const members: Member[] = [
  { id: 'sari', name: 'Sari' },
  { id: 'budi', name: 'Budi' },
];
const admins: (AdminUser & { password: string })[] = [
  { email: 'editor@jajak.test', name: 'Rina', role: 'editor', password: 'demo1234' },
  { email: 'viewer@jajak.test', name: 'Tono', role: 'viewer', password: 'demo1234' },
];

const progressBody = z.object({ answers: answersSchema });
const submitBody = z.object({ answers: answersSchema, locale: z.enum(LOCALES) });
const loginBody = z.object({ email: z.string(), password: z.string() });
const createBody = z.object({ title: z.string().trim().min(1).max(120) });
const responsesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  state: z.enum(['in_progress', 'completed', 'screened_out']).optional(),
  quotaId: z.string().optional(),
});

function fail(status: 400 | 401 | 403 | 404 | 409, code: string): never {
  throw new HTTPException(status, { res: Response.json({ code }, { status }) });
}

async function readBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : fail(400, 'BAD_REQUEST');
}

export function createApp(allowedOrigins: string[]) {
  const store = new Store();
  const memberSessions = new Sessions<Member>('jajak_member');
  const adminSessions = new Sessions<AdminUser>('jajak_admin');

  const app = new Hono().basePath('/api');

  // Browsers always send Origin on writes, so another site can't act as a logged-in user.
  app.use(async (c, next) => {
    const isWrite = !['GET', 'HEAD'].includes(c.req.method);
    if (isWrite && !allowedOrigins.includes(c.req.header('Origin') ?? '')) fail(403, 'BAD_ORIGIN');
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return c.json({ code: 'INTERNAL' }, 500);
  });

  // Public site

  const requireMember = createMiddleware<{ Variables: { member: Member } }>(async (c, next) => {
    c.set('member', memberSessions.user(c) ?? fail(401, 'UNAUTHENTICATED'));
    await next();
  });

  app.get('/web/me', (c) => c.json(memberSessions.user(c)));
  app.get('/web/surveys', (c) => c.json(store.listOpen(memberSessions.user(c))));

  // Plain form posts, so logging in works before any JavaScript has loaded.
  app.post('/web/login', async (c) => {
    const form = await c.req.formData();
    const member = members.find((m) => m.id === form.get('member')) ?? fail(400, 'BAD_REQUEST');
    memberSessions.start(c, member);
    return c.redirect(ownPage(form.get('next')), 303);
  });
  app.post('/web/logout', async (c) => {
    memberSessions.end(c);
    return c.redirect(ownPage((await c.req.formData()).get('next')), 303);
  });

  app.get('/web/surveys/:slug', requireMember, (c) =>
    c.json(store.getOpen(c.req.param('slug'), c.get('member')) ?? fail(404, 'NOT_FOUND')),
  );
  app.put('/web/surveys/:slug/progress', requireMember, async (c) => {
    const { answers } = await readBody(c, progressBody);
    return c.json(store.saveProgress(c.req.param('slug'), c.get('member'), answers) ?? fail(404, 'NOT_FOUND'));
  });
  app.post('/web/surveys/:slug/submit', requireMember, async (c) => {
    const { answers, locale } = await readBody(c, submitBody);
    const outcome = store.submit(c.req.param('slug'), c.get('member'), answers, locale) ?? fail(404, 'NOT_FOUND');
    if (outcome.kind === 'saved') return c.json<SubmitResult>({ state: outcome.state });
    if (outcome.kind === 'invalid') {
      return c.json<SubmitResult>({ code: 'VALIDATION_FAILED', fieldErrors: outcome.fieldErrors }, 422);
    }
    return c.json<SubmitResult>({ code: 'ALREADY_RESPONDED' }, 409);
  });

  // Back office

  app.post('/admin/login', async (c) => {
    const { email, password } = await readBody(c, loginBody);
    const found = admins.find((a) => a.email === email.trim().toLowerCase() && a.password === password) ?? fail(401, 'BAD_LOGIN');
    const user: AdminUser = { email: found.email, name: found.name, role: found.role };
    adminSessions.start(c, user);
    return c.json(user);
  });
  app.post('/admin/logout', (c) => {
    adminSessions.end(c);
    return c.json(null);
  });
  app.get('/admin/me', (c) => c.json(adminSessions.user(c)));

  app.use('/admin/surveys/*', async (c, next) => {
    const user = adminSessions.user(c) ?? fail(401, 'UNAUTHENTICATED');
    if (c.req.method !== 'GET' && user.role !== 'editor') fail(403, 'READ_ONLY');
    await next();
  });

  app.get('/admin/surveys', (c) => c.json(store.listAll()));
  app.post('/admin/surveys', async (c) => c.json(store.create((await readBody(c, createBody)).title), 201));
  app.get('/admin/surveys/:id', (c) => c.json(store.get(c.req.param('id')) ?? fail(404, 'NOT_FOUND')));
  app.put('/admin/surveys/:id/draft', async (c) => {
    const draft = await readBody(c, surveyDraftSchema);
    return c.json(store.saveDraft(c.req.param('id'), draft) ?? fail(404, 'NOT_FOUND'));
  });
  app.post('/admin/surveys/:id/publish', (c) => {
    const problems = store.publish(c.req.param('id')) ?? fail(404, 'NOT_FOUND');
    if (problems.length > 0) return c.json({ code: 'INVALID_SURVEY', problems }, 422);
    return c.json(store.get(c.req.param('id')));
  });
  app.post('/admin/surveys/:id/close', (c) => c.json(store.close(c.req.param('id')) ?? fail(409, 'NOT_PUBLISHED')));
  app.get('/admin/surveys/:id/versions/:version', (c) =>
    c.json(store.getVersion(c.req.param('id'), Number(c.req.param('version'))) ?? fail(404, 'NOT_FOUND')),
  );
  app.get('/admin/surveys/:id/responses', (c) => {
    const query = responsesQuery.safeParse(c.req.query());
    if (!query.success) fail(400, 'BAD_REQUEST');
    const { page, pageSize, ...filter } = query.data;
    return c.json(store.listResponses(c.req.param('id'), filter, page, pageSize) ?? fail(404, 'NOT_FOUND'));
  });
  app.get('/admin/surveys/:id/responses.csv', (c) => {
    const id = c.req.param('id');
    const rows = store.listResponses(id, {}) ?? fail(404, 'NOT_FOUND');
    const versions = [...new Set(rows.items.map((r) => r.version))].flatMap((v) => store.getVersion(id, v) ?? []);
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', 'attachment; filename="responses.csv"');
    // The mark at the start makes Excel read accented letters correctly.
    return c.body(`\uFEFF${toCsv(rows.items, versions)}`);
  });

  return app;
}

/** Only ever send people back to one of our own pages. */
function ownPage(next: FormDataEntryValue | null): string {
  return typeof next === 'string' && /^\/(en|id)(\/[\w\-/?=&]*)?$/.test(next) ? next : '/en';
}
