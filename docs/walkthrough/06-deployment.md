# 6. Deployment

One Vercel project runs all four parts (`vercel.json`). The database is Neon Postgres. Everything runs in Singapore, because one page view makes several trips to the database.

| Address | Goes to |
|---|---|
| `jajak-survey.vercel.app` | the public site (Next.js) |
| `jajak-admin.vercel.app` | the back office (static files from Umi) |
| `/api/*` on both | the BFF (a Vercel Function) |
| no public address | the Java service (a container) |

`/api` sits on the same address as each app, so login cookies are first-party and there is no CORS to set up. Only the BFF has a binding to the Java service, so browsers can't reach it.

## Starting Java quickly

Vercel stops the container when nobody uses it, so a visitor sometimes waits for Java to start. The `Dockerfile` starts the app once during the build and saves the loaded classes (AppCDS). A start on Vercel took 2.6 to 2.8 seconds in the first deployment's logs.

The BFF waits up to 15 seconds for Java, so a cold start is slow and not an error.

## Things to know

- **Connections.** Several copies of the Java service can run at once. Each may open 10 database connections, but keeps only one when idle.
- **Sleeping database.** Neon drops idle connections when it goes to sleep. The BFF has to handle that event, or Node.js stops the process (`apps/bff/src/index.ts`).
- **Public demo.** Anyone can log in as the editor. A scheduled call to `/api/cron/reset-demo` puts the demo data back every night, around 03:00 Jakarta time. It needs a secret that only Vercel sends.
- **Two betas.** Vercel's services and container runtime are both in beta.

## Commands

```sh
npx vercel@latest deploy --prod
npx vercel@latest crons run /api/cron/reset-demo   # put the demo data back now
E2E_WEB_URL=https://jajak-survey.vercel.app E2E_ADMIN_URL=https://jajak-admin.vercel.app pnpm exec playwright test --config e2e
```

The browser tests change the live demo data, so reset it afterwards.
