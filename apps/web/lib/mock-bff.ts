import { dropHiddenAnswers, matchingQuotas, validate } from '@jajak/survey-schema';
import type { Answers, FieldErrors, Locale, SurveyVersion } from '@jajak/survey-schema';
import { cookies } from 'next/headers';
import { surveys } from './sample-surveys';

/*
 * Stand-in for apps/bff while the UI is being built. It keeps everything in memory,
 * but has the BFF's shape: one payload per page, and rules re-checked on submit.
 */

export const MEMBER_COOKIE = 'jajak_member';
export const members = { sari: 'Sari', budi: 'Budi' } as const;
export type MemberId = keyof typeof members;
export type ResponseState = 'in_progress' | 'completed' | 'screened_out';

interface SavedResponse {
  answers: Answers;
  state: ResponseState;
}

export interface SurveyPayload {
  slug: string;
  member: MemberId;
  minutes: number;
  version: SurveyVersion;
  fullQuotaIds: string[];
  answers: Answers;
  state: ResponseState | null;
}

export type SubmitResult =
  | { state: 'completed' | 'screened_out' }
  | { code: 'VALIDATION_FAILED'; fieldErrors: FieldErrors }
  | { code: 'ALREADY_RESPONDED' };

// On globalThis so dev reloads and separate route bundles share one store.
const globalStore = globalThis as typeof globalThis & { jajakResponses?: Map<string, SavedResponse> };
const responses = (globalStore.jajakResponses ??= new Map());
const key = (member: MemberId, slug: string) => `${member}:${slug}`;

export async function currentMember(): Promise<MemberId | null> {
  const value = (await cookies()).get(MEMBER_COOKIE)?.value;
  return value === 'sari' || value === 'budi' ? value : null;
}

const find = (slug: string) => surveys.find((survey) => survey.slug === slug);

export function getSurvey(slug: string, member: MemberId): SurveyPayload | null {
  const survey = find(slug);
  if (!survey) return null;
  const saved = responses.get(key(member, slug));
  const { minutes, version, fullQuotaIds } = survey;
  return { slug, member, minutes, version, fullQuotaIds, answers: saved?.answers ?? {}, state: saved?.state ?? null };
}

export function listSurveys(member: MemberId | null) {
  return surveys.map(({ slug, summary, minutes, version }) => ({
    slug,
    summary,
    minutes,
    title: version.title,
    state: member ? (responses.get(key(member, slug))?.state ?? null) : null,
  }));
}

const isFinal = (saved: SavedResponse | undefined) => saved !== undefined && saved.state !== 'in_progress';

export function saveProgress(slug: string, member: MemberId, answers: Answers): { fullQuotaIds: string[] } | null {
  const survey = find(slug);
  if (!survey) return null;
  if (!isFinal(responses.get(key(member, slug)))) responses.set(key(member, slug), { answers, state: 'in_progress' });
  return { fullQuotaIds: survey.fullQuotaIds };
}

export function submit(slug: string, member: MemberId, answers: Answers, locale: Locale): SubmitResult | null {
  const survey = find(slug);
  if (!survey) return null;
  if (isFinal(responses.get(key(member, slug)))) return { code: 'ALREADY_RESPONDED' };

  const kept = dropHiddenAnswers(survey.version, answers);
  // Quotas come first: someone screened out early hasn't answered everything.
  const full = matchingQuotas(survey.version, kept).some((quota) => survey.fullQuotaIds.includes(quota.id));
  if (!full) {
    const fieldErrors = validate(survey.version, kept, locale);
    if (Object.keys(fieldErrors).length > 0) return { code: 'VALIDATION_FAILED', fieldErrors };
  }
  const state = full ? 'screened_out' : 'completed';
  responses.set(key(member, slug), { answers: kept, state });
  return { state };
}
