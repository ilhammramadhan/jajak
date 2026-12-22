import { PageContainer } from '@ant-design/pro-components';
import type { AdminSurvey, SurveyDraft, SurveyProblem } from '@jajak/survey-schema';
import { useAccess, useParams } from '@umijs/max';
import { Alert, App, Button, Popconfirm, Result, Skeleton, Space } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { closeSurvey, getSurvey, publishSurvey, saveDraft } from '@/api';
import { StatusTag } from '@/components/StatusTag';
import { Questions } from './Questions';
import { Quotas } from './Quotas';
import { Responses } from './Responses';

const AUTOSAVE_MS = 800;
type SaveState = 'saved' | 'saving' | 'failed';
const saveText: Record<SaveState, string> = {
  saved: 'Draft saved',
  saving: 'Saving…',
  failed: 'Not saved. Check your connection; the next change tries again.',
};

export default function SurveyPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [survey, setSurvey] = useState<AdminSurvey>();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    getSurvey(id).then(setSurvey, () => {
      setMissing(true);
    });
  }, [id]);

  if (missing) return <Result status="404" title="This survey couldn’t be opened" subTitle="It may have been removed." />;
  if (!survey) return <Skeleton active style={{ padding: 28 }} />;
  return <Editor key={survey.id} initial={survey} />;
}

function Editor({ initial }: { initial: AdminSurvey }) {
  const { canEdit } = useAccess();
  const { message } = App.useApp();
  const [survey, setSurvey] = useState(initial);
  const [draft, setDraft] = useState(initial.draft);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [problems, setProblems] = useState<SurveyProblem[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [tab, setTab] = useState('questions');

  // Saves run one after another, so an older draft can never land on top of a newer one.
  const unsaved = useRef<SurveyDraft | undefined>(undefined);
  const queue = useRef(Promise.resolve(true));
  const flush = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const next = unsaved.current;
      if (!next) return true;
      try {
        const saved = await saveDraft(initial.id, next);
        setSurvey(saved);
        if (unsaved.current === next) {
          unsaved.current = undefined;
          setSaveState('saved');
        }
        return true;
      } catch {
        setSaveState('failed');
        return false;
      }
    });
    return queue.current;
  }, [initial.id]);

  useEffect(() => {
    if (!unsaved.current) return;
    const timer = setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [draft, flush]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      void flush();
    };
  }, [flush]);

  const change = useCallback((update: (current: SurveyDraft) => SurveyDraft) => {
    setDraft((current) => {
      const next = update(current);
      unsaved.current = next;
      return next;
    });
    setSaveState('saving');
    setProblems([]);
  }, []);

  const publish = async () => {
    setPublishing(true);
    try {
      if (!(await flush())) return;
      const result = await publishSurvey(survey.id);
      if ('problems' in result) {
        setProblems(result.problems);
        setTab(result.problems.every((p) => p.quotaId !== undefined) ? 'quotas' : 'questions');
      } else {
        setSurvey(result.survey);
        setProblems([]);
        void message.success(`Version ${String(result.survey.version)} is published.`);
      }
    } finally {
      setPublishing(false);
    }
  };

  const actions = canEdit && [
    <span key="saved" style={{ color: saveState === 'failed' ? '#b3201b' : 'var(--ink-soft)' }} aria-live="polite">
      {saveText[saveState]}
    </span>,
    survey.status === 'published' && (
      <Popconfirm
        key="close"
        title="Close this survey?"
        description="Members won’t be able to open it. Responses are kept."
        okText="Close survey"
        cancelText="Cancel"
        onConfirm={async () => {
          setSurvey(await closeSurvey(survey.id));
        }}
      >
        <Button>Close survey</Button>
      </Popconfirm>
    ),
    <Button
      key="publish"
      type="primary"
      loading={publishing}
      disabled={survey.status === 'published' && !survey.hasUnpublishedChanges && saveState === 'saved'}
      onClick={() => void publish()}
    >
      {survey.status === 'published' ? 'Publish changes' : 'Publish'}
    </Button>,
  ];

  return (
    <PageContainer
      title={draft.title.en || 'Untitled'}
      breadcrumb={{}}
      tags={
        <Space size={4}>
          <StatusTag status={survey.status} />
          {survey.version > 0 && <span style={{ color: 'var(--ink-soft)' }}>Version {survey.version}</span>}
        </Space>
      }
      extra={actions}
      tabList={[
        { key: 'questions', tab: 'Questions' },
        { key: 'quotas', tab: `Quotas (${String(draft.quotas.length)})` },
        { key: 'responses', tab: `Responses (${String(survey.completed)})` },
      ]}
      tabActiveKey={tab}
      onTabChange={setTab}
    >
      {problems.length > 0 && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`Fix ${String(problems.length)} ${problems.length === 1 ? 'thing' : 'things'} before publishing`}
          description={problems
            .filter((p) => !p.questionId && !p.quotaId)
            .map((p) => <div key={p.message}>{p.message}</div>)}
        />
      )}
      {tab === 'questions' && <Questions draft={draft} change={change} readOnly={!canEdit} problems={problems} />}
      {tab === 'quotas' && (
        <Quotas draft={draft} change={change} readOnly={!canEdit} counts={survey.quotas} problems={problems} />
      )}
      {tab === 'responses' && <Responses survey={survey} />}
    </PageContainer>
  );
}
