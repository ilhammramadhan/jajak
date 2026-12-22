import type { Member, SurveyListItem, SurveyPayload } from '@jajak/survey-schema';
import { cookies } from 'next/headers';
import { cache } from 'react';

const BFF_URL = process.env['BFF_URL'] ?? 'http://localhost:3200';
// Longer than the BFF's own two tries.
const TIMEOUT_MS = 32_000;

/** Calls the BFF as the current visitor. Null means not logged in, or not found. */
async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(new URL(`/api/web${path}`, BFF_URL), {
    headers: { Cookie: (await cookies()).toString() },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 404) return null;
  if (!res.ok) throw new Error(`The BFF answered ${String(res.status)} for ${path}`);
  return (await res.json()) as T;
}

// Cached per request: the header, the page and its metadata often ask for the same thing.
export const currentMember = cache(() => get<Member>('/me'));
export const listSurveys = cache(async () => (await get<SurveyListItem[]>('/surveys')) ?? []);
export const getSurvey = (slug: string) => get<SurveyPayload>(`/surveys/${encodeURIComponent(slug)}`);
