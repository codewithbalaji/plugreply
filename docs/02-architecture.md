# BellReply architecture

Dec 22, 2026 · @Balaji D

BellReply is one Next.js app for owners, two Cloudflare Workers (chat and learning), one Supabase database and Workers AI, all on free tiers. Visitors only ever touch the chat Worker; owners only touch the Next.js app; the learning Worker has no public address. This doc says what each part does, how requests flow, and why it’s built this way. Table and function names come from BellReply database design; endpoints from BellReply API spec.

## Web addresses

The docs say `bellreply.in` for the main address of production.

| | Main | Leads to it, or answers too |
| --- | --- | --- |
| Production, dashboard | `bellreply.in` | `www.bellreply.in`, and the old address |
| Production, chat | `chat.bellreply.in` | The old address |
| Dev, dashboard | `dev.bellreply.in` | The old address |
| Dev, chat | `chat-dev.bellreply.in` | The old address |

The old addresses, from before our new name, stay until the last website has the new line: [bellreply.md](bellreply.md) says which they are and when they go.

- **The dashboard has one main address** (`APP_URL`). A page opened at another one leads to the same page at the main one (`apps/dashboard/worker/forward.ts`): for now (302), so we can go back. What comes after `#`, like the code in a sign-in link, stays: the browser keeps it. Not led on: everything under `/api/`, and everything but opening a page. Dodo doesn’t follow, and the browser wouldn’t let a page that is still open at the other address do it. So Dodo’s messages count at each address, and a change by an owner only from the main one.
- **The chat has two that are equal.** Neither leads to the other. The button takes our address from its own line, and the window asks the address it came from. So a website with the old line gets everything from the old address, one with the new line from the new. The human check must name the address that was asked, and each address keeps its own short memory for answers.
- **An address that stands in the line on a website must stay in the settings:** a deploy takes away every address that is missing there. `scripts/addresses.mjs` has the list and refuses settings without them.

| Address | Serves | Code |
| --- | --- | --- |
| `bellreply.in` | Landing page, pricing, legal pages, owner dashboard under `/app`, server routes under `/api` (including the Dodo webhook) | `apps/dashboard` |
| `chat.bellreply.in` | The widget loader (`/v1/loader.js`), the chat window page (`/w/:publicKey`), the chat API (`/api/v1/...`), the bots’ logos (`/logo/...`) | `workers/chat-api` + `apps/widget` build output |
| (none) | Queue consumer and scheduled jobs | `workers/learn` |

