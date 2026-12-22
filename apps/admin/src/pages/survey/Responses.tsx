import { DownloadOutlined } from '@ant-design/icons';
import { ProTable } from '@ant-design/pro-components';
import type { ProColumns } from '@ant-design/pro-components';
import { visibleQuestions } from '@jajak/survey-schema';
import type { AdminSurvey, ResponseRow, ResponseState, SurveyVersion } from '@jajak/survey-schema';
import { formatAnswer } from '@jajak/survey-ui';
import { Button, Descriptions, Drawer, Select, Skeleton } from 'antd';
import { useEffect, useState } from 'react';
import { csvUrl, getVersion, listResponses } from '@/api';
import { StatusTag } from '@/components/StatusTag';

export function Responses({ survey }: { survey: AdminSurvey }) {
  const [state, setState] = useState<ResponseState>();
  const [quotaId, setQuotaId] = useState<string>();
  const [open, setOpen] = useState<ResponseRow>();

  const columns: ProColumns<ResponseRow>[] = [
    {
      title: 'Response',
      dataIndex: 'id',
      render: (_, row) => (
        <Button type="link" style={{ padding: 0 }} onClick={() => { setOpen(row); }}>
          {row.id}
        </Button>
      ),
    },
    { title: 'Respondent', dataIndex: 'respondent' },
    { title: 'Result', dataIndex: 'state', render: (_, row) => <StatusTag status={row.state} /> },
    { title: 'Quota', dataIndex: 'quotaLabels', render: (_, row) => row.quotaLabels.join(', ') || '-' },
    { title: 'Version', dataIndex: 'version' },
    { title: 'Last answer', dataIndex: 'updatedAt', valueType: 'dateTime' },
  ];

  return (
    <>
      <ProTable<ResponseRow, { state: ResponseState | undefined; quotaId: string | undefined }>
        rowKey="id"
        columns={columns}
        search={false}
        options={false}
        params={{ state, quotaId }}
        pagination={{ defaultPageSize: 20, showSizeChanger: false }}
        request={async ({ current = 1, pageSize = 20, state: byState, quotaId: byQuota }) => {
          const { items, total } = await listResponses(survey.id, { page: current, pageSize, state: byState, quotaId: byQuota });
          return { data: items, total, success: true };
        }}
        headerTitle={
          <span style={{ display: 'flex', gap: 10 }}>
            <Select
              allowClear
              placeholder="Any result"
              aria-label="Filter by result"
              style={{ width: 160 }}
              value={state}
              onChange={setState}
              options={[
                { value: 'completed', label: 'Completed' },
                { value: 'screened_out', label: 'Screened out' },
                { value: 'in_progress', label: 'Not finished' },
              ]}
            />
            {survey.quotas.length > 0 && (
              <Select
                allowClear
                placeholder="Any quota"
                aria-label="Filter by quota"
                style={{ width: 160 }}
                value={quotaId}
                onChange={setQuotaId}
                options={survey.quotas.map((q) => ({ value: q.id, label: q.label }))}
              />
            )}
          </span>
        }
        toolBarRender={() => [
          <Button key="csv" icon={<DownloadOutlined />} href={csvUrl(survey.id)}>
            Download CSV
          </Button>,
        ]}
      />
      <Drawer width={520} open={open !== undefined} onClose={() => { setOpen(undefined); }} title={open && `${open.id}, ${open.respondent}`}>
        {open && <Answers key={open.id} surveyId={survey.id} response={open} />}
      </Drawer>
    </>
  );
}

/** Shows answers against the version they were given to, not today's draft. */
function Answers({ surveyId, response }: { surveyId: string; response: ResponseRow }) {
  const [version, setVersion] = useState<SurveyVersion>();
  useEffect(() => {
    void getVersion(surveyId, response.version).then(setVersion);
  }, [surveyId, response.version]);

  if (!version) return <Skeleton active />;
  return (
    <Descriptions
      column={1}
      layout="vertical"
      colon={false}
      items={visibleQuestions(version, response.answers).map((q) => ({
        key: q.id,
        label: q.label.en,
        children: <strong>{formatAnswer(q, response.answers[q.id], 'en') ?? 'No answer'}</strong>,
      }))}
    />
  );
}
