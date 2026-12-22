import type { Answer, Locale, Question } from '@jajak/survey-schema';
import styles from './QuestionField.module.less';

export interface QuestionFieldProps {
  question: Question;
  value: Answer | undefined;
  onChange: (value: Answer | undefined) => void;
  onBlur?: () => void;
  error?: string | undefined;
  locale: Locale;
}

const text = {
  optional: { en: 'optional', id: 'opsional' },
  choose: { en: 'Choose one', id: 'Pilih salah satu' },
  many: { en: 'You can choose more than one.', id: 'Boleh pilih lebih dari satu.' },
} satisfies Record<string, Record<Locale, string>>;

export function QuestionField(props: QuestionFieldProps) {
  const { question, error, locale } = props;
  const isGroup = question.type === 'single' || question.type === 'multiple' || question.type === 'rating';
  const help = question.help?.[locale] ?? (question.type === 'multiple' ? text.many[locale] : undefined);

  const helpId = `${question.id}-help`;
  const errorId = `${question.id}-error`;
  const describedBy = [help ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;

  const label = (
    <>
      {question.label[locale]}
      {!question.required && <span className={styles['optional']}> ({text.optional[locale]})</span>}
    </>
  );
  const helpText = help && (
    <p id={helpId} className={styles['help']}>
      {help}
    </p>
  );
  const errorText = (
    <p id={errorId} className={styles['error']} aria-live="polite">
      {error}
    </p>
  );

  if (isGroup) {
    return (
      <fieldset
        id={question.id}
        className={styles['field']}
        aria-describedby={describedBy}
        data-invalid={error ? true : undefined}
      >
        <legend className={styles['label']}>{label}</legend>
        {helpText}
        {question.type === 'rating' ? <Rating {...props} /> : <Choices {...props} />}
        {errorText}
      </fieldset>
    );
  }

  return (
    <div id={question.id} className={styles['field']} data-invalid={error ? true : undefined}>
      <label className={styles['label']} htmlFor={`${question.id}-input`}>
        {label}
      </label>
      {helpText}
      <Input {...props} describedBy={describedBy} />
      {errorText}
    </div>
  );
}

function Choices({ question, value, onChange, locale }: QuestionFieldProps) {
  const many = question.type === 'multiple';
  const picked = Array.isArray(value) ? value : [];

  return (
    <div className={styles['choices']}>
      {question.options?.map((option) => {
        const checked = many ? picked.includes(option.id) : value === option.id;
        const toggle = () => {
          if (!many) onChange(option.id);
          else onChange(checked ? picked.filter((id) => id !== option.id) : [...picked, option.id]);
        };
        return (
          <label key={option.id} className={styles['choice']}>
            <input type={many ? 'checkbox' : 'radio'} name={question.id} checked={checked} onChange={toggle} />
            <span>{option.label[locale]}</span>
          </label>
        );
      })}
    </div>
  );
}

function Rating({ question, value, onChange, locale }: QuestionFieldProps) {
  const { min = 1, max = 5 } = question.validation ?? {};
  const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);

  return (
    <div>
      <div className={styles['rating']} data-long={steps.length > 5 || undefined}>
        {steps.map((step) => (
          <label key={step} className={styles['step']}>
            <input
              type="radio"
              name={question.id}
              checked={value === step}
              onChange={() => {
                onChange(step);
              }}
            />
            <span>{step}</span>
          </label>
        ))}
      </div>
      {question.scaleLabels && (
        <div className={styles['ends']}>
          <span>
            {min}: {question.scaleLabels.low[locale]}
          </span>
          <span>
            {max}: {question.scaleLabels.high[locale]}
          </span>
        </div>
      )}
    </div>
  );
}

function Input({ question, value, onChange, onBlur, error, locale, describedBy }: QuestionFieldProps & { describedBy: string | undefined }) {
  const current = value === undefined || Array.isArray(value) ? '' : String(value);
  const shared = {
    id: `${question.id}-input`,
    className: styles['input'],
    value: current,
    onBlur,
    required: question.required,
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
  };
  const setText = (next: string) => {
    onChange(next === '' ? undefined : next);
  };

  switch (question.type) {
    case 'dropdown':
      return (
        <select {...shared} onChange={(e) => { setText(e.target.value); }}>
          <option value="">{text.choose[locale]}</option>
          {question.options?.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label[locale]}
            </option>
          ))}
        </select>
      );
    case 'longText':
      return <textarea {...shared} rows={4} onChange={(e) => { setText(e.target.value); }} />;
    case 'number':
      return (
        <input
          {...shared}
          data-narrow
          inputMode="numeric"
          autoComplete="off"
          onChange={(e) => {
            // Keep what was typed when it isn't a number, so validation can explain it.
            const next = e.target.value.trim();
            setText(next);
            if (/^\d+$/.test(next)) onChange(Number(next));
          }}
        />
      );
    case 'date':
      return <input {...shared} data-narrow type="date" onChange={(e) => { setText(e.target.value); }} />;
    default:
      return <input {...shared} type="text" onChange={(e) => { setText(e.target.value); }} />;
  }
}
