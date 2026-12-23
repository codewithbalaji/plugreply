# Phase 2: Teach the bot

Status: **approved by Balaji on 22 Dec 2026, with the suggested decisions** · Written 22 Dec 2026 · Pull requests A to E are merged, with Shopify's part A (#16) and the fixes for ordinary websites (#17, #20) and the permission tick box (#19). F is merged too (#21). **Everything is on dev. One check is open, see “Done when”; then the phase is finished**

**Goal:** the owner types a website address, and the bot reads the pages, PDFs and answers, and can find the right part for a question.

The bot doesn't talk yet. It learns and finds in this phase; it answers visitors in phase 3.

**Done when** (feature #2 in docs/planning.md, and docs/build-plan.md):

- [x] A new answer can be found within 1 minute of saving it. **23 Dec 2026, on dev: "Learned" after 11 seconds, a changed one after 7**
- [ ] "Learn again" changes only the pages that changed. Tests pass. **On dev still open:** the first "Learn again" after #20 saves every page once more, so only the second one shows it
- [x] PDFs up to 10 MB are read. **23 Dec 2026, on dev: 9.4 MB, learned 13 seconds after choosing it**
- [x] A website with more pages than the plan allows: the most important pages are read first, and the owner sees how many were left out. **Proved by tests. On dev a real shop filled 44 to 45 of its 50 places, before Cloudflare's check kept us out; `www.bkads.in` has only 22 pages**
- [x] Of 50 test questions about a made-up business, at least 45 find the right page in the top 3 results. **23 Dec 2026: 47, and the phone number that is only at the bottom of the home page is found too**
- [x] One business's search never finds another business's pages, even when both have the same text. **Proved in every CI run, by pgTAP and by two owners in Playwright**

## What stays open after phase 2

The one place for it. Nothing here stops phase 3.

| What | Where it stands | Come back to it |
| --- | --- | --- |
| Shopify | Cloudflare's own check keeps our worker out after some pages, or from the start. Next to try: open the pages from Supabase, [shopify-websites.md](shopify-websites.md) | Before we invite real owners with a Shopify shop |
| Computing time (CPU) | Most of our runs use more than the free 10 ms, see below | Before real owners use it |
| Shared space, 1 GB | Full with about 50 Free accounts that each keep two PDFs of 10 MB. A file that arrives after its PDF was removed can stay behind | Decision 1 below, and the nightly clean-up in phase 4 |
| Old Tamil fonts in PDFs | Can come out as nonsense letters, and we can't notice it. A new PDF in Tamil and Hindi was learned on dev, but nobody has read the saved text | With the first real Tamil PDF, at the latest in phase 7 |
| A PDF we couldn't read | Keeps its place in the plan until the owner removes it | When owners ask |
| A phone's clock that is 15 minutes fast | Says "Learning stopped early" about a run that is going on | When it is seen |
| A business that moves to a new address | Its bot can't come along; the screen says so | Balaji decides, before launch |
| Websites on dev | A WordPress website hasn't been tried there, only from this laptop | In the free beta, phase 6 |

**Computing time, measured on dev on 23 Dec 2026**

| Work | In the middle | Highest |
| --- | --- | --- |
| A page of `www.bkads.in` | 11 ms | 33 ms |
| A page of a real Shopify shop | 14 ms | 45 ms |
| Finding the pages, one run | 32 ms | |
| A PDF, five runs. The highest are the two of 9.4 MB | 17 ms | 202 ms |

- **What Cloudflare says:** there is "some built-in flexibility" for a Worker that goes over "infrequently"; one that does so "consistently" is stopped ([limits](https://developers.cloudflare.com/workers/platform/limits/#cpu-time)). Waiting for websites, the AI or the database doesn't count.
- **What we see:** no run was stopped yet. But more than half of our page runs are over 10 ms. That isn't "infrequently", so we can't count on it.
- **If they start to stop us:** the queue tries that message 3 more times, then its page says "This page didn't open", or its PDF "Something went wrong. Please try again". Big pages and PDFs go first. Nothing that was learned is lost, and our logs would show `exceededCpu`.
- **Ways out:** first measure where the time goes, with Cloudflare's CPU profile. Then a cheap one: fewer pieces in one message, so a long page or PDF is spread over several. That uses more of the 10,000 queue operations a day, and doesn't help if the time goes into passing a big file on. The last one costs money, and only Balaji decides it: Workers Paid, $5 a month, where a run may take 30 seconds.

**Decisions that wait for Balaji**

| # | Question | Suggestion |
| --- | --- | --- |
| 1 | Delete a PDF's file once the bot has learned it? | Yes. The bot keeps the text and the owner has the file. A better reader later can't read the old PDFs again |
| 2 | At most 100 saved answers a day for one account? | Yes. About 3,300 saves would use up the day's free queue for every business |
| 3 | After an account is deleted, keep the website's address and the date of the owner's yes for 12 months, without name or email? | Yes, and say so in the privacy policy. How long we may keep it is a legal question. Needed when deleting an account is built |

**What phase 3 starts with**

- The search can't tell well enough what it doesn't know: with the limit of 0.50 it catches 11 of 20 questions that the business can't answer. The AI's instructions must catch the rest. 47 of 50 known questions pass the limit.
- The answer model is chosen first, with its own test.
- Supabase Realtime, speed limits for the chat, and a secret key for the chat worker. I suggest one of its own; docs/05 still says that the Workers share one.
- "Your bot is ready" email, with `alerts` and `product_events` (decision 4 below).

## Decisions for Balaji

Say "yes to all", or tell me which numbers to change. When you decide, I write each one in `docs/decisions/` the same day.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Where do uploaded PDFs go? | Supabase Storage (1 GB free), not Cloudflare R2 | R2 makes you go through a checkout to switch it on, and charges for use above the free amount. Supabase is already there. The cost: tests of PDFs need Supabase's Storage part running, in CI and on your laptop only when we work on PDFs. The code reaches files through one file, so we can move later |
| 2 | How does the progress bar move? | The page asks for the numbers every 3 seconds while learning runs | The docs say live updates (Supabase Realtime). That adds one more program to your laptop and to CI, for one progress bar. It joins in phase 3 with chats, where it is really needed |
| 3 | Does the learning worker need a timer now? | No | Cloudflare allows 5 timers for your whole account, and your other websites share them. Pages that fail are handled without one (see "When something fails"). The first timer comes in phase 4 with the nightly clean-up |
| 4 | Send the "Your bot is ready" email now? | No, move it and its tables (`alerts`, `product_events`) to phase 3 | The email says "Try asking it a question", and that isn't possible until phase 3 |
| 5 | Choose the answer model now? (docs/06 says phase 2) | At the start of phase 3 | The test needs the text we send to the model, and that is written in phase 3. Phase 2 tests only the search |
| 6 | The website doesn't open. Do we save the bot? (docs/04 says yes, `screens.md` says no) | Yes. Then show "We couldn't open your website" with Try again, Change the address, and Add an answer instead | The owner loses nothing, and can still teach the bot by hand |
| 7 | A website's rules tell page readers to stay out of a page. Do we read it anyway, because the owner asked? | No, we follow the rules, and tell the owner which pages and why | We can't prove that the person who typed the address owns the website |
| 8 | Run the search test every night? (docs/06 says nightly) | By hand, with one button on GitHub, until phase 3 | The result changes only when we change the search. Saves CI minutes |
| 9 | Where does the owner go after the website is typed? | To the progress screen, then Home | Steps 2 and 3 of setup (Look, Add to website) are built in phases 4 and 3 |
| 10 | Correct the rules in `AGENTS.md`? | Yes: Node 26; "every kind of business" in place of "Shopify/WooCommerce stores"; "plan first"; "change `schemas/` first" | Two lines are wrong today, and two rules we already follow are missing. Three of these have waited since phase 0 |

## What the owner will see

| Screen | What it does |
| --- | --- |
| Setup, after the address | "Reading your website: 34 of 50 pages", with each page as it is learned. The owner can leave; reading goes on |
| Setup, website doesn't open | What went wrong, and the three ways forward from decision 6 |
| Home | Progress while it reads. Then "Your bot has learned 48 pages", and what it couldn't read. Bots made in phase 1 show "Learn your website" |
| Your bot: What it knows | Three tabs: Pages, PDFs, Answers. Each item says Learned, Skipped or Couldn't read, with the reason. Counts against the plan. Buttons: Add an answer, Upload a PDF, Learn again |
| Add an answer | Question and answer boxes. Also edit and remove |
| Upload a PDF | Pick a file, see it become Learned. Also remove |
| `/bot` (public) | Tells website owners what PlugReplyBot is and how to block it |

Over the plan's page limit: "We read your most important pages. 70 pages were left out, because your plan is full." There is no Upgrade button until plans can be bought, in phase 5.

## The flow in one picture

```mermaid
flowchart TD
    A["Owner types the website address"] --> B{"Does the website open?"}
    B -- No --> C["Try again, change the address,<br/>or add an answer by hand"]
    B -- Yes --> D["Find the pages<br/>and put the important ones first"]
    D --> E["Keep pages up to the plan's limit<br/>Free: 50"]
    E --> F["Read one page at a time"]
    F --> G{"Could we read it?"}
    G -- No --> H["Show the reason:<br/>Skipped or Couldn't read"]
    H -. "owner can add the missing facts" .-> J
    G -- Yes --> K["Cut the text into small pieces"]

    I["Owner uploads a PDF"] --> K
    J["Owner adds an answer"] --> K
    K --> L[("What the bot knows")]
    L --> M["Owner sees Learned<br/>and the bot is ready"]
    L -. "Learn again: saves only what changed" .-> F

    L --> N["Search finds the right piece<br/>for a question"]
    N -.-> O["Phase 3: the bot answers visitors"]

    classDef owner fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef problem fill:#FEF3C7,stroke:#B45309,color:#78350F
    classDef later fill:#F3F4F6,stroke:#6B7280,color:#374151,stroke-dasharray: 5 5
    class A,I,J,M owner
    class C,H problem
    class O later
```

Green: what the owner does or sees. Purple: what PlugReply does by itself. Yellow: something went wrong, with a way forward. Grey: not in this phase.

## How it works

1. **Find the pages.** One message goes in a queue. The learning worker reads the website's rules (`robots.txt`), its list of pages (`sitemap.xml`) and the links on the home page. It puts the pages in order and saves the best ones, up to the plan's limit.
2. **Read each page.** One message per page: open it, turn it into plain text, cut it into pieces of 300 to 500 tokens, turn each piece into numbers (an embedding), and save them all in one step.
3. **Search.** For a question, the database finds the closest pieces by meaning and by words, inside that one bot only.

**Order of pages:** home, then delivery, returns, FAQ and contact, then prices and services, then the rest in the website's own order.

**No list of pages?** Follow the links on the home page, then the links on up to 20 of those pages.

**Learn again:** every page is opened, but one whose text hasn't changed is left alone. A page that is gone from the website is removed from what the bot knows. The old text keeps working until the new text is saved.

## What I checked online today

| Fact | Found | What it means |
| --- | --- | --- |
| Shopify's own policy pages (`/policies/shipping-policy`, `/policies/refund-policy`) | On 3 real shops, both pages open, and none of the lists I looked at had them | On a Shopify website we try these addresses too. Without this, the bot misses the most-asked questions |
| `robots.txt` on 5 real shops | One of them closes `/policies/` to page readers | Decision 7 happens in real life |
| Home pages of those 3 shops | 0.8, 1.4 and 1.6 MB | Under our 2 MB cap, but not by much. See Risks |
| Page to text (`toMarkdown`) | Free for web pages and PDFs. Drops the page's header and footer, and keeps the hidden product data (often the price) | We add little clean-up of our own |
| Embeddings (bge-m3) | 1,075 neurons per million tokens; 10,000 neurons a day free | A 50-page website uses about 90, under 1% of a day |
| Queues | 10,000 operations a day free, 3 per message, kept 24 hours | About 3,300 pages a day for all businesses together |
| Free Workers | 10 ms of CPU and 50 outside requests per run | One page per message. CPU is the biggest risk below |
| Queues on your own computer | Both Workers must start with one command, and Cloudflare calls that experimental | Step 9 tries it before any screen depends on it |

## Steps

Six pull requests, one after the other. As in phase 1: I open them as drafts so CI runs the heavy tests, and I ask before every push, pull request, merge and heavy step on your laptop (🔶).

### Pull request A: the database

Branch `feat/knowledge-db`. It also carries this plan and the `AGENTS.md` edits, if you say yes.

**1. Two small things first**

- Add `.gitattributes`, so files get the same line endings on your laptop as in CI. Today `pnpm lint` fails here on 97 files for that reason only.
- Phase 1 measured 172 ms for the slowest 1% of all requests together. Split that by address in Cloudflare's logs.
- **Check:** the time of `POST /api/bots` alone is written in docs/00. Step 12 makes that route do more.

**2. Tables**

- `schemas/knowledge.sql`: `sources`, `chunks` and `jobs` from docs/03, with RLS, `revoke` and grants. Owners can read `sources` and `jobs`, and can't touch `chunks`.
- Added to docs/03: `sources.job_id` (which run is reading this page, so a repeated message is never counted twice) and `jobs.left_out` (how many pages were over the limit).
- `status_reason` holds a short code such as `blocked`, not a sentence. The screen turns it into words, so we can improve the words without changing data.

**3. Functions**

| Function | Does |
| --- | --- |
| `create_job` | Starts a run. Refuses a second one while one is running, any run within an hour of one that worked, and more than 10 runs a day for one account (added while building: all businesses share the day's free AI). A run with no progress for 15 minutes counts as dead |
| `add_sources` | Saves the found pages, up to the plan's limit, with the account locked so two runs can't both pass it |
| `get_job`, `get_source` | What the worker needs to do one message |
| `replace_source_chunks` | Swaps a source's pieces in one step and marks it learned |
| `set_source_status` | Marks a source skipped or failed, with the reason |
| `finish_job_step` | Counts one page once. The last page finishes the run |
| `save_faq` | Adds or changes an answer, within the plan's limit |
| `add_pdf` | Adds a PDF, within the plan's limit |
| `delete_source` | Removes it and its pieces, and returns the file to delete. A removed page stays in the list as "You removed it", so "Learn again" doesn't bring it back |
| `match_chunks` | The search from docs/03, always inside one bot |

- The bot becomes `ready` when it has learned at least one page, PDF or answer and no run is going. So a bot taught only by hand gets ready too.
- Only our servers can call these. Each one that is given an account and a bot checks that they belong together.
- `packages/db`: one typed wrapper per function, and the client that uses the secret key.
- Local seed: 20 answers for the made-up businesses.
- **Check:** pgTAP, listed under Tests. For each policy I write the query that would try to leak another business's data, and you see it fail.

### Pull request B: search that finds the right page

Branch `feat/search`. This comes before the worker, so we tune with a score and not by feeling.

**4. The AI package**

- `packages/ai`: `embed(texts)` and `toMarkdown(file)`, the only code that calls Workers AI. `generateAnswer` joins in phase 3.
- `packages/ai/testing`: a fake with fixed results, so tests are free and the same every time.

**5. Cutting text into pieces**

- `packages/shared/src/chunks.ts`: cuts at headings, keeps the heading with each piece, never cuts a table row or a price in half.
- **Check:** Vitest with English, Hindi and Tamil text, one very long paragraph, a table, and an empty page.

**6. The made-up business and its questions**

- `evals/store/`: about 40 web pages of a made-up shop with a sitemap. The browser tests use the same pages.
- 50 questions with the right page for each, 20 questions the shop doesn't answer, and 10 in Hindi, Tamil and Hinglish. Those 10 are only for information now.
- You read the questions: do they sound like real customers?

**7. The score**

- `pnpm evals`, and a GitHub button that runs it with the real embeddings and a database that lives only for that run. Nothing goes on dev.
- It prints: right page in the top 3, and how well "not in our information" is told apart from a real match.
- Then I tune the size of pieces, the words we leave out of the word search, and the 0.5 threshold.
- **Check:** at least 45 of 50. For the 20 others I show you the number, and we set the pass mark together, because phase 3 depends on it.
- **Done on 22 Dec 2026:** 47 of 50, and 11 of the 20 others. Balaji keeps the search as it is. The pass mark for the 20 is set in phase 3, with the AI's answers.

### Pull request C: the learning worker

Branch `feat/learn-worker`. Needs your keys, below.

**8. Opening pages safely**

- `workers/learn/src/fetch-page.ts` is the only code that opens an outside address. Rules from docs/05: `http` or `https` on the normal ports; no IP addresses, no internal names, nothing that points to a private network; only this bot's website, with or without `www.`; at most 3 redirects, each one checked again; 10 seconds; 2 MB; web pages only.
- It says who it is: `PlugReplyBot/1.0`, with the address of our `/bot` page. That page is built here, so it exists before we visit anyone.
- **Check:** Vitest, one test for every rule above.

**9. Finding and reading**

- `discover` and `page` messages, as in "How it works". Messages are spaced out, so a website gets at most 2 page visits a second from us.
- Queues `learn-pages-dev` and `learn-dlq-dev`, with 3 more tries for a failed page.
- The business's name comes from the home page's title, if the owner hasn't changed it.
- On your computer and in CI only, the made-up shop's address leads to a small local server. A test proves this switch does nothing on dev.
- `deploy-dev.yml` gives the worker its Supabase address, as it does for the dashboard.
- One command starts the dashboard and this worker together, for the browser tests. (Moved to step 12: until the dashboard sent a message, there was nothing to try.) If Cloudflare's experimental support fails, the backup is: worker tests as planned, and browser tests that put the rows in the database themselves.
- **Check:** Vitest in the real Workers runtime, with the fake AI, against the made-up shop.

**10. Prove it on dev**

- After the merge we read `www.bkads.in` and 4 more websites you choose: 2 Shopify, 1 WordPress, 1 other.
- There is no button yet, and a Free account has one bot. So we use your test bot five times: I give you the lines to paste in Supabase and Cloudflare that point it at the next website and start the run.
- I read the CPU time of every run, how many pages were blocked, and whether the text is clean.
- **Check:** no run is stopped for using too much CPU, and at least 9 of 10 pages are read. If not, we stop here and choose a way forward before building screens.

**So far (23 Dec 2026)**

- `www.bkads.in`: all 22 pages learned. 3 of 18 runs used more than 10 ms of CPU, and Cloudflare allowed it.
- `thehookproject.in` (Shopify): no pages read. It answered 429 ("too many requests") to our first request and to all 4 tries, always on `robots.txt`. The same request from a laptop got a 200.
- The same shop after pull request A of the Shopify plan: 44 pages, and about 45 after "Try again". The last ones were refused. **Every refusal was Cloudflare's own check, not the shop's limit.** CPU: 14 ms in the middle, 45 ms at most, against the free 10 ms; Cloudflare allowed it.
- `www.srisairamcraneservice.com`: learned, started from a phone with the screens of part D.
- **Shopify experiment:** Shopify let Cloudflare in 64 of 65 times, that shop included. The one refusal was Shopify's own limit ("wait 60 seconds"). It ran from Chennai; the real worker runs from the USA and is treated worse. Plan: [shopify-websites.md](shopify-websites.md). Its part A is merged (#16), and **the rest is set aside by Balaji on 23 Dec 2026**, until before we invite real owners with a Shopify shop. Many pages are read only from shops whose owner agreed. On 23 Dec 2026 Balaji said that 7 did; the test uses `thehookproject.in`, `hobbyindia.store` and `craftpriyaa.com`.
- **Experiment with 13 ordinary websites:** 8 read well, 2 partly, 3 not. Scrapy did no better, so we keep our reader. Plan: [reading-ordinary-websites.md](reading-ordinary-websites.md), approved.
- What is left from this step (a WordPress website, the CPU time, Shopify) is in "What stays open after phase 2".

**Order for the rest of phase 2, approved by Balaji on 23 Dec 2026, and changed the same day when he set Shopify aside.** "Side by side" means that they touch different files.

| Round | Work | State |
| --- | --- | --- |
| 1 | Shopify, pull request A | Merged (#16) |
| 2 | Part E, answers · Ordinary websites, pull request 1 | Both merged (#17, #18) |
| 3 | The permission tick box (pull request B of the Shopify plan) · Ordinary websites, pull request 2 | Both merged (#19, #20). Search score with the second one: 47 of 50, and the phone number at the bottom of the home page is found |
| 4 | Part F, PDFs | Merged (#21) |
| 5 | Close the phase | Docs done; the second "Learn again" on dev is open |
| Later | Shopify pages from another place, or signed visits | Set aside, see [shopify-websites.md](shopify-websites.md) |

### Pull request D: start learning, and see it ✅ merged (#15), and tried on a phone on dev

Branch `feat/what-it-knows`. The biggest one: if it grows past about 10 real files, I split it into routes and screens.

**11. Parts for the screens**

- `packages/ui`: Badge, Tabs, Progress and Modal, from the design system. The browser's own `<dialog>` does most of Modal.

**12. Routes**

- `POST /api/bots` also starts the run and returns `jobId`. If the queue refuses the message, the run is marked failed and the owner sees Try again.
- `POST /api/bots/:botId/learn`: Learn again, and Try again after a failure.
- `DELETE /api/sources/:sourceId`: forget a page (answers and PDFs use it later).
- `pnpm --filter @plugreply/dashboard preview` builds the dashboard and starts it together with the learning worker; `preview:start` skips the build. It worked on the laptop with an older build. The browser tests, which use it, haven't run yet.
- Each route checks that the bot belongs to the signed-in owner before the secret key is used.
- `scripts/check-bundle.sh` already stops the secret key from reaching the browser. A test proves it for the new code.

**13. Screens**

- The progress and error screens, Home, and What it knows (Pages tab, 50 at a time).
- "Change the address" shows only while no page has been learned, so pages of two websites never mix.
- Page titles come from other people's websites, so they are always shown as plain text.
- **Check:** Vitest for loading, empty, error and filled. Playwright: a new owner types the address, sees the progress, sees Learned. Phone size, dark mode, accessibility.

**Changes to part D (23 Dec 2026)**

- D was started before step 10 finished, because Balaji said to continue phase 2. Step 10 is still open, see "So far" there.
- Tabs move to part E, because D has only one tab.
- Added: the database function `change_website`, for "Change the address". It removes what was left of the old website, so two websites never mix.
- A fresh agent tried to break D and found 10 problems, now fixed with tests, except for three small ones we know about: a phone clock that is 15 minutes wrong shows "Learning stopped early"; "Your bot" can show the old name until the page is loaded again; and the two gaps in docs/03.
- Open, for Balaji: how can a business that moved to a new address take its bot along? Today it can't, and the screen says so.

### Pull request E: answers ✅ merged (#18)

Branch `feat/answers`.

**14. Add, change and remove an answer**

- `POST /api/bots/:botId/faqs`, the Answers tab and the dialog. Question up to 300 letters, answer up to 2,000.
- "Couldn't read" pages get an "Add an answer" link.
- **Check:** Playwright: save an answer, and the database search finds it. On dev, with a clock: under 1 minute.

### Pull request F: PDFs, and closing the phase ✅ merged (#21)

Branch `feat/pdfs`.

**15. Upload, read and remove a PDF.** Built and merged on 23 Dec 2026. Tried on dev in Chrome: 9.4 MB, Tamil and Hindi, only a picture, and a renamed picture all ended as they should

- `packages/shared/src/files.ts`: the only code that reaches files. A private bucket with random file names.
- `POST /api/uploads/pdf` checks the owner and the plan's limit, and gives the browser an upload address that works once, for one file. The file goes straight from the phone to Supabase, because passing 10 MB through our dashboard could use too much CPU. The bucket itself refuses more than 10 MB.
- When the upload is finished, the worker checks the first letters of the file (`%PDF-`) before reading it. Anything else is deleted: "This file isn't a PDF."
- An upload that never finishes shows "The upload didn't finish", with Remove.
- A scanned PDF with no text says "We couldn't read text in this PDF."
- **Check:** a real 10 MB PDF on dev; a picture renamed to `.pdf` is refused; removing a PDF removes the file too.
- **Added after the review:** one account may start or try again as many PDFs in 24 hours as its plan holds, plus 20 (`use_pdf`), so it can't use up the space and the AI that everybody shares.
- **For phase 4:** the nightly clean-up deletes the files that are still named in `removed_files`, and `delete_bot` puts the names of a bot's PDFs there. Until then a file that arrives late, from an owner who never adds or removes a PDF again, stays.

**16. Close the phase**

- We go through "Done when" on your phone. Balaji asked for Chrome instead, so an agent did it there on 23 Dec 2026, in a window as wide as a phone. A real phone with slow internet wasn't tried with PDFs.
- Decisions go in `docs/decisions/`, lessons in `AGENTS.md`. Docs updated: 00 (open questions), 01, 02, 03, 04, 05, 06, 07, `build-plan.md` and `screens.md`. Then stop; phase 3 gets its own plan.

## When something fails

| What | What happens |
| --- | --- |
| A page doesn't open | Tried again 3 times, then "We couldn't read this page. Add an answer for it." |
| The worker is stopped halfway through a page | After 3 more tries Cloudflare moves the message to a second queue. The same worker reads that queue and marks the page as failed |
| The same message arrives twice | Same result. Pieces are swapped, never added, and the page is counted once |
| The website closes a page to readers | Skipped: "Your website asks page readers not to open this page." |
| The website sends us to a different website | "Your website opens as priya.com. Use that address." |
| A page is empty without JavaScript | "We couldn't read this page. Add an answer for it." |
| No progress for 15 minutes | "This is taking too long", with Try again |
| The day's free AI or queue limit is used up | The run stops with "We can't read more today. Please try again tomorrow." What was learned stays |

## Tests

| Kind | What it proves |
| --- | --- |
| pgTAP: access | Business A can't read B's sources or jobs, and nobody can read `chunks` from a browser. The exact list of browser rights grows by two lines |
| pgTAP: search | A's search never returns B's pieces, even with the same text |
| pgTAP: rules | Page, PDF and answer limits; pieces swapped in one step; a page counted once; a removed page stays removed; an account and bot that don't match are refused |
| Vitest: worker | docs/06, "Learning worker": sitemap, list of sitemaps, no sitemap, `robots.txt`, order, limit, timeout, too big, not a web page, other website, private address, unchanged page |
| Vitest: routes and screens | Signed out, wrong origin, another owner's bot, over the limit; every screen state; no banned words |
| Playwright | Type the address, watch it learn, add an answer, upload a PDF |
| `pnpm evals` | The search score |

## What you do

All free. Step by step instructions with links come when we reach each one. Secrets go straight into Cloudflare or GitHub, never into this chat.

**Before pull request B**

- [x] **Cloudflare:** make an API token that can only use Workers AI, and save it in GitHub as `WORKERS_AI_TOKEN`

**Before pull request C**

- [x] **Supabase:** make a new **secret key** named `workers`
- [x] **Cloudflare:** save that key as the secret `SUPABASE_SECRET_KEY` on the learning worker
- [x] **Cloudflare:** make two queues, `learn-pages-dev` and `learn-dlq-dev`
- [x] **Cloudflare:** let the deploy token change queues (Account → Queues → Edit), if it can't already
- [x] Choose 4 websites to test with. Best are businesses you know, who say it is fine

**Before pull request D**

- [x] **Supabase and Cloudflare:** a second secret key named `dashboard`, saved on the dashboard worker. Two keys, so one can be changed without breaking the other

**Before pull request F**

- [x] **Supabase:** make a private bucket `private-files`, 10 MB per file, PDF only
- [x] Have a PDF of about 10 MB and a scanned PDF ready (the agent made them)

**During the phase**

- [ ] Read the 50 questions in step 6
- [ ] Say yes or no before each heavy step 🔶, push, pull request and merge

## Risks

| Risk | What we do |
| --- | --- |
| **Reading a page uses more than the free 10 ms of CPU.** The home pages I measured are up to 1.6 MB, and only Cloudflare itself can show the real number | Step 10 measures it on real websites, before any screen is built. The heavy work (page to text, embeddings) runs on Cloudflare's side and doesn't count. Backups: split a page into two messages, or read less of the home page. Last choice, and only you decide: Workers Paid, $5 a month |
| Some websites block page readers | We see how many in step 10. The owner is told, and can add answers |
| Websites built only with JavaScript come back empty | Marked "Couldn't read". Reading them needs a real browser, which isn't in this phase |
| The secret key is used in the dashboard for the first time | Only inside `packages/db`, after the owner check. CI looks for it in browser files |
| Someone types a website that isn't theirs | 50 pages on Free, 2 a second, `robots.txt` followed, one run at a time |
| A page contains text that tries to give the AI orders | It is only stored as text in this phase. The defence is in the phase 3 prompt |
| The laptop runs out of memory | Same as phase 1: heavy work in CI, and I ask first |
| CI minutes (2,000 a month) | The database and browser tests run only when their code changed. The score runs by hand |
| Your other websites share the same free Cloudflare limits | I note the day's use after step 10 |
| New packages | `@supabase/supabase-js` in the learning worker (we already use it in the dashboard). Nothing else |

## Where the docs disagree or change

Step 16 fixes the docs. Tell me if you want any of these the other way.

| What | I will do |
| --- | --- |
| 20 test questions (build plan) or 50 (docs/06) | 50; docs/06 wins by our rule |
| docs/04: `POST /api/bots` opens the website and waits up to 10 seconds | The worker opens it, some seconds later. The code that opens outside addresses then lives in one place, and the dashboard stays fast |
| docs/03 and 04: a job for every PDF and answer | No job. One item has one status, and that is enough. Jobs are only for websites |
| docs/04: a PDF is sent through our dashboard | The browser sends it straight to storage (step 15) |
| docs/02, 04, 05 and 07: PDFs in R2 | Supabase Storage, if you say yes to decision 1. Logos and backups are decided in phases 4 and 6 |
| docs/04: "Learn again" can take extra page addresses | Left out. No screen asks for it |
| docs/02: weekly and daily "Learn again" for paid plans | Phase 5, when somebody can have a paid plan |
| "Within 5 minutes for 200 pages" (feature #1) | Free has 50 pages, so I time 50 on dev. The 200-page run waits for `grant_beta` in phase 6, because a plan may not be changed by hand |
| "FAQ", "Re-learn" and "Leads" in the prototype | The words in docs/01 win: Answers, Learn again, Enquiries |

## Not in phase 2

Answering questions, the chat button and the preview (phase 3); setup steps 2 and 3 (phases 4 and 3); emails and `product_events` (phase 3, decision 4); timers and the nightly clean-up (phase 4); deleting a bot (phase 4); automatic "Learn again" and the Upgrade button (phase 5); reading scanned PDFs or JavaScript-only websites; proving who owns a website.

## Review notes (Claude, 22 Dec 2026)

Checked against docs 00 to 07, the build plan, `planning.md`, `screens.md`, the prototype, the phase 1 plan and the code on `main`.

**Mistakes I fixed while reviewing**

- The proof on dev needed 5 bots, but a Free account has one. We now use one bot five times.
- The `/bot` page came one pull request after our reader would have given out its address. It now comes with the reader.
- A 10 MB PDF would have gone through the dashboard, where 10 ms of CPU is the limit. It now goes straight to storage.
- A bot taught only with answers would never have become ready.
- The browser tests had no safe way to reach the made-up shop, because our own rules refuse local addresses.

**Read on the official pages on 22 Dec:** Cloudflare Queues prices and limits, Workers limits, Workers AI prices, page to text conversion, R2 sign-up, and queues on your own computer; Supabase's file size limit and free storage.

**Not tested yet, and where we find out**

| What | Where |
| --- | --- |
| CPU time of reading a real page | Measured, see "What stays open after phase 2" |
| How clean the text of a real page is, and whether prices come through | Steps 7 and 10 |
| Both Workers started with one command, with OpenNext | Step 9 |
| How many websites block a reader that runs on Cloudflare. I opened the 3 shops from this laptop, which is not the same | Shopify shops do, some of the time. See [shopify-websites.md](shopify-websites.md) |
| Whether R2's checkout asks for a card. Its page says only "complete the checkout flow" | Only matters if you say no to decision 1 |
