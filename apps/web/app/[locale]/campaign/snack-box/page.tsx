import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { PickCards } from '@/components/PickCards';
import { SnackDrawing } from '@/components/SnackDrawing';
import { alternates } from '@/lib/alternates';
import { surveys } from '@/lib/sample-surveys';
import styles from '../../home.module.less';

const tints: Record<string, string> = { fruit: 'var(--mint)', fried: 'var(--sun)', biscuit: 'var(--rose)', none: 'var(--sky)' };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaign');
  return { title: t('title'), description: t('intro'), alternates: alternates(await getLocale(), '/campaign/snack-box') };
}

export default async function SnackBoxCampaign() {
  const t = await getTranslations('campaign');
  const locale = await getLocale();
  const question = surveys.find((s) => s.slug === 'snack-box')?.version.pages[0]?.questions[0];
  if (!question?.options) notFound();

  return (
    <main id="content" className={`wrap ${styles['main'] ?? ''}`}>
      <PickCards
        title={t('title')}
        intro={t('intro')}
        label={t('label')}
        slug="snack-box"
        question={question.id}
        cards={question.options.map(({ id, label }) => ({
          id,
          label: label[locale],
          tint: tints[id] ?? 'var(--lilac)',
          art: <SnackDrawing snack={id} />,
        }))}
      />
    </main>
  );
}
