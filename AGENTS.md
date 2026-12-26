# BellReply

Website chatbot for every kind of business, worldwide and India-ready. Owners are
not technical: every screen must be usable on a phone by someone who has
never heard "AI", "crawl" or "embed". Docs: docs/00-start-here.md first.
Decided: docs/decisions/.

## Stack
- pnpm monorepo + Turborepo, Node 26, TypeScript strict everywhere
- apps/dashboard: Next.js (App Router) on Cloudflare Workers via OpenNext
- apps/widget: loader (plain TS, <10 KB gz) + chat window (Preact, iframe)
- workers/chat-api: Hono on Workers; workers/learn: queue consumer + crons
- packages/shared (zod schemas, limits, prompt, i18n), packages/db
  (migrations, types, function wrappers), packages/ui (Tailwind tokens),
  packages/ai (the ONLY place that calls Workers AI)
- Supabase Postgres + pgvector, Auth, Storage; Dodo Payments

## Commands
pnpm dev | pnpm test | pnpm test:db | pnpm test:e2e | pnpm db:new <name>
pnpm db:reset | pnpm db:types | pnpm build:widget | pnpm evals

## Hard rules
1. Every table has account_id and RLS. New table => RLS + policies +
   pgTAP tests in the same PR. Never turn RLS off.
2. Service-role code (Workers, server routes) touches data ONLY through
   database functions, with bot_id/account_id from the session token or
   the signed-in user, never from the request body.
3. Vector search always filters by bot_id inside the query.
4. The plan changes only from Dodo webhooks or grant_beta; the night may only
   end one whose time is over. Never from the browser or the return page.
5. Order of the message path is fixed: rate limit -> peek_usage -> search
   -> nothing found? search once more in English -> still nothing? fallback
   (not counted) -> use_message -> AI -> release_message on failure. Read docs/04-api.md before changing it.
6. No secrets in client code or logs. No message text, phone, email or
   full IP in logs.
7. Shopper and owner text is rendered as text. No dangerouslySetInnerHTML,
   no eval, no SVG uploads.
8. Plain words in the UI (docs/01-product.md table). Never show: knowledge
   base, tokens, embed, crawl, fallback, tenant, API key.
9. Free tiers only. Don't add a paid service, SDK or dependency that
   needs one. Ask first.
10. Limits and plan numbers live in packages/shared/src/limits.ts and the
    plans table, never hard-coded in components.

## How to work
- Plan first: every piece of work has a plan in plans/, and nothing is built
  until Balaji approves it.
- Read the doc section for the task before writing code; if the docs are
  unclear or disagree, stop and ask instead of guessing.
- Small PRs. Tests in the same PR (docs/06-testing.md "Done means").
- Database: change schemas/ first, then make the migration from it.
  Migrations only add (expand, then contract later). Regenerate types.
- Zod schema first, then the endpoint, then the UI.
- Biome for lint/format; Conventional Commits; branch feat/... or fix/...
- Design tokens from packages/ui only; 48 px touch targets; check phone
  size and dark mode.
- Keep up to date in the same PR: docs/ (behaviour), docs/decisions/ (what
  Balaji decides), the lessons below.
- Never skip, delete or weaken a failing test to make CI pass.

## Lessons from earlier sessions

### Keep this file good

- Add a line when Balaji corrects you, or when something cost time and the code and docs don't say it. Do it in the same session, without being asked, and tell Balaji in one line.
- One lesson, one line: what to do, then why. At most 100 lines in the whole file, because every session loads it.
- Change or remove a line when it is wrong, or when a test, a script or a doc now covers it.
- Something Balaji decided goes in `docs/decisions/`, not here. How the product works goes in `docs/`.
- Never write secrets, or data about a person or a business.

