import { isDeepStrictEqual } from 'node:util';
import { dropHiddenAnswers, findSurveyProblems, matchingQuotas, validate } from '@jajak/survey-schema';
import type {
  AdminSurvey,
  AdminSurveyRow,
  Answers,
  FieldErrors,
  Locale,
  Member,
  QuotaCount,
  ResponsePage,
  ResponseRow,
  ResponseState,
  SurveyDraft,
  SurveyListItem,
  SurveyPayload,
  SurveyProblem,
  SurveyStatus,
  SurveyVersion,
} from '@jajak/survey-schema';
import { seedSurveys } from './seed';

/*
 * Stands in for the Java service: everything here moves to services/core, and the
 * BFF will call it over HTTP instead. Data is lost on restart.
 */

interface StoredSurvey {
  id: string;
  slug: string;
  status: SurveyStatus;
  draft: SurveyDraft;
  versions: SurveyVersion[];
  updatedAt: string;
}

interface StoredResponse {
  id: string;
  surveyId: string;
  version: number;
  respondentId: string;
  respondent: string;
  state: ResponseState;
  answers: Answers;
  quotaIds: string[];
  updatedAt: string;
}

export type SubmitOutcome =
  | { kind: 'saved'; state: 'completed' | 'screened_out' }
  | { kind: 'invalid'; fieldErrors: FieldErrors }
  | { kind: 'alreadyResponded' };

export interface ResponseFilter {
  state?: ResponseState | undefined;
  quotaId?: string | undefined;
}

