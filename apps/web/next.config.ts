import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const config: NextConfig = {
  devIndicators: false,
  transpilePackages: ['@jajak/survey-schema', '@jajak/survey-ui'],
  turbopack: {
    rules: { '*.module.less': { loaders: ['less-loader'], as: '*.module.css' } },
  },
};

export default createNextIntlPlugin('./i18n/request.ts')(config);
