# PlugReply start here

Dec 22, 2026 · @Balaji D

The front page of PlugReply’s docs: what we’re building in one paragraph, which doc answers which question, and the order to read them in for each build phase. The rules for the coding agent are in `CLAUDE.md` at the root of the repo.

## What we’re building

PlugReply is a chatbot that businesses of every kind in India, from shops and clinics to coaching centres and companies, add to their website with one script tag (or a WordPress plugin). It learns the business’s pages, PDFs and FAQs, answers visitors in English, Hindi and Tamil, collects leads, and hands visitors to the owner on WhatsApp when it can’t help. Owners aren’t technical, so setup takes three guided steps on a phone. It runs on Next.js, Supabase (Postgres + pgvector), Cloudflare Workers, Workers AI, R2 and Dodo Payments, all on free tiers until there are paying customers. Launch is phases 1 and 2 polished; taking actions for visitors (bookings, order status) comes after launch.

## The docs

| # | Doc | Answers | Link |
| --- | --- | --- | --- |
| 00 | PlugReply start here | Where to begin, rules for the agent, decisions so far | This doc |
| – | R&D before building the website chatbot SaaS | Why this market, competitors, costs, payments, law | [research.md](research.md) |
| – | Planning docs for the website chatbot SaaS | The 15 launch features with “Done when”, plans and prices, plain words | [planning.md](planning.md) |
| – | PlugReply build plan | Phases 0 to 9 and how to work with Claude Code | [build-plan.md](build-plan.md) |
| 01 | PlugReply product spec | Screens, routes, flows, fields, defaults, emails, out of scope | [01-product.md](01-product.md) |
| – | PlugReply screens prototype | How each screen looks (clickable) | [prototype](../design/prototype/index.html) |
| – | PlugReply design system, light and dark | Colours, fonts, components | [design system](../design/system/README.md) and [light-and-dark.html](../design/light-and-dark.html) |
| – | PlugReply screens as text | Route, data, rules and main action of all 58 screens | [screens.md](screens.md) |
| 02 | PlugReply architecture | Parts, hosts, request flows, free-tier budget | [02-architecture.md](02-architecture.md) |
| 03 | PlugReply database design | Every table, RLS, functions, retention, migrations | [03-database.md](03-database.md) |
| 04 | PlugReply API spec | Every endpoint, shapes, errors, limits | [04-api.md](04-api.md) |
| 05 | PlugReply security | Business separation, widget, AI, crawler, secrets, DPDP | [05-security.md](05-security.md) |
| 06 | PlugReply testing | Test kinds, AI evaluation, feature-to-test map, done means | [06-testing.md](06-testing.md) |
| 07 | PlugReply deployment and operations | Environments, config, workflows, monitoring, runbooks | [07-operations.md](07-operations.md) |

When two docs disagree, the numbered engineering docs (01 to 07) win over the earlier planning docs on technical detail, and the planning doc wins on features and prices. Write down any disagreement you find in the decisions log below and fix the losing doc.

## Put the docs in the repo

The docs are already in `docs/` and the designs in `design/`. The repo copy is the one that changes with the code; update it in the same pull request as the change.

## What to read for each phase

| Phase (build plan) | Read first | Then |
| --- | --- | --- |
| 0 Setup | 00, 07 (environments, configuration, workflows) | 02 (repo layout, shared packages), 06 (CI) |
| 1 Accounts and bots | 03 (rules, plans, accounts, bots, RLS) | 05 (owner sign-in), 01 (setup step 1) |
| 2 Teach the bot | 02 (flow 2), 03 (sources, chunks, jobs, functions) | 05 (crawler), 06 (learning worker tests, golden set) |
| 3 Chat API and widget | 04 (chat API), 02 (flows 3 and 4) | 05 (widget, AI), 01 (chat window behaviour) |
| 4 Dashboard | 01 (screens, fields), prototype, design system | 04 (dashboard routes) |
| 5 Plans, limits, billing | 03 (usage, billing), 04 (billing, webhook) | 05 (payments), 06 (webhook tests) |
| 6 Free beta | 07 (prod, monitoring), 06 (real business tests) | 03 (operator tools: `grant_beta`) |
| 7 Launch extras | Planning doc features 11 to 14, 01 (emails) | 06 (language set) |
| 8 Polish and paid launch | 05 (before every release), 06 (done means), 07 (runbooks) | Planning doc feature 15 |
| 9 Agentic | Architecture, room for phase 9 | A new spec, written before coding |

