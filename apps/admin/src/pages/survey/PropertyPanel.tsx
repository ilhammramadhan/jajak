import { PlusOutlined } from '@ant-design/icons';
import { createForm, onFormValuesChange } from '@formily/core';
import type { Field } from '@formily/core';
import { ArrayBase, ArrayItems, FormItem, FormLayout, NumberPicker, Select, Switch } from '@formily/antd-v5';
import { connect, createSchemaField, FormProvider, mapProps } from '@formily/react';
import type { ISchema } from '@formily/react';
import type { Option, Question, QuestionType } from '@jajak/survey-schema';
import { Button } from 'antd';
import { createContext, useContext, useState } from 'react';
import { ConditionBuilder } from '@/components/ConditionBuilder';
import { I18nInput } from '@/components/I18nInput';
import { newId } from './newId';
import { toQuestion, toValues } from './panelValues';
import type { PanelValues } from './panelValues';

const typeNames: Record<QuestionType, string> = {
  single: 'Single choice',
  multiple: 'Multiple choice',
  dropdown: 'Dropdown',
  shortText: 'Short text',
  longText: 'Long text',
  number: 'Number',
  date: 'Date',
  rating: 'Rating',
};

const EarlierQuestions = createContext<Question[]>([]);

const ConditionField = connect(
  (props: { value?: Question['showIf']; onChange?: (value: Question['showIf']) => void; disabled?: boolean }) => (
    <ConditionBuilder {...props} questions={useContext(EarlierQuestions)} addLabel="Show only if…" />
  ),
  mapProps((props, field) => ({ ...props, disabled: (field as Field).disabled })),
);
const TextField = connect(I18nInput, mapProps((props, field) => ({ ...props, disabled: (field as Field).disabled })));

function OptionAddition() {
  const array = ArrayBase.useArray();
  if (!array || array.field.disabled) return null;
  const option: Option = { id: '', label: { en: '', id: '' } };
  return (
    <Button block type="dashed" icon={<PlusOutlined />} onClick={() => void array.field.push({ ...option, id: newId('a') })}>
      Add answer
    </Button>
  );
}

function OptionRow({ children }: { children?: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, marginBottom: 12, alignItems: 'start' }}>{children}</div>;
}

function RowButtons({ children }: { children?: React.ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 6 }}>{children}</div>;
}

const SchemaField = createSchemaField({
  components: { FormItem, Select, Switch, NumberPicker, ArrayItems, TextField, ConditionField, OptionAddition, OptionRow, RowButtons },
});

/** Shows a field only for some question types. Hidden fields drop their value. */
const onlyFor =
  (...types: QuestionType[]) =>
  (field: Field) => {
    field.visible = types.includes(field.query('type').value() as QuestionType);
  };

const numberField = (title: string, ...types: QuestionType[]): ISchema => ({
  type: 'number',
  title,
  'x-decorator': 'FormItem',
  'x-component': 'NumberPicker',
  'x-reactions': onlyFor(...types),
});
// 'any' because Formily fills an empty 'object' field with {}, which isn't a valid text.
const textField = (title: string, props: object = {}): ISchema => ({
  type: 'any',
  title,
  'x-decorator': 'FormItem',
  'x-component': 'TextField',
  'x-component-props': { label: title, ...props },
});

const schema: ISchema = {
  type: 'object',
  properties: {
    label: textField('Question', { multiline: true }),
    type: {
      type: 'string',
      title: 'Type',
      enum: Object.entries(typeNames).map(([value, label]) => ({ value, label })),
      'x-decorator': 'FormItem',
      'x-component': 'Select',
    },
    required: { type: 'boolean', title: 'Answer required', 'x-decorator': 'FormItem', 'x-component': 'Switch' },
    options: {
      type: 'array',
      title: 'Answers',
      'x-decorator': 'FormItem',
      'x-component': 'ArrayItems',
      'x-reactions': onlyFor('single', 'multiple', 'dropdown'),
      items: {
        type: 'object',
        properties: {
          row: {
            type: 'void',
            'x-component': 'OptionRow',
            properties: {
              label: { type: 'any', 'x-component': 'TextField', 'x-component-props': { label: 'Answer' } },
              buttons: {
                type: 'void',
                'x-component': 'RowButtons',
                properties: {
                  up: { type: 'void', 'x-component': 'ArrayItems.MoveUp' },
                  remove: { type: 'void', 'x-component': 'ArrayItems.Remove' },
                },
              },
            },
          },
        },
      },
      properties: { add: { type: 'void', 'x-component': 'OptionAddition' } },
    },
    scale: {
      type: 'number',
      title: 'Scale',
      enum: [
        { value: 5, label: '1 to 5' },
        { value: 10, label: '1 to 10' },
      ],
      'x-decorator': 'FormItem',
      'x-component': 'Select',
      'x-reactions': onlyFor('rating'),
    },
    scaleLow: { ...textField('Lowest means'), 'x-reactions': onlyFor('rating') },
    scaleHigh: { ...textField('Highest means'), 'x-reactions': onlyFor('rating') },
    'validation.min': numberField('Lowest number allowed', 'number'),
    'validation.max': numberField('Highest number allowed', 'number'),
    unit: {
      type: 'string',
      title: 'Counts',
      enum: [
        { value: 'hour', label: 'Hours' },
        { value: 'month', label: 'Months' },
      ],
      'x-decorator': 'FormItem',
      'x-component': 'Select',
      'x-component-props': { allowClear: true, placeholder: 'Just a number' },
      'x-reactions': onlyFor('number'),
    },
    'validation.minLength': numberField('Fewest characters', 'shortText', 'longText'),
    'validation.maxLength': numberField('Most characters', 'shortText', 'longText'),
    'validation.minChoices': numberField('Fewest choices', 'multiple'),
    'validation.maxChoices': numberField('Most choices', 'multiple'),
    help: textField('Help text (optional)'),
    showIf: { type: 'any', title: 'Condition', 'x-decorator': 'FormItem', 'x-component': 'ConditionField' },
  },
};

interface PropertyPanelProps {
  question: Question;
  earlier: Question[];
  readOnly: boolean;
  onChange: (question: Question) => void;
}

/** Mount with key={question.id}: the form reads the question once and then owns it. */
export function PropertyPanel({ question, earlier, readOnly, onChange }: PropertyPanelProps) {
  const [form] = useState(() => {
    // Compared after the same round trip, so opening a question never counts as an edit.
    let last = JSON.stringify(toQuestion(toValues(question)));
    return createForm<PanelValues>({
      initialValues: toValues(question),
      disabled: readOnly,
      effects: () => {
        onFormValuesChange((current) => {
          // A plain copy, so nothing outside the form holds Formily's observable objects.
          const next = JSON.stringify(toQuestion(current.getFormState().values as PanelValues));
          if (next === last) return;
          last = next;
          onChange(JSON.parse(next) as Question);
        });
      },
    });
  });

  return (
    <EarlierQuestions.Provider value={earlier}>
      <FormProvider form={form}>
        <FormLayout layout="vertical" feedbackLayout="terse" colon={false}>
          <SchemaField schema={schema} />
        </FormLayout>
      </FormProvider>
    </EarlierQuestions.Provider>
  );
}
