# Dependency audit, Sprint 4

`npm audit --omit=dev`: before 9 high / 5 moderate; non-breaking fixes applied.
No remaining high-severity advisory is reachable from a request.

| Package(s) | Why it is not reachable | Fix available |
|---|---|---|
| html-to-text, htmlparser2, domutils, @react-email/render, @react-email/components | The HTML parser runs only when an email is converted to plain text. `lib/email/sender.ts` renders HTML only; `tests/dependencyReachability.test.ts` fails if that changes. | None published for this chain |
| prisma, @prisma/config, effect, deepmerge-ts | Used by the Prisma command line at build time to read configuration; the runtime uses `@prisma/client`. | Prisma 8, a major upgrade (deferred) |
| bullmq, cron-parser (moderate) | Legacy worker under `workers/`, not part of the deployed web app. | bullmq major/unused |

Revisit at the next Prisma major upgrade or a react-email replacement.
