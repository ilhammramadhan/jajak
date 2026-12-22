import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { hasOptions } from '@jajak/survey-schema';
import type { Answer, Condition, Operator, Question } from '@jajak/survey-schema';
import { Button, Input, InputNumber, Select, Space } from 'antd';
import styles from './ConditionBuilder.module.less';

type Mode = 'all' | 'any' | 'none';
type Rule = Extract<Condition, { question: string }>;

const MAX_DEPTH = 3;
const modes = [
  { value: 'all', label: 'All of these' },
  { value: 'any', label: 'Any of these' },
  { value: 'none', label: 'None of these' },
];

export const operatorText: Record<Operator, string> = {
  equals: 'is',
  notEquals: 'is not',
  in: 'is one of',
  notIn: 'is none of',
  gt: 'is more than',
  gte: 'is at least',
  lt: 'is less than',
  lte: 'is at most',
  answered: 'is answered',
  notAnswered: 'is not answered',
};

function operatorsFor(question: Question | undefined): Operator[] {
  if (!question) return ['answered'];
  if (hasOptions(question)) return ['equals', 'notEquals', 'in', 'notIn', 'answered', 'notAnswered'];
  if (question.type === 'number' || question.type === 'rating') {
    return ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'answered', 'notAnswered'];
  }
  return ['answered', 'notAnswered'];
}

const isRule = (condition: Condition): condition is Rule => 'question' in condition;
const needsList = (op: Operator) => op === 'in' || op === 'notIn';
const needsValue = (op: Operator) => op !== 'answered' && op !== 'notAnswered';

/** Reads any condition as one group, which is how the editor shows it. */
function toGroup(condition: Condition): { mode: Mode; items: Condition[] } {
  if ('all' in condition) return { mode: 'all', items: condition.all };
  if ('any' in condition) return { mode: 'any', items: condition.any };
  if ('not' in condition) {
    const inner = condition.not;
    return { mode: 'none', items: 'any' in inner ? inner.any : [inner] };
  }
  return { mode: 'all', items: [condition] };
}

function fromGroup(mode: Mode, items: Condition[]): Condition {
  if (mode === 'none') return { not: { any: items } };
  return mode === 'all' ? { all: items } : { any: items };
}

function newRule(question: Question): Rule {
  const op = operatorsFor(question)[0] ?? 'answered';
  return { question: question.id, op };
}

interface ConditionBuilderProps {
  value?: Condition | undefined;
  onChange?: (value: Condition | undefined) => void;
  /** Questions a rule may refer to. */
  questions: Question[];
  disabled?: boolean;
  addLabel?: string;
}

export function ConditionBuilder({ value, onChange, questions, disabled = false, addLabel = 'Add a rule' }: ConditionBuilderProps) {
  const [first] = questions;
  if (!first) return <span className={styles['note']}>Rules can use earlier questions. There are none yet.</span>;
  if (!value) {
    return (
      <Button icon={<PlusOutlined />} disabled={disabled} onClick={() => onChange?.({ all: [newRule(first)] })}>
        {addLabel}
      </Button>
    );
  }
  return (
    <Group
      value={value}
      depth={1}
      questions={questions}
      first={first}
      disabled={disabled}
      onChange={(next) => onChange?.(next)}
    />
  );
}

interface GroupProps {
  value: Condition;
  depth: number;
  questions: Question[];
  first: Question;
  disabled: boolean;
  /** Undefined when the last rule was removed. */
  onChange: (value: Condition | undefined) => void;
}

