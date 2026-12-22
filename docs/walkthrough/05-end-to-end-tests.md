# 5. End-to-end tests

`pnpm test:e2e` builds both apps for production, starts them with the BFF, Java and an empty Postgres database, and uses them in a real browser. It needs Postgres running locally.

## What is covered

- An editor builds a survey with a condition and a quota for one person, then publishes it. Sari answers in Indonesian. Budi is stopped because the quota is full. Both responses show up in the back office.
- Answers survive a refresh, the Back button, and a language switch made before the autosave has run.
- A viewer can't change anything, and visitors have to log in.
- The public pages pass an automated accessibility scan, on desktop and phone sizes. A scan finds only some kinds of problems, so it doesn't replace trying a screen reader.

The public site runs in desktop and phone sizes, in Chromium only. The back office runs in desktop size.

## A bug only these tests found

Partway through the first run, the Java service stopped answering. Every unit and API test had passed.

1. The BFF log showed timeouts on every call to Java, even the simplest one.
2. Postgres showed 10 connections, all idle, and the last thing nearly all of them had run was the same quota query. 10 is the size of the connection pool, so they had been borrowed and never returned.
3. That query used `JdbcClient`'s `.stream()`, which keeps its connection until the stream is closed. Inside a transaction Spring returns the connection anyway. The survey page read runs without a transaction, so each page view lost one.

The fix was to read the rows into a list first. The API test `readsGiveTheirDatabaseConnectionBack` now calls every read 11 times against a pool of 10. It failed before the fix.
