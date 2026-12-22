'use client';

import { useTranslations } from 'next-intl';
import styles from './my-surveys/my-surveys.module.less';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations('error');
  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <div className={styles['empty']}>
        <h1>{t('title')}</h1>
        <p>{t('body')}</p>
        <button type="button" className="button" onClick={reset}>
          {t('retry')}
        </button>
      </div>
    </main>
  );
}
