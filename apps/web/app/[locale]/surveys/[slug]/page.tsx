import { validateQuestion } from '@jajak/survey-schema';
import type { Answers, SurveyVersion } from '@jajak/survey-schema';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { notFound, redirect } from 'next/navigation';
import { SurveyFlow } from '@/components/SurveyFlow';
import { alternates } from '@/lib/alternates';
import { currentMember, getSurvey, listSurveys } from '@/lib/mock-bff';

type Props = PageProps<'/[locale]/surveys/[slug]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const survey = listSurveys(null).find((s) => s.slug === slug);
  if (!survey) return {};
  return { title: survey.title[locale], description: survey.summary[locale], alternates: alternates(locale, `/surveys/${slug}`) };
}

/** Takes answers chosen on another page from the URL, ignoring anything that isn't a valid option. */
function prefillFrom(query: Record<string, string | string[] | undefined>, version: SurveyVersion): Answers {
  const prefill: Answers = {};
  for (const question of version.pages.flatMap((page) => page.questions)) {
    const value = query[question.id];
    if (question.type === 'single' && typeof value === 'string' && validateQuestion(question, value, 'en') === undefined) {
      prefill[question.id] = value;
    }
  }
  return prefill;
}

export default async function SurveyPage({ params, searchParams }: Props) {
  const [{ slug }, query, locale, member] = await Promise.all([params, searchParams, getLocale(), currentMember()]);
  if (!listSurveys(null).some((s) => s.slug === slug)) notFound();

  if (!member) {
    const pairs = Object.entries(query).filter((pair): pair is [string, string] => typeof pair[1] === 'string');
    const search = pairs.length > 0 ? `?${new URLSearchParams(pairs).toString()}` : '';
    redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/surveys/${slug}${search}`)}`);
  }

  const survey = getSurvey(slug, member);
  if (!survey) notFound();
  const step = typeof query['step'] === 'string' ? query['step'] : undefined;
  const nextSurvey = listSurveys(member).find((s) => s.slug !== slug && (s.state === null || s.state === 'in_progress'));
  return <SurveyFlow survey={survey} prefill={prefillFrom(query, survey.version)} step={step} nextSurvey={nextSurvey} />;
}
