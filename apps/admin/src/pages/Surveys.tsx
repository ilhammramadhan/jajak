import { PlusOutlined } from '@ant-design/icons';
import { ModalForm, PageContainer, ProFormText, ProTable } from '@ant-design/pro-components';
import type { ProColumns } from '@ant-design/pro-components';
import type { AdminSurveyRow } from '@jajak/survey-schema';
import { Access, history, Link, useAccess } from '@umijs/max';
import { Button, Progress } from 'antd';
import { createSurvey, listSurveys } from '@/api';
import { StatusTag } from '@/components/StatusTag';

const columns: ProColumns<AdminSurveyRow>[] = [
  {
    title: 'Survey',
    dataIndex: ['title', 'en'],
    render: (_, row) => (
      <Link to={`/surveys/${row.id}`}>
        <strong>{row.title.en || row.title.id || 'Untitled'}</strong>
      </Link>
    ),
  },
  { title: 'Status', dataIndex: 'status', width: 130, render: (_, row) => <StatusTag status={row.status} /> },
  { title: 'Version', dataIndex: 'version', width: 100, render: (_, row) => row.version || '-' },
  { title: 'Completed', dataIndex: 'completed', width: 120, sorter: (a, b) => a.completed - b.completed },
  {
    title: 'Quotas',
    dataIndex: 'quotas',
    width: 280,
    render: (_, row) =>
      row.quotas.length === 0
        ? 'None'
        : row.quotas.map((quota) => (
            <div key={quota.id} style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 12 }}>
              <span>{quota.label}</span>
              <Progress
                size="small"
                percent={(quota.completed / quota.cap) * 100}
                status="normal"
                format={() => `${String(quota.completed)}/${String(quota.cap)}`}
              />
            </div>
          )),
  },
  { title: 'Last change', dataIndex: 'updatedAt', valueType: 'fromNow', width: 150 },
];

export default function Surveys() {
  const { canEdit } = useAccess();
  return (
    <PageContainer
      title="Surveys"
      extra={
        <Access accessible={canEdit}>
          <ModalForm<{ title: string }>
            title="New survey"
            width={440}
            trigger={
              <Button type="primary" icon={<PlusOutlined />}>
                New survey
              </Button>
            }
            submitter={{ searchConfig: { submitText: 'Create survey', resetText: 'Cancel' } }}
            onFinish={async ({ title }) => {
              const survey = await createSurvey(title);
              history.push(`/surveys/${survey.id}`);
              return true;
            }}
          >
            <ProFormText
              name="title"
              label="Title in English"
              extra="You can add the Indonesian title in the editor."
              rules={[{ required: true, whitespace: true, message: 'Enter a title.' }]}
              fieldProps={{ maxLength: 120 }}
            />
          </ModalForm>
        </Access>
      }
    >
      <ProTable<AdminSurveyRow>
        rowKey="id"
        columns={columns}
        search={false}
        options={false}
        pagination={false}
        request={async () => ({ data: await listSurveys(), success: true })}
      />
    </PageContainer>
  );
}
