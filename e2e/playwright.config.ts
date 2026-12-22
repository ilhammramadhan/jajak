import { defineConfig, devices } from '@playwright/test';

const ports = { web: 4000, admin: 4100, bff: 4200, core: 4300 };
const url = (app: keyof typeof ports) => `http://localhost:${String(ports[app])}`;
const DB = 'jajak_e2e';

// Set both to test a site that is already running, such as the live one. Its data does change.
const live = process.env['E2E_WEB_URL'];

/** The whole system: production builds of both apps, the BFF, Java and a fresh Postgres database. */
export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  // The tests share one database, so they run one at a time.
  workers: 1,
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
  use: { baseURL: live ?? url('web'), trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: devices['Pixel 7'], testIgnore: /admin/ },
  ],
  webServer: live ? [] : [
    {
      name: 'core',
      command: `dropdb --if-exists --force ${DB} && createdb ${DB} && ./gradlew bootRun`,
      cwd: '../services/core',
      env: { PORT: String(ports.core), DATABASE_URL: `jdbc:postgresql://localhost:5432/${DB}` },
      url: `http://127.0.0.1:${String(ports.core)}/open-surveys`,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
      timeout: 120_000,
    },
    {
      name: 'bff',
      command: 'pnpm start',
      cwd: '../apps/bff',
      env: {
        NODE_ENV: 'production',
        PORT: String(ports.bff),
        CORE_URL: `http://127.0.0.1:${String(ports.core)}`,
        SESSION_DATABASE_URL: `postgres://localhost:5432/${DB}`,
        APP_ORIGINS: `${url('web')},${url('admin')}`,
      },
      url: `${url('bff')}/api/web/surveys`,
    },
    {
      name: 'web',
      command: `pnpm exec next start --port ${String(ports.web)}`,
      cwd: '../apps/web',
      env: { BFF_URL: url('bff') },
      url: `${url('web')}/en`,
    },
    {
      name: 'admin',
      command: `pnpm exec max preview --port ${String(ports.admin)}`,
      cwd: '../apps/admin',
      env: { BFF_URL: url('bff') },
      url: url('admin'),
    },
  ],
});
