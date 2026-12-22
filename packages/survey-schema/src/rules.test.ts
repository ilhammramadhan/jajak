import { describe, expect, it } from 'vitest';
import fixtures from '../fixtures/rules.json';
import { checkAnswers, dropHiddenAnswers, evaluate, matchingQuotas, visibleQuestions } from './index';
import type { AnswerProblem, Answers, Condition, SurveyVersion } from './index';

/* The Java service runs the same file (RulesTest.java), so the two sets of rules can't drift apart. */

interface Case {
  name: string;
  survey: string;
  answers: Answers;
  visible: string[];
  kept: Answers;
  quotas: string[];
  problems: Record<string, AnswerProblem>;
}
const surveys = fixtures.surveys as unknown as Record<string, SurveyVersion>;

describe('conditions', () => {
  it.each(fixtures.conditions as { condition: Condition; expected: boolean }[])('$condition', ({ condition, expected }) => {
    expect(evaluate(condition, fixtures.conditionAnswers)).toBe(expected);
  });
});

describe('responses', () => {
  it.each(fixtures.cases as unknown as Case[])('$name', ({ survey: name, answers, visible, kept, quotas, problems }) => {
    const survey = surveys[name] as SurveyVersion;
    expect(visibleQuestions(survey, answers).map((q) => q.id)).toEqual(visible);
    expect(dropHiddenAnswers(survey, answers)).toEqual(kept);
    expect(matchingQuotas(survey, answers).map((q) => q.id)).toEqual(quotas);
    expect(checkAnswers(survey, answers)).toEqual(problems);
  });
});
