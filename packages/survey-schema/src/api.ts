import type { SurveyProblem } from './problems';
import type { Answers, FieldErrors, I18n, SurveyDraft, SurveyVersion } from './types';

/* What the BFF sends to the two apps. */

export type ResponseState = 'in_progress' | 'completed' | 'screened_out';
export type SurveyStatus = 'draft' | 'published' | 'closed';

export interface Member {
  id: string;
  name: string;
}

export interface SurveyListItem {
  slug: string;
  title: I18n;
  summary: I18n;
  minutes: number;
  state: ResponseState | null;
}

export interface SurveyPayload {
  slug: string;
  member: Member;
  version: SurveyVersion;
  fullQuotaIds: string[];
  answers: Answers;
  state: ResponseState | null;
}

export type SubmitResult =
  | { state: 'completed' | 'screened_out' }
  | { code: 'VALIDATION_FAILED'; fieldErrors: FieldErrors }
  | { code: 'ALREADY_RESPONDED' };

export interface AdminUser {
  email: string;
  name: string;
  role: 'editor' | 'viewer';
}

export interface QuotaCount {
  id: string;
  label: string;
  cap: number;
  completed: number;
  screenedOut: number;
}

export interface AdminSurveyRow {
  id: string;
  slug: string;
  title: I18n;
  status: SurveyStatus;
  version: number;
  completed: number;
  quotas: QuotaCount[];
  updatedAt: string;
}

export interface AdminSurvey extends AdminSurveyRow {
  draft: SurveyDraft;
  /** The draft differs from what members see. */
  hasUnpublishedChanges: boolean;
}

export interface ResponseRow {
  id: string;
  respondent: string;
  version: number;
  state: ResponseState;
  answers: Answers;
  quotaLabels: string[];
  updatedAt: string;
}

export interface ResponsePage {
  total: number;
  items: ResponseRow[];
}

export type PublishFailure = { code: 'INVALID_SURVEY'; problems: SurveyProblem[] };