function Group({ value, depth, questions, first, disabled, onChange }: GroupProps) {
  const { mode, items } = toGroup(value);
  const setItems = (next: Condition[]) => {
    onChange(next.length > 0 ? fromGroup(mode, next) : undefined);
  };
  const setItem = (index: number, next: Condition | undefined) => {
    setItems(next ? items.map((item, i) => (i === index ? next : item)) : items.filter((_, i) => i !== index));
  };

  return (
    <div className={styles['group']}>
      <Select
        aria-label="How rules combine"
        size="small"
        value={mode}
        options={modes}
        disabled={disabled}
        onChange={(next: Mode) => {
          onChange(fromGroup(next, items));
        }}
      />
      {items.map((item, index) => {
        const shared = { questions, disabled, onChange: (next: Condition | undefined) => { setItem(index, next); } };
        return isRule(item) ? (
          <RuleRow key={index} value={item} {...shared} />
        ) : (
          <Group key={index} value={item} depth={depth + 1} first={first} {...shared} />
        );
      })}
      {!disabled && (
        <Space size={4}>
          <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => { setItems([...items, newRule(first)]); }}>
            Rule
          </Button>
          {depth < MAX_DEPTH && (
            <Button size="small" type="link" icon={<PlusOutlined />} onClick={() => { setItems([...items, { any: [newRule(first)] }]); }}>
              Group
            </Button>
          )}
        </Space>
      )}
    </div>
  );
}

interface RuleRowProps {
  value: Rule;
  questions: Question[];
  disabled: boolean;
  onChange: (value: Condition | undefined) => void;
}

function RuleRow({ value: rule, questions, disabled, onChange }: RuleRowProps) {
  const question = questions.find((q) => q.id === rule.question);
  const withValue = (value: Answer | undefined): Rule => {
    const { question: id, op } = rule;
    return value === undefined ? { question: id, op } : { question: id, op, value };
  };

  const changeOperator = (op: Operator) => {
    const current = rule.value;
    if (!needsValue(op) || current === undefined) onChange({ question: rule.question, op });
    else if (needsList(op)) onChange({ question: rule.question, op, value: Array.isArray(current) ? current : [String(current)] });
    else {
      const single = Array.isArray(current) ? current[0] : current;
      onChange(single === undefined ? { question: rule.question, op } : { question: rule.question, op, value: single });
    }
  };

  return (
    <div className={styles['rule']}>
      <div className={styles['fields']}>
        <Select
          aria-label="Question"
          value={question ? rule.question : null}
          placeholder="Choose a question"
          disabled={disabled}
          options={questions.map((q) => ({ value: q.id, label: q.label.en || q.id }))}
          onChange={(id: string) => {
            const next = questions.find((q) => q.id === id);
            if (next) onChange(newRule(next));
          }}
        />
        <Select
          aria-label="Comparison"
          value={rule.op}
          disabled={disabled}
          options={operatorsFor(question).map((op) => ({ value: op, label: operatorText[op] }))}
          onChange={changeOperator}
        />
        {needsValue(rule.op) && question && (
          <ValueInput rule={rule} question={question} disabled={disabled} onChange={(v) => { onChange(withValue(v)); }} />
        )}
      </div>
      {!disabled && (
        <Button size="small" type="text" aria-label="Remove rule" icon={<DeleteOutlined />} onClick={() => { onChange(undefined); }} />
      )}
    </div>
  );
}

interface ValueInputProps {
  rule: Rule;
  question: Question;
  disabled: boolean;
  onChange: (value: Answer | undefined) => void;
}

function ValueInput({ rule, question, disabled, onChange }: ValueInputProps) {
  if (hasOptions(question)) {
    const many = needsList(rule.op);
    return (
      <Select
        aria-label="Answer"
        placeholder={many ? 'Choose answers' : 'Choose an answer'}
        disabled={disabled}
        {...(many ? { mode: 'multiple' as const } : {})}
        value={(rule.value ?? (many ? [] : null)) as string | string[] | null}
        options={question.options?.map((o) => ({ value: o.id, label: o.label.en || o.id })) ?? []}
        onChange={(next: string | string[]) => { onChange(next); }}
      />
    );
  }
  if (question.type === 'number' || question.type === 'rating') {
    return (
      <InputNumber
        aria-label="Number"
        disabled={disabled}
        value={typeof rule.value === 'number' ? rule.value : null}
        onChange={(next) => { onChange(next ?? undefined); }}
      />
    );
  }
  return <Input aria-label="Text" disabled={disabled} value={String(rule.value ?? '')} onChange={(e) => { onChange(e.target.value); }} />;
}
