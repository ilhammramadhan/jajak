import { ArrowDownOutlined, ArrowUpOutlined, BranchesOutlined, CopyOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { isAnswered, visibleQuestions } from '@jajak/survey-schema';
import type { Answers, Locale, Page, Question, SurveyDraft, SurveyVersion } from '@jajak/survey-schema';
import { QuestionField } from '@jajak/survey-ui';
import { Button, Empty, Form, InputNumber, Segmented, Switch, Tooltip } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { I18nInput } from '@/components/I18nInput';
import { describeCondition } from '@/describeCondition';
import { newId } from './newId';
import { PropertyPanel } from './PropertyPanel';
import styles from './Questions.module.less';
import type { DraftTabProps } from './types';

type Selection = { kind: 'survey' } | { kind: 'page'; id: string } | { kind: 'question'; id: string };

const blank = { en: '', id: '' };
const newQuestion = (): Question => ({ id: newId('q'), type: 'shortText', label: blank, required: true });

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function Questions({ draft, change, readOnly, problems }: DraftTabProps) {
  const [selected, setSelected] = useState<Selection>({ kind: 'survey' });

  const all = draft.pages.flatMap((page) => page.questions);
  const question = selected.kind === 'question' ? all.find((q) => q.id === selected.id) : undefined;
  const page =
    selected.kind === 'page'
      ? draft.pages.find((p) => p.id === selected.id)
      : (draft.pages.find((p) => p.questions.some((q) => q.id === question?.id)) ?? draft.pages[0]);

  const changePage = (id: string, update: (page: Page) => Page) => {
    change((d) => ({ ...d, pages: d.pages.map((p) => (p.id === id ? update(p) : p)) }));
  };
  const addQuestion = (pageId: string, added = newQuestion(), at = Infinity) => {
    changePage(pageId, (p) => ({ ...p, questions: [...p.questions.slice(0, at), added, ...p.questions.slice(at)] }));
    setSelected({ kind: 'question', id: added.id });
  };
  const addPage = () => {
    const id = newId('p');
    change((d) => ({ ...d, pages: [...d.pages, { id, questions: [] }] }));
    setSelected({ kind: 'page', id });
  };

  return (
    <div className={styles['panes']}>
      <nav className={styles['outline']} aria-label="Survey outline">
        <button
          type="button"
          className={styles['item']}
          aria-current={selected.kind === 'survey' || undefined}
          onClick={() => { setSelected({ kind: 'survey' }); }}
        >
          Survey details
        </button>
        {draft.pages.map((p, pageIndex) => (
          <section key={p.id}>
            <Row
              label={p.title?.en || `Page ${String(pageIndex + 1)}`}
              strong
              active={selected.kind === 'page' && selected.id === p.id}
              readOnly={readOnly}
              onSelect={() => { setSelected({ kind: 'page', id: p.id }); }}
              onMove={(by) => { change((d) => ({ ...d, pages: move(d.pages, pageIndex, pageIndex + by) })); }}
              canMoveUp={pageIndex > 0}
              canMoveDown={pageIndex < draft.pages.length - 1}
              onDelete={
                draft.pages.length > 1 && p.questions.length === 0
                  ? () => {
                      change((d) => ({ ...d, pages: d.pages.filter((x) => x.id !== p.id) }));
                      setSelected({ kind: 'survey' });
                    }
                  : undefined
              }
            />
            {p.questions.map((q, index) => (
              <Row
                key={q.id}
                label={q.label.en || 'New question'}
                branched={q.showIf !== undefined}
                hasProblem={problems.some((x) => x.questionId === q.id)}
                active={question?.id === q.id}
                readOnly={readOnly}
                onSelect={() => { setSelected({ kind: 'question', id: q.id }); }}
                onMove={(by) => { changePage(p.id, (x) => ({ ...x, questions: move(x.questions, index, index + by) })); }}
                canMoveUp={index > 0}
                canMoveDown={index < p.questions.length - 1}
                onDuplicate={() => { addQuestion(p.id, { ...structuredClone(q), id: newId('q') }, index + 1); }}
                onDelete={() => {
                  changePage(p.id, (x) => ({ ...x, questions: x.questions.filter((y) => y.id !== q.id) }));
                  setSelected({ kind: 'page', id: p.id });
                }}
              />
            ))}
            {!readOnly && (
              <Button type="link" size="small" icon={<PlusOutlined />} onClick={() => { addQuestion(p.id); }}>
                Add question
              </Button>
            )}
          </section>
        ))}
        {!readOnly && (
          <Button block icon={<PlusOutlined />} onClick={addPage}>
            Add page
          </Button>
        )}
      </nav>

      <Preview draft={draft} page={page} selectedId={question?.id} onSelect={(id) => { setSelected({ kind: 'question', id }); }} />

      <aside className={styles['panel']} aria-label="Properties">
        {question && (
          <>
            {problems
              .filter((p) => p.questionId === question.id)
              .map((p) => (
                <p key={p.message} className={styles['problem']}>
                  {p.message}
                </p>
              ))}
            <PropertyPanel
              key={question.id}
              question={question}
              earlier={all.slice(0, all.indexOf(question))}
              readOnly={readOnly}
              onChange={(next) => {
                change((d) => ({
                  ...d,
                  pages: d.pages.map((p) => ({ ...p, questions: p.questions.map((q) => (q.id === next.id ? next : q)) })),
                }));
              }}
            />
          </>
        )}
        {selected.kind === 'page' && page && (
          <Form layout="vertical" disabled={readOnly}>
            <Form.Item label="Page title">
              <I18nInput label="Page title" disabled={readOnly} value={page.title} onChange={(title) => { changePage(page.id, (p) => ({ ...p, title })); }} />
            </Form.Item>
          </Form>
        )}
        {selected.kind === 'survey' && <SurveyDetails draft={draft} change={change} readOnly={readOnly} />}
      </aside>
    </div>
  );
}

interface RowProps {
  label: string;
  active: boolean;
  readOnly: boolean;
  strong?: boolean;
  branched?: boolean;
  hasProblem?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: () => void;
  onMove: (by: -1 | 1) => void;
  onDuplicate?: () => void;
  onDelete?: (() => void) | undefined;
}

function Row(props: RowProps) {
  const { label, active, readOnly, strong, branched, hasProblem, canMoveUp, canMoveDown, onSelect, onMove, onDuplicate, onDelete } = props;
  return (
    <div>
      <button type="button" className={styles['item']} data-strong={strong} data-problem={hasProblem} aria-current={active || undefined} onClick={onSelect}>
        <span>{label}</span>
        {branched && <BranchesOutlined title="Has a condition" />}
      </button>
      {active && !readOnly && (
        <div className={styles['tools']}>
          <Button size="small" type="text" aria-label="Move up" icon={<ArrowUpOutlined />} disabled={!canMoveUp} onClick={() => { onMove(-1); }} />
          <Button size="small" type="text" aria-label="Move down" icon={<ArrowDownOutlined />} disabled={!canMoveDown} onClick={() => { onMove(1); }} />
          {onDuplicate && <Button size="small" type="text" aria-label="Duplicate" icon={<CopyOutlined />} onClick={onDuplicate} />}
          <Tooltip title={onDelete ? '' : 'Move or delete its questions first'}>
            <Button size="small" type="text" danger aria-label="Delete" icon={<DeleteOutlined />} disabled={!onDelete} onClick={onDelete} />
          </Tooltip>
        </div>
      )}
    </div>
  );
}

interface PreviewProps {
  draft: SurveyDraft;
  page: Page | undefined;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}

function Preview({ draft, page, selectedId, onSelect }: PreviewProps) {
  const [locale, setLocale] = useState<Locale>('en');
  const [applyConditions, setApplyConditions] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});

  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sheet.current?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  const all = draft.pages.flatMap((p) => p.questions);
  const version: SurveyVersion = { ...draft, surveyId: '', version: 0, publishedAt: '' };
  const visible = new Set(visibleQuestions(version, answers).map((q) => q.id));
  const questions = page?.questions.filter((q) => !applyConditions || visible.has(q.id)) ?? [];

  return (
    <div className={styles['preview']}>
      <div className={styles['bar']}>
        <Segmented
          value={locale}
          onChange={setLocale}
          options={[
            { value: 'en', label: 'English' },
            { value: 'id', label: 'Indonesian' },
          ]}
        />
        <label>
          <Switch size="small" checked={applyConditions} onChange={setApplyConditions} /> Apply conditions
        </label>
      </div>
      <div className={styles['sheet']} ref={sheet}>
        <h2>{page?.title?.[locale] || draft.title[locale] || 'Untitled'}</h2>
        {questions.map((q) => (
          <div
            key={q.id}
            className={styles['question']}
            data-selected={q.id === selectedId || undefined}
            onClickCapture={() => { if (q.id !== selectedId) onSelect(q.id); }}
          >
            {q.showIf && !applyConditions && <p className={styles['condition']}>Shown if {describeCondition(q.showIf, all)}</p>}
            <QuestionField
              question={q}
              value={answers[q.id]}
              locale={locale}
              onChange={(value) => {
                setAnswers((current) => {
                  const next = { ...current };
                  if (isAnswered(value)) next[q.id] = value;
                  else delete next[q.id];
                  return next;
                });
              }}
            />
          </div>
        ))}
        {questions.length === 0 && (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={page?.questions.length ? 'Your answers so far hide every question here.' : 'No questions on this page yet.'}
          />
        )}
      </div>
    </div>
  );
}

function SurveyDetails({ draft, change, readOnly }: Pick<DraftTabProps, 'draft' | 'change' | 'readOnly'>) {
  const text = (key: 'title' | 'summary' | 'intro', label: string, multiline = false) => (
    <Form.Item label={label}>
      <I18nInput label={label} multiline={multiline} disabled={readOnly} value={draft[key]} onChange={(value) => { change((d) => ({ ...d, [key]: value })); }} />
    </Form.Item>
  );
  return (
    <Form layout="vertical" disabled={readOnly}>
      {text('title', 'Title')}
      {text('summary', 'Summary for the survey list')}
      {text('intro', 'Introduction', true)}
      <Form.Item label="Minutes to finish">
        <InputNumber min={1} max={60} precision={0} value={draft.minutes} onChange={(value) => { if (value) change((d) => ({ ...d, minutes: value })); }} />
      </Form.Item>
    </Form>
  );
}
