import type {
  AdminSurvey,
  AdminSurveyRow,
  AdminUser,
  ResponsePage,
  ResponseState,
  SurveyDraft,
  SurveyProblem,
  SurveyVersion,
} from '@jajak/survey-schema';
import { request } from '@umijs/max';

const surveys = '/api/admin/surveys';

export const getMe = () => request<AdminUser | null>('/api/admin/me');
export const login = (data: { email: string; password: string }) =>
  request<AdminUser>('/api/admin/login', { method: 'POST', data, skipErrorHandler: true });
export const logout = () => request<null>('/api/admin/logout', { method: 'POST' });

export const listSurveys = () => request<AdminSurveyRow[]>(surveys);
export const createSurvey = (title: string) => request<AdminSurvey>(surveys, { method: 'POST', data: { title } });
export const getSurvey = (id: string) => request<AdminSurvey>(`${surveys}/${id}`);
export const saveDraft = (id: string, draft: SurveyDraft) =>
  request<AdminSurvey>(`${surveys}/${id}/draft`, { method: 'PUT', data: draft, skipErrorHandler: true });
export const closeSurvey = (id: string) => request<AdminSurvey>(`${surveys}/${id}/close`, { method: 'POST' });
export const getVersion = (id: string, version: number) =>
  request<SurveyVersion>(`${surveys}/${id}/versions/${String(version)}`);

/** Publishes the saved draft, or returns what has to be fixed first. */
export async function publishSurvey(id: string): Promise<{ survey: AdminSurvey } | { problems: SurveyProblem[] }> {
  const res = await request<AdminSurvey | { problems: SurveyProblem[] }>(`${surveys}/${id}/publish`, {
    method: 'POST',
    validateStatus: (status: number) => status === 200 || status === 422,
  });
  return 'problems' in res ? { problems: res.problems } : { survey: res };
}

export interface ResponseQuery {
  page: number;
  pageSize: number;
  state?: ResponseState | undefined;
  quotaId?: string | undefined;
}
export const listResponses = (id: string, params: ResponseQuery) =>
  request<ResponsePage>(`${surveys}/${id}/responses`, { params });
export const csvUrl = (id: string) => `${surveys}/${id}/responses.csv`;
