import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import styles from './my-surveys/my-surveys.module.less';

export default function NotFound() {
  const t = useTranslations();
  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <div className={styles['empty']}>
        <h1>{t('notFound.title')}</h1>
        <p>{t('notFound.body')}</p>
        <Link href="/" className="button">
          {t('survey.otherSurveys')}
        </Link>
      </div>
    </main>
  );
}
