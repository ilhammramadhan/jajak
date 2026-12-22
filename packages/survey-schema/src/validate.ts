import { isAnswered, visibleQuestions } from './engine';
import type { Answer, AnswerProblem, Answers, FieldErrors, Locale, Question, SurveyVersion } from './types';

type Message = Record<Locale, (n: number) => string>;

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

const messages = {
  pickOne: { en: () => 'Choose one answer to continue.', id: () => 'Pilih satu jawaban untuk lanjut.' },
  pickAny: { en: () => 'Choose at least one answer.', id: () => 'Pilih minimal satu jawaban.' },
  fill: { en: () => 'Write an answer to continue.', id: () => 'Isi jawaban untuk lanjut.' },
  fillNumber: { en: () => 'Enter a number to continue.', id: () => 'Isi dengan angka untuk lanjut.' },
  fillDate: { en: () => 'Choose a date to continue.', id: () => 'Pilih tanggal untuk lanjut.' },
  notListed: { en: () => 'Choose an answer from the list.', id: () => 'Pilih jawaban dari daftar.' },
  notNumber: { en: () => 'Use numbers only.', id: () => 'Gunakan angka saja.' },
  notDate: { en: () => 'Enter a full date.', id: () => 'Isi tanggal lengkap.' },
  notText: { en: () => 'Write your answer as text.', id: () => 'Tulis jawaban dalam bentuk teks.' },
  min: { en: (n) => `Enter ${String(n)} or more.`, id: (n) => `Isi ${String(n)} atau lebih.` },
  max: { en: (n) => `Enter ${String(n)} or less.`, id: (n) => `Isi ${String(n)} atau kurang.` },
  minLength: {
    en: (n) => `Write at least ${plural(n, 'character', 'characters')}.`,
    id: (n) => `Tulis minimal ${String(n)} karakter.`,
  },
  maxLength: {
    en: (n) => `Shorten this to ${plural(n, 'character', 'characters')} or fewer.`,
    id: (n) => `Persingkat jadi maksimal ${String(n)} karakter.`,
  },
  minChoices: {
    en: (n) => `Choose at least ${plural(n, 'answer', 'answers')}.`,
    id: (n) => `Pilih minimal ${String(n)} jawaban.`,
  },
  maxChoices: {
    en: (n) => `Choose up to ${plural(n, 'answer', 'answers')}.`,
    id: (n) => `Pilih maksimal ${String(n)} jawaban.`,
  },
} satisfies Record<AnswerProblem['code'], Message>;

function requiredProblem(question: Question): AnswerProblem {
  switch (question.type) {
    case 'single':
    case 'dropdown':
    case 'rating':
      return { code: 'pickOne' };
    case 'multiple':
      return { code: 'pickAny' };
    case 'number':
      return { code: 'fillNumber' };
    case 'date':
      return { code: 'fillDate' };
    case 'shortText':
    case 'longText':
      return { code: 'fill' };
  }
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function findProblem(question: Question, answer: Answer | undefined): AnswerProblem | undefined {
  if (!isAnswered(answer)) return question.required ? requiredProblem(question) : undefined;

  const rules = question.validation ?? {};
  const isOption = (id: string) => question.options?.some((option) => option.id === id) ?? false;

  switch (question.type) {
    case 'single':
    case 'dropdown':
      return typeof answer === 'string' && isOption(answer) ? undefined : { code: 'notListed' };

    case 'multiple':
      if (!Array.isArray(answer) || !answer.every(isOption)) return { code: 'notListed' };
      if (new Set(answer).size !== answer.length) return { code: 'notListed' };
      if (rules.minChoices !== undefined && answer.length < rules.minChoices) return { code: 'minChoices', limit: rules.minChoices };
      if (rules.maxChoices !== undefined && answer.length > rules.maxChoices) return { code: 'maxChoices', limit: rules.maxChoices };
      return undefined;

    case 'number':
    case 'rating':
      if (typeof answer !== 'number') return { code: 'notNumber' };
      if (question.type === 'rating' && !Number.isInteger(answer)) return { code: 'notListed' };
      if (rules.min !== undefined && answer < rules.min) return { code: 'min', limit: rules.min };
      if (rules.max !== undefined && answer > rules.max) return { code: 'max', limit: rules.max };
      return undefined;

    case 'date':
      return typeof answer === 'string' && isRealDate(answer) ? undefined : { code: 'notDate' };

    case 'shortText':
    case 'longText':
      if (typeof answer !== 'string') return { code: 'notText' };
      if (rules.minLength !== undefined && answer.trim().length < rules.minLength) return { code: 'minLength', limit: rules.minLength };
      if (rules.maxLength !== undefined && answer.length > rules.maxLength) return { code: 'maxLength', limit: rules.maxLength };
      return undefined;
  }
}

export function problemText({ code, limit = 0 }: AnswerProblem, locale: Locale): string {
  const message: Message = messages[code];
  return message[locale](limit);
}

export function validateQuestion(question: Question, answer: Answer | undefined, locale: Locale): string | undefined {
  const problem = findProblem(question, answer);
  return problem && problemText(problem, locale);
}

export function validateQuestions(questions: Question[], answers: Answers, locale: Locale): FieldErrors {
  const errors: FieldErrors = {};
  for (const question of questions) {
    const error = validateQuestion(question, answers[question.id], locale);
    if (error !== undefined) errors[question.id] = error;
  }
  return errors;
}

/** Checks only the questions this respondent can see. The Java service has the same rules; see fixtures/rules.json. */
export function checkAnswers(version: SurveyVersion, answers: Answers): Record<string, AnswerProblem> {
  const problems: Record<string, AnswerProblem> = {};
  for (const question of visibleQuestions(version, answers)) {
    const problem = findProblem(question, answers[question.id]);
    if (problem) problems[question.id] = problem;
  }
  return problems;
}
