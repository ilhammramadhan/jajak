import type { Condition, I18n, Question, SurveyDraft } from './types';

/** A reason a survey can't be published yet, and where to find it. */
export interface SurveyProblem {
  message: string;
  questionId?: string;
  quotaId?: string;
}

const isBlank = (text: I18n) => text.en.trim() === '' || text.id.trim() === '';

const typesWithOptions = new Set(['single', 'multiple', 'dropdown']);
export const hasOptions = (question: Pick<Question, 'type'>) => typesWithOptions.has(question.type);

function conditionProblem(condition: Condition, earlier: Map<string, Question>): string | undefined {
  if ('not' in condition) return conditionProblem(condition.not, earlier);
  if ('all' in condition || 'any' in condition) {
    const rules = 'all' in condition ? condition.all : condition.any;
    if (rules.length === 0) return 'Add at least one rule, or remove the condition.';
    return rules.map((rule) => conditionProblem(rule, earlier)).find((problem) => problem !== undefined);
  }

  const target = earlier.get(condition.question);
  // Looking back only is also what makes circular conditions impossible.
  if (!target) return 'A rule points to a question that is missing or comes later.';
  if (condition.op === 'answered' || condition.op === 'notAnswered') return undefined;
  const { value } = condition;
  if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return 'A rule has no value.';
  if (hasOptions(target)) {
    const picks = Array.isArray(value) ? value : [String(value)];
    if (!picks.every((pick) => target.options?.some((option) => option.id === pick))) {
      return 'A rule uses an answer that no longer exists.';
    }
  }
  return undefined;
}

function questionProblems(question: Question, earlier: Map<string, Question>): string[] {
  const found: string[] = [];
  if (isBlank(question.label)) found.push('Write the question in both languages.');
  if (question.help && isBlank(question.help)) found.push('Write the help text in both languages, or clear it.');
  if (hasOptions(question)) {
    const options = question.options ?? [];
    if (options.length < 2) found.push('Add at least two answers.');
    if (options.some((option) => isBlank(option.label))) found.push('Write every answer in both languages.');
    if (new Set(options.map((option) => option.id)).size !== options.length) found.push('Two answers share the same ID.');
  }
  const { min, max, minLength, maxLength, minChoices, maxChoices } = question.validation ?? {};
  for (const [low, high] of [[min, max], [minLength, maxLength], [minChoices, maxChoices]]) {
    if (low !== undefined && high !== undefined && low > high) found.push('The minimum is higher than the maximum.');
  }
  const condition = question.showIf && conditionProblem(question.showIf, earlier);
  if (condition) found.push(condition);
  return found;
}

/** Everything that blocks publishing. An empty list means the survey is ready. */
export function findSurveyProblems(draft: SurveyDraft): SurveyProblem[] {
  const problems: SurveyProblem[] = [];
  if (isBlank(draft.title)) problems.push({ message: 'Write the survey title in both languages.' });
  if (isBlank(draft.summary)) problems.push({ message: 'Write the summary in both languages.' });
  if (isBlank(draft.intro)) problems.push({ message: 'Write the introduction in both languages.' });

  const earlier = new Map<string, Question>();
  for (const page of draft.pages) {
    if (page.title && isBlank(page.title)) problems.push({ message: 'Write every page title in both languages.' });
    for (const question of page.questions) {
      if (earlier.has(question.id)) problems.push({ questionId: question.id, message: 'Two questions share the same ID.' });
      for (const message of questionProblems(question, earlier)) problems.push({ questionId: question.id, message });
      earlier.set(question.id, question);
    }
  }
  if (earlier.size === 0) problems.push({ message: 'Add at least one question.' });

  for (const quota of draft.quotas) {
    if (quota.label.trim() === '') problems.push({ quotaId: quota.id, message: 'Name this quota.' });
    if (!Number.isInteger(quota.cap) || quota.cap < 1) problems.push({ quotaId: quota.id, message: 'Set a limit of 1 or more.' });
    const condition = conditionProblem(quota.match, earlier);
    if (condition) problems.push({ quotaId: quota.id, message: condition });
  }
  return problems;
}
