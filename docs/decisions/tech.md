# Technical decisions

Tools, structure, addresses and sign-in.

| Date | Decision | By |
| --- | --- | --- |
| 21 Dec 2026 | Supabase vector search (pgvector), own RAG | Balaji |
| 21 Dec 2026 | Stack: Next.js, Supabase, Cloudflare, Dodo Payments | Balaji |
| 21 Dec 2026 | Free tools only until there are paying customers | Balaji |
| 22 Dec 2026 | Chat window in an iframe on its own host; Hono for the chat Worker; Preact widget | These docs |
| 22 Dec 2026 | One page per queue message; outbox table for emails | These docs |
| 22 Dec 2026 | Supabase’s new publishable and secret keys, not `anon` and `service_role` | Balaji |
| 22 Dec 2026 | Migrations have timestamp names; each is written in the phase that needs it; R2, Workers AI, queues and crons too | Balaji |
| 22 Dec 2026 | A `schemas/` folder shows the current database and migrations are generated from it; Vitest for the frontend and pgTAP for the database from phase 0 | Balaji |
| 22 Dec 2026 | Until our own `.com` address is bought, dev runs on Balaji’s own domain: `old-name.bkads.in`, `chat.old-name.bkads.in` from phase 3, and emails from the same domain | Balaji |
| 22 Dec 2026 | Resend sends the sign-in emails, from `hello@old-name.bkads.in` on dev | Balaji |
| 22 Dec 2026 | The link in the sign-in email opens a page with one “Sign in” button, because some email apps open links by themselves and would use up a link that works once | Balaji |
| 22 Dec 2026 | No `proxy.ts`: the browser refreshes the sign-in by itself, because OpenNext calls `proxy.ts` experimental on Cloudflare | Balaji |
| 22 Dec 2026 | Our own Worker file adds a one-time code (nonce) to each page’s scripts, so pages stay ready-made and the security header stays strict | Balaji |
| 22 Dec 2026 | Uploaded PDFs go in Supabase Storage, not Cloudflare R2: R2 needs a checkout to switch on and charges above the free amount. Logos and backups are decided in phases 4 and 6 | Balaji, with the phase 2 plan |
| 22 Dec 2026 | The progress bar asks for the numbers every 3 seconds. Supabase Realtime joins in phase 3, with chats. **Realtime: replaced on 23 and 24 Dec 2026** | Balaji, with the phase 2 plan |
| 22 Dec 2026 | No timers in phase 2. The first comes in phase 4 with the nightly clean-up, because Cloudflare allows 5 for the whole account | Balaji, with the phase 2 plan |
| 22 Dec 2026 | The search keeps pieces of at most 500 tokens and the “not found” limit of 0.50, after the first score with the real AI: the right page in the top 3 for 47 of 50 questions, and 11 of 20 questions the shop can’t answer told apart. The AI’s instructions in phase 3 must catch the rest | Balaji |
| 23 Dec 2026 | We keep our own page reader. Scrapy found the same pages and text on 13 websites and needs a server; Firecrawl’s own-server version leaves out the part that gets past blocks | Balaji, with both plans of 23 Dec |
| 23 Dec 2026 | When a website refuses us, the whole run waits as long as the website asks, then goes on with the unread pages. This comes before signing our visits | Balaji, with the plan for Shopify websites |
| 23 Dec 2026 | Signing our visits and registering the bot with Shopify is decided after the test on a shop that agreed. Opening pages from another place, such as Supabase, only if our logs show Cloudflare’s block. **Later that day the logs did show it, every time; see the next row** | Balaji, with the plan for Shopify websites |
| 23 Dec 2026 | Shopify is set aside after its pull request A, to finish phase 2: the bot learned about 45 of 50 pages of a real shop, then Cloudflare’s own check kept us out. We come back before real owners with a Shopify shop are invited, and first test opening the pages from Supabase | Balaji |
| 23 Dec 2026 | A shop’s products are read page by page for now, not from Shopify’s product list (`/products.json`). It is the first thing to try if mostly product pages are refused | Balaji, with the plan for Shopify websites |
| 23 Dec 2026 | The top and bottom of a page, where contact details often are, are kept for the home page only. On every page they made one shop’s text 64% longer | Balaji, with the plan for ordinary websites |
| 23 Dec 2026 | The answer model is picked by a score, not by feeling: Gemma 4, GLM-4.7-Flash, gpt-oss-20b and SEA-LION v4 are compared with the rules in the phase 3 plan. Balaji says which one after the score | Balaji, with the phase 3 plan |
| 23 Dec 2026 | The computing time of one answer is measured on dev before we build on it. If it is too much, three free ways are tried first; only then Balaji decides about Workers Paid | Balaji, with the phase 3 plan |
| 23 Dec 2026 | Answers appear sentence by sentence, not word by word. Each sentence is checked before the visitor sees it, and it needs less computing time | Balaji, with the phase 3 plan |
| 23 Dec 2026 | The chat worker gets its own Supabase secret key, named `chat`, so it can be changed without stopping the learning | Balaji, with the phase 3 plan |
| 23 Dec 2026 | Supabase Realtime moves from phase 3 to phase 4, with the Chats screen. “Live” asks every few seconds. **Realtime: replaced on 24 Dec 2026** | Balaji, with the phase 3 plan |
| 24 Dec 2026 | The WordPress steps use the free plugin WPCode (its Footer box) until our own plugin comes in phase 6. Of the five we compared it is used most (3 million websites), was updated on 3 Dec 2026, and is tested with the newest WordPress (7.2). Known drawback: it shows adverts for its paid version, so our steps say that the free one is enough. The comparison is in docs/07 | Balaji, 24 Dec |
| 24 Dec 2026 | Phase 3 goes on with Gemma 4, although 3 of 30 attacks still work: notes in a page’s text that gave a false phone number, a false email, and “the shop has shut down”. Before the first real shop uses the bot, this gap is closed with a check when a page is learned, which costs once and not for each message. Why it can wait: a stranger must be able to write on the shop’s page, for example in a review. Why it can’t wait longer: the worst case is a false phone number, given by the shop’s own bot | Balaji, 24 Dec |
| 24 Dec 2026 | The work on the computing time of answers is set aside. Five real answers on dev took 7 to 20 ms, the free plan allows 10, and none was stopped. It comes back before the first real shop; if the free ways aren’t enough then, Balaji decides about Workers Paid | Balaji, 24 Dec |
| 24 Dec 2026 | Gemma 4 stays the model on dev until the full round. That runs on 25 Dec or later, on Balaji’s word, and the bot’s instructions don’t change before it | Balaji, 24 Dec |
| 24 Dec 2026 | Logos go in Supabase Storage, as the PDFs do, not in Cloudflare R2: R2 needs a checkout to switch on and charges above the free amount. Backups are still decided in phase 6 | Balaji, 24 Dec |
| 24 Dec 2026 | New chats appear by asking every 3 seconds “is there anything new?”, only while the owner looks at the screen. No Supabase Realtime now: asking is quick enough for our 5 seconds, and Realtime is one more program in every browser test and free only up to 200 open screens. This replaces the row of 23 Dec about Realtime in phase 4, and with it the one of 22 Dec | Balaji, with the plan for chats and enquiries |
| 24 Dec 2026 | Logos lie in a closed store, and visitors get them from our chat server, which keeps copies at Cloudflare. Supabase’s free plan has 5 GB of downloads a month for everything, and so the chat window still takes pictures only from our own server. The plan had spoken of a public store | Orchestrator; Balaji was told |
| 25 Dec 2026 | Beta offers and unpaid plans are ended by the clean-up’s timer at night. No timer every 5 minutes, because Cloudflare gives us 5 for everything | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | Our own `.com` address isn’t bought yet. Production takes `old-name.bkads.in` and `chat.old-name.bkads.in`; dev moves to `dev.old-name.bkads.in` and `chat-dev.old-name.bkads.in`. This replaces the row of 22 Dec about dev’s address | Balaji, 25 Dec |
| 25 Dec 2026 | Workers Paid ($5 a month) only if 100 measured answers on dev don’t pass. Then the unfinished work on `fix/lighter-answers` stops | Balaji, with the plan for the free beta |
| 25 Dec 2026 | Problems are noticed with UptimeRobot, one email each morning, and Cloudflare’s own logs. No error tracker and no `/app/ops` in the beta | Balaji, with the plan for the free beta |
| 25 Dec 2026 | Backups run each night, are locked with a key that only Balaji has, and stay at GitHub for 14 days. Not R2 | Balaji, with the plan for the free beta |
| 25 Dec 2026 | Hard rule 5 gets one step when the search plan is built: nothing found, then once more in English, before a message is counted | Balaji, 25 Dec |
| 26 Dec 2026 | Owners can sign in with email and password too, next to Google and the email link. Balaji sets the password at Supabase when he invites somebody, and must get in with his own to finish phase 6. No reset screen: the email link does that job. This replaces “No passwords at launch” in docs/05. Signing up with a password, and setting one in the dashboard, get their own plan | Balaji, 26 Dec |
| 26 Dec 2026 | Owners choose and change their password alone, always through an emailed link, and never on the first screen of signing up. At least 10 letters or numbers, and not on the public list of stolen ones. This replaces “No reset screen” in the row above | Balaji, with the plan for signing up |
| 26 Dec 2026 | Anybody can make an account when Balaji has opened sign-up, and then waits until he lets them in. This replaces “only invited owners” for production, from that day | Balaji, with the plan for signing up |
| 26 Dec 2026 | Our name becomes BellReply, at `bellreply.in` ([the plan](../../plans/new-name.md)). The chat keeps its old address next to the new one for as long as a website uses it, so no website changes its line. The old address of the dashboard leads to the new one, at least until the end of 2027 | Balaji, 26 Dec |
| 26 Dec 2026 | The old addresses are switched off at once, not after two quiet weeks. Every website with our chat has the new line. Old links in emails and bookmarks open nothing any more. This replaces “at least until the end of 2027” in the row above | Balaji, 26 Dec: “Switch off now” |
