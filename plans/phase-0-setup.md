# Phase 0: Setup

Status: **done, confirmed by Balaji on 22 Dec 2026** · Live on dev from pull request 1

**Goal:** an empty project that deploys itself, so later phases are only about features.

**Done when** (from docs/build-plan.md):

- [x] A push to `main` deploys a "Hello PlugReply" page
- [x] The same push deploys a Worker that returns `ok`
- [x] CI fails on a lint error

## Decisions (agreed 22 Dec 2026)

| Topic | Decision |
| --- | --- |
| GitHub repo | Private. GitHub Free can't protect `main` on a private repo, so the deploy waits for CI instead |
| Versions | Latest stable of everything (table below). For Node, the newest long-term version |
| Supabase keys | New publishable and secret keys, not `anon` and `service_role` |
| Prod | Phase 6. Phase 0 sets up local and dev only |
| First migration | Extensions only, no tables |
| Database files | `schemas/` shows the current database; migrations are generated from it |
| Tests from the start | Vitest for shared code, dashboard and Workers; pgTAP for the database |
| Migration names | Timestamps, as the Supabase CLI makes them |
| R2, Workers AI, queues, crons | Added in the phase that first uses them |
| Browser tests, widget size check | Added with the first feature they check |
| Tools | Turborepo from the start; Biome for lint and format |

## Versions (latest stable on 22 Dec 2026)

| Tool | Version | Tool | Version |
| --- | --- | --- | --- |
| Node (LTS) | 26 | Hono | 5.0.3 |
| pnpm | 12.30.1 | Zod | 4.6.7 |
| Next.js | 16.5.3 | Vitest | 5.1.2 |
| React | 19.3.1 | @cloudflare/vitest-plugin | 1.13.0 |
| TypeScript | 7.1.2 | Biome | 2.6.11 |
| Tailwind | 4.3.5 | Turborepo | 2.11.17 |
| Wrangler | 4.176.0 | Supabase CLI | 3.7.0 |
| OpenNext for Cloudflare | 1.21.2 | gitleaks | 8.30.1 |
| Testing Library (React) | 16.3.3 | jsdom | 31.3.0 |

pnpm skips releases that are only a day or so old, for safety, so three tools are a few days behind the newest. Exact versions are locked in the project, so your machine and CI match. Dependabot suggests newer ones every week. Preact joins in phase 3 with the widget.

## How we work

- One step at a time: build, run the checks, commit, explain each new file, then the next step.
- Steps 2 to 9 are commits on `feat/phase-0-setup`, merged as one pull request.
- I ask before: making anything online, the first push, the pull request, the merge (it triggers the deploy).
- Secrets go straight from you into GitHub. Never into this chat, the code or a commit.

## Steps

### 1. Save what we have

- Add `.gitignore` (`node_modules`, build output, `.env*` and `.dev.vars*` except the examples).
- Commit `docs/`, `design/`, `plans/`, `CLAUDE.md` and `SETUP.md` to `main`, then create the branch. Nothing is pushed.
- **Check:** `git status` is clean; no secrets in the commit.

### 2. Root config

