import { randomBytes } from 'node:crypto';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

const WEEK_S = 7 * 24 * 60 * 60;

/** Server-side sessions behind an httpOnly cookie. Members and admins each get their own. */
export class Sessions<User> {
  private active = new Map<string, { user: User; expires: number }>();

  constructor(private cookie: string) {}

  start(c: Context, user: User) {
    this.forget(c);
    const id = randomBytes(32).toString('base64url');
    this.active.set(id, { user, expires: Date.now() + WEEK_S * 1000 });
    setCookie(c, this.cookie, id, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: process.env['NODE_ENV'] === 'production',
      path: '/',
      maxAge: WEEK_S,
    });
  }

  user(c: Context): User | null {
    const id = getCookie(c, this.cookie);
    const session = id === undefined ? undefined : this.active.get(id);
    return session && session.expires > Date.now() ? session.user : null;
  }

  end(c: Context) {
    this.forget(c);
    deleteCookie(c, this.cookie, { path: '/' });
  }

  private forget(c: Context) {
    this.active.delete(getCookie(c, this.cookie) ?? '');
  }
}
