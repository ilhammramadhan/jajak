import type { ReactNode } from 'react';
import { Link } from '@/i18n/routing';
import styles from './PickCards.module.less';

interface PickCardsProps {
  title: string;
  intro: string;
  label: string;
  /** The survey that opens, and the question each card answers. */
  slug: string;
  question: string;
  cards: { id: string; label: string; tint: string; art: ReactNode }[];
}

/** A page opener that is itself the first question: picking a card starts the survey. */
export function PickCards({ title, intro, label, slug, question, cards }: PickCardsProps) {
  return (
    <section className={styles['panel']}>
      <h1>{title}</h1>
      <p>{intro}</p>
      <nav aria-label={label}>
        <ul>
          {cards.map((card) => (
            <li key={card.id}>
              <Link href={{ pathname: `/surveys/${slug}`, query: { [question]: card.id } }}>
                <span className={styles['art']} style={{ background: card.tint }}>
                  {card.art}
                </span>
                <span className={styles['label']}>{card.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
