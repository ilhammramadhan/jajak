import type { Answer, ResponseRow, SurveyVersion } from '@jajak/survey-schema';

function cell(value: Answer | undefined): string {
  if (value === undefined) return '';
  let text = Array.isArray(value) ? value.join('; ') : String(value);
  // Spreadsheets run cells that start like this as formulas, and members write these answers.
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One column per question that ever appeared, so answers to older versions keep their place. */
export function toCsv(rows: ResponseRow[], versions: SurveyVersion[]): string {
  const questions = new Map(versions.flatMap((v) => v.pages.flatMap((p) => p.questions)).map((q) => [q.id, q.label.en]));
  const header = ['Response', 'Respondent', 'Version', 'State', 'Updated', ...questions.values()];
  const lines = rows.map((r) => [r.id, r.respondent, r.version, r.state, r.updatedAt, ...[...questions.keys()].map((id) => r.answers[id])]);
  return [header, ...lines].map((line) => line.map(cell).join(',')).join('\r\n');
}
