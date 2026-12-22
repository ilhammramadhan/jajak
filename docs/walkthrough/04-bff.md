# 4. The BFF

`apps/bff` is the only server the two browser apps talk to. It holds the logins, decides who may do what, and translates between the apps and the Java service.

## What was built

- **Sessions** (`session.ts`). A random ID in an httpOnly cookie, with the session itself in Postgres. Members and admins have separate cookies.
- **A typed client** (`core.ts`, `core-api.ts`). Run `pnpm --filter @jajak/bff generate` after the Java API changes.
- **Error translation** (`app.ts`). Validation codes become text in the member's language. A crash or timeout becomes a 503.

## Why it's built this way

**Why not call Java from the browser?** The browser would then need a token, and every page several calls. Here the browser has a cookie that scripts can't read, and one call per page.

**How is CSRF handled?** Both apps reach the BFF on their own address, so the cookies are `SameSite=Lax`. Every write must also carry an `Origin` from our own list. Browsers set that header themselves, so another site can't fake it.

**When does it retry?** Only reads, once. A write that timed out may still have worked, so repeating it could do it twice.

**Why does the member ID never come from the browser?** It's read from the session. Sending someone else's ID in the request changes nothing.

## Questions an interviewer might ask

- Why not JWTs? Logging out has to work immediately. Deleting a session row does that; a signed token stays valid until it expires.
- What does it cost? One small database read per request.
