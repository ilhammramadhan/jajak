'use client';

import { isAnswered, matchingQuotas, validateQuestion, validateQuestions, visiblePages } from '@jajak/survey-schema';
import type { Answers, I18n } from '@jajak/survey-schema';
import { formatAnswer, ProgressBar, QuestionField } from '@jajak/survey-ui';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { Link } from '@/i18n/routing';
import type { SurveyPayload } from '@/lib/mock-bff';
import { postAnswers, putProgress } from '@/lib/survey-api';
import { createSurveyStore } from '@/lib/survey-store';
import type { Stage } from '@/lib/survey-store';
import styles from './SurveyFlow.module.less';
import { SurveyIcon } from './SurveyIcon';

const AUTOSAVE_MS = 700;

/**
 * Answers not yet saved, per member and survey. Switching language loads the page
 * again, possibly before the last save arrives, so they are restored from here.
 * Written only from effects, so it stays empty on the server.
 */
const unsent = new Map<string, Answers>();
const unsentKey = ({ member, slug }: SurveyPayload) => `${member}:${slug}`;

function stepUrl(stage: Stage, pageId: string | undefined): string {
  const step = stage === 'page' ? pageId : stage;
  return step === undefined || step === 'intro' ? window.location.pathname : `?step=${encodeURIComponent(step)}`;
}

function initialState(survey: SurveyPayload, prefill: Answers, step: string | undefined) {
  const { version, answers, state, fullQuotaIds } = survey;
  const pending = unsent.get(unsentKey(survey));
  const merged = { ...(pending ?? answers), ...prefill };
  const pages = visiblePages(version, merged);
  const unfinished = pages.find((page) => Object.keys(validateQuestions(page.questions, merged, 'en')).length > 0);
  // A refresh or language switch stays on the same step, but never skips past unanswered questions.
  const reachable = unfinished ? pages.slice(0, pages.indexOf(unfinished) + 1) : pages;
  const current = reachable.find((page) => page.id === step) ?? unfinished;
  const stages = { completed: 'done', screened_out: 'full' } as const;
  let stage: Stage = 'intro';
  if (state === 'completed' || state === 'screened_out') stage = stages[state];
  else if (Object.keys(merged).length > 0) stage = current ? 'page' : 'review';
  return {
    stage,
    pageId: (current ?? pages[0])?.id,
    answers: merged,
    fullQuotaIds,
    dirty: pending !== undefined || Object.keys(prefill).length > 0,
  };
}

interface SurveyFlowProps {
  survey: SurveyPayload;
  prefill: Answers;
  step: string | undefined;
  nextSurvey: { slug: string; title: I18n; minutes: number } | undefined;
}

