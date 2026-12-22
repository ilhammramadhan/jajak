import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { routing } from '@/i18n/routing';
import '../globals.css';

const font = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-body' });

export const viewport: Viewport = { themeColor: '#ffffff', viewportFit: 'cover' };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    metadataBase: new URL(process.env['SITE_URL'] ?? 'http://localhost:3000'),
    title: { default: t('title'), template: '%s | Jajak' },
    description: t('description'),
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations('nav');

  return (
    <html lang={locale} className={font.variable}>
      <body>
        <a href="#content" className="skip">
          {t('skip')}
        </a>
        <NextIntlClientProvider>
          <Header />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
