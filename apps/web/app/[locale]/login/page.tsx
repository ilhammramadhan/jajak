import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { members } from '@/lib/mock-bff';
import { login } from '@/lib/session';
import styles from './login.module.less';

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
      <form action={login}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="next" value={typeof next === 'string' ? next : ''} />
        <p>{t('demo')}</p>
        {(['sari', 'budi'] as const).map((id) => (
          <button key={id} type="submit" name="member" value={id}>
            <strong>{t('as', { name: members[id] })}</strong>
            <span>{t(id)}</span>
          </button>
        ))}
      </form>
    </main>
  );
}
