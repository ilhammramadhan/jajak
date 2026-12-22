import { isAnswered, visibleQuestions } from './engine';
import type { Answer, Answers, FieldErrors, Locale, Question, SurveyVersion } from './types';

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
  pattern: { en: () => 'Check the format of this answer.', id: () => 'Periksa format jawaban ini.' },
  minChoices: {
    en: (n) => `Choose at least ${plural(n, 'answer', 'answers')}.`,
    id: (n) => `Pilih minimal ${String(n)} jawaban.`,
  },
  maxChoices: {
    en: (n) => `Choose up to ${plural(n, 'answer', 'answers')}.`,
    id: (n) => `Pilih maksimal ${String(n)} jawaban.`,
  },
} satisfies Record<string, Message>;

type Problem = [code: keyof typeof messages, n?: number];

function requiredProblem(question: Question): Problem {
  switch (question.type) {
    case 'single':
    case 'dropdown':
    case 'rating':
      return ['pickOne'];
    case 'multiple':
      return ['pickAny'];
    case 'number':
      return ['fillNumber'];
    case 'date':
      return ['fillDate'];
    case 'shortText':
    case 'longText':
      return ['fill'];
  }
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function findProblem(question: Question, answer: Answer | undefined): Problem | undefined {
  if (!isAnswered(answer)) return question.required ? requiredProblem(question) : undefined;

  const rules = question.validation ?? {};
  const isOption = (id: string) => question.options?.some((option) => option.id === id) ?? false;

  switch (question.type) {
    case 'single':
    case 'dropdown':
      return typeof answer === 'string' && isOption(answer) ? undefined : ['notListed'];

    case 'multiple':
      if (!Array.isArray(answer) || !answer.every(isOption)) return ['notListed'];
      if (new Set(answer).size !== answer.length) return ['notListed'];
      if (rules.minChoices !== undefined && answer.length < rules.minChoices) return ['minChoices', rules.minChoices];
      if (rules.maxChoices !== undefined && answer.length > rules.maxChoices) return ['maxChoices', rules.maxChoices];
      return undefined;

    case 'number':
    case 'rating':
      if (typeof answer !== 'number') return ['notNumber'];
      if (question.type === 'rating' && !Number.isInteger(answer)) return ['notListed'];
      if (rules.min !== undefined && answer < rules.min) return ['min', rules.min];
      if (rules.max !== undefined && answer > rules.max) return ['max', rules.max];
      return undefined;

    case 'date':
      return typeof answer === 'string' && isRealDate(answer) ? undefined : ['notDate'];

    case 'shortText':
    case 'longText':
      if (typeof answer !== 'string') return ['notText'];
      if (rules.minLength !== undefined && answer.trim().length < rules.minLength) return ['minLength', rules.minLength];
      if (rules.maxLength !== undefined && answer.length > rules.maxLength) return ['maxLength', rules.maxLength];
      if (rules.pattern !== undefined && !new RegExp(rules.pattern).test(answer)) return ['pattern'];
      return undefined;
  }
}

export function validateQuestion(question: Question, answer: Answer | undefined, locale: Locale): string | undefined {
  const problem = findProblem(question, answer);
  if (!problem) return undefined;
  const [code, n = 0] = problem;
  const message: Message = messages[code];
  return message[locale](n);
}

export function validateQuestions(questions: Question[], answers: Answers, locale: Locale): FieldErrors {
  const errors: FieldErrors = {};
  for (const question of questions) {
    const error = validateQuestion(question, answers[question.id], locale);
    if (error !== undefined) errors[question.id] = error;
  }
  return errors;
}

/** Checks only the questions this respondent can see. */
export function validate(version: SurveyVersion, answers: Answers, locale: Locale): FieldErrors {
  return validateQuestions(visibleQuestions(version, answers), answers, locale);
}