## Rules for the coding agent

They live in [CLAUDE.md](../CLAUDE.md) only, so there is one copy to keep right. Plans for each piece of work go in `plans/`: written first, reviewed, then approved by Balaji before any code.

## Code conventions

| Topic | Rule |
| --- | --- |
| Language | TypeScript strict, `noUncheckedIndexedAccess` on; no `any` without a comment saying why |
| Formatting and lint | Biome, run in CI and a pre-commit hook |
| Naming | Files `kebab-case.ts`; React components `PascalCase.tsx`; database `snake_case`; TypeScript `camelCase`; env vars `UPPER_SNAKE` |
| Validation | Every input crosses a zod schema from `packages/shared`; the same schema types the client |
| Errors | Throw `AppError(code, message)` with the codes in the API spec; one handler turns them into the error shape |
| Data access | Dashboard client: Supabase JS with RLS. Server and Workers: typed wrappers in `packages/db` |
| Dates | Store UTC, show India time (`Asia/Kolkata`) with `Intl.DateTimeFormat` |
| Money | Integer paise, formatted with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` |
| Text in the UI | From `i18n/*.json` for the widget; dashboard is English at launch but strings live in one file per screen |
| Styling | Tailwind 4 with the PlugReply theme from `packages/ui`; no hard-coded colours |
| Comments | Explain why, not what; link the doc section for non-obvious rules |
| Dependencies | Justify each new one in the PR; the loader has none |

## Glossary

| Term | Means |
| --- | --- |
| Account | One owner’s PlugReply account; holds the plan |
| Bot | One chatbot for one business; Growth allows 3 |
| Public key | `pk_...`, the bot’s id in the script tag; safe to show |
| Source | One page, PDF or FAQ the bot learned |
| Chunk | A 300 to 500 token piece of a source with its embedding |
| Job | One learning run, made of queue messages |
| Conversation | One visitor chat; shown to owners as a “chat” |
| Counted message | A bot answer that used one of the month’s messages |
| Fallback | The reply with contact options when the bot can’t or mustn’t answer |
| Handover | A visitor asking to talk to the business |
| Period | The usage month, starting on the billing date |
| Preview | The dashboard’s live test window; never counted |

## Decisions so far

| Date | Decision | By |
| --- | --- | --- |
| 21 Dec 2026 | First niche: Shopify and WooCommerce stores in India. Replaced on 22 Dec 2026 | Balaji |
| 21 Dec 2026 | Phase 1 is a normal RAG chatbot; agentic actions come after launch | Balaji |
| 21 Dec 2026 | Launch = phases 1 and 2 polished | Balaji |
| 21 Dec 2026 | Supabase vector search (pgvector), own RAG | Balaji |
| 21 Dec 2026 | Stack: Next.js, Supabase, Cloudflare, Dodo Payments | Balaji |
| 21 Dec 2026 | Free tools only until there are paying customers | Balaji |
| 21 Dec 2026 | Simple UI for non-technical owners | Balaji |
| 21 Dec 2026 | Name PlugReply; logo option 3; design system confirmed (light Calm Teal, softened dark) | Balaji |
| 22 Dec 2026 | Chat window in an iframe on its own host; Hono for the chat Worker; Preact widget | These docs |
| 22 Dec 2026 | One page per queue message; outbox table for emails | These docs |
| 22 Dec 2026 | Not-found answers and AI failures are never counted | These docs |
| 22 Dec 2026 | Private GitHub repo; deploys wait for CI, because GitHub Free can’t protect `main` in a private repo | Balaji |
| 22 Dec 2026 | Latest stable versions of everything (Node 26, Next.js 16, Tailwind 4) | Balaji |
| 22 Dec 2026 | Supabase’s new publishable and secret keys, not `anon` and `service_role` | Balaji |
| 22 Dec 2026 | Production, its deploys and backups start in phase 6 | Balaji |
| 22 Dec 2026 | Migrations have timestamp names; each is written in the phase that needs it; R2, Workers AI, queues and crons too | Balaji |
| 22 Dec 2026 | A `schemas/` folder shows the current database and migrations are generated from it; Vitest for the frontend and pgTAP for the database from phase 0 | Balaji |
| 22 Dec 2026 | Every piece of work gets a plan in `plans/`, reviewed before building | Balaji |
| 22 Dec 2026 | Docs review: 3 days of grace after a failed payment, tone is Friendly or Formal, lead form choices as in the prototype | Docs review, for Balaji to confirm |
| 22 Dec 2026 | Until `plugreply.com` is bought, dev runs on Balaji’s own domain: `plugreply.bkads.in`, `chat.plugreply.bkads.in` from phase 3, and emails from the same domain | Balaji |
| 22 Dec 2026 | PlugReply is for every kind of business, not only online stores. We write “business” and “visitor”, never “store” or “shopper”. Older words in the prototype, `planning.md`, `research.md`, `niche.md` and finished plans stay as they were; this row wins | Balaji |
| 22 Dec 2026 | Short, simple, common words everywhere. On screen we say “chatbot” first, then “your bot”, and “Enquiries”, “Reports” and “Add an answer” instead of Leads, Insights and FAQ. The list and the writing rules are in 01-product.md; names in the code stay | Balaji |
| 22 Dec 2026 | Resend sends the sign-in emails, from `hello@plugreply.bkads.in` on dev | Balaji |
| 22 Dec 2026 | The link in the sign-in email opens a page with one “Sign in” button, because some email apps open links by themselves and would use up a link that works once | Balaji |
| 22 Dec 2026 | Deleting a bot or an account is built in phase 4, with its screens | Balaji |

Add a row whenever something changes, with the reason in the doc it changes.

## Open questions

| Question | Blocks | Who |
| --- | --- | --- |
| Final prices, yearly prices, GST shown on prices | Phase 5 | Balaji |
| Message, page, PDF and FAQ limits per plan | Phase 5 | Balaji |
| When to buy `plugreply.com` (costs money). Until then `plugreply.bkads.in` is used, for emails too. Move before real businesses add the chat button, because their website holds our chat address | Phase 6 | Balaji |
| Should a visitor’s left message reach Free owners by email? Planning feature 13 says yes, the product spec says no | Phase 7 | Balaji |
| Answer model: Gemma 4 26B-A4B vs others, after the language test | Phase 2 | Test result |
| Dashboard on the free 10 ms CPU limit, or spend $5 on Workers Paid. On dev on 22 Dec 2026 the slowest 1% of requests used 172 ms, with no errors: Cloudflare allows going over now and then, not all the time | Phase 2 finds which requests are slow; decide before real owners use it | Test result, then Balaji |
| Supabase region on the free plan (Mumbai or Singapore) | Phase 0 | At setup |
| Does R2 need a card on file | Phase 2 | At setup |

## Assumptions in these docs

- The domain `plugreply.com` with `chat.` and `files.` subdomains; `plugreply.bkads.in` until bought.
- Dodo’s subscription status values (the event names were checked on 22 Dec 2026).
- The not-found similarity threshold of 0.5 (tune with the golden set).
- Rate limit numbers, FAQ limits, 3-day payment grace, manual relearn once an hour.
- The Workers rate limiting binding is usable on the free plan; if not, a Postgres counter.
- UptimeRobot’s free plan; any free 5-minute monitor works.

## Prompts to start a phase with Claude Code

Start each phase in a fresh session with a prompt like this, changing the phase:

```text
Read CLAUDE.md and docs/00-start-here.md. We're doing phase 2 (Teach the
bot) from docs/build-plan.md. Read the docs listed for phase 2, then write a
short plan in plans/: files to create, migrations, tests. Review it yourself,
then wait for my OK before coding.
Work in small PRs; each one must pass pnpm test and pnpm test:db.
```

Ask for a plan first and approve it before code. At the end of each phase, check the “Done when” items for its features in the planning doc yourself on a phone.
