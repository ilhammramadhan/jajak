import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { PickCards } from '@/components/PickCards';
import { SnackDrawing } from '@/components/SnackDrawing';
import { alternates } from '@/lib/alternates';
import styles from '../../home.module.less';

// Each ID is an answer to the survey's first question.
const snacks = [
  { id: 'fruit', tint: 'var(--mint)' },
  { id: 'fried', tint: 'var(--sun)' },
  { id: 'biscuit', tint: 'var(--rose)' },
  { id: 'none', tint: 'var(--sky)' },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaign');
  return { title: t('title'), description: t('intro'), alternates: alternates(await getLocale(), '/campaign/snack-box') };
}

export default async function SnackBoxCampaign() {
  const t = await getTranslations('campaign');

  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <PickCards
        title={t('title')}
        intro={t('intro')}
        label={t('label')}
        slug="snack-box"
        question="snack"
        cards={snacks.map(({ id, tint }) => ({ id, tint, label: t(`snacks.${id}`), art: <SnackDrawing snack={id} /> }))}
      />
    </main>
  );
}
