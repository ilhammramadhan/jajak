import type { AdminUser } from '@jajak/survey-schema';

export default function access(user: AdminUser | null | undefined) {
  return { canEdit: user?.role === 'editor' };
}
