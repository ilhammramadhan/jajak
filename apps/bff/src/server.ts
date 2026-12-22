import { serve } from '@hono/node-server';
import { Pool } from 'pg';
import { createApp } from './app';
import { createCore } from './core';
import { createSessionStore } from './session';

const env = process.env;
const port = Number(env['PORT'] ?? 3200);

const app = createApp({
  core: createCore(env['CORE_URL'] ?? 'http://127.0.0.1:3300'),
  sessions: await createSessionStore(new Pool({ connectionString: env['SESSION_DATABASE_URL'] ?? 'postgres://localhost:5432/jajak' })),
  origins: (env['APP_ORIGINS'] ?? 'http://localhost:3000,http://localhost:3100').split(','),
});

serve({ fetch: app.fetch, port }, () => {
  console.log(`BFF listening on http://localhost:${String(port)}`);
});
