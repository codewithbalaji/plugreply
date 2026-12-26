# BellReply start here

Dec 22, 2026 · @Balaji D

The front page of BellReply’s docs: what we’re building in one paragraph, which doc answers which question, and the order to read them in for each build phase. The rules for the coding agent are in `AGENTS.md` at the root of the repo.

## What we’re building

BellReply is a chatbot that businesses of every kind, worldwide and ready for India, from shops and clinics to coaching centres and companies, add to their website with one script tag (or a WordPress plugin). It learns the business’s pages, PDFs and FAQs, answers visitors in English, Hindi and Tamil, collects leads, and hands visitors to the owner on WhatsApp when it can’t help. Owners aren’t technical, so setup takes three guided steps on a phone. It runs on Next.js, Supabase (Postgres + pgvector), Cloudflare Workers, Workers AI, R2 and Dodo Payments, all on free tiers until there are paying customers. Launch is phases 1 and 2 polished; taking actions for visitors (bookings, order status) comes after launch.

**Where we are, 26 Dec 2026:** phase 6, the free beta, is closed, with [open points](build-plan.md#how-phase-6-ended). Next: [sign-up and the sales page](build-plan.md#next-sign-up-and-the-sales-page), then phase 7.

## The docs

| # | Doc | Answers | Link |
| --- | --- | --- | --- |
| 00 | BellReply start here | Where to begin, rules for the agent, open questions | This doc |
| – | R&D before building the website chatbot SaaS | Why this market, competitors, costs, payments, law | [research.md](research.md) |
| – | Planning docs for the website chatbot SaaS | The 15 launch features with “Done when”, plans and prices, plain words | [planning.md](planning.md) |
| – | BellReply build plan | Phases 0 to 9 and how to work with Claude Code | [build-plan.md](build-plan.md) |
| 01 | BellReply product spec | Screens, routes, flows, fields, defaults, emails, out of scope | [01-product.md](01-product.md) |
| – | BellReply screens prototype | How each screen looks (clickable) | [prototype](../design/prototype/index.html) |
| – | BellReply design system, light and dark | Colours, fonts, components | [design system](../design/system/README.md) and [light-and-dark.html](../design/light-and-dark.html) |
| – | BellReply screens as text | Route, data, rules and main action of all 60 screens | [screens.md](screens.md) |
| 02 | BellReply architecture | Parts, hosts, request flows, free-tier budget | [02-architecture.md](02-architecture.md) |
| 03 | BellReply database design | Every table, RLS, functions, retention, migrations | [03-database.md](03-database.md) |
| 04 | BellReply API spec | Every endpoint, shapes, errors, limits | [04-api.md](04-api.md) |
| 05 | BellReply security | Business separation, widget, AI, crawler, secrets, DPDP | [05-security.md](05-security.md) |
| 06 | BellReply testing | Test kinds, AI evaluation, feature-to-test map, done means | [06-testing.md](06-testing.md) |
| 07 | BellReply deployment and operations | Environments, config, workflows, monitoring, runbooks | [07-operations.md](07-operations.md) |
| – | The law behind the privacy page and the terms | What the law says, sources, what is uncertain | [legal-sources.md](legal-sources.md) |
| – | Beta log | What we changed for a business in the free beta, and why | [beta-log.md](beta-log.md) |

When two docs disagree, the numbered engineering docs (01 to 07) win over the earlier planning docs on technical detail, and the planning doc wins on features and prices. Write down any disagreement you find in [decisions/](decisions/README.md) and fix the losing doc.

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

They live in [AGENTS.md](../AGENTS.md) only, with the lessons from earlier sessions, so there is one copy to keep right. `CLAUDE.md` only loads that file. Plans for each piece of work go in `plans/`: written first, reviewed, then approved by Balaji before any code.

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
| Styling | Tailwind 4 with the BellReply theme from `packages/ui`; no hard-coded colours |
| Comments | Explain why, not what; link the doc section for non-obvious rules |
| Dependencies | Justify each new one in the PR; the loader has none |

## Glossary

| Term | Means |
| --- | --- |
| Account | One owner’s BellReply account; holds the plan |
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

They are in [decisions/](decisions/README.md), one file per topic.

## Open questions

| Question | Blocks | Who |
| --- | --- | --- |
| Final prices and limits. Those of now are decided for the beta; yearly prices don’t exist yet | Phase 8 | Balaji |
| When to buy `bellreply.com` (costs money). It would only lead to `bellreply.in`, which Balaji owns since 26 Dec 2026. | Before many people know the name | Balaji |
| Should a visitor’s left message reach Free owners by email? Planning feature 13 says yes, the product spec says no | Phase 7 | Balaji |
| Answer model: Gemma 4 won the short round and runs on dev and production. The full round of 26 Dec 2026 missed one mark, and nobody has read its Hindi and Tamil answers: Balaji skipped that for now | Phase 7, which needs those readers | Balaji |
| What phases 3, 4 and 6 left open: [How phase 6 ended](build-plan.md#how-phase-6-ended), and the empty boxes of [Before the first real shop](build-plan.md#before-the-first-real-shop) | Each says what it waits for | Balaji |
| Stay on the free 10 ms CPU limit, or spend $5 a month on Workers Paid. The learning worker goes over it in most runs (23 Dec 2026: pages 11 to 14 ms in the middle, a big PDF 200), and the dashboard’s slowest 1% took 172 ms (22 Dec). No errors yet, but Cloudflare promises that only for now and then | No longer the start: a real business is live since 26 Dec 2026. It comes back when answers get slow or are cut off, or when the free AI runs out twice in a week (first time: 26 Dec) | Balaji |
| What phase 2 left open: Shopify, shared space, old Tamil fonts, and a bot that moves to a new address. All in [the phase 2 plan](../plans/phase-2-teach-the-bot.md), “What stays open after phase 2” | Each has its own date there | Balaji |
| The price for clients outside India: the numbers and the currency. They get their own price (Balaji, 26 Dec 2026). Today the plans have one price, in rupees | Selling to them. Paying is its own later launch | Balaji |

## Assumptions in these docs

- `bellreply.in` in the docs is the main address of production. All our addresses: [docs/02](02-architecture.md#web-addresses).
- How Dodo behaves over time: when a cancelled plan reaches its end, and how long a monthly UPI payment stays open. Its eight states are from its docs (25 Dec 2026); test payments must show the rest.
- The not-found similarity threshold of 0.5: kept after the first search score (22 Dec 2026), to check again on real websites.
- Rate limit numbers, FAQ limits, 3-day payment grace, manual relearn once an hour.
- The Workers rate limiting binding is usable on the free plan; if not, a Postgres counter.
- UptimeRobot’s free plan; any free 5-minute monitor works.

## Prompts to start a phase with Claude Code

Start each phase in a fresh session with a prompt like this, changing the phase:

```text
Read docs/00-start-here.md. We're doing phase 2 (Teach the
bot) from docs/build-plan.md. Read the docs listed for phase 2, then write a
short plan in plans/: files to create, migrations, tests. Review it yourself,
then wait for my OK before coding.
Work in small PRs; each one must pass pnpm test and pnpm test:db.
```

Ask for a plan first and approve it before code. At the end of each phase, check the “Done when” items for its features in the planning doc yourself on a phone.
