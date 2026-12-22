import { describe, expect, it } from 'vitest';
import { dropHiddenAnswers, evaluate, matchingQuotas, validate, validateQuestion, visiblePages, visibleQuestions } from './index';
import type { Answers, Condition, Question, SurveyVersion } from './index';

const t = (s: string) => ({ en: s, id: s });
const q = (over: Partial<Question> & Pick<Question, 'id' | 'type'>): Question => ({ label: t(over.id), required: true, ...over });
const options = ['a', 'b', 'c'].map((id) => ({ id, label: t(id) }));

const survey: SurveyVersion = {
  surveyId: 's',
  version: 1,
  title: t('s'),
  summary: t('s'),
  intro: t(''),
  minutes: 1,
  publishedAt: '2026-01-01',
  pages: [
    { id: 'p1', questions: [q({ id: 'first', type: 'single', options })] },
    { id: 'p2', questions: [q({ id: 'second', type: 'single', options, showIf: { question: 'first', op: 'equals', value: 'a' } })] },
    { id: 'p3', questions: [q({ id: 'third', type: 'shortText', showIf: { question: 'second', op: 'equals', value: 'b' } })] },
    { id: 'p4', questions: [q({ id: 'last', type: 'number', validation: { min: 0, max: 10 } })] },
  ],
  quotas: [
    { id: 'qa', label: 'a', cap: 1, whenFull: 'screenOut', match: { question: 'first', op: 'equals', value: 'a' } },
    { id: 'qb', label: 'b', cap: 1, whenFull: 'screenOut', match: { question: 'second', op: 'equals', value: 'b' } },
  ],
};

describe('evaluate', () => {
  const answers: Answers = { n: 5, s: 'a', m: ['a', 'b'], empty: '' };
  const cases: [Condition, boolean][] = [
    [{ question: 's', op: 'equals', value: 'a' }, true],
    [{ question: 's', op: 'equals', value: 'b' }, false],
    [{ question: 's', op: 'notEquals', value: 'b' }, true],
    [{ question: 's', op: 'in', value: ['b', 'a'] }, true],
    [{ question: 's', op: 'notIn', value: ['b', 'a'] }, false],
    [{ question: 'm', op: 'equals', value: 'b' }, true],
    [{ question: 'm', op: 'notIn', value: ['c'] }, true],
    [{ question: 'n', op: 'gt', value: 5 }, false],
    [{ question: 'n', op: 'gte', value: 5 }, true],
    [{ question: 'n', op: 'lt', value: 5 }, false],
    [{ question: 'n', op: 'lte', value: 5 }, true],
    [{ question: 's', op: 'gt', value: 1 }, false],
    [{ question: 'empty', op: 'answered' }, false],
    [{ question: 'missing', op: 'notAnswered' }, true],
    [{ question: 'missing', op: 'notEquals', value: 'a' }, false],
    [{ all: [{ question: 's', op: 'answered' }, { not: { question: 'n', op: 'gt', value: 9 } }] }, true],
    [{ any: [{ question: 'n', op: 'gt', value: 9 }, { question: 's', op: 'equals', value: 'a' }] }, true],
  ];
  it.each(cases)('%j is %s', (condition, expected) => {
    expect(evaluate(condition, answers)).toBe(expected);
  });
});

describe('visibility', () => {
  it('skips pages with nothing to show', () => {
    expect(visiblePages(survey, { first: 'c' }).map((p) => p.id)).toEqual(['p1', 'p4']);
  });
  it('ignores a stale answer from a question that is now hidden', () => {
    const answers = { first: 'c', second: 'b', third: 'old' };
    expect(visibleQuestions(survey, answers).map((x) => x.id)).toEqual(['first', 'last']);
    expect(dropHiddenAnswers(survey, answers)).toEqual({ first: 'c' });
    expect(matchingQuotas(survey, answers)).toEqual([]);
  });
  it('counts a response towards every quota it matches', () => {
    expect(matchingQuotas(survey, { first: 'a', second: 'b' }).map((x) => x.id)).toEqual(['qa', 'qb']);
  });
});

describe('validate', () => {
  it('checks visible questions only', () => {
    expect(Object.keys(validate(survey, { first: 'c' }, 'en'))).toEqual(['last']);
    expect(validate(survey, { first: 'c', last: 0 }, 'en')).toEqual({});
  });
  it('answers in the chosen language', () => {
    expect(validate(survey, { first: 'c', last: 11 }, 'en')['last']).toBe('Enter 10 or less.');
    expect(validate(survey, { first: 'c', last: 11 }, 'id')['last']).toBe('Isi 10 atau kurang.');
  });

  const many = q({ id: 'm', type: 'multiple', options, validation: { minChoices: 2, maxChoices: 2 } });
  const text = q({ id: 't', type: 'shortText', validation: { minLength: 2, maxLength: 4, pattern: '^[a-z]+$' } });
  const cases: [string, Question, Answers[string] | undefined, boolean][] = [
    ['unknown option', q({ id: 's', type: 'single', options }), 'zzz', false],
    ['too few choices', many, ['a'], false],
    ['repeated choice', many, ['a', 'a'], false],
    ['right choices', many, ['a', 'c'], true],
    ['too many choices', many, ['a', 'b', 'c'], false],
    ['text too short', text, 'a', false],
    ['text too long', text, 'abcde', false],
    ['text wrong format', text, 'AB', false],
    ['text fine', text, 'abc', true],
    ['blank required text', text, '   ', false],
    ['impossible date', q({ id: 'd', type: 'date' }), '2026-02-30', false],
    ['real date', q({ id: 'd', type: 'date' }), '2028-02-29', true],
    ['fractional rating', q({ id: 'r', type: 'rating', validation: { min: 1, max: 5 } }), 2.5, false],
    ['optional and empty', q({ id: 'o', type: 'number', required: false }), undefined, true],
    ['number sent as text', q({ id: 'n', type: 'number' }), '5', false],
  ];
  it.each(cases)('%s', (_name, question, answer, ok) => {
    expect(validateQuestion(question, answer, 'en') === undefined).toBe(ok);
  });
});
