# Phase 4, the rest: chats, enquiries and the nightly clean-up

Status: **approved by Balaji on 24 Dec 2026, with all seven suggestions** · Written 24 Dec 2026 · Comes after [the look](phase-4-look.md) · **All six parts are merged and on dev since 24 Dec 2026** (parts 1 to 5 together in #41, the form in #42). Six of the nine goals below are proved. Balaji hasn't closed the phase yet

**Goal:** the owner reads every chat, gets the names and numbers of visitors who want to be contacted, and old chats delete themselves every night.

**Done when** (features #6 and #7 in docs/planning.md):

- [ ] A visitor's chat shows in Chats within 5 seconds, while the owner has the screen open. **It asks every 3 seconds, and `e2e/chats.spec.ts` sees the chat come by itself, but that test allows 10 seconds. Not timed on dev**
- [x] The owner opens a chat and sees every question and answer, and the page each answer came from. **`e2e/chats.spec.ts`; the page under an answer in `chats/one/page.test.tsx`, with made-up data**
- [x] Search and filters answer within 1 second with 10,000 chats. **`leads.test.sql`, in the database on GitHub's computer with 60,000 messages, run 51559873713. Not measured on dev**
- [x] A visitor leaves a name and a phone or email. The owner sees it in Enquiries, with a link to its chat. **`e2e/enquiry.spec.ts`, computer and phone size, run 51562048584**
- [x] A wrong Indian phone number is refused before it is saved. **In the form, at our server and in the table: `e2e/enquiry.spec.ts`, `workers/chat-api/test/leads.test.ts`, `leads.test.sql`**
- [ ] The downloaded file opens rightly in Excel and Google Sheets, with Hindi and Tamil names. **`leads/file.test.ts` checks every byte, and LibreOffice opened 20 nasty names without running one. Nobody has opened it in Excel or Google Sheets**
- [x] The sentence the visitor agreed to is saved with the time. **`leads.test.sql` and `workers/chat-api/test/leads.test.ts`**
- [ ] Chats older than the plan's days (Free 14, Starter 90, Growth 365) are gone the next morning. Enquiries stay. **The deleting is proved in `leads.test.sql`, one day before and after each plan's days, and the deploy of #42 set the timer on dev. It first runs on 25 Dec, 3:00 in India, so nobody has seen it work there**
- [x] One owner never sees another owner's chats or enquiries. **`chats.test.sql` and `leads.test.sql`, two businesses**

### What is still open

| What | Who |
| --- | --- |
| Leave an enquiry with a Hindi or Tamil name on `www.bkads.in/chat-test`, download the file, and open it in Excel and in Google Sheets | Balaji |
| Have Chats open on the computer, ask something new on the phone, and count: is it there within 5 seconds? | Balaji |
| Read the log line of the clean-up on 25 Dec. Chats without a question go after 2 days, so it may delete the first ones on 26 or 27 Dec, and real chats around 7 Jan 2027 | An agent reads it, or Balaji in Cloudflare (docs/07) |
| The form at the start and after 3 messages, and in Clean, Friendly and Bold: tested in parts, but only "when it can't answer" in Classic in a real browser | Balaji on his phone, or an agent with one more browser test |
| Shall we start again by ourselves when a website refused us? On 23 Dec we said: look again in phase 4, with the first timer. Nobody has looked yet | Balaji decides |
| Deleting a bot or an account, the two questions about the law, and whether owners get an email about an enquiry | On the list below |

What must be done before real visitors is in [Before the first real shop](../docs/build-plan.md#before-the-first-real-shop).

## Decisions for Balaji

Say "yes to all", or tell me which numbers to change. Nothing else is open: the rest is in the docs already.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | How do new chats appear by themselves? On 23 Dec you decided: with Supabase's live updates (Realtime), in this phase | Ask every 3 seconds "is there anything new?", only while the owner looks at the screen. No Realtime now | It meets the 5 seconds, and we have this way in "Live" already. Realtime is one more program in every browser test, and is free only up to 200 open screens. **This replaces your decision of 23 Dec** |
| 2 | Deleting a bot or an account: here? On 22 Dec you decided "in phase 4, with its screens" | Not here. Its own small plan, and on the list "Before the first real shop" | Someone who knows the law must first check the 12 months we keep the owner's yes. Chats and enquiries needn't wait for that |
| 3 | "Visitors must fill it in", so the chat stops until they do? | Don't build it now. "Skip" is always there | India's data law says that consent must be free and without conditions. A forced form is a risk, and it sends visitors away |
| 4 | How does the visitor agree? | One sentence right above the button "Send my details". No box to tick | The docs disagree (list below). Pressing the button is a clear yes, and one tap less on a phone |
| 5 | May the owner delete a chat? | Yes, once it has been quiet for 24 hours | The day's AI limit counts the answers of the last 24 hours. Deleting newer chats would give an account free answers from everybody's share |
| 6 | How do we keep spam out of the form? | The human check that is there already, 5 tries per chat, and 100 enquiries per bot in 24 hours. After that the form says "Please try again later" | Without a number for the day, one attacker can fill an owner's list. Few small businesses get 100 a day |
| 7 | Chats that were opened, but the visitor asked nothing and left no details? Today each one is saved | Don't show them. Delete them after 2 days | They would fill the list with empty rows. We also shouldn't keep what nobody needs |

## What the owner sees

| Screen | Today | After |
| --- | --- | --- |
| Chats | "No chats yet", always | Newest first, 30 at a time: the first question, the time, and a mark for "Enquiry" or "Couldn't answer". A search box. Three choices: All, With an enquiry, Couldn't answer |
| Chats, empty | A sentence | The same, and the button "Add to website" |
| One chat | Not there | The whole chat with times, and "From: Shipping policy" under an answer. On top the enquiry, with "Reply on WhatsApp" or "Send an email". "Add an answer" where the bot didn't know, with the question filled in. "Delete this chat" |
| Enquiries | "No enquiries yet", always | Name, phone or email, date, "Open chat", Delete. The button "Download" |
| How your bot answers | Doesn't show it | "Ask for name and phone": Only when it can't answer (ready-made), At the start, After 3 messages, Never |

## What the visitor sees

| When | Today | After |
| --- | --- | --- |
| The bot doesn't know | The owner's words, and the buttons | The same, and below it a small form: name, phone, email |
| The owner chose "At the start" or "After 3 messages" | Nothing | The form comes then. The visitor can go on typing without filling it in |
| Presses Skip, or has sent it | | The form goes, and doesn't come again in this chat |
| Sends it | | "Thank you. Priya Sarees has your details now." |

Above the button: "By sharing, you agree that Priya Sarees may contact you about your question."

## The flow in one picture

```mermaid
flowchart TD
    A["Visitor opens the chat<br/>and asks"] --> B["The chat is saved"]
    B --> C["Owner sees it in Chats<br/>within 5 seconds"]
    B --> D{"Time to ask for<br/>name and phone?<br/>The owner chose when"}
    D -- No --> A
    D -- Yes --> E["A small form<br/>in the chat"]
    E -- Skip --> A
    E -- "Send my details" --> F{"Is the number or<br/>email right?"}
    F -- No --> G["A plain message<br/>next to the box"]
    G --> E
    F -- Yes --> H["Saved, with the sentence<br/>the visitor agreed to"]
    H --> I["Owner sees it in Enquiries,<br/>and calls or writes"]
    B --> J["Every night at 3:<br/>is the chat older<br/>than the plan allows?"]
    J -- Yes --> K["The chat is deleted.<br/>The enquiry stays"]
```

## What is there, and what is missing

| Part | There today | Missing |
| --- | --- | --- |
| Chats and messages | Both tables, saved by the chat worker. Owners can read their own. `unanswered_count` is kept | The list with search, its index, the right to delete |
| Enquiries | Only the settings `leadMode` ("when_stuck" is ready-made), `leadRequired` and `leaveMessage`. Nothing uses them, and no screen shows them | The table `leads`, `save_lead`, the door `POST /api/v1/leads`, the form |
| Screens | Two empty ones, `chats/page.tsx` and `leads/page.tsx` | Everything in them |
| Clean-up | `plans.history_days`; the list `removed_files` | The deleting, and a timer. We have no timer today |
| Phone check | In `RulesForm.tsx`, for the owner's own number | The same check in a shared place, for the form too |

## How it works

- **The list** comes from one new database function, `list_chats`: own bot, filter, search words, 30 at a time. It checks the owner itself. With the ordinary row rules, Postgres wouldn't use the search index and would read every message. It is the second function that a browser may call, so it gets its own two-business test.
- **Search** finds words that begin with what is typed, in questions and answers, also in Hindi and Tamil. Only an index is added, no second copy of the text.
- **"Is there anything new?"** asks only for the time of the newest chat. The list loads again when that changed.
- **One chat** has the address `/app/chats/one?id=...`, not `/app/chats/<id>`. Then the page is ready-made like all others, and costs our server hardly any computing time.
- **"With an enquiry"** looks in `leads`. No second mark on the chat that could be wrong after an enquiry is deleted.
- **When the form shows** is told to the window with its pass (`POST /api/v1/session`), not with the bot's look. So the button and the look stay as they are, and a change counts for the next chat. In a try-out there is no form.
- **`save_lead`** takes the bot and the chat from the pass, never from the form. One enquiry per chat; sending again corrects it. A phone number or email from the form never goes to the AI.
- **The download** is made in the owner's browser from what they may read anyway. A name that begins with `=`, `+`, `-` or `@` gets a `'` in front, so that Excel doesn't run it. Phones are written as `98765 43210`, so that Excel keeps them as they are.
- **The clean-up** is a Cloudflare timer in the learning worker, at 3:00 in India. It deletes 200 chats at a time, at most 4,000 a night, and carries on the next night. It also deletes the files that `removed_files` still names, as the phase 2 plan promised. Starting twice does no harm.
- A chat goes when it was **started and last used** before the plan's days. So nobody loses a chat of today.

## Pull requests

Six. As before, a fresh agent tries to break each one, and I ask before every push and merge.

| Round | Side by side | Starts when |
| --- | --- | --- |
| 1 | **1** database and shapes | You say yes |
| 2 | **2** chats · **3** enquiries · **4** the door · **5** clean-up. **Four agents at the same time** | 1 is finished on its branch. It needn't be merged yet |
| 3 | **6** the form, and its setting | 2, 3 and 4 are finished, and `feat/logo` is merged. Its new file `lead-form.tsx` can be written during round 2 |

They merge in the order of their numbers; 2 to 5 may change places.

| # | Branch | Owns, and nobody else touches | Needs | Size | Done when |
| --- | --- | --- | --- | --- | --- |
| 1 | `feat/chats-db` | `packages/db`; in `packages/shared/src`: `phone.ts`, `schemas/leads.ts`, one optional field in `schemas/chat.ts`, the form's numbers in `limits.ts`; `apps/dashboard/test/fake-db.ts` and `app/app/app.test.tsx` (the two empty screens get their own tests in 2 and 3) | Nothing | Middle | One migration with the table `leads`, `list_chats`, `save_lead`, `purge_expired_history`, `list_expired_files`, `forget_expired_files`, and the right to delete. All database tests pass, the two-business test too. 10,000 chats within 1 second |
| 2 | `feat/chats-screen` | `(menu)/chats/`, `e2e/chats.spec.ts` | 1 | Middle | List, search, filters, one chat, delete. "Add an answer" uses the box that exists, without changing it. A real visitor's chat shows by itself in the browser test |
| 3 | `feat/enquiries-screen` | `(menu)/leads/` | 1 | Small | List, delete, download. The file is checked with Hindi, Tamil, a comma, a line break and `=1+1` |
| 4 | `feat/enquiry-door` | `workers/chat-api`: a new `src/leads.ts`, its test, and in `app.ts` the new route and one field of the session answer | 1 | Small | Refuses a wrong phone, a missing yes, an old pass, a try-out, a 6th try and the 101st of the day. No name, phone or email in the log |
| 5 | `feat/nightly-clean-up` | `workers/learn`: a new `src/clean-up.ts`, its test, `index.ts`, `wrangler.jsonc` | 1, and a free timer (below) | Small | Runs in a test with a fixed clock. Stops cleanly when the database or the file store fails. One log line with numbers only |
| 6 | `feat/enquiry-form` | `apps/widget/window`: a new `lead-form.tsx`, and `app.tsx`, `chat.ts`, `memory.ts`, `window.css`; `i18n/en.json`; `(menu)/bot/rules/`, `e2e/rules.spec.ts`, `e2e/enquiry.spec.ts` | 4 and `feat/logo`; 2 and 3 for its browser test | Middle | All four choices work, in all four designs, light and dark, on a phone. The browser test goes from the form to the downloaded file |

- **The look stays untouched.** Nobody works in `app/app/setup`, `(menu)/bot/look`, the window's round mark or the logo. Two files meet `feat/logo` in other lines: `limits.ts` (1) and `app.ts` (4). Whoever merges second updates.
- **Docs, one owner each:** 1 has 03, 06 and `decisions/`; 4 has 04 and 05; 5 has 02 and 07; 6 has 01 and build-plan. 2, 3 and 6 each write only their own part of screens.md.
- The setting is in 6, with the form, so no screen shows something that doesn't work yet.

## When something goes wrong

| What | What happens |
| --- | --- |
| The list can't load | "We couldn't load your chats. Check your internet and try again.", with Try again. When only a check for new ones fails, the list stays |
| The chat was deleted, or is another owner's | "We couldn't find this chat. Old chats are deleted after 14 days.", with the plan's number |
| Its page or PDF was removed since | The answer stays, without "From:" |
| A chat is newer than 24 hours, and the owner wants to delete it | "You can delete this chat 24 hours after its last message." |
| The enquiry's chat is deleted | The enquiry stays. In place of "Open chat": "The chat is deleted" |
| A wrong number | "Enter all 10 digits of your number." What was typed stays |
| Sending fails | "We couldn't send your details. Please try again." What was typed stays |
| Too many tries, or 100 in a day | "We can't take your details right now. Please try again later." The chat goes on as before |
| The pass is old | The window gets a new one by itself, as with a question, and sends again |
| The clean-up fails one night | The log says so, and the next night does the rest |

## Tests

- **Database:** the two businesses; chats one day younger and one day older than each plan's days; a chat that began long ago and was used today; an empty chat, with and without an enquiry; an enquiry that outlives its chat; deleting a new chat is refused and the day's AI count stays; 10,000 chats with 60,000 messages, made in the test itself.
- **Light tests:** each screen loading, empty, failed and full; names like `<img onerror>` stay text; the phone check with +91, 0, spaces, and Hindi and Tamil digits; the form with each of the four choices, Skip, and after a reload.
- **In the browser, on GitHub:** a visitor asks something unknown, the chat appears, the visitor sends the form, the owner opens it and downloads the file. Computer and phone, light and dark.
- Not tested by a machine: opening the file in Excel and Google Sheets. You do that once.

## What you do

1. Say yes, or change numbers in the table.
2. Before pull request 5 merges: look in Cloudflare how many timers (Cron Triggers) your other websites use. The free account has 5 for everything, and we need 1. If none is free, the deploy to dev stops there, so please check first. Then I bring you another way.
3. After pull request 6: leave a test enquiry on `www.bkads.in/chat-test`, and open the downloaded file in Excel and in Google Sheets.
4. The morning after the clean-up is on dev: I read its log line. Your first test chats are 14 days old around 7 Jan 2027. Only then do we see it delete a real one, unless you let me make one test chat older by hand on dev.

## Not in this piece

- **Phase 7:** emails about new enquiries, "Leave a message", the WhatsApp summary, the filter "handed over", the language of a chat, reports. **So until then the owner must open PlugReply to see an enquiry.** For the free beta in phase 6 that may be too late; we decide it in the plan for phase 6
- **Phase 5:** what happens to old chats when a plan gets smaller. The clean-up would delete them the next night, so phase 5 must warn first
- **Its own plan (decision 2):** deleting a bot or an account, and downloading everything
- Home's numbers and newest chats, the form in "Try your bot", a box for a note in the form, writing back inside the chat, phone numbers from other countries (those visitors can leave an email)
- Deleting old learning runs and sent emails: they are small, and the two kinds of email we have must stay to stop a second one
- **The bot's instructions (`prompt.ts`) don't change.** Nothing here needs the full round of Gemma 4

## Risks

| Risk | What we do |
| --- | --- |
| **Visitors' data under Indian law.** We now keep names and phone numbers | Only three boxes, the sentence is saved, owners can delete, nothing goes to the AI or the log. Still open: the privacy page, before real visitors |
| **Visitors under 18,** at a coaching centre for example. The law wants a parent's yes for them. We don't ask the age | Put it to the person who checks the law, before the first real shop |
| Enquiries stay until the owner deletes them, as the docs say | Same person, same time |
| `list_chats` goes around the row rules, so a mistake would show another owner's chats | It checks the owner inside, and has its own two-business test. The fresh agent attacks this first |
| **Database space,** 500 MB for all | The search index adds some; the 10,000-chat test measures how much. The clean-up gives space back for new chats |
| **Supabase's free traffic,** 5 GB a month for all. Calls themselves aren't limited | A question about new chats is about 1 KB (my estimate), so a bit over 1 MB for an hour with the screen open. It stops when the tab is hidden |
| **Cloudflare's timers,** 5 for all your websites, with 10 ms of computing time each | One timer. The database does the work, the worker only asks |
| Spam that passes the human check | Decision 6. The owner can delete rows. An attacker can use up a bot's 100 for the day; the chat itself goes on |
| Four agents on one small laptop | They write and run only light tests. Everything heavy runs on GitHub, one pull request after the other |

Checked online on 24 Dec 2026: [Cloudflare's limits](https://developers.cloudflare.com/workers/platform/limits/), [Supabase's prices](https://supabase.com/pricing) and [Realtime's limits](https://supabase.com/docs/guides/realtime/pricing), and [section 6 of the data law](https://www.dpdpa.com/dpdpa2023/chapter-2/section6.html). I am not a lawyer.

## "Before the first real shop"

- **Closes one:** the nightly clean-up of old chats, once we have seen it delete a chat on dev.
- **Adds two:** deleting a bot or an account (decision 2), and the two questions about the law above.
- **All others stay open:** computing time of answers and of learning, the 100 measured answers, the page check for notes to an AI, the full round of Gemma 4, people reading Hindi and Tamil, Hindi in English letters, Shopify, more than 20 messages a minute, the first answer within 5 minutes, the "ready" email, the speed score, **the privacy page**, our own domain, and the hidden test page.

## Where the docs, the decisions and the code disagree

Written before the building. The pull requests fixed their docs.

| # | What | This plan | Fixed in |
| --- | --- | --- | --- |
| 1 | Live updates: phase 4 in `decisions/tech.md`, build-plan, screens and docs/03; "phase 3" in docs/02. In the code nothing uses them, and the test setup leaves them out | Decision 1 | 1, 2, 5, 6 |
| 2 | Deleting a bot or an account: phase 4 in `decisions/how-we-work.md` and docs/03; not in build-plan's phase 4, nor in the look's list of what comes later | Decision 2 | 1, 6 |
| 3 | The yes of the visitor: a line under the button (docs/01), a box to tick (docs/04) | Decision 4 | 4, 6 |
| 4 | "Visitors must fill it in" is in docs/01, screens and the code (`leadRequired`). docs/05 wants to follow the data law | Decision 3. The value stays in the code, unused | 6 |
| 5 | docs/04 limits the form by counting rows, but also says one row per chat that is updated. Then there is never more than one row to count | The row counts its own tries, 5 per chat, not per hour | 1, 4 |
| 6 | docs/05 wants a hidden box against robots; the shape in docs/04 has none | Leave it out: the human check comes before it | 4 |
| 7 | The name: asked for in docs/01, may be missing in docs/04 | Asked for, may stay empty. Less data, more enquiries | 6 |
| 8 | A note of 500 letters in docs/03 and docs/04; no such box in docs/01 and screens | No note | 1, 4 |
| 9 | docs/04 sends an email for each enquiry; build-plan says phase 7, docs/01 only from Starter on. The code knows no such email | Phase 7 | 4 |
| 10 | The filter "handed over": phase 4 in build-plan; its column comes in phase 7 in docs/03 | Phase 7 | 6 |
| 11 | docs/03 wants `has_lead`, set when an enquiry is added, but not taken back when it is deleted. It also wants a column `content_fts` | Neither: `leads` itself, and an index only | 1 |
| 12 | docs/04 has a server route for the download. Our server routes refuse a plain link, and it isn't needed | In the browser | 4 |
| 13 | The address `/app/chats/[id]` (docs/01, screens). docs/07 wants ready-made pages | `/app/chats/one?id=` | 2, 6 |
| 14 | docs/04 puts the form's setting into the bot's look | Into the pass | 4 |
| 15 | `pnpm db:seed:volume` in docs/03 and docs/06 doesn't exist | The database test makes its own 10,000 chats | 1 |
| 16 | docs/03 cleans seven kinds of data each night, and docs/02 and docs/07 plan three timers. Most of that data doesn't exist yet | Chats and files, one timer | 1, 5 |
| 17 | docs/03 keeps the right to delete a chat open ("decide then") | Decision 5 | 1 |
| 18 | screens.md puts the form in phase 3; docs/01 and the code say phase 4 | Phase 4 | 6 |
