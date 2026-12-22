import type { SurveyDraft, SurveyProblem } from '@jajak/survey-schema';

export interface DraftTabProps {
  draft: SurveyDraft;
  change: (update: (draft: SurveyDraft) => SurveyDraft) => void;
  readOnly: boolean;
  problems: SurveyProblem[];
}
