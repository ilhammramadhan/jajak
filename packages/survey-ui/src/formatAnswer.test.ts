import { expect, it } from 'vitest';
import { formatAnswer } from './formatAnswer';

const label = { en: '', id: '' };

it.each([
  ['en', 1, '1 hour'],
  ['en', 2, '2 hours'],
  ['id', 2, '2 jam'],
] as const)('writes a number with its unit (%s, %i)', (locale, answer, expected) => {
  expect(formatAnswer({ id: 'q', type: 'number', label, required: true, unit: 'hour' }, answer, locale)).toBe(expected);
});

it('writes a date in the chosen language', () => {
  const question = { id: 'q', type: 'date', label, required: true } as const;
  expect(formatAnswer(question, '2026-11-03', 'id')).toBe('3 November 2026');
});
