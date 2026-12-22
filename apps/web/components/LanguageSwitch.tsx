'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname } from '@/i18n/routing';
import styles from './LanguageSwitch.module.less';

const names = { en: 'English', id: 'Indonesia' } as const;

export function LanguageSwitch() {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const step = useSearchParams().get('step');
  const current = useLocale();
  const other = current === 'en' ? 'id' : 'en';

  return (
    <Link href={{ pathname, query: step ? { step } : {} }} locale={other} lang={other} className={styles['switch']} aria-label={`${t('language')}: ${other.toUpperCase()}, ${names[other]}`}>
      <span className={styles['short']}>{other.toUpperCase()}</span>
      <span className={styles['full']}>{names[other]}</span>
    </Link>
  );
}
