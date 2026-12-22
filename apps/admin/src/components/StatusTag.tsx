import type { ResponseState, SurveyStatus } from '@jajak/survey-schema';
import { Tag } from 'antd';

const looks = {
  draft: ['default', 'Draft'],
  published: ['green', 'Published'],
  closed: ['orange', 'Closed'],
  in_progress: ['default', 'Not finished'],
  completed: ['green', 'Completed'],
  screened_out: ['orange', 'Screened out'],
} satisfies Record<SurveyStatus | ResponseState, [color: string, text: string]>;

export function StatusTag({ status }: { status: SurveyStatus | ResponseState }) {
  const [color, text] = looks[status];
  return (
    <Tag color={color} bordered={false}>
      {text}
    </Tag>
  );
}
