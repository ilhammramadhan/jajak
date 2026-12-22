import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const config: NextConfig = {
  devIndicators: false,
  transpilePackages: ['@jajak/survey-schema', '@jajak/survey-ui'],
  // Browsers reach the BFF on this site's own address, so its cookies stay first-party.
  rewrites: () =>
    Promise.resolve([{ source: '/api/:path*', destination: `${process.env['BFF_URL'] ?? 'http://localhost:3200'}/api/:path*` }]),
  turbopack: {
    rules: { '*.module.less': { loaders: ['less-loader'], as: '*.module.css' } },
  },
};

export default createNextIntlPlugin('./i18n/request.ts')(config);
