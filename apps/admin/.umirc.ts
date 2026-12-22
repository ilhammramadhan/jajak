import { defineConfig } from '@umijs/max';

export default defineConfig({
  npmClient: 'pnpm',
  title: 'Jajak admin',
  mfsu: false,
  esbuildMinifyIIFE: true,
  // The shared packages are TypeScript source, so they are compiled along with this app.
  extraBabelIncludes: [/packages[\\/]survey-(ui|schema)/],
  antd: {
    // Provides the message API that pages get from App.useApp().
    appConfig: {},
    configProvider: {
      theme: {
        token: {
          colorPrimary: '#d1265a',
          colorInfo: '#7a4fd0',
          colorText: '#2b1a3d',
          // Viewers read the editor through disabled fields, so those stay readable.
          colorTextDisabled: '#6a5b80',
          colorBgLayout: '#f8f6fb',
          borderRadius: 10,
          fontFamily: "'Plus Jakarta Sans', sans-serif",
        },
      },
    },
  },
  access: {},
  initialState: {},
  model: {},
  request: {},
  // Only for the built-in text of Ant Design and Pro Components; the back office is in English.
  locale: { default: 'en-US', baseNavigator: false, antd: true },
  layout: { title: 'jajak', locale: false },
  links: [
    {
      rel: 'stylesheet',
      href: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400..800&display=swap',
    },
  ],
  // Without changeOrigin: it would also rewrite the Origin header, which the BFF checks.
  proxy: { '/api': { target: process.env['BFF_URL'] ?? 'http://localhost:3200' } },
  routes: [
    { path: '/login', component: 'Login', layout: false },
    { path: '/', redirect: '/surveys' },
    { path: '/surveys', name: 'Surveys', component: 'Surveys' },
    { path: '/surveys/:id', component: 'survey', name: 'Survey', hideInMenu: true, parentKeys: ['/surveys'] },
  ],
});