- Node 26 and pnpm are already on your machine. pnpm switches itself to the pinned version.
- `package.json` (commands, pinned pnpm), `pnpm-workspace.yaml` (folders, which packages may run install scripts), `turbo.json`, `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), `biome.json`, `.nvmrc`.
- `.githooks/pre-commit`: Biome and gitleaks on staged files. gitleaks runs through Docker, so there is nothing to install.
- Commands that work by the end of phase 0: `dev`, `build`, `lint`, `typecheck`, `test`, `test:db`, `db:new`, `db:reset`, `db:types`. The others in `CLAUDE.md` come with their features.
- **Check:** install and lint pass; a fake key in a staged file is blocked.

### 3. Shared package

- `packages/shared/src/env.ts`: reads settings through zod and stops with the name of anything missing. One test. Later zod schemas go in `packages/shared/src/schemas/`.
- `vitest.config.mts` at the root, with one project for each part, so `pnpm test` runs everything.
- `packages/ai`: name and a one-line README only.
- **Check:** `pnpm test`, `pnpm typecheck`.

### 4. Design tokens

- `packages/ui/src/theme.css`: imports `design/system/tokens.css` (one copy, so colours can't drift) and maps the tokens to Tailwind 4 names, replacing the Tailwind 3 config.
- **Check:** every colour, radius, shadow, font and text size in the old config has a Tailwind 4 match.

### 5. Dashboard

- `apps/dashboard`, written by hand: `create-next-app` adds sample files we would delete.
- "Hello PlugReply" page: outlined logo (light and dark), Nunito and Nunito Sans, one line of text. The app icon SVG is the favicon.
- `public/theme.js`: follows the phone's light or dark setting before the page paints. A small file, because our rules ban inline HTML scripts.
- Cloudflare files: `wrangler.jsonc`, `open-next.config.ts`. Ready-made pages come from the static files, so no R2 cache.
- Frontend tests: Vitest with Testing Library. The first ones check that the page shows its heading and that the logo has a text description.
- **Check:** builds; runs in the local Cloudflare runtime, not only `next dev`; looks right at 390 px wide, in light and dark.

### 6. Workers

- `workers/chat-api`: Hono with `GET /api/v1/health` returning `{ ok: true, version }`, where version is the commit that was deployed. One test in the real Workers runtime, using `@cloudflare/vitest-plugin`.
- `workers/learn`: placeholder with no public address, queue or crons. It exists so the deploy order is proven.
- Dev names: `plugreply-dashboard-dev`, `plugreply-chat-dev`, `plugreply-learn-dev`. Deploy commands always name `dev`, so nothing can land in prod by accident.
- `apps/widget/loader` and `window`: READMEs only.
- `.dev.vars.example` and `.env.example`: every name from docs/07, with fake values. Only names used in phase 0 are required.
- **Check:** `pnpm test`; `curl localhost:8787/api/v1/health` returns ok.

### 7. Local database

- `packages/db/supabase/config.jsonc` (the CLI's new format) on ports 54620 to 54629, because three other Supabase projects use the ranges below.
- `schemas/extensions.sql`, and the first migration generated from it, as in docs/03: `vector`, `pgcrypto`, the `updated_at` helper, and the lines that keep new tables and functions closed to browsers unless a migration opens them.
- The Supabase CLI is pinned in the project, so your machine and CI use the same version.
- `pnpm db:new <name>` generates a migration from `schemas/`. A check fails when the two don't match.
- pgTAP tests in `tests/database/`: both extensions and the helper exist, every table has RLS, and the rights browsers have match one exact list (empty for now). Tests for tables and RLS start in phase 1 with the first table.
- **Check:** `pnpm db:reset`, `pnpm test:db`, `pnpm db:types`; a table opened to browsers on purpose makes the test fail.

### 8. GitHub workflows

- `ci.yml`, on pull requests and called by the deploy: install, Biome, types, tests, build, gitleaks, `pnpm audit --prod`; the schemas check and pgTAP only when `packages/db` changed.
- `deploy-dev.yml`, on push to `main`: CI first, then migrations, learn, chat API, dashboard, then a smoke test that the live version is this commit.
- `keepalive.yml`, every 3 days: one read-only query so the free dev database isn't paused.
- `dependabot.yml`: weekly, grouped into one pull request each for npm and Actions.
- Actions pinned to commit SHAs, with read-only permissions.
- **Check:** every CI command passes locally.

### 9. Update the docs

- Already done before phase 0: see `plans/docs-review.md`. This step only fixes what building shows to be different.
- `CLAUDE.md`, only if Balaji says yes: `Node 22` becomes `Node 26`, and add "Write a plan in `plans/` and get an OK before building" and "Change `packages/db/supabase/schemas/` first, then generate the migration."
- **Check:** docs match what was built.

### 10. Go online (needs your accounts, below)

1. I confirm the repo is private, then ask to push and open the pull request.
2. I push a throwaway branch with a lint error, show you CI failing, then delete it.
3. With CI green and your OK, we merge. The deploy runs and the smoke test passes.

GitHub commands will use your `codewithbalaji` login for this repo only; your work login stays the default.

### 11. Close the phase

- Go through "Done when" together, on your phone. Then stop; phase 1 gets its own plan.

## What you do

Needed only before step 10; steps 1 to 9 don't wait for it.

- [x] **GitHub:** repo → Settings → General → Danger Zone → Change visibility → Private
- [x] **Cloudflare:** sign up on the Free plan. Choose your `workers.dev` name in Workers & Pages. Copy the Account ID. Create an API token from the "Edit Cloudflare Workers" template, for this account only
- [x] **Supabase:** create a free project `plugreply-dev`, in Mumbai if offered, otherwise Singapore. Save the database password, copy the project ref, create an access token
- [x] **GitHub secrets** (Settings → Secrets and variables → Actions): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD_DEV`, `SUPABASE_PROJECT_REF_DEV`
- [x] **GitHub variable** (same page, Variables tab): `WORKERS_SUBDOMAIN`, your `workers.dev` name

## Risks

| Risk | What we do |
| --- | --- |
| Next.js on Cloudflare's free 10 ms CPU limit | The hello page is static. Real pages are tested in phase 4 |
| Both free Supabase project slots already used | Check before step 10. If so, you choose: pause one, or use a separate PlugReply account |
| Private repo has 2,000 CI minutes a month | Database tests run only when needed; Dependabot is grouped |
| Nothing on GitHub stops a direct push to `main` | We always use pull requests; the deploy still needs CI to pass |
| About 6 GB of memory free with other Supabase projects running | Start only the PlugReply database for tests. You decide whether to stop the others |

## Not in phase 0

Sign-in, tables, chat window tests (phase 3, with the widget), Playwright (phase 1, with the first real screen), security headers and the check for keys in browser code (both phase 1, with the first real keys), landing page, widget code, prod, backups, nightly AI tests.

## Review notes (Claude, 22 Dec 2026)

Checked against docs 00, 02, 03, 05, 06, 07 and the build plan.

- Changed 22 Dec: docs were reviewed and fixed before phase 0, so step 9 is now small.
- Fixed: the Supabase CLI is pinned and dev Worker names are written down.
- Fixed: the check for keys in browser code is in docs/05 and 06 but was missing here. It moves to phase 1 and must look for the new `sb_secret_` keys as well as `service_role`.
- Tested: the design tokens work in Tailwind 4, including names both use, such as `--radius-md`. The gitleaks image exists, and ports 54620 to 54629, 3000, 8787 and 8788 are free.
- Changed at Balaji's request: latest stable versions, not older ones.
- Tested in a scratch folder on Node 26: a Next.js page with TypeScript 7 and Tailwind builds, and loads in the local Cloudflare runtime. A Hono Worker test passes with Vitest 5.
- Tested: the `schemas/` folder with Supabase CLI 3.7.0 and all the SQL in docs/03. The tool picks its own file order, which left `accounts` open to browsers. Explicit `revoke` lines fix it, and the pgTAP test caught it.
- Tested: Vitest 5 with Testing Library for React 19 and Preact 11.
- Found while building: the hello page was rebuilt on every visit, and the new Supabase CLI's `db push` goes to the local database unless `--remote` is given. Both fixed.
- Deployed 22 Dec: all three "Done when" checks proven online. For the first few minutes new `workers.dev` addresses gave some 404s, which is why the live check retries.
