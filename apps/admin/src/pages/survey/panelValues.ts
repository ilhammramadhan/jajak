import { hasOptions } from '@jajak/survey-schema';
import type { I18n, Question, Validation } from '@jajak/survey-schema';

/** The form's own shape: flat where the schema nests, so each control maps to one field. */
export interface PanelValues extends Omit<Question, 'help' | 'scaleLabels'> {
  help?: I18n;
  scale?: 5 | 10;
  scaleLow?: I18n;
  scaleHigh?: I18n;
}

export function toValues(question: Question): PanelValues {
  const { scaleLabels, ...rest } = structuredClone(question);
  return {
    ...rest,
    ...(question.type === 'rating' ? { scale: question.validation?.max === 10 ? 10 : 5 } : {}),
    ...(scaleLabels ? { scaleLow: scaleLabels.low, scaleHigh: scaleLabels.high } : {}),
  };
}

const isFilled = (text: I18n | undefined): text is I18n => text !== undefined && (text.en !== '' || text.id !== '');
const blank: I18n = { en: '', id: '' };

/** Back to the schema's shape, leaving out whatever is empty. */
export function toQuestion(values: PanelValues): Question {
  const { id, type, label, required, options, validation, unit, showIf, help, scale, scaleLow, scaleHigh } = values;
  const limits: Validation =
    type === 'rating'
      ? { min: 1, max: scale ?? 5 }
      : Object.fromEntries(Object.entries(validation ?? {}).filter(([, limit]) => typeof limit === 'number'));
  const hasScaleLabels = type === 'rating' && (isFilled(scaleLow) || isFilled(scaleHigh));
  return {
    id,
    type,
    label,
    required,
    ...(isFilled(help) ? { help } : {}),
    ...(options && hasOptions({ type }) ? { options } : {}),
    ...(Object.keys(limits).length > 0 ? { validation: limits } : {}),
    ...(unit ? { unit } : {}),
    ...(hasScaleLabels ? { scaleLabels: { low: scaleLow ?? blank, high: scaleHigh ?? blank } } : {}),
    ...(showIf ? { showIf } : {}),
  };
}
