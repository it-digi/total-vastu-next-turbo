# @repo/e2e

Playwright Test suite for the customer, report-generator, admin and consultant apps.
Runs against the **local** Supabase stack only (`supabase start`, migrations applied); it refuses any other URL.

```bash
pnpm e2e                         # builds the four apps, starts them + the AI mock, runs everything
E2E_SKIP_BUILD=1 pnpm e2e        # reuse the previous production build in apps/*/.next-e2e
pnpm --filter @repo/e2e exec playwright test tests/customer -g compass   # a subset
```

## Layout

| Path | What |
|---|---|
| `playwright.config.ts` | runner config; `webServer` starts the apps and the AI mock |
| `tests/<area>/*.spec.ts` | specs by app (`customer`, `generator`, `admin`, `pipeline`) |
| `pages/` | page objects: locators and user actions, no assertions about business rules |
| `fixtures/index.ts` | `test` with `db`, `ai`, `factory`, `openAs(user)`, `anonymous()` |
| `support/factories.ts` | create users, orders, delivered reports, staff (service role) |
| `support/ai-mock-server.mjs`, `support/ai.ts` | offline stand-in for the compass and centroid AI services |
| `support/cleanup.ts` | removes everything the suite created (phones start with `91999`) |

## Conventions

- **Arrange through the API, act through the UI, assert on both.** Factories build state; specs drive the feature
  under test through the browser and then check the database. Login is done by session cookie (`openAs`); the sign-in
  screens have their own specs.
- **Every test owns its data** (unique users and property names); none depends on another test. The one exception is
  `pipeline/report-delivery.spec.ts`, one business flow whose steps feed each other, declared `describe.serial`.
- **Table-driven where only the input changes** (bad compass answers, rejected uploads, unusable AI responses).
- **Page objects hold locators and actions**; expectations live in the spec.
- **Write the failing spec first** for new behaviour, then the code. When a bug is reported, reproduce it as a spec
  before fixing it.
- The AI mock is steered with `ai.setCentroid(mode)` and by the uploaded file name (see the header of
  `ai-mock-server.mjs`); it is reset around every test. Because it is global, tests run one at a time (`workers: 1`).
- A stale `.next-e2e` build can give misleading errors; rebuild (omit `E2E_SKIP_BUILD`).
