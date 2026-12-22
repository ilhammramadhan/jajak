import { serve } from '@hono/node-server';
import app from './index';

const port = Number(process.env['PORT'] ?? 3200);

serve({ fetch: app.fetch, port }, () => {
  console.log(`BFF listening on http://localhost:${String(port)}`);
});
