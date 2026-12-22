import { LOCALES } from '@jajak/survey-schema';
import { createNavigation } from 'next-intl/navigation';
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({ locales: LOCALES, defaultLocale: 'en' });
export const { Link, usePathname, useRouter } = createNavigation(routing);
