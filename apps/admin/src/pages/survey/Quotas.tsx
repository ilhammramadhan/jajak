import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { Quota, QuotaCount } from '@jajak/survey-schema';
import { Button, Card, Empty, Form, Input, InputNumber, Progress, Space } from 'antd';
import { ConditionBuilder } from '@/components/ConditionBuilder';
import { newId } from './newId';
import type { DraftTabProps } from './types';

export function Quotas({ draft, change, readOnly, counts, problems }: DraftTabProps & { counts: QuotaCount[] }) {
  const questions = draft.pages.flatMap((page) => page.questions);
  const update = (id: string, fields: Partial<Quota>) => {
    change((d) => ({ ...d, quotas: d.quotas.map((q) => (q.id === id ? { ...q, ...fields } : q)) }));
  };
  const add = () => {
    const quota: Quota = { id: newId('quota'), label: '', cap: 100, match: { all: [] }, whenFull: 'screenOut' };
    change((d) => ({ ...d, quotas: [...d.quotas, quota] }));
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%', maxWidth: 860 }}>
      <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
        A quota limits how many people from one group can answer. Once it’s full, others in that group are told so and stop early.
      </p>
      {draft.quotas.map((quota) => {
        const count = counts.find((c) => c.id === quota.id);
        const isEmpty = 'all' in quota.match && quota.match.all.length === 0;
        return (
          <Card
            key={quota.id}
            title={quota.label || 'New quota'}
            extra={
              !readOnly && (
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => { change((d) => ({ ...d, quotas: d.quotas.filter((q) => q.id !== quota.id) })); }}
                >
                  Delete
                </Button>
              )
            }
          >
            {problems
              .filter((p) => p.quotaId === quota.id)
              .map((p) => (
                <p key={p.message} style={{ color: '#b3201b', fontWeight: 600 }}>
                  {p.message}
                </p>
              ))}
            {count && (
              <div style={{ marginBottom: 20 }}>
                <Progress percent={(count.completed / quota.cap) * 100} showInfo={false} />
                {count.completed} of {quota.cap} completed, {count.screenedOut} screened out
              </div>
            )}
            <Form layout="vertical" disabled={readOnly}>
              <Space size={16} align="start">
                <Form.Item label="Name">
                  <Input value={quota.label} onChange={(e) => { update(quota.id, { label: e.target.value }); }} />
                </Form.Item>
                <Form.Item label="Limit">
                  <InputNumber min={1} precision={0} value={quota.cap} onChange={(cap) => { if (cap) update(quota.id, { cap }); }} />
                </Form.Item>
              </Space>
              <Form.Item label="Who counts" style={{ marginBottom: 0, maxWidth: 520 }}>
                <ConditionBuilder
                  value={isEmpty ? undefined : quota.match}
                  questions={questions}
                  disabled={readOnly}
                  onChange={(match) => { update(quota.id, { match: match ?? { all: [] } }); }}
                />
              </Form.Item>
            </Form>
          </Card>
        );
      })}
      {draft.quotas.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No quotas. Anyone can answer." />}
      {!readOnly && (
        <Button icon={<PlusOutlined />} onClick={add}>
          Add quota
        </Button>
      )}
    </Space>
  );
}