export function SurveyFlow({ survey, prefill, step: urlStep, nextSurvey }: SurveyFlowProps) {
  const t = useTranslations('survey');
  const home = useTranslations('home');
  const locale = useLocale();
  const { version, slug } = survey;
  const key = unsentKey(survey);

  const [store] = useState(() => createSurveyStore(initialState(survey, prefill, urlStep)));
  const { stage, pageId, answers, errors, fullQuotaIds, dirty, setAnswer, setErrors, setError, markSaved } = useStore(store);
  const [saveFailed, setSaveFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);

  const pages = visiblePages(version, answers);
  const questions = pages.flatMap((page) => page.questions);
  const answered = questions.filter((q) => isAnswered(answers[q.id])).length;
  const pageIndex = Math.max(0, pages.findIndex((page) => page.id === pageId));
  const page = pages[pageIndex];
  const isOpen = stage === 'page' || stage === 'review';

  // Every step is a history entry, so the browser's Back button moves through the survey.
  const goTo = (to: Stage, id?: string) => {
    store.getState().goTo(to, id);
    window.history.pushState(null, '', stepUrl(to, id));
  };

  useEffect(() => {
    const first = store.getState();
    window.history.replaceState(null, '', stepUrl(first.stage, first.pageId));

    const onPopState = () => {
      const current = store.getState();
      if (current.stage === 'done' || current.stage === 'full') return;
      const to = new URLSearchParams(window.location.search).get('step');
      if (to === null) current.goTo('intro');
      else if (to === 'review') current.goTo('review');
      else if (visiblePages(version, current.answers).some((p) => p.id === to)) current.goTo('page', to);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [store, version]);

  useEffect(() => {
    if (!dirty || !isOpen) return;
    unsent.set(key, answers);
    const abort = new AbortController();
    const timer = setTimeout(() => {
      putProgress(slug, answers, abort.signal).then(
        (result) => {
          setSaveFailed(false);
          markSaved(answers, result.fullQuotaIds);
          unsent.delete(key);
        },
        () => {
          if (!abort.signal.aborted) setSaveFailed(true);
        },
      );
    }, AUTOSAVE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [answers, dirty, isOpen, key, markSaved, slug]);

  useEffect(() => {
    if (!dirty || !isOpen) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, isOpen]);

  // Leaving inside the autosave delay must not lose the last answer.
  useEffect(
    () => () => {
      const last = store.getState();
      if (last.dirty && (last.stage === 'page' || last.stage === 'review')) {
        putProgress(slug, last.answers).catch(() => undefined);
      }
    },
    [slug, store],
  );

  // Each step replaces the last one in place, so move focus and scroll to its heading.
  const heading = useRef<HTMLHeadingElement>(null);
  const step = `${stage}:${page?.id ?? ''}`;
  const lastStep = useRef(step);
  const questionToFocus = useRef<string>(undefined);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const field = questionToFocus.current && document.getElementById(questionToFocus.current);
    questionToFocus.current = undefined;
    if (field) {
      field.scrollIntoView();
      (field.querySelector<HTMLElement>('input:checked') ?? field.querySelector<HTMLElement>('input, select, textarea'))?.focus();
      return;
    }
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  const showErrors = (found: Record<string, string>) => {
    setErrors(found);
    const first = questions.find((q) => found[q.id] !== undefined);
    const target = pages.find((p) => p.questions.some((q) => q.id === first?.id));
    if (!first || !target) return;
    if (target.id !== page?.id || stage !== 'page') {
      goTo('page', target.id);
      setErrors(found);
    }
    requestAnimationFrame(() => {
      document.getElementById(first.id)?.querySelector<HTMLElement>('input, select, textarea')?.focus();
    });
  };

  const send = async () => {
    setSending(true);
    setSendFailed(false);
    try {
      const result = await postAnswers(slug, answers, locale);
      if (!('fieldErrors' in result)) unsent.delete(key);
      if ('state' in result) goTo(result.state === 'completed' ? 'done' : 'full');
      else if (result.code === 'ALREADY_RESPONDED') goTo('done');
      else showErrors(result.fieldErrors);
    } catch {
      setSendFailed(true);
    } finally {
      setSending(false);
    }
  };

  const next = () => {
    if (!page) return;
    const found = validateQuestions(page.questions, answers, locale);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    if (matchingQuotas(version, answers).some((quota) => fullQuotaIds.includes(quota.id))) {
      void send();
      return;
    }
    const following = pages[pageIndex + 1];
    if (following) goTo('page', following.id);
    else goTo('review');
  };

  const back = () => {
    if (stage === 'review') goTo('page', pages.at(-1)?.id);
    else if (pageIndex > 0) goTo('page', pages[pageIndex - 1]?.id);
    else goTo('intro');
  };

  const errorCount = Object.keys(errors).length;

  let saveStatus = '';
  if (saveFailed) saveStatus = t('saveFailed');
  else if (dirty) saveStatus = t('saving');
  else if (answered > 0) saveStatus = t('saved');

  const total = questions.length;

  return (
    <div className={styles['stage']}>
      {isOpen && (
        <div className={styles['top']}>
          <button type="button" onClick={back}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m14 7-5 5 5 5" />
            </svg>
            {t('back')}
          </button>
          <ProgressBar answered={answered} total={total} label={t('progress', { answered, total })} />
          <span aria-hidden="true">{t('progressShort', { answered, total })}</span>
        </div>
      )}
      {stage === 'intro' && <div className={styles['top']} />}
      {stage === 'done' && (
        <svg className={styles['picture']} viewBox="0 0 190 190" aria-hidden="true">
          <circle cx="95" cy="95" r="58" fill="var(--accent)" />
          <path className={styles['tick']} d="m70 97 17 17 34-36" fill="none" stroke="#fff" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
          <g className={styles['rays']} strokeWidth={9} strokeLinecap="round">
            <path d="M95 12v10M168 60l-9 5M30 140l8-6" stroke="#f0a024" />
            <path d="M22 60l9 5M160 140l-8-6M95 178v-10" stroke="#8a5be0" />
          </g>
        </svg>
      )}
      {stage === 'full' && <div className={styles['top']} />}

      <main id="content" className={styles['sheet']}>
        {stage === 'intro' && (
          <section className={styles['step']}>
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {version.title[locale]}
              </h1>
              <p className={styles['lead']}>{version.intro[locale]}</p>
            </div>
            <p>{t('facts', { minutes: survey.minutes })}</p>
            <div className={styles['actions']}>
              <button type="button" className="button" onClick={() => { goTo('page', pages[0]?.id); }}>
                {t('start')}
              </button>
            </div>
          </section>
        )}

        {stage === 'page' && page && (
          <form
            className={styles['step']}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              next();
            }}
          >
            <h1 ref={heading} tabIndex={-1}>
              {page.title?.[locale] ?? version.title[locale]}
            </h1>
            {page.questions.map((question) => (
              <QuestionField
                key={question.id}
                question={question}
                value={answers[question.id]}
                error={errors[question.id]}
                locale={locale}
                onChange={(value) => {
                  setAnswer(question.id, value);
                }}
                onBlur={() => {
                  // Leaving a question empty isn't a mistake until they press Continue.
                  if (isAnswered(answers[question.id])) {
                    setError(question.id, validateQuestion(question, answers[question.id], locale));
                  }
                }}
              />
            ))}
            <p className={styles['summary']} role="alert">
              {errorCount > 0 && t('fixErrors', { count: errorCount })}
              {sendFailed && t('sendFailed')}
            </p>
            <div className={styles['actions']}>
              <button type="submit" className="button" disabled={sending}>
                {pageIndex === pages.length - 1 ? t('review') : t('next')}
              </button>
              <p className={styles['status']} aria-live="polite">
                {saveStatus}
              </p>
            </div>
          </form>
        )}

        {stage === 'review' && (
          <section className={styles['step']}>
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {t('reviewTitle')}
              </h1>
              <p className={styles['lead']}>{t('reviewIntro')}</p>
            </div>
            <dl className={styles['review']}>
              {pages.flatMap((p) =>
                p.questions.map((question) => (
                  <div key={question.id}>
                    <dt>{question.label[locale]}</dt>
                    <dd>{formatAnswer(question, answers[question.id], locale) ?? <span>{t('empty')}</span>}</dd>
                    <dd>
                      <button
                        type="button"
                        className="link"
                        aria-label={t('changeLabel', { question: question.label[locale] })}
                        onClick={() => {
                          questionToFocus.current = question.id;
                          goTo('page', p.id);
                        }}
                      >
                        {t('change')}
                      </button>
                    </dd>
                  </div>
                )),
              )}
            </dl>
            <p className={styles['summary']} role="alert">
              {sendFailed && t('sendFailed')}
            </p>
            <div className={styles['actions']}>
              <button type="button" className="button" disabled={sending} onClick={() => { void send(); }}>
                {sending ? t('sending') : t('send')}
              </button>
              <p className={styles['status']} aria-live="polite">
                {saveStatus}
              </p>
            </div>
          </section>
        )}

        {(stage === 'done' || stage === 'full') && (
          <section className={styles['step']}>
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {stage === 'done' ? t('doneTitle') : t('fullTitle')}
              </h1>
              <p className={styles['lead']}>
                {stage === 'done' ? t('doneBody', { title: version.title[locale] }) : t('fullBody')}
              </p>
            </div>
            {nextSurvey && (
              <div className={styles['next']}>
                <SurveyIcon slug={nextSurvey.slug} />
                <div>
                  <b>{nextSurvey.title[locale]}</b>
                  <span className={styles['muted']}>{home('minutes', { count: nextSurvey.minutes })}</span>
                </div>
              </div>
            )}
            <div className={styles['actions']}>
              {nextSurvey ? (
                <Link href={`/surveys/${nextSurvey.slug}`} className="button">
                  {t('startNext')}
                </Link>
              ) : (
                <Link href="/" className="button">
                  {t('otherSurveys')}
                </Link>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
