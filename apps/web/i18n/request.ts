import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import en from '../messages/en.json';
import id from '../messages/id.json';
import { routing } from './routing';

const messages = { en, id };

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return { locale, messages: messages[locale] };
});
