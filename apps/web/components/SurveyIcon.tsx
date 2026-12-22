import styles from './SurveyIcon.module.less';

/** A small picture for a survey. Surveys without their own get the plain checklist. */
export function SurveyIcon({ slug }: { slug: string }) {
  if (slug === 'a-day-with-your-child') {
    return (
      <span className={styles['icon']} style={{ background: 'var(--sun)' }}>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="7" fill="#ef8420" />
          <path
            d="M16 3v3M16 26v3M3 16h3M26 16h3M7 7l2 2M23 23l2 2M7 25l2-2M23 9l2-2"
            stroke="#ef8420"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  if (slug === 'snack-box') {
    return (
      <span className={styles['icon']} style={{ background: 'var(--mint)' }}>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 10c-4-4-11-1-11 6s5 12 8 12c1.500 0 2-.8 3-.8s1.500.8 3 .8c3 0 8-5 8-12s-7-10-11-6z" fill="#e5406f" />
          <path d="M16 9c0-3 2-5 5-6" stroke="#3d8f79" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      </span>
    );
  }
  return (
    <span className={styles['icon']} style={{ background: 'var(--lilac)' }}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="m6 10 2.500 2.500L13 8M6 21l2.500 2.500L13 19M17 11h9M17 22h9" stroke="#7a4fd0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </span>
  );
}
