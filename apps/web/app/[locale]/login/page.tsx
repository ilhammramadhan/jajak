import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import styles from './login.module.less';

const demoMembers = [
  { id: 'sari', name: 'Sari' },
  { id: 'budi', name: 'Budi' },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login');
  return { title: t('title'), robots: { index: false } };
}

export default async function LoginPage({ searchParams }: PageProps<'/[locale]/login'>) {
  const t = await getTranslations('login');
  const locale = await getLocale();
  const { next } = await searchParams;

  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <form action="/api/web/login" method="post">
        <input type="hidden" name="next" value={typeof next === 'string' ? next : `/${locale}`} />
        <p>{t('demo')}</p>
        {demoMembers.map(({ id, name }) => (
          <button key={id} type="submit" name="member" value={id}>
            <strong>{t('as', { name })}</strong>
            <span>{t(id)}</span>
          </button>
        ))}
      </form>
    </main>
  );
}
