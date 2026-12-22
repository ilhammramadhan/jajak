'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import styles from './my-surveys/my-surveys.module.less';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations('error');
  const router = useRouter();
  const [retrying, startRetry] = useTransition();

  // reset() alone redraws the failed result; refresh() asks the server again.
  const retry = () => {
    startRetry(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <div className={styles['empty']}>
        <h1>{t('title')}</h1>
        <p>{t('body')}</p>
        <button type="button" className="button" onClick={retry} disabled={retrying}>
          {t('retry')}
        </button>
      </div>
    </main>
  );
}
