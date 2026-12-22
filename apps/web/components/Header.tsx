import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/routing';
import { currentMember } from '@/lib/bff';
import styles from './Header.module.less';
import { LanguageSwitch } from './LanguageSwitch';

export async function Header() {
  const t = await getTranslations('nav');
  const locale = await getLocale();
  const member = await currentMember();

  return (
    <header className={styles['header']}>
      <Link href="/" className={styles['logo']} aria-label={t('home')} translate="no">
        jajak
      </Link>
      <nav className={styles['nav']}>
        {member ? (
          <>
            <Link href="/my-surveys">{t('mySurveys')}</Link>
            <form action="/api/web/logout" method="post">
              <input type="hidden" name="next" value={`/${locale}`} />
              <button type="submit" className="link" title={member.name}>
                {t('logout')}
              </button>
            </form>
          </>
        ) : (
          <Link href="/login">{t('login')}</Link>
        )}
        <LanguageSwitch />
      </nav>
    </header>
  );
}
