import { Pool } from 'pg';
import { createApp } from './app';
import { createCore } from './core';
import { createSessionStore } from './session';

const env = process.env;

const db = new Pool({ connectionString: env['SESSION_DATABASE_URL'] ?? 'postgres://localhost:5432/jajak' });
// A sleeping database drops idle connections. The pool opens new ones, but without this the process would stop.
db.on('error', (error) => {
  console.error('Lost an idle database connection:', error.message);
});

export default createApp({
  core: createCore(env['CORE_URL'] ?? 'http://127.0.0.1:3300'),
  sessions: await createSessionStore(db),
  origins: (env['APP_ORIGINS'] ?? 'http://localhost:3000,http://localhost:3100').split(','),
  cronSecret: env['CRON_SECRET'],
});
