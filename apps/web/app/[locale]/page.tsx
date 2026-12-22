import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { ChildFace } from '@/components/ChildFace';
import { PickCards } from '@/components/PickCards';
import { SurveyList } from '@/components/SurveyList';
import { alternates } from '@/lib/alternates';
import { currentMember, listSurveys } from '@/lib/mock-bff';
import styles from './home.module.less';

const ages = [
  { id: 'baby', tint: 'var(--rose)' },
  { id: 'toddler', tint: 'var(--sun)' },
  { id: 'preschool', tint: 'var(--mint)' },
  { id: 'school', tint: 'var(--sky)' },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: alternates(await getLocale(), '') };
}

export default async function HomePage() {
  const t = await getTranslations('home');
  const surveys = listSurveys(await currentMember());

  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <PickCards
        title={t('title')}
        intro={t('intro')}
        label={t('chartLabel')}
        slug="a-day-with-your-child"
        question="childAge"
        cards={ages.map(({ id, tint }) => ({ id, tint, label: t(`ages.${id}`), art: <ChildFace age={id} /> }))}
      />
      <section className={styles['list']}>
        <h2>{t('listTitle')}</h2>
        <SurveyList surveys={surveys} />
      </section>
    </main>
  );
}
