import styles from './ProgressBar.module.less';

interface ProgressBarProps {
  answered: number;
  total: number;
  /** Read out by screen readers, e.g. "3 of 9 questions answered". */
  label: string;
}

export function ProgressBar({ answered, total, label }: ProgressBarProps) {
  return (
    <div
      className={styles['bar']}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={answered}
      aria-valuetext={label}
    >
      <div className={styles['fill']} style={{ transform: `translateX(${String((answered / Math.max(total, 1)) * 100 - 100)}%)` }} />
    </div>
  );
}
