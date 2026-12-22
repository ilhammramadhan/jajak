export const LOCALES = ['en', 'id'] as const;
export type Locale = (typeof LOCALES)[number];
export type I18n = Record<Locale, string>;

export type QuestionType =
  | 'single'
  | 'multiple'
  | 'dropdown'
  | 'shortText'
  | 'longText'
  | 'number'
  | 'date'
  | 'rating';

export type Answer = string | number | string[];
export type Answers = Record<string, Answer>;

export type Operator =
  | 'equals'
  | 'notEquals'
  | 'in'
  | 'notIn'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'answered'
  | 'notAnswered';

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { question: string; op: Operator; value?: Answer };

export interface Option {
  id: string;
  label: I18n;
}

export interface Validation {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  minChoices?: number;
  maxChoices?: number;
}

export interface Question {
  id: string;
  type: QuestionType;
  label: I18n;
  help?: I18n;
  required: boolean;
  options?: Option[];
  validation?: Validation;
  /** What a number counts, so answers read as "2 hours". */
  unit?: 'hour' | 'month';
  /** Text for the two ends of a rating scale. */
  scaleLabels?: { low: I18n; high: I18n };
  showIf?: Condition;
}

export interface Page {
  id: string;
  title?: I18n;
  questions: Question[];
}

export interface Quota {
  id: string;
  label: string;
  cap: number;
  match: Condition;
  whenFull: 'screenOut';
}

/** The part of a survey an editor changes. Publishing freezes a copy of it. */
export interface SurveyDraft {
  title: I18n;
  /** One line for survey lists and search results. */
  summary: I18n;
  intro: I18n;
  minutes: number;
  pages: Page[];
  quotas: Quota[];
}

export interface SurveyVersion extends SurveyDraft {
  surveyId: string;
  version: number;
  publishedAt: string;
}

/** What's wrong with an answer, without wording: each side of the network can turn it into text. */
export interface AnswerProblem {
  code:
    | 'pickOne'
    | 'pickAny'
    | 'fill'
    | 'fillNumber'
    | 'fillDate'
    | 'notListed'
    | 'notNumber'
    | 'notDate'
    | 'notText'
    | 'min'
    | 'max'
    | 'minLength'
    | 'maxLength'
    | 'minChoices'
    | 'maxChoices';
  limit?: number;
}

export type FieldErrors = Record<string, string>;
