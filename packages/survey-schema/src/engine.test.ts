import { expect, it } from 'vitest';
import { validateQuestion, visiblePages } from './index';
import type { Question, SurveyVersion } from './index';

/* What only the browser needs. The rules shared with Java are tested in rules.test.ts. */

const text = (s: string) => ({ en: s, id: s });
const first: Question = { id: 'first', type: 'shortText', label: text('first'), required: true };
const survey: SurveyVersion = {
  surveyId: 's',
  version: 1,
  title: text('s'),
  summary: text('s'),
  intro: text('s'),
  minutes: 1,
  publishedAt: '2026-01-01',
  pages: [
    { id: 'p1', questions: [first] },
    { id: 'p2', questions: [{ ...first, id: 'second', showIf: { question: 'first', op: 'equals', value: 'a' } }] },
    { id: 'p3', questions: [{ ...first, id: 'third' }] },
  ],
  quotas: [],
};

it('skips pages with nothing to show', () => {
  expect(visiblePages(survey, { first: 'c' }).map((p) => p.id)).toEqual(['p1', 'p3']);
  expect(visiblePages(survey, { first: 'a' }).map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
});

it('explains a problem in the chosen language', () => {
  const question: Question = { id: 'n', type: 'number', label: text('n'), required: true, validation: { max: 10 } };
  expect(validateQuestion(question, 11, 'en')).toBe('Enter 10 or less.');
  expect(validateQuestion(question, 11, 'id')).toBe('Isi 10 atau kurang.');
});
