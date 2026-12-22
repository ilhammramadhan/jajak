import type { Question } from '@jajak/survey-schema';
import { expect, test } from 'vitest';
import { toQuestion, toValues } from './panelValues';

const text = (value: string) => ({ en: value, id: value });
const base = { id: 'q', label: text('Question'), required: true };

test.each<Question>([
  { ...base, type: 'shortText' },
  { ...base, type: 'number', unit: 'month', validation: { min: 1, max: 36 }, showIf: { question: 'a', op: 'answered' } },
  { ...base, type: 'single', options: [{ id: 'a', label: text('A') }], help: text('Help') },
  { ...base, type: 'rating', validation: { min: 1, max: 10 }, scaleLabels: { low: text('Bad'), high: text('Good') } },
])('a $type question survives the form unchanged', (question) => {
  expect(toQuestion(toValues(question))).toEqual(question);
});

test('leaves out texts and limits that were cleared', () => {
  const values = { ...toValues({ ...base, type: 'number' }), help: text(''), validation: { min: null, max: 5 } };
  expect(toQuestion(values as never)).toEqual({ ...base, type: 'number', validation: { max: 5 } });
});

test('drops answers from a question that is no longer a choice', () => {
  const values = { ...toValues({ ...base, type: 'number' }), options: [] };
  expect(toQuestion(values)).toEqual({ ...base, type: 'number' });
});
