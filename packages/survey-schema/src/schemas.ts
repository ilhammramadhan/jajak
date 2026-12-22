import { z } from 'zod';
import type { Condition } from './types';

/* Shapes for data that arrives over the network. The rules themselves live in the engine. */

const answer = z.union([z.string(), z.number(), z.array(z.string())]);
export const answersSchema = z.record(z.string(), answer);

const i18n = z.object({ en: z.string(), id: z.string() });

const operators = ['equals', 'notEquals', 'in', 'notIn', 'gt', 'gte', 'lt', 'lte', 'answered', 'notAnswered'] as const;

const condition: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(condition) }),
    z.strictObject({ any: z.array(condition) }),
    z.strictObject({ not: condition }),
    z.strictObject({ question: z.string(), op: z.enum(operators), value: answer.exactOptional() }),
  ]),
);

const question = z.object({
  id: z.string().min(1),
  type: z.enum(['single', 'multiple', 'dropdown', 'shortText', 'longText', 'number', 'date', 'rating']),
  label: i18n,
  help: i18n.exactOptional(),
  required: z.boolean(),
  options: z.array(z.object({ id: z.string().min(1), label: i18n })).exactOptional(),
  validation: z
    .object({
      min: z.number().exactOptional(),
      max: z.number().exactOptional(),
      minLength: z.number().exactOptional(),
      maxLength: z.number().exactOptional(),
      pattern: z.string().exactOptional(),
      minChoices: z.number().exactOptional(),
      maxChoices: z.number().exactOptional(),
    })
    .exactOptional(),
  unit: z.enum(['hour', 'month']).exactOptional(),
  scaleLabels: z.object({ low: i18n, high: i18n }).exactOptional(),
  showIf: condition.exactOptional(),
});

export const surveyDraftSchema = z.object({
  title: i18n,
  summary: i18n,
  intro: i18n,
  minutes: z.number().int().min(1),
  pages: z.array(z.object({ id: z.string().min(1), title: i18n.exactOptional(), questions: z.array(question) })),
  quotas: z.array(
    z.object({ id: z.string().min(1), label: z.string(), cap: z.number(), match: condition, whenFull: z.literal('screenOut') }),
  ),
});
