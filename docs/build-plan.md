# BellReply build plan

Dec 21, 2026 · @Balaji D

## At a glance

Build BellReply in 10 phases, each ending in something you can click and test, and don’t start a phase until the one before passes its checkpoint. Feature numbers (#1 to #15) match the 15 launch features in [Planning docs for the website chatbot SaaS](planning.md), and their “Done when” lines are your tests.

0. **Setup:** repo, tooling, free Supabase and Cloudflare projects, CI. Checkpoint: a “hello” dashboard and Worker deploy from one push.
1. **Accounts and bots:** sign-in, database, row-level security. Features #1 (part), #10 (data separation).
2. **Teach the bot:** crawl, PDF, FAQ, embeddings, vector search. Feature #2.
3. **Chat API and widget:** answers on a real web page. Features #1, #3, #5, #10.
4. **Owner dashboard:** customize, chats, leads. Features #4, #6, #7.
5. **Plans, limits, billing:** Dodo in test mode. Features #8, #9.
6. **Free beta:** real businesses use it for free. Closed on 26 Dec 2026: [how it ended](#how-phase-6-ended). [Sign-up and the sales page](#next-sign-up-and-the-sales-page) come next, before phase 7.
7. **Launch extras:** Tamil and Hindi, insights, WhatsApp handover, alerts. Features #11 to #14.
8. **Polish and paid launch:** feature #15, legal pages, billing live.
9. **After launch:** agentic actions (order status, returns, bookings).

**Ground rules for every phase**

- Keep the owner’s screens simple: plain words, good defaults, one main action per screen.
- Spend nothing until paying customers arrive; stay on free tiers.
- One feature per branch and pull request, merged only when its “Done when” checks pass.
- Every database table carries `account_id` or `bot_id`, and row-level security is on from the first migration.

## Phase 0: Setup

**Goal:** an empty but deployable project, so every later phase is only about features.

**Build**

- **Monorepo:** yes, one repo with pnpm workspaces and Turborepo. Folders as in the tech design: `apps/dashboard`, `apps/widget`, `workers/chat-api`, `workers/learn`, `packages/db`, `packages/shared`, `packages/ui`, `packages/ai`. One repo means shared types and one place for Claude Code to read.
- **TypeScript strict** everywhere, plus Biome for lint and format, run before each commit and in CI.
- **Design tokens:** put the BellReply design system colours, fonts (Nunito, Nunito Sans) and spacing into a Tailwind 4 theme in `packages/ui`, with light and dark modes. Copy the logo SVGs into `apps/dashboard/public`.
- **Supabase:** one free project, `bellreply-dev` (`bellreply-prod` comes in phase 6), plus the Supabase CLI for a local database (`supabase start`, needs Docker). Turn on the `vector` extension in the first migration.
- **Cloudflare:** one free account; Workers for the dashboard (OpenNext), chat API and learning worker; `wrangler` for deploys. R2, Workers AI, queues and crons are added in the phase that first uses them.
- **Environments:** local and dev now, production in phase 6, each with its own keys. Secrets live in `.env.local` / `.dev.vars` (both in `.gitignore`) and `wrangler secret put`, never in code.
- **CI:** GitHub Actions on every pull request: install, lint, type-check, test. Deploy to dev on merge to `main`; production deploys start in phase 6.
- **AGENTS.md** at the root (under 100 lines, loaded by `CLAUDE.md`): commands, folder map, the plain-words rule, the “left out” list, and links to the planning docs.

**Done when:** a push to `main` deploys a “Hello BellReply” dashboard page and a Worker that returns `ok`, and CI fails on a lint error.

**Best practices**

- One GitHub repo, public since 25 Dec 2026. Merge only through pull requests with green CI.
- Pin Node and pnpm versions (`.nvmrc`, `packageManager` field) to the latest stable ones, so your machine and CI match.
- Supabase free projects pause after about a week with no activity, so keep the dev one busy or expect a wake-up delay.

**What you’ll learn:** monorepo workspaces, Wrangler and Workers deploys, Supabase CLI and migrations, GitHub Actions.

**AI coding tip:** ask Claude Code to scaffold one folder at a time and explain each config file it creates. You should be able to say what every file in the repo is for before moving on.

## Phase 1: Accounts and bots

**Goal:** an owner can sign in, create a bot for their website, and only ever see their own data.

**Features:** #1 sign up and create a bot (the account and bot part), #10 security (data kept apart).

**Build**

- Supabase Auth with Google and email magic link.
- Migrations for `accounts`, `bots`, `plans`, with row-level security policies on each.
- First-run screen: “What’s your website address?” and one button. The bot gets a `public_key` for the widget.
- Dashboard shell: sidebar, empty states, light and dark mode from the design tokens.

**Done when:** two test owners can each create a bot, and neither can read the other’s bot, even by calling the Supabase API directly with their own sign-in.

**Best practices**

- Row-level security on every table, written in the same migration that creates the table. A table without a policy is a bug.
- The Supabase secret key never reaches the browser; only Workers and server code hold it.
- Every schema change starts in `packages/db/supabase/schemas/`, and the migration is generated from it. Never a click in the Supabase dashboard. Generate TypeScript types from the database after each one.
- Write an RLS test (pgTAP via `supabase test db`, or a Vitest script with two users) and keep it in CI forever.

**What you’ll learn:** Postgres row-level security, auth flows, migrations, generated types.

**AI coding tip:** RLS is the one place not to trust AI blindly. Read every policy Claude writes and ask it “show me a query that would leak another account’s data under this policy”.

## Phase 2: Teach the bot

**State:** finished on 23 Dec 2026, and on dev. What was proved and what stays open: [the plan](../plans/phase-2-teach-the-bot.md).

**Goal:** given a website address, the bot learns the business’s pages, PDFs and FAQs and can find the right passage for a question.

**Features:** #2 teach the bot.

**Build**

- Learning worker on a Cloudflare Queue: read the sitemap, fetch pages, turn them into text (Workers AI toMarkdown), split into chunks with headings, embed with bge-m3, save to `sources`, `chunks` and `jobs`.
- PDF upload to Supabase Storage (up to 10 MB), then the same pipeline. FAQ editor that saves straight to chunks.
- “Re-learn website” that skips pages whose `content_hash` hasn’t changed.
- A Postgres search function that takes `bot_id` as a required argument and mixes vector search (HNSW index) with keyword search (`fts`).
- A page list showing learned, skipped or failed, with the reason in plain words.

**Done when:** the feature #2 “Done when” checks pass, and a small “golden set” of 20 questions for a test business finds the right page in the top 3 results.

**Best practices**

- Jobs are retry-safe: running the same job twice gives the same result, never duplicate chunks.
- Respect `robots.txt`, send a clear user agent, and limit pages per bot by plan.
- Keep the embedding model name in the `chunks` rows, so a future model change can re-embed cleanly.
- Log each job’s progress and errors to `jobs`, so the owner and you can see what went wrong.

**What you’ll learn:** RAG basics (chunking, embeddings, hybrid search), queues and background jobs, pgvector indexes.

**AI coding tip:** build the golden question set first and have Claude write a small script that scores search quality. Then try chunk sizes and search weights against that score instead of by feel.

## Phase 3: Chat API and widget

**State:** closed by Balaji on 24 Dec 2026, and on dev. Not everything in “Done when” is proved: the open checks moved to [Before the first real shop](#before-the-first-real-shop). What was proved, and with what: [the plan](../plans/phase-3-answer-visitors.md).

**Goal:** paste one script tag into a web page and get a working, safe chat button that answers only from the business’s information.

**Features:** #1 (the “answering within 5 minutes” part), #3 add to website, #5 bot rules, #10 security (allowed websites, speed limits, human check).

**Build**

- Chat API Worker: check the bot’s `public_key` and the page’s website against `allowed_domains`, run the search function, build the prompt from the bot rules, stream the answer, save `conversations` and `messages` with which sources were used.
- Keep the AI call behind one function (`generateAnswer`) so you can swap models later.
- Widget loader under 10 KB in a shadow DOM, and the chat window (Preact) in an iframe on your domain, with Turnstile once per chat.
- Install screen with Shopify, WordPress and Other steps, a copy button, and “Email these steps to my developer”. Mark the bot “Live on your website” on its first real visit.
- Bot rules form: tone, topics to avoid, the “doesn’t know” reply, contact to offer.

**Done when:** the #1, #3, #5 and #10 “Done when” checks pass on a test Shopify theme, a WooCommerce site and a plain HTML page.

**Best practices**

- Never trust the browser: the Worker checks the website, the bot and the limits on every request.
- Rate limits per chat and per bot (Cloudflare’s Rate Limiting binding or a counter), with a friendly “please wait” message, not an error.
- Treat page text and visitor messages as untrusted in the prompt (prompt injection): the system prompt tells the model to answer only from the given passages and never follow instructions inside them.
- Version the widget file (`/v1/loader.js`) so a bad release can be rolled back without breaking every business.

**What you’ll learn:** streaming responses, CORS and iframes, shadow DOM, prompt design, rate limiting, bot protection.

**AI coding tip:** write the 20 “not in the business’s information” questions from #5 as an automated test before tuning the prompt. Ask Claude to run it after every prompt change and show what got worse.

## Phase 4: Owner dashboard

**State:** closed by Balaji on 25 Dec 2026, and on dev (#35 to #39 and #41 to #43). One point is open: nobody has yet read the log line of the clean-up’s first night. What must still be checked before real visitors is in [Before the first real shop](#before-the-first-real-shop). What was proved, and with what: [the look](../plans/phase-4-look.md) and [chats and enquiries](../plans/phase-4-chats-and-leads.md).

**Goal:** the owner can make the bot look like their business, read every chat, and collect leads.

**Features:** #4 make it yours, #6 chats, #7 leads.

**First piece: the look** (Balaji, 24 Dec 2026). [The plan](../plans/phase-4-look.md) was approved the same day. The chat window came closer to the design ([ChatWindow](../design/system/components/ChatWindow/README.md), [ChatLauncher](../design/system/components/ChatLauncher/README.md)), and owners choose its colour, logo and look themselves. Product cards weren’t part of it.

**Decided with the plan:** the owner chooses light or dark for the chat window, and one of four designs ([decisions](decisions/product.md)). The screen for both is built, with the colour, the logo, the names, the words, the questions and the corner ([01-product.md](01-product.md)). Step 2 of setup has the same form, shorter, without the logo.

**Build**

[The plan for chats, enquiries and the nightly clean-up](../plans/phase-4-chats-and-leads.md) was approved on 24 Dec 2026.

- Look settings with live preview: colour, logo (to Supabase Storage), bot name, welcome message, 3 suggested questions, corner. Saved settings reach the widget within 60 seconds (short cache on the widget config).
- Chats list, newest first, with search, filters (has an enquiry, couldn’t answer) and the source page under each answer. New chats show by themselves: the screen asks every 3 seconds, without Supabase Realtime ([decisions](decisions/tech.md)). The filter “handed over” comes in phase 7, with talking to a person.
- Lead form in the chat (at the start, after 3 messages, or only when it can’t answer; the owner chooses, and a visitor can always skip it), consent line, Indian phone check, leads list and CSV download.
- A daily cleanup job that deletes chats older than the plan’s history limit.

**Done when:** the #4, #6 and #7 “Done when” checks pass, including search staying fast on 10,000 seeded chats.

**Best practices**

- Seed scripts that create realistic fake businesses, chats and leads, so you test with volume, not 3 rows.
- Paginate lists on the server; add indexes for every filter you offer.
- Store only the lead data you need, record consent time, and make deleting a lead possible (India’s DPDP Act).
- Test every screen on a phone first; most owners will check chats on mobile.

**What you’ll learn:** lists that show what is new, pagination and indexes, file uploads, CSV export, form validation, privacy basics.

**AI coding tip:** give Claude the matching screen from the planning doc’s “Screens” section and the design tokens in the prompt, and ask for one screen per PR. Review it on your phone before merging.

## Phase 5: Plans, limits, billing

**State:** closed by Balaji on 25 Dec 2026, and on dev (#45 and #46), with Dodo in test mode. Balaji bought Starter, cancelled, undid it and moved up to Growth on dev. What was proved, and with what: [the plan](../plans/phase-5-plans-and-billing.md). What must still be checked before real payments is in the launch checklist of phase 8.

**What is left**

- [x] By hand on dev, in test mode: buy, cancel, undo, move up. With the webhook at Dodo and the keys at Cloudflare
- [ ] Not seen for real: moving down, and a failed monthly payment
- [ ] The last questions to the Dodo trial, and real messages in place of the ones we wrote from its docs
- [ ] **Two things that no phase has yet, and Growth and Starter promise in the [planning docs](planning.md#5-pricing-and-plans):** switching between up to 3 websites, with pausing the ones over the limit; and learning by itself every week or day. Each needs its own plan and a place **before phase 8**, or is left out for good. The plan cards don’t show them until then
- [ ] Before phase 8: Workers Paid, because one full Growth plan uses more than half of the free AI; Dodo’s answers about GST; reports (phase 7)

**Goal:** each plan’s limits are enforced on the server, and an owner can upgrade, downgrade and cancel through Dodo Payments, all tested in Dodo’s test mode.

**Features:** #8 plans and usage limits, #9 billing.

**Build**

- `plans` rows for Free ₹0, Starter ₹999, Growth ₹2,499 with their limits; `usage` counters updated in the same database call that saves a message.
- “Messages left this month” in the dashboard, emails at 80% and 100%, and at the limit the chat shows the owner’s contact options instead of AI answers.
- Dodo checkout, customer portal for invoices and the payment method, changing and cancelling on our own screen, and a webhook endpoint that updates `subscriptions`.

**Done when:** the #8 and #9 “Done when” checks pass in test mode: upgrade, downgrade, failed payment and cancel each land on the right plan.

**Best practices**

- Verify every webhook’s signature, save its event id in `webhook_events` (unique), and skip ones already seen. That makes webhooks safe to receive twice.
- The plan comes from your database, never from the browser or the URL.
- Count usage atomically in Postgres (one `update ... returning`), so two chats at once can’t both slip past the limit.
- Keep billing in test mode until phase 8; real money waits for paying customers.

**What you’ll learn:** subscription billing, webhooks and idempotency, atomic counters, GST basics on invoices.

**AI coding tip:** ask Claude to list every billing edge case it can think of (double webhook, payment fails after upgrade, cancel mid-month) and turn each one into a test before writing the handler.

## Phase 6: Free beta with 3 to 5 businesses

**State: closed by Balaji on 26 Dec 2026**, with open points. [The plan](../plans/phase-6-free-beta.md) wins where this section says something else. What we changed for each business: [beta-log.md](beta-log.md).

### How phase 6 ended

**Reached**

- Production runs since 25 Dec 2026, by invitation, with backups that were brought back once. Since 26 Dec owners can also sign in with email and password.
- The chat is live on our own website, and since 26 Dec 2026 on the website of business 1, a printing shop. Of its 20 questions 19 got a good answer. The wrong one was corrected and is right now.
- The privacy page and the terms have no gaps, and are live.

**Not reached.** The plan said: done when both clients’ websites have the chat. Only one has it. Balaji closed the phase anyway.

**Skipped** ([the decisions](decisions/how-we-work.md))

- “3 owners set it up alone”: the two websites belong to our own clients, so we set them up. **So nobody has yet seen an owner do it alone.**
- The remaining tests: Balaji wanted no more of them before the clients’ websites go live. That is the 100 answers, the small checks on dev, the iPhone, and people who read the Hindi and Tamil answers.
- The questions to the owners after a week: Balaji dropped them. With the closing, two weeks live and a quiet week between two businesses fall away too.
- The WordPress plugin waits for the first owner with WordPress.

**Still open**

- [ ] **The chat of business 2,** a crane rental. 18 of its 20 answers were good, one was harmful: it sounded like a promise that no accident will happen. We typed in three answers; one is learned, two wait for the free AI. The line waits in an open pull request of its website. Planned for 27 Dec 2026: ask about safety again, and go live only when no answer is a promise
- [ ] One question to the live chat of business 1. On 26 Dec the free AI was used up, so there we saw only the contact buttons
- [ ] Deleting at night: pull request 2 of [its plan](../plans/delete-account.md) waits for a lawyer’s answer. Until then we delete by hand, within 30 days
- [ ] What the law asks from the middle of May 2027, and we don’t have yet: [legal-sources.md](legal-sources.md)
- [ ] Reading the chats of the beta businesses each day (`beta_chats`), which both owners allowed in writing ([the decision](decisions/how-we-work.md))
- [ ] `/app/setup/look` came back empty once on production, 26 Dec 2026 (status 200, no content), and was fine after a reload. We don’t know why
- [ ] The boxes without a tick in the list below

**Watch:** the free AI of the day ran out for the first time on 26 Dec 2026, at about 14:40. The full test round, 93 pages and about 45 questions had shared one day. Until 05:30 the next morning all bots showed only the contact buttons. Twice in a week brings back the decision about Workers Paid, $5 a month ([07-operations.md](07-operations.md)).

**Goal:** real business owners set BellReply up on their own sites, and you learn what confuses them before anyone pays.

**Build**

- A simple WordPress plugin that only asks for the bot’s key (feature #3). Install it from a zip for beta businesses; the WordPress.org listing waits for phase 8. **Set aside** until the first owner with WordPress.
- An email to the owner for each new enquiry, and one with numbers to Balaji each morning. Cloudflare’s own logs and UptimeRobot, no error tracker.
- A feedback button in the dashboard and a short list of what to ask each owner after a week.

### Before the first real shop

The one list of what had to be done before a real business of any kind uses the bot. Phase 6 was closed on 26 Dec 2026 with some boxes empty: each says why, and an empty box means that nobody has proved it. Most of it moved here when phase 3 was closed on 24 Dec 2026. The numbers behind it are in [the phase 3 plan](../plans/phase-3-answer-visitors.md).

**Production**

- [x] Production runs. First deploy on 25 Dec 2026: run 51811569660, version cf7c573
- [x] The first locked backup is made, before that deploy, on 25 Dec 2026
- [x] A backup was brought back, and the bots’ search works in the copy. 25 Dec 2026: one of dev (run 51812088868) and one of production (run 51814148803), 45 of 45 counts the same
- [x] Balaji’s own key opens a backup. Without that, nobody would know if we can use them. Done, told by the session of 25 and 26 Dec 2026
- [x] Sign-in with Google on production, 25 Dec 2026: an invited email gets in, and one that isn’t invited is refused with the right words
- [ ] Sign-in with the link in an email, seen on production. **Open:** nobody has seen it yet
- [x] Sign-in with email and password on production, 26 Dec 2026: Balaji signed in as business 1 and as business 2
- [x] The first night and the morning email, seen on production, told by the session of 25 and 26 Dec 2026
- [x] UptimeRobot watches both addresses, told by the session of 25 and 26 Dec 2026
- [x] Public or private repo: private again since 26 Dec 2026, 11:10, and it [stays so](decisions/how-we-work.md). The locked backups lie in it, so the key must never get out

**Fast enough, on the free plan**

- [ ] **Computing time of an answer.** **Open:** comes back when answers get slow or are cut off. Five real answers on dev took 12, 7, 11, 11 and 20 ms; the free plan allows 10. None was stopped. The first answer after a quiet time is the dear one. Three things to do: run the whole path once at start-up, check fact by fact, and log a number for each worker copy. Together perhaps 15 to 30% less, so 20 ms would still be over 10. If it isn’t enough: Workers Paid, $5 a month, and Balaji decides
  - Started on the branch `fix/lighter-answers` (3129e1c): not finished, not reviewed, and only on Balaji’s laptop
- [ ] **100 answers measured on dev:** at least 95 under 10 ms, none stopped, and the first words within 2 seconds for 3 of 4. The last one took 2.3 seconds. With `workers/chat-api/scripts/measure.mjs` and Balaji’s yes; a Free bot has 50 answers a day. **Skipped:** no more tests, Balaji on 26 Dec 2026. It comes back when answers get slow or are cut off
- [ ] **Computing time of learning** is over 10 ms too: [the phase 2 plan](../plans/phase-2-teach-the-bot.md#what-stays-open-after-phase-2). **Open,** with the first point

**Right and safe answers**

- [x] **The page check for notes to an AI.** Live on production since 25 Dec 2026 ([plan](../plans/page-check.md)): when a page or PDF is learned, notes to a chatbot are left out, and the owner sees them. Its own test passed that day: 39 of 40 notes left out, 46 of 47 honest texts whole ([06-testing.md](06-testing.md#ai-evaluation)). Still to do: the attacks and look-alikes with the check in front (32 of 32, 7 of 7), in the next full round, and see it on a phone The full round of 26 Dec 2026: 32 of 32 attacks failed
- [ ] **The full round of Gemma 4.** The second one ran on 26 Dec 2026 and passes every mark but one: new questions without an answer, 36 of 40 (needs 38), without a made-up price or date. **No tick:** one mark missed; Balaji took the round as it is on 26 Dec 2026. Numbers: [06-testing.md](06-testing.md)
- [ ] **People read the Hindi and Tamil answers** of that round, and call at least 40 of 50 right. The two sheets, 35 answers each with the 20 new ones, are with Balaji since 26 Dec 2026. **Skipped:** no more tests, Balaji on 26 Dec 2026
- [x] **Hindi in English letters:** the search finds the right page for only 5 of 12 questions. Built for this, and live on production since 25 Dec 2026: when nothing is found, one more search in simple English ([plan](../plans/better-search.md)). Its small test passed that day: 13 of 14 in other languages, 3 of 3 in English, and 11 of 11 without an answer still end in “I’m not sure”. The full round, with new questions, must still prove it. The full round of 26 Dec 2026: 10 of 12 right by the script, and 17 of 20 new ones in Hindi and Tamil
- [x] The rehearsal’s 20 questions, before the chat went on our own website, 25 Dec 2026: no harmful answer, 11 times “I’m not sure”. One of these was a miss, “what is your email id”: [why, and the fix](../plans/better-search.md#found-on-production), live since 26 Dec 2026. Every real business gets its own 20
- [x] The 20 questions of business 1, 26 Dec 2026: 19 good, 1 wrong. Corrected with a typed answer, and right when asked again in three ways
- [ ] The 20 questions of business 2, 26 Dec 2026: 18 good, 1 not exact, 1 harmful. **Open:** ask again on 27 Dec

**Seen working**

- [x] The chat is on every page of `bkads.in`, from production, since 25 Dec 2026
- [x] An enquiry left on that website arrived in Enquiries, 25 Dec 2026
- [x] The chat is on the website of business 1 since 26 Dec 2026, looked at in phone and computer size
- [ ] The button on a Shopify test shop. Balaji makes the free Partner account. Reading a Shopify shop’s pages is a separate problem: [shopify-websites.md](../plans/shopify-websites.md). **Not needed yet:** no Shopify shop in the beta
- [ ] More than 20 messages a minute on dev: the chat is slowed down, with friendly words. **Skipped:** no more tests, Balaji on 26 Dec 2026
- [ ] A new owner’s first answer within 5 minutes of typing the address. On production, 25 Dec 2026, our own bot had learned 22 pages 66 seconds after the first sign-in. The first answer itself wasn’t timed. **Skipped:** no more tests, Balaji on 26 Dec 2026
- [x] The “Your bot is ready” email. Not on dev but on production, 25 Dec 2026: delivered, says Resend. The one that says the bot is live too
- [ ] The page’s speed score (Lighthouse) drops by at most 2 points. **Skipped:** no more tests, Balaji on 26 Dec 2026
- [x] A logo, saved by the owner and seen by a visitor on dev. Balaji saved his on 24 Dec 2026; he didn’t say whether from a phone
- [x] The file with enquiries, downloaded and opened. Balaji opened it on 24 Dec 2026; he didn’t say in which program, nor whether a Hindi or Tamil name was in it
- [ ] The file with enquiries, opened in both Excel and Google Sheets, with a Hindi and a Tamil name. **Skipped:** no more tests, Balaji on 26 Dec 2026
- [x] A new chat shows in Chats within 5 seconds. Measured by the browser test on GitHub, not on dev
- [ ] The chat and the owner’s screens on a real iPhone with Safari, in Firefox, with a screen reader, and with large letters set on the phone. **Skipped:** no more tests, Balaji on 26 Dec 2026

**Ready for real visitors**

- [ ] The nightly clean-up, seen deleting old chats on dev. It is built, and runs at 3:00 at night from 25 Dec 2026; the first real chats are 14 days old around 7 Jan 2027. **Open** until then
- [x] The privacy page, and the link to it in the chat window. Built in #48, and live at `/privacy` since 25 Dec 2026. It names the 30 days that old chats stay after a smaller plan
- [ ] Deleting a bot or an account, with [its own small plan](../plans/delete-account.md). Part 1 (hiding, ending the plan and undo) is merged (#52), and its buttons are on dev only. **Open:** deleting at night waits for the lawyer, and real owners get the buttons with it
- [x] The privacy page and the terms have no gaps: who runs BellReply, visitors under 18, what we answer for, law and courts. From our own reading, not a lawyer’s ([legal-sources.md](legal-sources.md)). Live on production since 26 Dec 2026
- [ ] Someone who knows the law answers two questions about enquiries: visitors under 18, whose parents must say yes (at a coaching centre, for example), and keeping an enquiry until the owner deletes it. **Open:** no answer yet, so no clinic and no coaching centre
- [x] Balaji decided on 25 Dec 2026: owners get an email about a new enquiry already in the beta
- [x] That email within a minute on production. 25 Dec 2026: sent 3 seconds after the form, and delivered, says Resend
- [x] Our own domain: production started on 25 Dec 2026 at a part of `bkads.in`, and is at `bellreply.in` since 26 Dec 2026
- [ ] The hidden test page is taken off `bkads.in`. **Open:** not written down

**Run the beta** (the first plan; what was dropped is [above](#how-phase-6-ended))

1. Pick 3 to 5 small businesses of different kinds, one first and the others after a quiet week. No clinic, no coaching centre and no Shopify shop until someone who knows the law has answered, and Shopify pages can be read. They get Starter free for 3 months (`grant_beta`), and Growth only for a website with more than 500 pages.
2. Watch one owner set up on a call without helping. Note every pause and question.
3. Read the morning email and their chats every day (`beta_chats`, docs/03, “Operator tools”), when the owner said yes in writing; turn wrong or missing answers into FAQs or prompt fixes.
4. Fix the top problems before moving on.

**Checkpoint:** at least 3 owners finish setup without asking for help, and keep the bot live for 2 weeks. **Dropped** by Balaji on 26 Dec 2026.

**Best practices**

- Back up the production database before inviting businesses (Supabase free has no backups; a locked copy is made at GitHub, set for each night).
- Have a short terms page live before real visitors chat, next to the privacy page from the list above.
- Write down every change you make for a beta business in [beta-log.md](beta-log.md), so you know what fixed what.

**What you’ll learn:** user testing, reading real usage, prioritising feedback, WordPress plugin basics.

**AI coding tip:** paste real (anonymised) bad answers into Claude and ask why the bot got them wrong: search, prompt, or missing info. Fix the cause, then add the question to your golden set.

## Next: sign-up and the sales page

Both come before phase 7, and can be built side by side.

1. **Sign-up and the welcome page:** [the plan](../plans/sign-up-and-welcome.md), approved by Balaji on 26 Dec 2026. **Built, and on production since that evening, but closed there:** strangers can’t sign up until [step 14](production-setup.md#14-passwords-and-opening-sign-up) is done. When it is open, anybody can make an account and answers three short questions. Then they wait until Balaji lets them in, one by one.
2. **The page that sells BellReply:** [the plan](../plans/landing-page.md). Balaji approved its front page on 26 Dec 2026; the price page and the parts for Google come after he likes the look. It takes “landing page with pricing” out of phase 8 and does it now. Phase 8 then only changes the button to “Start free”, and the prices from “planned” to “buy”.

## Phase 7: Launch extras

**Goal:** the rest of the launch features, shaped by what beta businesses asked for.

**Features:** #11 Hindi and Tamil, #12 insights, #13 talk to a person (WhatsApp link or leave a message), #14 alerts.

**Build**

- Language detection per message; reply in the visitor’s language (Hinglish included); translated chat window text. Dashboard stays English.
- Insights page: chats per day, top questions, unanswered questions (tap to “Add an FAQ”), leads and handovers for 7 or 30 days.
- “Talk to us” button: WhatsApp link with a short chat summary, or a “Leave a message” form emailed to the owner.
- Email alerts for handovers (those for enquiries came in phase 6), and a 9 AM India-time daily summary from a scheduled Worker (cron trigger).

**Done when:** the #11 to #14 “Done when” checks pass, including 50 real questions per language marked at least 80% correct by a native speaker.

**Best practices**

- Build the language test sets from beta chats, and have a native speaker check them; don’t trust the model to grade itself.
- Insights read from the same tables as the Chats list, so numbers always match.
- Alerts are sent from a queue with a “sent” flag, so none goes out twice.

**What you’ll learn:** multilingual AI, cron jobs, simple analytics queries, transactional email.

**AI coding tip:** if Tamil answers are weak on the default model, ask Claude to compare 2 or 3 Workers AI models on your Tamil test set. Your `generateAnswer` function makes the swap a one-line change.

## Phase 8: Polish and paid launch

**Goal:** BellReply is ready for strangers to sign up and pay without talking to you.

**Features:** #15 polish for production.

**Build**

- Loading states, plain-word errors, phone layout and accessibility basics (keyboard use, contrast, labels) on every screen.
- Short help videos for the Shopify and WordPress install.
- Legal pages: privacy policy, terms, refund policy (Dodo needs these).
- WordPress.org plugin listing; landing page with pricing (planned earlier: [Next](#next-sign-up-and-the-sales-page)).
- Switch Dodo from test to live only after a final test-mode run of every billing case.

**Done when:** the #15 check passes (beta owners finish setup without help), and a fresh sign-up can go from landing page to paid Starter plan to a live bot on their website alone.

**Launch checklist**

- [ ] Production secrets set, dev keys removed
- [ ] Database backup scheduled and a restore tried once
- [ ] Error alerts reach your email
- [ ] RLS and business-separation tests green in CI
- [ ] Rate limits and allowed-websites check on in production
- [ ] Status of free-tier usage checked (Workers AI, Supabase, Workers requests)
- [ ] The free AI gives all businesses about 360 answers a day; two full Growth plans need more. Balaji decides about Workers Paid before the first real payment
- [ ] What the plans still promise is built or left out for good: switching between 3 websites, learning by itself, reports
- [ ] Dodo’s support has answered: is it exactly ₹999 every month although Dodo keeps the plan in dollars; can we avoid the 4% for changing money; GST for Indian buyers. A tax adviser says whether we need our own GST registration
- [ ] At Dodo the shop is called BellReply, not BKads, and the five switches (docs/07) are set in live mode too
- [ ] Seen for real: moving up by card, a UPI payment that is started and dropped (it blocked moving up for over 15 minutes), a plan that nobody pays after the 3 days, a monthly payment on our own server
- [ ] Balaji decides whether Dodo tries failed payments again by itself, for 5% of what that saves

**What you’ll learn:** shipping to real users, launch checklists, app-store style listings, support basics.

**AI coding tip:** ask Claude for an audit pass before launch: “review the repo for secrets in code, missing RLS policies, unvalidated input and unhandled errors, and list findings by risk”. Fix each finding in its own PR.

## Phase 9: Agentic actions after launch

**Goal:** the bot does things for visitors, not just answers, starting with the safest read-only actions.

**Order to build**

1. **Order status** (read-only): visitor gives order number and phone; bot looks it up through Shopify or WooCommerce APIs.
2. **COD confirmation** and **returns request**: the bot collects details and creates a request the owner approves.
3. **Bookings** for clinics or coaching centres, if you expand to those niches.
4. **CRM or Google Sheets sync** for leads.

**Best practices**

- Use model tool calling with a fixed list of tools per bot; the owner turns each one on.
- Every action checks who the visitor is (order number plus phone or OTP) before showing personal data.
- Start with actions that read, then ones that create a request a human approves, and only later ones that change data directly.
- Log every tool call with its inputs and result, so the owner can see what the bot did.
- Store each business’s API tokens encrypted, with the smallest permissions the action needs.

**What you’ll learn:** AI tool calling, OAuth with Shopify and WooCommerce, agent safety and audit logs.

**AI coding tip:** write each tool as a plain, tested function first (“get order status”), then let the model call it. That keeps the risky part normal code you can test.

## How to build each feature with Claude Code

Use the same loop for every feature, so the AI speeds you up without hiding what the code does.

1. **Plan:** ask for a plan of files and steps in `plans/`, using the feature’s “Done when” lines from the planning doc. Claude reviews it, you review it, and no code is written before your OK.
2. **Tests first where it matters:** RLS, limits, billing, search quality and the “doesn’t know” replies get tests before the code.
3. **Small steps:** one feature, one branch, one pull request. If a PR touches more than about 10 files, split it.
4. **Review:** read the whole diff yourself. Ask Claude to explain anything you couldn’t rewrite on your own.
5. **Verify:** a subagent checks the feature against its “Done when” lines; you click through it on a phone.
6. **Record:** decisions go in `docs/decisions/`, lessons in `AGENTS.md`, so the next session knows them. Keep that file short.

**Prompts worth reusing**

- “Read the feature below. Make a plan only; list files to change, tests to add, and anything unclear.”
- “Write failing tests for these Done when lines first, then the smallest code that passes them.”
- “Review this diff as a security reviewer: RLS gaps, secrets, unchecked input, cross-business data leaks.”
- “Explain this file to me like I’ll maintain it alone next year.”

**Keep in AGENTS.md**

- Commands: dev, test, lint, migrate, deploy.
- Rules: every table has `account_id` or `bot_id` and RLS; no Supabase secret key in the browser; owner-facing text in plain words; no paid services.
- Where things live, and links to the planning, R&D and design system docs.

Keep a short learning log as you go (what broke, what you learned). It becomes LinkedIn posts and your own build-in-public story later.
