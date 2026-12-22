import type { Locale } from '@jajak/survey-schema';

/** hreflang links for a path that exists in both languages. */
export const alternates = (locale: Locale, path: string) => ({
  canonical: `/${locale}${path}`,
  languages: { en: `/en${path}`, id: `/id${path}` },
});
