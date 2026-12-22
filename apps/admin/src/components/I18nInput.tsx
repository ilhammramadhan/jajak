import type { I18n, Locale } from '@jajak/survey-schema';
import { Input, Space } from 'antd';

interface I18nInputProps {
  value?: I18n | undefined;
  onChange?: (value: I18n) => void;
  disabled?: boolean;
  multiline?: boolean;
  label?: string;
}

const languages: { locale: Locale; short: string; name: string }[] = [
  { locale: 'en', short: 'EN', name: 'English' },
  { locale: 'id', short: 'ID', name: 'Indonesian' },
];

/** One text in both survey languages. */
export function I18nInput({ value = { en: '', id: '' }, onChange, disabled = false, multiline = false, label = 'Text' }: I18nInputProps) {
  return (
    <Space direction="vertical" size={6} style={{ width: '100%' }}>
      {languages.map(({ locale, short, name }) => {
        const shared = {
          value: value[locale],
          disabled,
          'aria-label': `${label} (${name})`,
          onChange: (e: { target: { value: string } }) => onChange?.({ ...value, [locale]: e.target.value }),
        };
        return multiline ? (
          <Input.TextArea key={locale} {...shared} placeholder={name} autoSize={{ minRows: 2 }} />
        ) : (
          <Input key={locale} {...shared} prefix={<span style={{ color: 'var(--ink-soft)', fontSize: 12, width: 20 }}>{short}</span>} />
        );
      })}
    </Space>
  );
}
