'use server';

import { hasLocale } from 'next-intl';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { MEMBER_COOKIE, members } from './mock-bff';

const localeFrom = (form: FormData) => {
  const locale = form.get('locale');
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
};

export async function login(form: FormData) {
  const member = String(form.get('member'));
  const next = String(form.get('next') ?? '');
  if (Object.hasOwn(members, member)) {
    (await cookies()).set(MEMBER_COOKIE, member, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
  }
  // Only ever return to our own pages.
  redirect(/^\/(en|id)\/[\w\-/?=&]*$/.test(next) ? next : `/${localeFrom(form)}`);
}

export async function logout(form: FormData) {
  (await cookies()).delete(MEMBER_COOKIE);
  redirect(`/${localeFrom(form)}`);
}
