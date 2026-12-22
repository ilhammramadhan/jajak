import type { Answer, Answers, Condition, Page, Question, Quota, SurveyVersion } from './types';

export function isAnswered(answer: Answer | undefined): answer is Answer {
  if (answer === undefined) return false;
  if (typeof answer === 'number') return Number.isFinite(answer);
  if (typeof answer === 'string') return answer.trim() !== '';
  return answer.length > 0;
}

const asList = (answer: Answer | undefined): (string | number)[] => {
  if (answer === undefined) return [];
  return Array.isArray(answer) ? answer : [answer];
};

/** For a multiple-choice answer, equals and in mean "one of the picks matches". */
export function evaluate(condition: Condition, answers: Answers): boolean {
  if ('all' in condition) return condition.all.every((c) => evaluate(c, answers));
  if ('any' in condition) return condition.any.some((c) => evaluate(c, answers));
  if ('not' in condition) return !evaluate(condition.not, answers);

  const answer = answers[condition.question];
  const { op, value } = condition;
  if (op === 'answered') return isAnswered(answer);
  if (op === 'notAnswered') return !isAnswered(answer);

  // An unanswered question satisfies no comparison, not even notEquals.
  if (!isAnswered(answer) || value === undefined) return false;

  const matches = () => asList(value).some((v) => asList(answer).includes(v));
  switch (op) {
    case 'equals':
    case 'in':
      return matches();
    case 'notEquals':
    case 'notIn':
      return !matches();
    default:
      return typeof answer === 'number' && typeof value === 'number' && compare(op, answer, value);
  }
}

function compare(op: 'gt' | 'gte' | 'lt' | 'lte', a: number, b: number): boolean {
  switch (op) {
    case 'gt':
      return a > b;
    case 'gte':
      return a >= b;
    case 'lt':
      return a < b;
    case 'lte':
      return a <= b;
  }
}

/**
 * Walks the survey in order. A hidden question's answer is dropped before later
 * conditions run, so a stale answer can never reveal another question.
 */
function resolve(version: SurveyVersion, answers: Answers) {
  const visible = new Set<string>();
  const kept: Answers = {};
  for (const question of version.pages.flatMap((page) => page.questions)) {
    if (question.showIf && !evaluate(question.showIf, kept)) continue;
    visible.add(question.id);
    const answer = answers[question.id];
    if (isAnswered(answer)) kept[question.id] = answer;
  }
  return { visible, kept };
}

/** Pages that have something to show, each holding only its visible questions. */
export function visiblePages(version: SurveyVersion, answers: Answers): Page[] {
  const { visible } = resolve(version, answers);
  return version.pages
    .map((page) => ({ ...page, questions: page.questions.filter((q) => visible.has(q.id)) }))
    .filter((page) => page.questions.length > 0);
}

export function visibleQuestions(version: SurveyVersion, answers: Answers): Question[] {
  return visiblePages(version, answers).flatMap((page) => page.questions);
}

export function dropHiddenAnswers(version: SurveyVersion, answers: Answers): Answers {
  return resolve(version, answers).kept;
}

export function matchingQuotas(version: SurveyVersion, answers: Answers): Quota[] {
  const { kept } = resolve(version, answers);
  return version.quotas.filter((quota) => evaluate(quota.match, kept));
}
