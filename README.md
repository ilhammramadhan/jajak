# Jajak

Jajak is a survey builder. An editor puts a survey together in the back office, sets conditions and quotas, and publishes it. Members answer it on a public site in English or Indonesian, on a phone or a computer.

I built it as a portfolio project, to work through the parts of a survey platform that are easy to get wrong: questions that depend on earlier answers, quotas that must hold when many people submit at once, and surveys that change while people are still answering them.

**Try it**

- Survey site: https://jajak-survey.vercel.app
- Back office: https://jajak-admin.vercel.app

| Where | Demo login | Can do |
|---|---|---|
| Survey site | "Continue as Sari" or "Continue as Budi", no password | answer surveys |
| Back office | `editor@jajak.test` / `demo1234` | everything |
| Back office | `viewer@jajak.test` / `demo1234` | look, but not change |

Feel free to break things. The demo data is restored every night. If nobody has visited for a while, the first page takes a few seconds longer because the Java service has to start.

![The survey editor, with the outline on the left, a live preview in the middle and the question's settings on the right](docs/screens/admin-editor.png)

| Answering | On a phone | One response in the back office |
|---|---|---|
| ![A survey page with two questions](docs/screens/question.png) | ![The same page on a phone](docs/screens/question-mobile.png) | ![A member's answers in a side panel](docs/screens/admin-response.png) |

## Architecture

```mermaid
flowchart LR
  web["Public site<br/>Next.js, React 19"] --> bff
  admin["Back office<br/>Umi Max, Ant Design Pro, Formily"] --> bff
  bff["BFF<br/>Hono on Node.js"] --> core["Core service<br/>Java 21, Spring Boot"]
  bff -- sessions --> db[(Postgres)]
  core -- surveys and responses --> db
```

| Folder | What it holds |
|---|---|
| `apps/web` | the public site |
| `apps/admin` | the back office |
| `apps/bff` | logins, permissions, and translation between the apps and Java |
| `services/core` | surveys, versions, quotas and responses |
| `packages/survey-schema` | the survey types and the TypeScript rules engine |
| `packages/survey-ui` | question components, used by the site and by the editor's preview |

It all runs in one Vercel project, with the database on Neon. The Java service is a container without a public address, so only the BFF can call it.

### Opening a survey

1. The browser asks Next.js for `/en/surveys/a-day-with-your-child`.
2. Next.js calls the BFF from the server and passes the visitor's cookie along. Visitors who aren't logged in go to the login page and come back afterwards.
3. The BFF looks up the session in Postgres, then asks Java for the survey as that member.
4. Java returns the published version, any saved answers, and which quotas are already full.
5. Next.js sends finished HTML. From there the browser decides which questions to show, using the shared rules engine, and saves answers as they change.

### Submitting

1. The browser posts the answers to the BFF. The member's ID comes from the session, never from the request.
2. Java opens a transaction and locks this member's response, so a double click counts once.
3. It drops answers to hidden questions, finds the matching quotas and locks their counters.
4. A full quota means the member is screened out. Otherwise Java validates the answers, saves the response and raises the counts.
5. If something is invalid, Java replies with codes such as `max`, and the BFF turns them into text in the member's language.

## Key decisions

### The survey format is our own, and Formily stays in the editor

Surveys are stored as a small typed JSON format that the browser, the server and Java can all read. Formily builds the editor's settings forms, where fields depend on each other. Rendering the public site with it too would have meant one format fewer, but also a heavier page and a Java service that has to understand Formily's schema.

### The rules exist twice, with one set of test cases

The browser needs the rules to respond instantly. The server can't trust the browser, so it needs them as well. Both versions run the same hand-written cases in [`rules.json`](packages/survey-schema/fixtures/rules.json). One difference this guards against: JavaScript's `trim()` removes non-breaking spaces and Java's `strip()` leaves them in, so a "blank" answer could pass on one side only.

### Published versions never change

Publishing saves a new version. Finished responses keep pointing at the version they answered, while unfinished answers move to the new one.

### Sessions live in Postgres

The browser holds a random ID in an httpOnly cookie. Logging out deletes the session row and takes effect at once, which a signed token can't do before it expires. The price is one small database read per request.

### SQL instead of JPA

The interesting queries are row locks and `jsonb` comparisons, and those are clearer written out. Leaving Hibernate out also means less work at startup, which matters for a service that starts on demand.

## The hardest problem

All the unit and API tests passed. Then I ran the browser tests against production builds for the first time, and partway through, the Java service stopped answering. Even the simplest request timed out.

Postgres had the clue. It showed 10 open connections, all idle, and nearly all of them had last run the same quota query. Ten is the size of the connection pool. The service had borrowed every connection and returned none of them.

The query used `.stream()` on Spring's `JdbcClient`:

```java
db.sql("select quota_id, completed from quota_counter where survey_id = :survey")
        .query(...)
        .stream()   // holds its connection until the stream is closed
```

Inside a transaction this does no harm, because Spring returns the connection when the transaction ends. Opening a survey page runs outside one. Every page view lost a connection, so about ten views were enough to stop the service for everybody.

The fix is one line: read the rows with `.list()` first, then stream the list. The regression test calls every read endpoint 11 times against a pool of 10, and it fails without the fix.

### Keeping a quota at its limit

Suppose a quota has one place left and two people submit at the same moment. If both read the count before either saves, both get in.

So a submit locks the matching counter rows with `select … for update` and holds them until the new count is saved. The second person waits, then sees the full quota. A response can match several quotas, and locking those in a different order each time could leave two submits waiting for each other forever, so the rows are always locked in order of their ID. One test sends 50 submits at once to a quota of 10 and expects exactly 10 to get through. Without the lock, it fails.

## Run it locally

You need Node.js 22, pnpm 11, Java 17 or newer (Gradle downloads Java 21 itself) and a local Postgres that accepts your system user without a password.

```sh
pnpm install
createdb jajak
pnpm dev:core   # Java on port 3300; creates the tables and the demo data
pnpm dev        # in a second terminal: site on 3000, back office on 3100, BFF on 3200
```

If your Postgres needs a login, set `DATABASE_URL` (a `jdbc:` address), `DATABASE_USER` and `DATABASE_PASSWORD` for Java, and `SESSION_DATABASE_URL` for the BFF.

## Tests

```sh
pnpm typecheck
pnpm test        # rules engine and BFF
pnpm test:core   # Java, on a real Postgres that the tests start themselves
pnpm exec playwright install chromium
pnpm test:e2e    # builds everything and tests it in a browser, on its own database
```

The browser tests build a survey in the editor, publish it, answer it as two members and check the result in the back office. They also cover refreshes, the Back button, switching language halfway, permissions, and an automated accessibility scan of the public pages. A Java test fails when the service no longer matches `openapi.json`, the file the BFF's client is generated from.

Lighthouse 12.8.2 on the live home page in English, with its default phone simulation, three runs on 22 December 2026:

| Performance | Accessibility | Best practices | SEO | Largest Contentful Paint | Layout shift |
|---|---|---|---|---|---|
| 99, 99, 100 | 100 | 100 | 100 | 1.9 s, 2.0 s, 1.4 s | 0 |

The service was already awake for these runs, so they don't include Java starting up.

## What's missing

- Members can only log in as one of two demo people. There is no sign-up.
- The browser tests run in Chromium only, and nobody has tried the site with a screen reader yet.
- The accessibility scan doesn't cover the back office.
- Vercel's services and container runtime are both in beta.

There are more detailed notes on [the Java service](docs/walkthrough/03-java-service.md), [the BFF](docs/walkthrough/04-bff.md), [the browser tests](docs/walkthrough/05-end-to-end-tests.md) and [the deployment](docs/walkthrough/06-deployment.md).
