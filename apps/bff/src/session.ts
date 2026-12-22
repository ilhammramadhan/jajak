import { randomBytes } from 'node:crypto';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Pool } from 'pg';

const WEEK_S = 7 * 24 * 60 * 60;

export interface SessionStore {
  get(id: string): Promise<unknown>;
  set(id: string, user: unknown, seconds: number): Promise<void>;
  delete(id: string): Promise<void>;
}

/** Kept in the database rather than in memory, so any copy of the BFF knows who is logged in. */
export async function createSessionStore(db: Pool): Promise<SessionStore> {
  await db.query(`
    create schema if not exists bff;
    create table if not exists bff.session (id text primary key, data jsonb not null, expires_at timestamptz not null)`);
  await db.query('delete from bff.session where expires_at < now()');
  return {
    async get(id) {
      const { rows } = await db.query<{ data: unknown }>('select data from bff.session where id = $1 and expires_at > now()', [id]);
      return rows[0]?.data ?? null;
    },
    async set(id, user, seconds) {
      await db.query(`insert into bff.session values ($1, $2, now() + $3 * interval '1 second')`, [id, JSON.stringify(user), seconds]);
    },
    async delete(id) {
      await db.query('delete from bff.session where id = $1', [id]);
    },
  };
}

/** Server-side sessions behind an httpOnly cookie. Members and admins each get their own. */
export class Sessions<User> {
  constructor(
    private store: SessionStore,
    private cookie: 'jajak_member' | 'jajak_admin',
  ) {}

  async start(c: Context, user: User) {
    await this.forget(c);
    const id = randomBytes(32).toString('base64url');
    await this.store.set(this.key(id), user, WEEK_S);
    setCookie(c, this.cookie, id, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: process.env['NODE_ENV'] === 'production',
      path: '/',
      maxAge: WEEK_S,
    });
  }

  async user(c: Context): Promise<User | null> {
    const id = getCookie(c, this.cookie);
    return id === undefined ? null : ((await this.store.get(this.key(id))) as User | null);
  }

  async end(c: Context) {
    await this.forget(c);
    deleteCookie(c, this.cookie, { path: '/' });
  }

  private async forget(c: Context) {
    const id = getCookie(c, this.cookie);
    if (id !== undefined) await this.store.delete(this.key(id));
  }

  /** Includes the kind of login, so a member's cookie value is worthless as an admin's. */
  private key(id: string) {
    return `${this.cookie}:${id}`;
  }
}
