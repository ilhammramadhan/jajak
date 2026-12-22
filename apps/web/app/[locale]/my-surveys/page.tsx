import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { SurveyList } from '@/components/SurveyList';
import { Link } from '@/i18n/routing';
import { currentMember, listSurveys } from '@/lib/bff';
import styles from './my-surveys.module.less';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('mySurveys');
  return { title: t('title'), robots: { index: false } };
}

export default async function MySurveysPage() {
  const t = await getTranslations();
  if (!(await currentMember())) redirect(`/${await getLocale()}/login?next=${encodeURIComponent(`/${await getLocale()}/my-surveys`)}`);
  const started = (await listSurveys()).filter((survey) => survey.state !== null);

  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <h1>{t('mySurveys.title')}</h1>
      {started.length > 0 ? (
        <SurveyList surveys={started} />
      ) : (
        <div className={styles['empty']}>
          <h2>{t('mySurveys.emptyTitle')}</h2>
          <p>{t('mySurveys.emptyBody')}</p>
          <Link href="/" className="button">
            {t('survey.otherSurveys')}
          </Link>
        </div>
      )}
    </main>
  );
}
