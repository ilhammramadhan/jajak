import { hasOptions } from '@jajak/survey-schema';
import type { Condition, Question } from '@jajak/survey-schema';
import { operatorText } from './components/ConditionBuilder';

/** A condition in plain English, for the editor's preview. */
export function describeCondition(condition: Condition, questions: Question[]): string {
  const join = (items: Condition[], word: string) =>
    items.map((item) => ('question' in item || items.length === 1 ? describe(item) : `(${describe(item)})`)).join(` ${word} `);
  const describe = (item: Condition): string => {
    if ('all' in item) return join(item.all, 'and');
    if ('any' in item) return join(item.any, 'or');
    if ('not' in item) return `not (${describe(item.not)})`;
    const question = questions.find((q) => q.id === item.question);
    const values = item.value === undefined ? [] : Array.isArray(item.value) ? item.value : [item.value];
    const answers = values.map((v) => (question && hasOptions(question) ? question.options?.find((o) => o.id === v)?.label.en : undefined) ?? String(v));
    return [`“${question?.label.en ?? 'a missing question'}”`, operatorText[item.op], answers.join(', ')].filter(Boolean).join(' ');
  };
  return describe(condition);
}
