import type { Answers, Locale } from '@jajak/survey-schema';
import type { SubmitResult } from './mock-bff';

const url = (slug: string, action: string) => `/api/web/surveys/${encodeURIComponent(slug)}/${action}`;
const headers = { 'Content-Type': 'application/json' };

export async function putProgress(slug: string, answers: Answers, signal?: AbortSignal): Promise<{ fullQuotaIds: string[] }> {
  const res = await fetch(url(slug, 'progress'), {
    method: 'PUT',
    headers,
    keepalive: true,
    signal: signal ?? null,
    body: JSON.stringify({ answers }),
  });
  if (!res.ok) throw new Error(`Saving failed with ${String(res.status)}`);
  return (await res.json()) as { fullQuotaIds: string[] };
}

export async function postAnswers(slug: string, answers: Answers, locale: Locale): Promise<SubmitResult> {
  const res = await fetch(url(slug, 'submit'), { method: 'POST', headers, body: JSON.stringify({ answers, locale }) });
  // 409 and 422 carry a body the survey knows how to show.
  if (!res.ok && res.status !== 409 && res.status !== 422) throw new Error(`Sending failed with ${String(res.status)}`);
  return (await res.json()) as SubmitResult;
}
