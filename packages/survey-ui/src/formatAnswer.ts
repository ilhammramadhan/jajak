import { isAnswered } from '@jajak/survey-schema';
import type { Answer, Locale, Question } from '@jajak/survey-schema';

/** An answer as the respondent would read it, or undefined if there is none. */
export function formatAnswer(question: Question, answer: Answer | undefined, locale: Locale): string | undefined {
  if (!isAnswered(answer)) return undefined;
  const optionLabel = (id: string) => question.options?.find((o) => o.id === id)?.label[locale] ?? id;

  if (Array.isArray(answer)) return answer.map(optionLabel).join(', ');
  if (question.type === 'single' || question.type === 'dropdown') return optionLabel(String(answer));
  if (question.type === 'rating') return `${String(answer)} / ${String(question.validation?.max ?? 5)}`;
  const language = locale === 'id' ? 'id-ID' : 'en-GB';
  if (question.unit && typeof answer === 'number') {
    return new Intl.NumberFormat(language, { style: 'unit', unit: question.unit, unitDisplay: 'long' }).format(answer);
  }
  if (question.type === 'date') {
    // Fixed time zone: the server and the browser must print the same day.
    return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(`${String(answer)}T00:00:00Z`),
    );
  }
  return String(answer);
}
