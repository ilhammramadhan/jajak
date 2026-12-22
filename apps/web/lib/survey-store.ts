import type { Answer, Answers, FieldErrors } from '@jajak/survey-schema';
import { createStore } from 'zustand/vanilla';

export type Stage = 'intro' | 'page' | 'review' | 'done' | 'full';

interface SurveyState {
  stage: Stage;
  /** A page id, not an index: pages come and go as answers change. */
  pageId: string | undefined;
  answers: Answers;
  errors: FieldErrors;
  fullQuotaIds: string[];
  dirty: boolean;
  setAnswer: (id: string, value: Answer | undefined) => void;
  setErrors: (errors: FieldErrors) => void;
  setError: (id: string, error: string | undefined) => void;
  goTo: (stage: Stage, pageId?: string) => void;
  markSaved: (saved: Answers, fullQuotaIds: string[]) => void;
}

const without = <T>(record: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== id));

export function createSurveyStore(initial: Pick<SurveyState, 'stage' | 'pageId' | 'answers' | 'fullQuotaIds' | 'dirty'>) {
  return createStore<SurveyState>()((set) => ({
    ...initial,
    errors: {},
    setAnswer: (id, value) => {
      set((s) => ({
        answers: value === undefined ? without(s.answers, id) : { ...s.answers, [id]: value },
        errors: without(s.errors, id),
        dirty: true,
      }));
    },
    setErrors: (errors) => {
      set({ errors });
    },
    setError: (id, error) => {
      set((s) => ({ errors: error === undefined ? without(s.errors, id) : { ...s.errors, [id]: error } }));
    },
    goTo: (stage, pageId) => {
      set((s) => ({ stage, pageId: pageId ?? s.pageId, errors: {} }));
    },
    markSaved: (saved, fullQuotaIds) => {
      // An answer given while the save was in flight still needs saving.
      set((s) => ({ fullQuotaIds, dirty: s.answers !== saved }));
    },
  }));
}
