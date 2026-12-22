import { describe, expect, it } from 'vitest';
import { findSurveyProblems, surveyDraftSchema } from './index';
import type { Condition, Question, SurveyDraft } from './index';

const t = (s: string) => ({ en: s, id: s });
const options = ['a', 'b'].map((id) => ({ id, label: t(id) }));
const first: Question = { id: 'first', type: 'single', label: t('First'), required: true, options };
const second: Question = { id: 'second', type: 'number', label: t('Second'), required: true };

const draft = (questions: Question[], match?: Condition): SurveyDraft => ({
  title: t('T'),
  summary: t('S'),
  intro: t('I'),
  minutes: 1,
  pages: [{ id: 'p', questions }],
  quotas: match ? [{ id: 'q', label: 'Q', cap: 1, match, whenFull: 'screenOut' }] : [],
});
const messages = (d: SurveyDraft) => findSurveyProblems(d).map((p) => p.message);

describe('findSurveyProblems', () => {
  it('passes a finished survey', () => {
    const ready = draft([first, { ...second, showIf: { question: 'first', op: 'equals', value: 'a' } }], { question: 'second', op: 'gt', value: 3 });
    expect(findSurveyProblems(ready)).toEqual([]);
    expect(surveyDraftSchema.safeParse(ready).success).toBe(true);
  });

  const broken: [string, SurveyDraft, string][] = [
    ['no questions', draft([]), 'Add at least one question.'],
    ['a missing translation', draft([{ ...first, label: { en: 'Hi', id: ' ' } }]), 'Write the question in both languages.'],
    ['one answer only', draft([{ ...first, options: options.slice(0, 1) }]), 'Add at least two answers.'],
    ['a rule about a later question', draft([{ ...first, showIf: { question: 'second', op: 'answered' } }, second]), 'A rule points to a question that is missing or comes later.'],
    ['a rule about itself', draft([{ ...first, showIf: { question: 'first', op: 'answered' } }]), 'A rule points to a question that is missing or comes later.'],
    ['a deleted answer in a rule', draft([first, { ...second, showIf: { any: [{ question: 'first', op: 'in', value: ['a', 'gone'] }] } }]), 'A rule uses an answer that no longer exists.'],
    ['an empty group', draft([first, { ...second, showIf: { all: [] } }]), 'Add at least one rule, or remove the condition.'],
    ['a rule without a value', draft([first], { question: 'first', op: 'equals' }), 'A rule has no value.'],
    ['swapped limits', draft([{ ...second, validation: { min: 5, max: 1 } }]), 'The minimum is higher than the maximum.'],
    ['a repeated ID', draft([first, first]), 'Two questions share the same ID.'],
  ];
  it.each(broken)('reports %s', (_name, survey, message) => {
    expect(messages(survey)).toContain(message);
  });
});