**What Google may show** is one list, `apps/dashboard/lib/site-pages.ts`: the front page, `/pricing`, `/help`, `/privacy`, `/terms` and `/bot`, each with the day its words last changed. The sitemap (`app/sitemap.ts`), each page’s one true address, what a shared link shows, and “noindex” (`worker/security.ts`) follow from it. A page that isn’t in the list is closed. The list opens only on production, with the setting `OPEN_TO_GOOGLE` ([docs/07](07-operations.md#being-found-on-google)). The picture for shared links (`public/share.png`) and the icon for Google (`public/icon.png`) are ready-made files, because drawing them on the server would make the Worker much bigger.

Visitor traffic lives on a different host from the owner dashboard on purpose: a bug in the chat window can’t read owner sign-in cookies, and a business can block or allow one host cleanly.

## Parts

| Part | Runs on | Talks to | Holds secrets |
| --- | --- | --- | --- |
| Dashboard (`apps/dashboard`) | Next.js 16 App Router on Cloudflare Workers via the OpenNext adapter | Supabase with the owner’s login (RLS applies), and with the secret key only through database functions; Queue producer `learn-pages`; Supabase Storage; Dodo API | Supabase secret key (server code only), Dodo API key and webhook secret |
| Widget loader (`apps/widget/loader`) | Plain TypeScript built to one file under 10 KB, served as static assets by the chat Worker | Chat window by `postMessage` | None |
| Chat window (`apps/widget/window`) | Preact page in an iframe on `chat.bellreply.in` | Chat API, same origin, so no CORS | None (Turnstile site key is public) |
| Chat API (`workers/chat-api`) | Cloudflare Worker with Hono for routing | Supabase with the secret key, only through database functions; Supabase Storage, for logos; Workers AI; Turnstile; Queue producer `learn-pages`, for the email “Your bot is live” | Supabase secret key, session signing key, Turnstile secret |
| Learning worker (`workers/learn`) | Cloudflare Worker: Queue consumer plus Cron Triggers | Business websites (fetch), Supabase Storage, Workers AI, Supabase with the secret key, email provider | Supabase secret key, email API key |
| Database | Supabase Postgres + pgvector, Auth | Nobody calls out from it | n/a |
| AI | Workers AI: Gemma 4 26B-A4B (`@cf/google/gemma-4-26b-a4b-it`) for answers (to confirm, see Open), `@cf/baai/bge-m3` for embeddings, `toMarkdown` for pages and PDFs | n/a | n/a |
| Files | Supabase Storage: `private-files` (PDFs) and `logos`, both closed. Backups of the database: at GitHub, locked, 14 days (docs/07) | n/a | n/a |
| Email | A free sending tier, Resend suggested (open) | n/a | n/a |
| Payments | Dodo Payments: checkout, customer portal, webhooks | Dashboard webhook route | n/a |

*Diagram: Visitors reach only the chat Worker; owners only the dashboard (BellReply parts · 9 boxes)*

Business website · loader.js + chat window\
Owner's browser · bellreply.in/app\
Chat API Worker · chat.bellreply.in\
Dashboard (Next.js) · pages, server routes\
Dodo Payments · checkout, webhooks\
Workers AI · answers, embeddings\
Supabase · pgvector + RLS\
Learning worker · queue + nightly clean-up\
Files · PDFs, logos\
visitor chats\
signed in\
queue\
webhook

The learning worker also calls Workers AI for embeddings, and an owner’s browser sends a PDF straight to Supabase Storage; those lines are left out to keep the picture readable.

## Shared packages

- `packages/shared`: zod schemas in `src/schemas/` (bot look and rules, API bodies), plan limit types, error codes, the AI’s instructions (`prompt.ts`), the check of its answer sentence by sentence (`check-answer.ts`), how a link is read, for that check and for the chat window (`links.ts`), greetings we answer ourselves (`greeting.ts`), the not-found threshold, widget strings in `i18n/en.json`, `hi.json`, `ta.json`. Both Workers and the dashboard import from here, so a rule lives in one place.
- `packages/db`: the database as SQL files (`supabase/schemas/`), the migrations generated from them, pgTAP tests, `seed.sql`, generated `database.types.ts`, and typed wrappers for each database function (`useMessage`, `matchChunks`, and so on).
- `packages/ui`: the BellReply design tokens as a Tailwind 4 theme (light and dark), fonts, and the shared components from the design system.
- `packages/ai`: the one place that calls Workers AI: `embed(texts)`, `generateAnswer({ model, messages })`, which gives the text as a stream without what the AI thinks, and the tokens at the end, `toMarkdown(file)`. Swapping models means editing only this package.

```
bellreply/
  apps/
    dashboard/          Next.js: landing, legal, /app, /api
    widget/
      loader/           loader.js (< 10 KB)
      window/           Preact chat window
  workers/
    chat-api/           Hono routes, serves widget build as static assets
    learn/              queue consumer + nightly clean-up
  packages/
    shared/ db/ ui/ ai/
  docs/                 these docs exported as Markdown
  AGENTS.md             rules and lessons for the coding agent (CLAUDE.md loads it)
```

## Request flows

### 1. Owner signs up and creates a bot

1. Owner signs up with Google or an emailed link, and signs in with these or with email and password (Supabase Auth). A database trigger creates their `accounts` row on the free plan.
2. Setup step 1: the owner types the website address. The dashboard calls `POST /api/bots`, which inserts the `bots` row (RLS and the plan’s bot limit apply), creates a `jobs` row of type `learn_site`, and sends one `discover` message to the `learn-pages` queue. If learning can’t start, the bot is still saved and the owner can start it from Home.
3. The dashboard shows progress by reading `jobs` every 3 seconds. The list of chats asks “is there anything new?” in the same way. We don’t use Supabase Realtime.

### 2. The bot learns a website

1. `discover`: the learning worker reads `robots.txt` and `sitemap.xml` (or follows links from the home page when there’s no sitemap), ranks pages (home, shipping, returns, FAQ, contact, then prices and services, then other pages, then up to 10 collections or categories, then products, then the other collections, then blog posts, tags and authors, and last the copies of a page in another language; the kind is known by the name of the sitemap that lists the page, or by its address). It opens at most 10 sitemaps, lists of pages first, and keeps the last opening for a list of products. A website that our chat button can’t be put on (Google Sites, free Wix), also when the owner’s own address leads there, ends the run as `google_site` or `free_wix`. Then it sends one `page` message per page, spaced one second apart, and says in it whether `robots.txt` lets us in, so that file is read once for all pages. `add_sources` keeps the pages the plan has room for and counts the rest in `jobs.left_out`. On a Shopify website it also tries the `/policies/...` pages, which are in no list. Pages closed by `robots.txt` are saved as skipped and never opened.
2. `page`: fetch the page (10 s timeout, 2 MB cap, same site only), convert to Markdown with `toMarkdown`, drop menus and footers, and hash it. Of the home page, `<header>` and `<footer>` are read too, in a second call. If a line there holds a phone number, a pincode, an email, opening hours or a map link, the text of the top and bottom becomes a piece of its own, without its menus (`contactText` in `packages/shared`). Its heading says what it holds, such as “Contact, phone number, address” (`nameContact`), because a bare number is hard for the search to find. An address without any number stays out when nothing else is there. If only this second call keeps failing, a new page is learned without it. A page with fewer than 40 letters below its title, or fewer than 20 when it has at least 3 digits, is marked “Couldn’t read” (`no_text`); vowel signs count as letters. If we learned it before, its old text always stays, also when only the bottom of the page is left. Stop if the hash is unchanged. Otherwise the page check comes first (below). Then split by heading into chunks of at most 500 tokens, embed them in batches with bge-m3, and call `replace_source_chunks`.
3. Each message updates `jobs.done`, `skipped` or `failed`. When `done + skipped + failed = total`, the job finishes and the bot’s status becomes `ready`. The first time, `refresh_bot` also writes a `learn_done` alert: see “Emails to the owner”.
4. PDFs (`pdf` message) and FAQs (`faq` message) take the same path from step 2: PDFs have a paragraph of their own below; FAQs skip fetching and are one chunk each, with the question as its heading. A new FAQ is searchable within a minute. A `faq` message has no job, only the `sourceId`, never the text. The Worker reads the text, embeds it, and `learn_faq` saves it only if the owner hasn’t changed it meanwhile: a changed answer has a message of its own, so an old text can’t come after the new one. When it can’t be learned, the source gets a reason (`daily_limit` or `stopped`) and an older text stays in use. When the message itself is lost, the answer stays `pending`, and the screen offers Try again after 2 minutes, which sends a new message for the text we have (`retry_faq`).

**The page check** (`packages/shared/src/page-check.ts`, `workers/learn/src/notes.ts`) stands between cleaning the text and cutting it into chunks, for pages and PDFs, never for the owner’s answers. The page’s title, the top and bottom of the home page, and its text go together, in numbered sentences. Gemma 4 names the sentences that are a note to a chatbot, or “none”, and those are taken out. It can only name numbers, so a note that talks it round can’t add a word. The notes are saved with the page (`sources.left_out`). When the AI fails, or replies with anything but numbers of this page, nothing is learned: the message is tried again as when the AI is down, and a page learned before keeps its old text. Long texts go in parts of about 6,000 tokens, at most 12, all inside one minute; what is longer is cut off, never learned unchecked. So is the rest of a sentence of more than 12,000 letters. A sentence of only letter signs (letters in rings or boxes, or ones no screen shows) goes, because the AI doesn’t get it. So a page makes at most 36 of its 50 outside calls. The log says only how many sentences were left out. `chunkVersion` went up, so “Learn again” checks pages that were learned before; an old PDF must be uploaded again.

A PDF never passes through the dashboard, because 10 MB would use too much of its CPU time. `POST /api/uploads/pdf` makes the row (`uploading`) and gives the browser an address for one file. When the file is there, the browser calls `POST /api/sources/:sourceId/learn`, and the `pdf` message goes out, with only the `sourceId`. The worker opens the file and looks at its first letters: anything but `%PDF-` is `not_a_pdf`. `toMarkdown` turns it into text, which is free; Cloudflare names no limit of size or pages. We drop its page numbers, cut the text after 200,000 letters or 100 chunks (`cut_short`, to keep one message small; its CPU time on Cloudflare isn’t measured yet), and give a chunk without a heading the PDF’s name. No text means `no_text`, or `locked` when the file says it is encrypted. That can also be a PDF that only can’t be printed, so the owner reads that it may have a password. When `toMarkdown` fails we can’t tell a damaged file from a bad day of the reader, so it is tried 4 times before `unreadable` or `locked`.

Nobody needs a PDF’s file once its text is saved, so it is deleted then. `learn_pdf` saves the text, empties `sources.file_key` and writes the file’s name in `removed_files`, all in one step; only after that the worker deletes the file. So a worker that stops before that step reads the file again, and one that stops after it leaves a name that the owner’s next upload or removal clears. `fail_pdf` does the same when reading again can’t help (`not_a_pdf`, `no_text`): that list is only there. A `locked` one keeps its file for Try again, because it looks the same when the reader is down for a moment. An empty `file_key` means that the PDF is finished, and a late or repeated message changes nothing. The price: when we read PDFs better one day, owners must upload the old ones again.

The browser picks the PDF’s id, so asking again after a lost reply is the same PDF. While it sends the file it looks every 10 seconds whether the PDF is still there, and stops when it was removed on another screen.

When the website asks us to slow down (429, Shopify’s 430, or a 503), the whole run waits, not one page. The first refusal is written on the job and starts a new round; messages of an older round are dropped without a visit. The round’s number is `jobs.pauses`, and every message carries it. The wait is as long as the website asks, but at least 1, then 2, then 4 minutes. Then `discover` comes back and sends the pages that still wait 10 seconds apart, after opening only `robots.txt`. If the run had not found its pages yet, it looks for them again. A plain no (403, also Cloudflare’s block) starts no wait: that page is marked failed and counts as a refusal. An ordinary answer in between, also “no such page”, sets the count back. While we look for the pages, a 503 without `Retry-After` still means a website that is down, and is tried 4 times as before. When the Worker dies between starting the wait and asking for the wake-up, the queue delivers its message again and that one asks. If the queue keeps failing, the run ends with `daily_limit`. The run stops with `refused` at the 4th refusal in a row, after 6 waits, when the website asks for more than 5 minutes, on a 403 to the home page, or on 4 in a row to its lists of pages and links. If `robots.txt` can’t be read after a wait, the reason is `refused` too, not `website_closed`. We log who refused: the status, `x-request-id`, `Retry-After`, `cf-mitigated` and the city code from `cf-ray`, never the page’s address or text. A run that ended early goes on next time: pages learned since the last complete run are left alone if that was less than a day ago, and unread pages come first. Pages we tried before and couldn’t use go last, also a page that is refused again right after a wait, so a few closed pages can’t keep us from the others.

One page per queue message keeps each run inside the free plan’s 50 subrequests and its CPU time small, though most runs still use more than the free 10 ms (see Free-tier budget), and lets a failed page retry alone (4 tries in all, then `status = failed` with a reason). If the Worker itself was stopped every time, the message goes to the dead-letter queue, which the same Worker reads to close that page. Every step can run twice without counting or saving anything twice.

### 3. The widget loads on a website page

1. The website page includes `<script src='https://chat.bellreply.in/v1/loader.js' data-bot='pk_...' async>`.
2. The loader fetches `GET /api/v1/config/:publicKey` (saved for 60 s, at Cloudflare’s edge and in the browser together). The browser sets the `Origin` header, so the chat API can call `mark_bot_seen` when that origin is an allowed domain: that’s how the dashboard knows the bot is live. Our own dashboard’s address (`APP_URL`) never counts, also when somebody lists it as a website: there it is a try-out.
3. The loader draws the round button inside a shadow DOM. Nothing else loads until the visitor taps it.
4. On tap, the loader adds an iframe pointing at `/w/:publicKey`. That page is served with `Content-Security-Policy: frame-ancestors` set to the bot’s allowed domains, so browsers refuse to show the chat window on any other site.
5. The window and the loader shake hands with `postMessage`, and the loader shows the window only when it is drawn; the window takes the website’s origin from the message event, which the browser fills in and a page can’t fake.
6. The window runs Turnstile, then calls `POST /api/v1/session` with the public key, the origin, the page URL, the Turnstile token and its `visitor_id`. The API checks the bot, the origin against `allowed_domains` and the Turnstile token, creates the conversation, and returns a session token signed with HMAC (30 minutes).

### 4. A visitor message is answered

1. `POST /api/v1/messages` with the session token. The API checks the token, then the text (500 characters), then the rate limits (20 a minute per chat, 30 per bot; not per internet address).
2. `begin_message` saves the question once and looks at the month (`peek_usage`), the day and the 30-turn cap. If the month’s messages or the day’s AI answers are used up, reply with the `limit_reached` fallback (contact options) without calling the AI. A question that has its answer already gets that one again.
3. “Hi” and “thanks” get one friendly line, also when the month or the day is used up. No search, no AI, not counted. The line is English until phase 7, like the ready-made fallback words.
4. Embed the question together with the visitor’s previous message, for follow-ups like “and how much is it?”; a greeting isn’t one. The keyword search gets only the new question’s words, because every word must be on the page, and the earlier ones only when it has none (`searchFor` in `packages/shared`, which the evals use too). “Email id” and “mail id”, the usual words in India, count as “email” there, because pages don’t say “id”. Call `match_chunks` for this bot.
5. If the best similarity is under the threshold and nothing matched by keyword, search once more: the AI says the question in one line of simple English (`search-again.ts` in `packages/shared`, `askShort` in `packages/ai`), and we search with that line. This time only the similarity counts, because the AI chose the words. The line is only for this search: it isn’t shown, saved or logged, and the AI that answers doesn’t see it. We wait at most 2 seconds for it, and then 1 for its embedding. If it finds nothing either, fails or takes longer, send the `not_found` fallback: the bot’s “doesn’t know” reply plus contact options. This doesn’t use a message of the month, but it counts as one of the AI answers in 24 hours, or a stranger’s nonsense could go on all day.
6. Otherwise `use_message`, but not for a try-out. If it says no, send `limit_reached`. If yes, build the prompt (bot rules + top 5 chunks + the last 6 messages) and stream the answer from `generateAnswer` as server-sent events, whole checked sentences only.
7. The AI doesn’t know (`NO_ANSWER`, or a first sentence that says only that, in English, Hindi or Tamil), or its first sentence isn’t true: `not_found`. The AI fails, or takes over 15 s for the first word: `ai_unavailable`. Both give the message back. If it breaks off later, what was shown stays, the visitor also gets “Please check this with us.” and the contact options, and it counts.
8. Save the answer with sources, outcome, model, token counts and the time to the first words, and bump the conversation counters (`save_answer`, which also gives the message back). The question itself was saved in step 2, so a resend isn’t counted twice. It also writes the `usage_80` or `usage_100` email when the month reaches 80% or 100%.

The worker goes on when the visitor leaves (`waitUntil`), and a resend then gets the saved answer. Everything before the saving has 27 seconds, because Cloudflare gives a worker 30 once the visitor has left; with the saving, a try ends within 40. If the database fails between steps 2 and 6, the visitor reads “Chat is busy, please try again in a minute.” and nothing is saved, so asking again after a minute gets a real answer.

An AI call that fails, or doesn’t know, counts for the account’s day all the same: it may have used the free AI. So does one that only put the question into English. A question counts once, however often the AI was asked. The day doesn’t see it only when nothing could be saved: the saving failed twice, or the database failed before it.

One message calls other servers at most 11 times (free plan: 50): the question saved, two searches of two calls each, the question in English, `use_message`, the answer, two tries to save, and giving the message back.

Computing time: our code wakes up for about 0.3 seconds of the AI’s stream at a time, not for every bit of a word. Waiting between two reads doesn’t collect anything (Cloudflare gives one bit for each read), so it asks for a number of bytes and takes that from the AI’s own speed: at most double the last batch, and at most 8,000 bytes, so a slow AI that looks quick for a moment doesn’t keep the visitor waiting. If the AI stops all of a sudden, what came in the last 0.3 seconds waits with it. The worker uses no Supabase library, and answers one made-up question while it starts (`warm-up.ts`), with both searches, because the first use of code is slow.

The sources under an answer are the pages that share most words and numbers with it, at most 3: another page only counts when it adds a quarter of the answer’s words (`sourcesOf` in `workers/chat-api/src/answer.ts`). The AI isn’t asked, because that costs tokens.

The target is the first sentence on screen in under 2 seconds. A question that needs the second search takes about 1 second longer. That is an estimate: the English question came within 0.8 seconds for 3 of 4 from GitHub’s computer (25 Dec 2026), and on dev it isn’t measured yet.

### 5. Leads and talking to the business

- Lead form submit: `POST /api/v1/leads`. Phone checked as E.164 (India by default), consent text and time stored. A new one also writes the email `new_enquiry` in the same step, and the chat Worker queues it after its answer: see “Emails to the owner”.
- Talk to the business: `POST /api/v1/handover`. For WhatsApp the API returns a `wa.me` link with a short summary of the chat (written from the last 6 messages, no AI call, under 500 characters); the window opens it in a new tab. For “Leave a message” it saves the handover and queues a `handover` alert.

### 6. Billing

Ending a plan at night is built. Buying (1 and 2) is planned, not built yet: [phase 5](../plans/phase-5-plans-and-billing.md), pull request B.

1. The owner chooses a plan. A server route makes the account’s customer at Dodo once and saves its number, then opens Dodo’s payment page for the plan’s product.
2. Dodo calls `POST /api/webhooks/dodo`. The route checks the Standard Webhooks signature on the raw body, refuses timestamps over 5 minutes old, and asks Dodo for the subscription as it is now. Then **one step** in the database, `apply_billing_event`, saves the `webhook-id`, the subscription, the plan and the emails. If it fails, or Dodo doesn’t answer, nothing is kept, the reply is 500, and Dodo sends the message again. The same id twice changes nothing. The account comes from Dodo’s customer number, never from the browser.
3. Only `move_plan` in the database changes a plan. Limits change at once, because every check reads the plan from the database.
4. A plan whose time is over (a beta offer; later also a failed payment or a cancelled plan) ends at night: see “Scheduled jobs”.

### Deleting a bot or an account

Two steps: hidden at once, deleted at night. **Only the first is built, and only dev has its buttons** (docs/07, `NEXT_PUBLIC_DELETING`).

1. **A bot:** `delete_bot` sets `bots.deleted_at` and deletes what it learned. Its chats, enquiries and learning runs stay for the night: the day’s limits count them, or a new bot would get free AI again.
2. **An account:** our server closes an open payment page, asks Dodo for everything this customer has, and ends each plan that isn’t over. Only then `delete_account` sets `accounts.deleted_at`. Any trouble before that, or money on its way: nothing is deleted. Each step can be repeated. A PDF or an answer that still waits isn’t read or learned any more; an owner who keeps the account presses “Try again”.
3. The chat server keeps a bot’s look for 60 seconds, so the button is gone within a minute, and questions stop at once. A page that is open already keeps its button until it loads again.
4. **Money that comes after all:** Dodo’s message about it reaches our webhook, `apply_billing_event` says that the account is deleted, and the webhook ends the plan at Dodo. While Dodo refuses, we answer 500, so the message comes again.

### Emails to the owner

“Your bot is ready” and “Your bot is live”, from phase 3. “You have a new enquiry”, from phase 6. From phase 5 four about the plan: 80% of the messages used, all used, a payment that failed (nothing writes this one before plans can be bought), and old chats that will be deleted because the plan got smaller. “Your account will be deleted” is the only one that goes out for a deleted account; all others then wait, in case the owner keeps it. Their words are in `workers/learn/src/emails.ts`. They share the queue with learning: the chat Worker queues the email about an enquiry at once, and it should arrive within a minute (not measured yet).

1. The database writes the row in `alerts` in the same transaction as what it tells about: `refresh_bot` when the bot becomes ready, `mark_bot_seen` when the button is first seen, `save_answer` when 80% or 100% of the messages are used, `move_plan` when the plan changed and old chats would go, `save_lead` when a visitor left their details, `delete_account` when the owner deleted the account. So it can’t get lost, and its `dedupe_key` allows one.
2. After every message about learning, the learning worker asks `alerts_to_queue` and puts an `alert` message with the id in its own queue, `learn-pages`. `mark_bot_seen` returns the same list, and the chat Worker does the same. After each saved enquiry the chat Worker asks `alerts_to_queue` itself, when the visitor has the answer: trouble there never costs the enquiry. The nightly run asks too, after it has ended plans. Each email is given out once in 10 minutes, so 20 pages don’t queue it 20 times. An email whose message got lost goes with the next bot that learns, the next visit that is written down, or the night, after those 10 minutes. One question gives at most 10 emails, so on a quiet day the 11th waits for the next night. “80% used” can take hours too; the banner in the dashboard is there at once.
3. The learning worker takes the email with `claim_alert` (only one worker gets it, for 5 minutes), sends it with Resend, and says how it ended with `finish_alert`. The alert’s id is Resend’s idempotency key: within 24 hours the same email is never sent twice, also when the worker died after sending. The message of a worker that died comes back when the 5 minutes are over.
4. Resend is down, slow or busy: again after 1, 5 and 25 minutes, 2 hours, then every 6 hours. Our key or domain is refused (400, 401 or 403; a malformed key is a 400), or the day’s emails are used up: after 6 hours. Resend refuses the email or its address (422): `failed`, never again. An address that Resend accepts and that later bounces isn’t seen by us. After a week an email that didn’t go isn’t news any more and stays. The week starts again when the bot becomes ready, also after a pause, and when its button is first seen, also on another address.
5. At most 50 of these emails go in 24 hours, for all owners together. The rest wait. Sign-in emails share Resend’s 100 a day, and nobody gets in without one.
6. Without `RESEND_API_KEY` the emails wait and learning goes on.

### 7. Scheduled jobs

The free plan allows 5 Cron Triggers for the whole Cloudflare account, Balaji’s other websites included. BellReply uses one, on the learning worker: `30 21 * * *` (UTC), 3:00 at night in India. `src/clean-up.ts` does this:

1. `end_expired_plans` moves accounts whose plan is over to Free, and deletes sign-ins whose link nobody opened for 7 days. It can only end a plan, never give one. If it fails, the plan stays one more night.
2. `purge_expired_history` deletes 200 old chats a time, until it says 0, at most 20 times: 4,000 a night. After a smaller plan, old chats stay for 30 more days, counted from the day the email about it went out.
3. `list_expired_files` names 100 files a time of removed PDFs. They are deleted from the store, and only when that worked does `forget_expired_files` take their names off the list. Until the list is empty, at most 7 times: 700 a night.
4. `src/morning.ts` sends the morning email, see below.
5. Last, `src/index.ts` asks `alerts_to_queue` and puts the waiting emails in the queue, also those of the plans that just ended. Without `RESEND_API_KEY` it doesn’t ask.

What doesn’t fit, the next night does. One run asks other servers 47 times at most (1 for the plans, 20 for chats, 21 for files, 3 for the morning email with a second try, 2 for the owners’ emails); the free plan allows 50. Each call of the first three parts gets 10 seconds. The first call that fails or takes longer ends its part for that night, and the other parts go on. The log line `clean_up` has the numbers: `ended` (plans), `overdue` (plans whose payment date is long past without news from Dodo; only counted, and 0 until plans can be bought), `chats` and `files`. A run that starts twice, also at the same moment, does no harm. Waiting for the database isn’t computing time, but how much a run uses isn’t measured yet.

**The morning email** goes to the one address in the secret `MORNING_EMAIL_TO`, also when another part of the night failed. `morning_numbers` gives the last 24 hours: new chats, answers, “didn’t know”, answers written by the AI (try-outs too, and since the second search also questions it only put into English) out of about 360, new enquiries, pages that failed, emails that failed or are stuck, the database’s size out of 500 MB, and new accounts and how many owners wait to be let in. Then how many of the first three parts failed. No text and no names. The subject says “all is well”, or “please look” when a part or an email failed, the numbers couldn’t be read, or 80% of the free answers or the 500 MB are used. Its key at Resend has the environment and the day in India, so a night that runs twice sends one. When Resend is in trouble it tries once more after 5 seconds, and then not again. It isn’t in `alerts`, and doesn’t count for the 50 a day. Without the secret or `RESEND_API_KEY` there is only the log line `morning_email`, never with the address. **No email in the morning means: look why the night didn’t run.**

The timer starts a run of its own, so learning stays as it is. A computer has no timer: it is only under `env.dev` in `wrangler.jsonc`, and `wrangler dev` never starts one by itself.

Thought of for later, not built. Each would take one more of the 5, so ask first:

| Cron (UTC) | India time | Would do |
| --- | --- | --- |
| `*/5 * * * *` | Every 5 minutes | Re-queues stuck jobs and alerts still pending after 2 minutes |
| `30 3 * * *` | 9:00 AM daily | Queues daily summary alerts for accounts that turned them on |
| With the clean-up | 3:00 AM daily | `purge_deleted_accounts`, old jobs, alerts and webhook events; queues weekly (Starter, Sundays) and daily (Growth) re-learn jobs. Only pages whose sitemap date changed get a message: one full Growth business (2,000 pages) would use 6,000 of the day’s 10,000 free queue operations |

The nightly database backup and the dev project’s keep-alive ping run as GitHub Actions, not Workers (BellReply deployment and operations).

### 8. Settings reach the website

Owner edits in the dashboard write straight to `bots` through RLS. The config endpoint is cached for 60 seconds, the visitor’s browser included, so a saved change shows on the website within a minute; the bot’s rules are read again for each question. “Try your bot” is the same chat window with the saved settings. The preview in Look is that window too, with the look that isn’t saved yet.

## Key decisions

| Decision | Why | Turned down |
| --- | --- | --- |
| Own RAG on Supabase pgvector | One database, free, full control of business separation | Cloudflare AI Search (1,000 free queries a month), a separate vector database |
| Workers AI behind `packages/ai` | Free daily allowance; one place to swap to a paid API later | Calling a model API from many places |
| Chat window in an iframe on our own host | The website’s CSS can’t break it; CSP `frame-ancestors` blocks copying the bot to other sites; no CORS | Rendering the chat inside the website page |
| Workers call only database functions with `bot_id` from the server | The secret key skips RLS, so the functions are the guard rail | Workers writing ad-hoc SQL or trusting ids from the browser |
| One page per queue message | Fits free-plan CPU and subrequest limits; failed pages retry alone | One long crawl per bot |
| Outbox table for emails (`alerts`) | A unique key means no alert is sent twice, even after retries | Sending email inline in the chat request |
| Hono in the chat Worker | Tiny, typed routing made for Workers | Express-style frameworks that don’t run on Workers |
| Next.js on Workers via OpenNext | His chosen stack; Vercel Hobby forbids commercial use | Vercel |

## Free-tier budget

Limits checked on 21 to 22 December 2026 unless marked.

| Service | Free limit | BellReply use | When it runs out |
| --- | --- | --- | --- |
| Workers requests | 100,000 a day, all Workers | Config and chat calls, dashboard pages | Workers Paid, $5 a month |
| Workers CPU | 10 ms per run, queue messages too. Cloudflare lets a Worker go over “infrequently”, and stops one that does so “consistently” ([limits](https://developers.cloudflare.com/workers/platform/limits/#cpu-time)) | Chat API is mostly waiting on AI and database, which doesn’t count. **The learning worker is over it:** on dev on 23 Dec 2026 a page took 11 to 14 ms in the middle and up to 45, a PDF of 9.4 MB about 200. No run was stopped. Next.js server rendering may go over too | Its message fails after 4 tries, so a page or PDF isn’t learned. Workers Paid allows 30 seconds; see Open |
| Workers AI | 10,000 neurons a day (R&D doc) | About 360 answered messages a day. A question put into English takes about 2 neurons, an answer about 16 (measured on 25 Dec 2026). The page check takes about 4 to 12 for each new or changed page, once: 2 to 6% of a day for a website with 50 pages, and up to a whole day for 500 (a guess from the prices; in the test of 25 Dec 2026, three short pages together took 12.4) | Workers Paid, then pay per use |
| Queues | 10,000 operations a day, messages kept 24 hours | About 3 operations per message, so roughly 3,000 pages learned a day | Workers Paid |
| Cron Triggers | 5 per account, 10 ms of computing time and 50 calls each run | 1 on dev, 1 on prod | The deploy stops at the learning worker, see docs/07 |
| Supabase | 500 MB database, 50,000 monthly users, pauses after a week idle, no backups | About 30 to 50 businesses | Supabase Pro, $25 a month |
| Supabase email | 2 emails an hour, team addresses only | Not usable for real owners | Custom SMTP from day one |
| Supabase Storage | 1 GB stored, 50 MB a file | About 100 PDFs of 10 MB that wait or failed. A learned one keeps no file. A logo has at most 100 KB. Supabase also allows 5 GB of downloads a month; Cloudflare’s copies keep logos far below it | Supabase Pro |
| R2 | 10 GB stored (R&D doc) | Not used: it needs a checkout to switch on. Backups lie at GitHub (500 MB free there, for test pictures too) | Pay per GB |
| Resend | 100 emails a day, 3,000 a month | Sign-in links plus alerts | Paid tier or a second provider |
| Turnstile | Free (R&D doc) | One check per chat | n/a |

## When something fails

| Failure | Visitor sees | Owner sees |
| --- | --- | --- |
| Workers AI down, slow or used up | “I can’t answer right now” with contact options (`ai_unavailable`), never an error | Nothing; the message isn’t counted |
| Only the second search’s AI down or slow | “I’m not sure” with contact options (`not_found`), after 3 more seconds at most | The question under “couldn’t answer”; the message isn’t counted |
| Monthly messages used up | “I can’t answer right now” with contact options (`limit_reached`) | Home banner and 100% email |
| Supabase unreachable | “Chat is busy, please try again in a minute” without contact buttons, because we can’t read them. When the chat can’t even open, the button says it | Dashboard error page in plain words |
| A website refuses us | n/a | “Your website asked us to slow down. Next try at 4:13 PM.” If it goes on: “Your website didn’t let us in”, and from what time to try again |
| A page can’t be read | n/a | The reason, with “Add an answer” |
| An answer can’t be learned | Nothing; an older text of it still answers | “Something went wrong. Please try again. If it still doesn’t work, try again tomorrow.” (also when the queue’s free amount for the day is used up: it doesn’t say so), or “Your bot can’t learn more today. Please try again tomorrow.” |
| Daily Workers request limit hit | The chat button doesn’t show (routes fail open, so the website page is unaffected) | Error emails to you, the operator |
| Webhook processing fails | n/a | Plan updates when Dodo retries (up to 8 tries) |

## Room for phase 9 (agentic actions)

Not built at launch, but the shapes leave room: `packages/ai` gains tool calling, a new `integrations` table holds each business’s encrypted Shopify or WooCommerce tokens, a `tool_calls` table logs every action, and the chat API gets a tool step between search and answer. Nothing in phases 0 to 8 should depend on these.

## Open and assumed

- CPU of the learning worker: decide before real owners use it. The numbers and the ways out are in the phase 2 plan, “What stays open after phase 2”.
- Answer model: Gemma 4 26B-A4B is the R&D pick, and its model id was confirmed on 22 Dec 2026; test Hindi and Tamil before phase 7.
- Dashboard rendering: Next.js server rendering on the free plan’s 10 ms CPU may fail under real pages. Keep owner pages client-rendered (data loaded in the browser through Supabase with RLS) and only landing pages static; if that still isn’t enough, the first spend is Workers Paid at $5 a month.
- Rate limiting: Cloudflare’s rate limiting binding counts per location and roughly, which is fine for abuse control. Cloudflare doesn’t say that the free plan has it. Without it people get through and the log says `no_speed_limit`: look for that line after the first deploy.
- Email provider: Resend. It only sends from a domain you own: `bellreply.in`.
