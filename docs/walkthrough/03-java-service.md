# 3. The Java service

`services/core` owns the surveys, their published versions, the accounts and the responses. Only the BFF calls it.

## What was built

- **Tables** (`db/migration/V1__schema.sql`). Survey content is stored as `jsonb`, because its shape is defined once, in `packages/survey-schema`. What the database has to protect gets real columns and constraints: one response per member per version, one unfinished response per survey, valid states.
- **Rules** (`rules/Rules.java`). The same visibility, validation and quota rules as the TypeScript engine.
- **Submit** (`response/ResponseService.java`). One transaction decides whether a response is completed, screened out or refused.
- **API description** (`openapi.json`). The BFF's client types are generated from it. A test fails when the file no longer matches the running service.

## Why it's built this way

**How do quotas hold when many people submit at once?** Submit locks the rows of the matching quota counters (`select … for update`), reads the counts, decides, and saves the new counts before the lock is released. A second submit for the same quota waits, then reads the new number. One test sends 50 submits at once to a quota of 10 and expects exactly 10 completed. With the lock removed, that test fails.

**What about deadlocks?** A response can count towards several quotas. If one submit locked A then B while another locked B then A, both would wait forever. The counters are always locked in order of their ID, so that can't happen.

**What about a double click?** Submit first finds or creates the member's response row and locks it. The second click waits, sees a finished response and gets `ALREADY_RESPONDED`.

**Two sets of rules, in two languages. How do they stay the same?** Both run the cases in `packages/survey-schema/fixtures/rules.json`. The expected results were written by hand, not copied from either side. One difference it guards against: JavaScript's `trim()` removes non-breaking spaces and Java's `strip()` doesn't, so a "blank" answer could pass on one side only.

**Why does Java return codes instead of messages?** `{ "code": "max", "limit": 24 }` works in any language. The BFF knows the member's language and turns the code into text.

**Who checks that a survey is ready to publish?** The BFF, with the same function the editor could use. Java then publishes only if the draft still has the revision the BFF checked, so a change saved in between can't go live unchecked.

**Why SQL and not JPA?** The interesting parts are row locks and `jsonb` queries, which are clearer as SQL. It also leaves out Hibernate's start-up work, which matters when the service starts on demand.

## Questions an interviewer might ask

- What happens to someone's unfinished answers when a new version is published? They move to the new version. Finished responses stay with the version they answered.
- What if a quota fills while someone is halfway? Every save returns the quotas that are full, so the site can stop them early. Submit checks again.
- Would this still work with several copies of the service? Yes. The locks are in Postgres, not in memory.
- What would you change under heavy load? Every submit for one popular quota waits in line for the same row. If that became slow, the counter could be split over several rows.
