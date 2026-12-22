import { serve } from '@hono/node-server';
import { createApp } from './app';

const origins = process.env['APP_ORIGINS'] ?? 'http://localhost:3000,http://localhost:3100';
const port = Number(process.env['PORT'] ?? 3200);

serve({ fetch: createApp(origins.split(',')).fetch, port }, () => {
  console.log(`BFF listening on http://localhost:${String(port)}`);
});