### Working with Balaji
- Every plan has one Mermaid diagram of the feature's flow near the top, in plain words. Draw it and look at it before you hand over the plan.
- Explain in short, simple words. Say what is not done or not tested.
- Pages that sell say what owners gain and why to choose us, never a section of what we don't do. Limits go to the questions near the end. Say that we are the best and the best value for money, never “small business”. Balaji on 26 Dec 2026.
- Ask before every push, pull request and merge: a merge to `main` puts the change on dev.
- Agents always do the work. The main session only plans, hands out tasks, checks and reports, because Balaji asked for that on 23 Dec 2026. They work side by side, and nobody waits for CI: when it fails, a new agent fixes it. They share one scratchpad, so each uses its own folder there, or one overwrites another's files.

### This computer, CI and dev

- Run no tests on this laptop, also no type checks and no browser: it runs out of memory, and Balaji said so on 26 Dec 2026. CI runs them. Ask before any other heavy thing (dashboard build, local Supabase).
- Try SQL only in BellReply's own local database, port 54622: another project's database runs on this laptop too. When ours already runs, test new SQL lightly: one `psql` session with `begin; <new migration>; <test file>; rollback;`. It changes nothing and needs no reset. When it doesn't run: a plain `postgres:17-alpine` container of your own, with stand-ins for the roles, `auth` and `halfvec`, runs all migrations and pgTAP files but 5 vector checks. That found a lost `grant` that would have closed Chats for every owner.
- Before you push a new pgTAP file, check its own setup rows against the tables' checks and the test plan's limits: one refused row stops the whole file. Count and change only rows the test made: seed.sql has two bots of its own. Together this cost us three CI rounds.
- The default Cloudflare and Supabase sign-ins here are work accounts without BellReply. Use the wrangler profile `bellreply` (`--profile bellreply`; it has our old name until docs/production-setup.md, “Later”, is done), and never change anything in the default ones.
- Before you check Cloudflare settings from a worktree, bring its branch to the newest `main`. An old `wrangler.jsonc` doesn't know `prod`, and the empty answer looks like "nothing there".
- In a git worktree the commit hook's secret scan checks nothing ("0 commits scanned"). Before a push, run gitleaks on the main checkout's `.git` for `origin/main..<branch>`.
- Vitest works from the root only. In a worktree call tools with `node node_modules/...`, because `pnpm` there changes `core.hooksPath` for every checkout. The commit hook runs `pnpm` too: look at that setting after a commit, and put it back. `ls` is an alias (`eza`) that can hang in the background: use `command ls`.
- The docs use curly apostrophes (’) and the code uses straight ones ('). Search for both.
- To test something from Cloudflare without deploying, run a tiny Worker with `wrangler dev --remote --profile bellreply` and stop it after. It ran from Chennai; the real worker may run elsewhere.
- Don't run a full AI round on the day a new business is set up: dev, production and learning share one day's free AI, and on 26 Dec 2026 it ran out at 14:40, so every live chat showed only the contact buttons.
- Before a merge look at `gh pr checks` by itself: behind a pipe (`| cut`) its exit code is lost, and `&& gh pr merge` then merges a red pull request (26 Dec 2026, #57). The deploy's own tests still kept it off dev.
- After a squash-merge, merge `main` into every branch that was built on the merged one, before new work there. Git doesn't see that its commits are already in. When `git diff <main's commit> <the merged branch>` is empty, `git merge -s ours <main's commit>` joins them without a conflict.
- GitHub's free minutes (docs/06) go fast: about 1,000 of 2,000 in the first three days. Put parts that belong together into one pull request, and push once.
- Merge pull requests with migrations in the order of the numbers in their file names: the deploy's `db push` refuses one that is older than the last one on dev.

### Keep the context small

- Read only the doc sections the task needs: list the headings first, then read those lines. The docs are about 4,400 lines, and reading most of them at once helped fill 82% of one session.
- Cut long output (`head`, `grep`, `sed -n`), and never load a big guide "just in case". One drawing guide we didn't use took more room than any doc.
- Big pieces: commit the shared shapes first, then let several agents build side by side. Then a fresh agent tries to break each part: in phase 2 that found about 15 real problems after every test had passed.
- One session per pull request. The plan, `docs/decisions/` and this file carry everything the next session needs.