const now = () => new Date().toISOString();
const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export class Store {
  private surveys: StoredSurvey[] = [];
  private responses: StoredResponse[] = [];
  private nextId = 1;

  constructor() {
    for (const { id, slug, draft } of seedSurveys) {
      this.surveys.push({ id, slug, status: 'draft', draft, versions: [], updatedAt: now() });
      this.publish(id);
    }
    this.seedResponses();
  }

  // Public site

  listOpen(member: Member | null): SurveyListItem[] {
    return this.surveys.flatMap((survey) => {
      const version = this.liveVersion(survey);
      if (!version) return [];
      const { title, summary, minutes } = version;
      return [{ slug: survey.slug, title, summary, minutes, state: (member && this.responseOf(survey, member)?.state) ?? null }];
    });
  }

  getOpen(slug: string, member: Member): SurveyPayload | null {
    const found = this.findOpen(slug);
    if (!found) return null;
    const saved = this.responseOf(found.survey, member);
    return {
      slug,
      member,
      version: found.version,
      fullQuotaIds: this.fullQuotaIds(found.survey.id, found.version),
      answers: saved?.answers ?? {},
      state: saved?.state ?? null,
    };
  }

  saveProgress(slug: string, member: Member, answers: Answers): { fullQuotaIds: string[] } | null {
    const found = this.findOpen(slug);
    if (!found) return null;
    const { survey, version } = found;
    const saved = this.responseOf(survey, member);
    if (!saved || saved.state === 'in_progress') this.record(survey, version, member, 'in_progress', answers, []);
    return { fullQuotaIds: this.fullQuotaIds(survey.id, version) };
  }

  submit(slug: string, member: Member, answers: Answers, locale: Locale): SubmitOutcome | null {
    const found = this.findOpen(slug);
    if (!found) return null;
    const { survey, version } = found;
    const saved = this.responseOf(survey, member);
    if (saved && saved.state !== 'in_progress') return { kind: 'alreadyResponded' };

    const kept = dropHiddenAnswers(version, answers);
    const quotaIds = matchingQuotas(version, kept).map((quota) => quota.id);
    const full = this.fullQuotaIds(survey.id, version);
    // Quotas come first: someone screened out early hasn't answered everything.
    if (quotaIds.some((id) => full.includes(id))) {
      this.record(survey, version, member, 'screened_out', kept, quotaIds);
      return { kind: 'saved', state: 'screened_out' };
    }
    const fieldErrors = validate(version, kept, locale);
    if (Object.keys(fieldErrors).length > 0) return { kind: 'invalid', fieldErrors };
    this.record(survey, version, member, 'completed', kept, quotaIds);
    return { kind: 'saved', state: 'completed' };
  }

  // Back office

  listAll(): AdminSurveyRow[] {
    return this.surveys.map((survey) => this.toRow(survey));
  }

  get(id: string): AdminSurvey | null {
    const survey = this.surveys.find((s) => s.id === id);
    if (!survey) return null;
    return { ...this.toRow(survey), draft: survey.draft, hasUnpublishedChanges: this.isChanged(survey) };
  }

  create(title: string): AdminSurvey {
    const id = `s${String(this.nextId++)}`;
    const base = slugify(title) || 'survey';
    const slug = this.surveys.some((s) => s.slug === base) ? `${base}-${id}` : base;
    const blank = { en: '', id: '' };
    const draft: SurveyDraft = {
      title: { en: title, id: '' },
      summary: blank,
      intro: blank,
      minutes: 2,
      pages: [{ id: 'page-1', questions: [] }],
      quotas: [],
    };
    this.surveys.unshift({ id, slug, status: 'draft', draft, versions: [], updatedAt: now() });
    return this.get(id) as AdminSurvey;
  }

  saveDraft(id: string, draft: SurveyDraft): AdminSurvey | null {
    const survey = this.surveys.find((s) => s.id === id);
    if (!survey) return null;
    survey.draft = draft;
    survey.updatedAt = now();
    return this.get(id);
  }

  publish(id: string): SurveyProblem[] | null {
    const survey = this.surveys.find((s) => s.id === id);
    if (!survey) return null;
    const problems = findSurveyProblems(survey.draft);
    if (problems.length > 0) return problems;
    survey.versions.push({
      ...structuredClone(survey.draft),
      surveyId: id,
      version: survey.versions.length + 1,
      publishedAt: now(),
    });
    survey.status = 'published';
    survey.updatedAt = now();
    return [];
  }

  close(id: string): AdminSurvey | null {
    const survey = this.surveys.find((s) => s.id === id);
    if (survey?.status !== 'published') return null;
    survey.status = 'closed';
    survey.updatedAt = now();
    return this.get(id);
  }

  getVersion(id: string, version: number): SurveyVersion | null {
    return this.surveys.find((s) => s.id === id)?.versions.find((v) => v.version === version) ?? null;
  }

  listResponses(id: string, filter: ResponseFilter, page = 1, pageSize = Infinity): ResponsePage | null {
    const survey = this.surveys.find((s) => s.id === id);
    if (!survey) return null;
    const matches = this.responses
      .filter((r) => r.surveyId === id)
      .filter((r) => !filter.state || r.state === filter.state)
      .filter((r) => !filter.quotaId || r.quotaIds.includes(filter.quotaId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const start = pageSize === Infinity ? 0 : (page - 1) * pageSize;
    return { total: matches.length, items: matches.slice(start, start + pageSize).map((r) => this.toResponseRow(r)) };
  }

  private liveVersion(survey: StoredSurvey): SurveyVersion | undefined {
    return survey.status === 'published' ? survey.versions.at(-1) : undefined;
  }

  private findOpen(slug: string) {
    const survey = this.surveys.find((s) => s.slug === slug);
    const version = survey && this.liveVersion(survey);
    return version ? { survey, version } : null;
  }

  /** The member's answer to the live version, or unfinished answers from an older one. */
  private responseOf(survey: StoredSurvey, member: Member): StoredResponse | undefined {
    const live = survey.versions.length;
    return this.responses.find(
      (r) => r.surveyId === survey.id && r.respondentId === member.id && (r.version === live || r.state === 'in_progress'),
    );
  }

  private record(
    survey: StoredSurvey,
    version: SurveyVersion,
    member: Member,
    state: ResponseState,
    answers: Answers,
    quotaIds: string[],
    updatedAt = now(),
  ) {
    const fields = { version: version.version, state, answers, quotaIds, updatedAt };
    const existing = this.responseOf(survey, member);
    if (existing) Object.assign(existing, fields);
    else {
      this.responses.push({
        id: `R-${String(1000 + this.responses.length)}`,
        surveyId: survey.id,
        respondentId: member.id,
        respondent: member.name,
        ...fields,
      });
    }
  }

  private countQuotas(surveyId: string, quotas: SurveyDraft['quotas']): QuotaCount[] {
    const count = (quotaId: string, state: ResponseState) =>
      this.responses.filter((r) => r.surveyId === surveyId && r.state === state && r.quotaIds.includes(quotaId)).length;
    return quotas.map(({ id, label, cap }) => ({
      id,
      label,
      cap,
      completed: count(id, 'completed'),
      screenedOut: count(id, 'screened_out'),
    }));
  }

  private fullQuotaIds(surveyId: string, version: SurveyVersion): string[] {
    return this.countQuotas(surveyId, version.quotas)
      .filter((quota) => quota.completed >= quota.cap)
      .map((quota) => quota.id);
  }

  private isChanged(survey: StoredSurvey): boolean {
    const live = survey.versions.at(-1);
    if (!live) return true;
    const { surveyId: _id, version: _version, publishedAt: _at, ...published } = live;
    return !isDeepStrictEqual(published, survey.draft);
  }

  private toRow(survey: StoredSurvey): AdminSurveyRow {
    const { id, slug, status, draft, versions, updatedAt } = survey;
    return {
      id,
      slug,
      status,
      updatedAt,
      title: draft.title,
      version: versions.length,
      completed: this.responses.filter((r) => r.surveyId === id && r.state === 'completed').length,
      quotas: this.countQuotas(id, versions.at(-1)?.quotas ?? draft.quotas),
    };
  }

  private toResponseRow(response: StoredResponse): ResponseRow {
    const { id, respondent, version, state, answers, quotaIds, updatedAt, surveyId } = response;
    const quotas = this.getVersion(surveyId, version)?.quotas ?? [];
    return {
      id,
      respondent,
      version,
      state,
      answers,
      updatedAt,
      quotaLabels: quotas.filter((quota) => quotaIds.includes(quota.id)).map((quota) => quota.label),
    };
  }

  /** Demo responses, the same ones on every start, so the back office isn't empty. */
  private seedResponses() {
    const survey = this.surveys.find((s) => s.id === 'day');
    const version = survey && this.liveVersion(survey);
    if (!survey || !version) return;
    const pick = <T>(list: readonly T[], n: number) => list[n % list.length] as T;
    const cities = ['surabaya', 'jakarta', 'bandung', 'jakarta', 'medan', 'surabaya', 'jakarta', 'makassar'] as const;
    const start = Date.parse('2026-12-14T02:00:00Z');

    for (let n = 0; n < 56; n++) {
      const childAge = pick(['toddler', 'school', 'baby', 'preschool', 'school'], n);
      const answers: Answers = {
        childAge,
        city: pick(cities, n),
        milk: childAge === 'baby' ? ['breast'] : ['solids', 'formula'],
        solidsAge: 6 + (n % 3),
        breakfast: pick(['me', 'partner', 'family', 'buy', 'me', 'skip'], n),
        wakes: n % 5,
        screens: 1 + (n % 4),
        travel: pick(['motorbike', 'walk', 'shuttle', 'car'], n),
        rested: 3 + ((n * 7) % 7),
      };
      const member = { id: `seed-${String(n)}`, name: `Member ${String(n + 1).padStart(3, '0')}` };
      const outcome = this.submit(survey.slug, member, answers, 'en');
      const saved = this.responses.at(-1);
      if (outcome?.kind === 'saved' && saved) saved.updatedAt = new Date(start + n * 3.1 * 3_600_000).toISOString();
    }
  }
}
