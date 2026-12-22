import type { I18n } from '@jajak/survey-schema';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import type { ResponseState } from '@/lib/mock-bff';
import { SurveyIcon } from './SurveyIcon';
import styles from './SurveyList.module.less';

interface SurveyListProps {
  surveys: { slug: string; title: I18n; summary: I18n; minutes: number; state: ResponseState | null }[];
}

export function SurveyList({ surveys }: SurveyListProps) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ul className={styles['list']}>
      {surveys.map(({ slug, title, summary, minutes, state }) => (
        <li key={slug}>
          <SurveyIcon slug={slug} />
          <div>
            <h3>{title[locale]}</h3>
            <p>{summary[locale]}</p>
            <p className={styles['note']}>{state ? t(`mySurveys.${state}`) : t('home.minutes', { count: minutes })}</p>
          </div>
          {(state === null || state === 'in_progress') && (
            <Link href={`/surveys/${slug}`} className="button button-quiet">
              {state ? t('home.resume') : t('home.start')}
              <span className={styles['hidden']}>: {title[locale]}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
