# Phase 5: plans, limits and billing

Status: **approved by Balaji on 25 Dec 2026, with all eight suggestions** · Written 25 Dec 2026 · Comes after [chats and enquiries](phase-4-chats-and-leads.md) · **Built, and on dev since 25 Dec 2026** (#45 and #46). Six of the eight goals below are proved

**Goal:** the owner sees how many messages are left, hears about it before they run out, and can buy, change and cancel a plan. Everything runs in Dodo's test mode, so no real money moves before phase 8.

**Done when** (features #8 and #9 in docs/planning.md):

- [x] The owner sees the messages left this month, on Home and in "Plan and billing". **`e2e/plan.spec.ts`, and on Balaji's phone on dev**
- [ ] An email and a banner come at 80% and at 100%, each email once a month. **The banners are in `e2e/plan.spec.ts`, the rows of the emails in `plans.test.sql`. Nobody has received one of the four new emails yet**
- [x] At 100% the chat greets visitors and shows the contact buttons, never an error. **Built in phase 3; `e2e/plan.spec.ts` goes up to the banner**
- [x] A test payment raises the limits within 1 minute. **On dev, with Dodo's test UPI: the money was there 11 seconds after the start, and the screen showed Starter with 2,000 messages**
- [ ] Moving up, moving down, a failed payment and a cancellation each end on the right plan, with real messages from Dodo's test mode. **On dev with the real Dodo: buying, moving up, cancelling and undoing. Moving down, a failed payment and the end of a cancelled plan were seen at Dodo itself, and in our code only with the stand-in (`e2e/billing.spec.ts`, `billing.test.sql`)**
- [x] A message with a wrong signature is refused, and the same message twice changes nothing. **`e2e/billing.spec.ts`, and `at-once.mjs` with the same message 50 times**
- [x] Nobody can change their plan from the browser. **`stores.test.sql`, `access.test.sql` and `billing.test.sql`; opening `?paid=1` gives nothing in `e2e/billing.spec.ts`**
- [x] When a plan gets smaller, no chat is deleted for that reason before the owner was warned and had 30 days (decision 6). The email comes when a chat would go within 30 days. From Growth to Starter, a chat of 50 days goes 40 days later without an email; the box for moving down says that Starter keeps chats for 90 days. **`plans.test.sql`; never seen on dev**

## Decisions for Balaji

Say "yes to all", or tell me which numbers to change.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Prices and limits? | Keep them: Free ₹0, Starter ₹999, Growth ₹2,499 a month, with the limits that are in the database now (table below). Only monthly, no yearly price yet | Nobody has paid yet, so we have nothing better to go by. A price is easy to change before phase 8 |
| 2 | Is GST in the price? | Yes. ₹999 on our page is ₹999 on the owner's phone | No surprise at the payment. It costs us: from ₹999 about ₹750 is left, not the ₹901 in planning.md (sum below) |
| 3 | When does a change count? | **Up:** at once. The owner pays for a new month, minus what is left of the old one, and gets the new month's messages. **Down or cancel:** at the end of the paid month. No money back for part of a month | Easy to say in one sentence. The owner always keeps what is paid for |
| 4 | A payment fails? | The plan stays for 3 days, then it becomes Free. We look once each night, at 3:00, so it can be up to a day more. When the owner pays later, the plan comes back by itself. Dodo doesn't try again on its own for now: that costs 5% of the money it saves, and we decide it in phase 8 | The 3 days are in the docs, but you haven't confirmed them. The docs also want a timer every 5 minutes for this. The nightly one we have is enough, and Cloudflare gives us only 5 |
| 5 | The plan gets smaller, and the bot knows more than the new plan allows? | It keeps everything and goes on answering from it. The owner can't add new pages, PDFs or answers until there is room. **The docs say the opposite:** pages over the limit stop being used | Otherwise the bot suddenly gives worse answers on the owner's website. The risk: someone pays one month, learns 500 pages, and goes back to Free. They still get only 100 messages a month, but the pages take space: 2,000 pages are about 50 MB of the 500 MB for all businesses |
| 6 | The plan gets smaller, and old chats would be deleted the next night? | Keep them for 30 more days, counted from the day our email went out. Say so before the change too, and in a banner with the date | Without this, a failed payment could delete up to a year of chats in one night. Nobody can get them back |
| 7 | Who can press "Choose Starter" while Dodo is in test mode? | Only the accounts you name; the list is a secret at Cloudflare, not in the code. Others read "You can't buy a plan yet" | Our dev website is open to everybody, and Dodo's test card numbers are public. Anyone could take Growth for free and use up the shared AI |
| 8 | Growth promises 3 websites and learning by itself every day; Starter promises reports and emails. None of it is built | Don't build it here. The plan cards show only what works today. The other things come back on the cards when they exist | The switch between websites touches every screen, so it needs its own plan. We shouldn't sell what isn't there. **All of it must be built, or left out for good, before phase 8** |

**What the cards show today:**

| | Free | Starter | Growth |
| --- | --- | --- | --- |
| Price a month | ₹0 | ₹999 | ₹2,499 |
| Messages a month | 100 | 2,000 | 6,000 |
| At most in 24 hours | 50 | 150 | 300 |
| Pages, PDFs, answers | 50, 2, 50 | 500, 20, 500 | 2,000, 100, 2,000 |
| Chats are kept | 14 days | 90 days | 1 year |
| The bot answers in | English | The visitor's language | The visitor's language |
| "Powered by PlugReply" | Shown | Not shown | Not shown |

**What is left of ₹999** (GST taken as 18%, ₹85 to the dollar; both are my assumptions): GST about ₹152, Dodo about ₹58, AI ₹38, so about ₹750. Of ₹2,499 about ₹1,880.

## What the owner sees

| Screen | Today | After |
| --- | --- | --- |
| Home | No numbers | A card: "Messages left this month: 61 of 100. New messages on 14 Jan" |
| Every screen, on top | Nothing | At most one banner, the most urgent: payment failed, messages used up, old chats will go, 80% used |
| Plan and billing, `/app/plan` | Not there | The plan, the messages left, three cards, "Bills and payment method", "Cancel plan" |
| Moving up | | A box: what changes, the price, "Continue to payment". Then Dodo's page, then "Confirming your payment…", then "You're on Starter now" |
| Moving down or cancelling | | A box: what stays, what goes, and on which day. The big button is "Keep my plan" |
| Cancelled, but still running | | "Your plan ends on 14 Jan", with "Keep my plan" to undo it |
| "Your plan is full" | PDFs and answers: only "Remove one". Pages: how many were left out | Also "See plans" |
| Settings | Email, sign out | On top, "Plan and billing". The menu stays as it is |

**Four new emails:**

| Email | Goes out | Not sent when |
| --- | --- | --- |
| 80% used | Once in a month of messages | The owner moved up meanwhile, or a new month began |
| Messages used up | The same | The same |
| Payment failed, with the day the plan ends | Once for each failed payment | It is paid by now |
| Your plan is now smaller, with the day old chats go | Once for each change, only when there are such chats | The new plan keeps them after all |

A beta business sees "You have Growth for free until 1 May", and no prices to choose.

## The flow in one picture

```mermaid
flowchart TD
    A["Visitors ask,<br/>the bot answers"] --> B["Each answer uses<br/>one message"]
    B --> C{"How many are used?"}
    C -- "Under 80%" --> A
    C -- "80%" --> D["Email and banner:<br/>running low"]
    C -- "All" --> E["Email and banner: used up.<br/>Visitors see the contact buttons"]
    D --> F["Owner opens<br/>Plan and billing"]
    E --> F
    F -- "Moves up" --> G["Pays on Dodo's page"]
    G --> H["Dodo tells our server.<br/>Only then the limits go up"]
    H --> I["New limits<br/>within 1 minute"]
    I --> A
    F -- "Moves down<br/>or cancels" --> J["Plan stays until the<br/>end of the paid month"]
    J --> M["The plan gets smaller.<br/>The bot keeps<br/>what it knows"]
    K["A monthly<br/>payment fails"] --> L["Email and banner.<br/>Plan stays 3 days"]
    L -- "Paid" --> I
    L -- "Not paid" --> M
    M --> N["Email and banner: old chats<br/>go in 30 days"]
    N -- "Moves up again" --> G
    N -- "30 days later" --> O["Old chats are deleted.<br/>Enquiries stay"]
```

## What is there, and what is missing

Checked in the code on 25 Dec 2026.

| Part | There today | Missing |
| --- | --- | --- |
| Plans | The table `plans` with three rows. `accounts` has `plan_id`, `plan_source`, `plan_expires_at` | **Nothing changes a plan.** No function writes these, and nothing reads `plan_expires_at` |
| Messages | `peek_usage`, `use_message`, `release_message`, the 24-hour limit in `begin_message`, all in the database | A way for the screen to ask "how many are left, and until when" |
| Used up | The chat greets, and shows the contact buttons | The owner isn't told |
| Pages, PDFs, answers, bots | Refused over the limit, in the database | "See plans" next to "Your plan is full" |
| Language, "Powered by" | Follow the plan already | Nothing |
| `grant_beta` | Only in docs/03. AGENTS.md speaks of it as if it existed | The function |
| Emails | Two kinds, each for one bot, once. At most 50 a day for everybody | Four more kinds. `waiting_alerts` and `claim_alert` find an email only through a bot that is `ready`; the new ones belong to an account, and must also go out while a bot learns or is paused |
| Clean-up | Uses the days of the plan of today | The 30 days. `purge_expired_history` would delete at once |
| Dodo | Five fake values in `.env.example` | Everything else |

`packages/shared/src/limits.ts` holds no plan numbers, only a note that they live in `plans`. That is right, and stays.

## How it works

**The plan changes in one place.** A new inner function, `move_plan`, is the only one that writes `plan_id`. Three may call it: `apply_billing_event` (Dodo), `grant_beta` (you, by hand), and `end_expired_plans` (each night). When the plan changes, a new month of messages starts at 0. It must also empty the count of that same day: the month is saved as a date, and a cancelled plan often ends on just the day its next month began.

**Old chats.** On **every** change of plan, up or down, `move_plan` looks if there are chats that the new plan would delete. If so, `accounts.chats_kept_until` says "not yet", and the email is written, in the same step. When the email has gone out, the date becomes 30 days from then. A date that is already running never gets earlier. Until that date `purge_expired_history` deletes only empty chats of this account. If the owner's address refuses our email, the 30 days start then, and the log says so. Chats can't be downloaded; the banner says so too.

**Dodo's messages.** They can come late, twice, and in the wrong order. So a message is only a knock on the door. After checking the signature, our server asks Dodo for the subscription as it is now, and uses that. If two such looks overtake each other, the newer look wins.

| Dodo says now | We do |
| --- | --- |
| `active` | The plan of its product. With "cancel at the end" set, the screen says when it ends |
| `past_due`, `on_hold` | A running plan stays until Dodo's deadline (`past_due_ends_at`, which only the message has), or 3 days if there is none. **One deadline for one failed payment:** a second message never starts it again, and never brings back a plan that has ended |
| `cancelled` | With "cancel at the end", the plan stays until that day. Otherwise it is Free at once |
| `expired` | Free |
| `pending`, `failed`, `paused` | No plan from it, and a running plan stays untouched. Pausing stays switched off at Dodo |

- **Which subscription counts?** Each one gets its own row. Only the one that gives the account its plan today can end it. So the end of an old one can't take away a new plan, or a beta.
- The message's id, the plan and the emails are saved **in one step**. If that fails, or Dodo doesn't answer, nothing is kept, we answer 500, and Dodo sends it again (up to 8 times). Messages that aren't about a subscription are written down and ignored.
- We save a message's id, kind and time, never its text: it holds the owner's email.
- Which account it is comes from Dodo's customer number, never from the browser. Our server makes that customer once, before the first payment, and saves the number.
- **Moving up** uses Dodo's payment page too (`collect_via_payment_link`), so the plan changes only after the money came. Without it, a change by UPI can take about 48 hours in India.
- **Moving down and cancelling** are planned at Dodo for the next payment date, and can be undone until then. Bills and the payment method are on Dodo's own page. There we switch off cancelling and changing, so that nobody misses our warning about old chats.
- **After a failed payment** the screen offers "Update payment", and "Cancel it and choose again". Otherwise an owner who fell back to Free could never buy again.
- **One plan per account.** Dodo doesn't stop a second one. Our door refuses when one is running. Until the first is paid there is nothing to refuse, so two phones could both pay. Asking twice for the same plan within 15 minutes gives the same payment page. If two are paid all the same, the newer one counts, and the log says `two_subscriptions`: you cancel the other one and pay it back at Dodo.

**The emails** use the outbox we have. `save_answer` looks at the count each time it runs, and writes the 80% or 100% row when it is reached. So an answer that broke off can't make us miss one. No change in the chat worker: the next visit, the next learning or the night takes the email along. On a quiet day that can take hours; the banner is there at once.

**The night.** First `end_expired_plans`: beta offers, failed payments and cancelled plans whose time is over. Then the clean-up, then the waiting emails. One night may ask other servers 50 times. It uses 47 today, so files get 8 rounds in place of 9: 1 for the plans + 20 for chats + 24 for files + 2 for emails = 47.

**One small free package, and no new timer.** `standardwebhooks` checks the signature: Dodo warns against writing that ourselves. Its big package isn't needed, a handful of plain web calls do the rest.

## Pull requests

Seven parts, **two pull requests**. GitHub's free minutes are more than half used, so each is pushed once, when all its parts are finished and a fresh agent has tried to break them. I ask before every push and merge.

| Round | Side by side | Starts when |
| --- | --- | --- |
| 1 | **1** shapes and database for limits | Now |
| 2 | **2** screens · **3** emails and the night · **4** Dodo trial | 1 is committed. 4 needs only your Dodo account, so it can start before 1 |
| | **Pull request A, `feat/plans`: 1, 2, 3** | |
| 3 | **5** shapes and database for Dodo | 4 is finished, and 1 |
| 4 | **6** the doors · **7** buying, changing, cancelling | 5 is committed |
| | **Pull request B, `feat/billing`: 4, 5, 6, 7** | A is merged |

A is useful alone, and doesn't wait for Dodo.

| # | Owns, and nobody else touches | Size | Done when |
| --- | --- | --- | --- |
| 1 | `packages/db`, `packages/shared/src/schemas/plan.ts`, `apps/dashboard/test/fake-db.ts` | Middle | One migration: `move_plan`, `grant_beta`, `end_expired_plans`, `my_plan` (for the owner's browser), `chats_kept_until`, the 30 days in `purge_expired_history`; the four emails in `save_answer`, `waiting_alerts`, `claim_alert` and `finish_alert`. All database tests pass |
| 2 | `(menu)/plan/`, a new `components/PlanNotice.tsx`, `(menu)/layout.tsx`, `(menu)/page.tsx`, `(menu)/settings/`, and one line each in `bot/knows/Answers.tsx`, `bot/knows/Pdfs.tsx`, `chats/one/page.tsx`, `components/Learning.tsx`; `e2e/plan.spec.ts` | Middle | Card, one banner at a time, the three cards without buttons to buy. "500 of the 50 pages in your plan" reads well after a smaller plan |
| 3 | `workers/learn`: `emails.ts`, `alert.ts`, `clean-up.ts`, `index.ts` (the night gets the queue), their tests | Small | Four emails, also without a bot's name, and with their own last line (today's says "only once"). The night with a fixed clock: plans, chats, files, emails, and never over 50 calls |
| 4 | `e2e/fixtures/dodo/`, one script in `scripts/` | Small | Real messages from Dodo's test mode, without anyone's data, for each case in the list below. The answers are written into this plan |
| 5 | `packages/db`, `packages/shared/src/schemas/billing.ts` | Middle | One migration: `subscriptions` (one row each), `webhook_events`, `apply_billing_event`; functions for the doors: save the customer number, keep the open payment page, find the running plan. `my_plan` also says "ends on", "pay until" and "smaller plan from". `end_expired_plans` also counts plans without news for 7 days. Every recorded case, also twice and in the wrong order, ends on the right plan |
| 6 | `apps/dashboard/lib/dodo.ts`, `app/api/billing/`, `app/api/webhooks/dodo/`, `wrangler.jsonc`, `.env.example`, `scripts/check-bundle.sh`, `package.json`; the stand-in for Dodo in `e2e/`, `e2e/playwright.config.ts`, `.github/actions/browser-stack/` | Middle | Doors for paying, changing, cancelling, undoing and the page with bills. All refuse other origins, signed-out people, and accounts that aren't named (decision 7). Without the keys they say "You can't buy a plan yet", and nothing else breaks |
| 7 | `(menu)/plan/`, `PlanNotice.tsx` (from 2, which is finished), `e2e/billing.spec.ts` | Middle | The boxes for up, down and cancel, coming back from Dodo, undo, failed payment. Computer and phone, light and dark |

- **Docs, one owner each:** 1 has 03, 06 and `decisions/`; 2 has 01 and screens; 3 has 02; 5 has 00, and what is new in 03; 6 has 04, 05 and 07; 7 has build-plan, planning, and what is new in screens.
- On the laptop the agents run only light tests. Database and browser tests run on GitHub.
- 6 and 7 meet only in the shapes of 5.

### What the Dodo trial (part 4) must answer

Dodo's docs don't say these, or say two things. We look before we build on them.

1. A planned cancellation: Dodo's guide says the plan stays `active` and then becomes `expired`. Is that so, and at what hour?
2. Does `active` come before the money, with UPI and with a card? If yes, we wait for the payment.
3. What is the state in the about 48 hours that a monthly UPI payment takes?
4. Does the payment page for moving up work with UPI and Indian cards, and how long until the plan changes?
5. What happens to a planned move down when the owner then cancels?

**What we saw on 25 Dec 2026, in test mode:**

| # | Seen |
| --- | --- |
| 1 | The state becomes `cancelled`, not `expired`, under a second after the date. "Cancel at the end" is then false again, and the date doesn't move |
| 2 | Never seen: both first payments were `active` and paid within about 10 seconds. The code waits for the money all the same |
| 3 | It stays `active`, and the next payment date moves a month on **before** the money has come. So a later date proves nothing |
| 4 | By UPI: yes, on Growth within 7 seconds. By card: not seen yet. A UPI payment that is started and dropped blocks every new try: after 15 minutes it still did, and nobody saw it end |
| 5 | Both stay planned next to each other. While a cancellation is planned, Dodo refuses every change of plan |
| New | The second monthly payment was made for exactly ₹999.00. What happens when the dollar rate changes wasn't seen |
| New | **Dodo turns every rupee payment into dollars for itself.** The owner pays exactly ₹999.00, but Dodo keeps the plan as $10.75, and its page with the bills shows dollars. Its docs say that such payments settle in dollars, with a fee of 4% for us. $10.34 of $10.75 arrived. So about ₹715 is left of ₹999, not ₹750 |
| New | Dodo lists payments of ₹0, for example when a card is changed. They never count as paid |
| New | A monthly payment that is still on its way when the plan ends isn't stopped by Dodo. It can only happen with a cancel at once, and our door refuses that while money is on its way |
| New | A failed monthly payment, paid late (in dollars): `past_due`, then a new payment, then `active` again. The next date is a month after the late payment. `active` was never seen before the money |

If 4 fails, moving up gets another way, and I come back to you before anything is built on it.

## When something goes wrong

| What | What happens |
| --- | --- |
| The payment page doesn't open | "We couldn't open the payment page. Please try again." Nothing is paid |
| The owner comes back without paying | The plan screen as before |
| Paid, but Dodo's message is late | "Confirming your payment…" for 2 minutes. Then: "This is taking longer than usual. Your plan changes by itself as soon as the payment is confirmed. You don't need to pay again." |
| The payment is refused | Dodo says so on its page. Back with us, the old plan is still there |
| A monthly payment fails | The banner: "Your payment didn't go through. Your plan stays until 17 Jan.", with "Update payment" |
| A second phone wants to buy, after the first has paid | Refused: "You already have a plan. Open Plan and billing again." |
| Both had paid already | The newer one counts. The log tells you, and you pay the other one back |
| Dodo is down | Buying and changing don't work. The bot, the limits and the plan go on |
| A message for a customer or product we don't know | Written down with a code, 200, and a log line for you |
| Money paid back, or a payment disputed | Nothing by itself. You decide at Dodo. When you cancel there at once, the plan here ends at once |
| Dodo's messages don't get through for more than a day | Dodo gives up after 8 tries. You can send them again from its website. Each night the log counts plans whose payment date is 7 days past without news. It only counts: a fault on our side must not take away plans that are paid |
| The night fails | The plan stays one more night, and no chat is lost |

## Tests

- **Database:** 79, 80, 99 and 100 of 100 messages, each email once; an answer that is given back; a plan that ends on the day its month begins, with 150 messages used that day; old chats on day 29 and day 31 after the email, and with an email that never goes; Growth to Free to Starter; Free with 500 pages; a beta that ends, and one for a business that already pays (refused); the two businesses; no browser can call anything but `my_plan`.
- **Dodo, in light tests:** right signature, wrong one, 6 minutes old, twice, in the wrong order, for a stranger, unknown product, Dodo not answering, and the database failing in the middle; the end of an old subscription after a new one or a beta began; `on_hold` after the 3 days are over.
- **In the browser, on GitHub:** 99 of 100 messages, two questions, the contact buttons, the red banner. Then buy Starter with a stand-in for Dodo and a signed message, see the new limits, cancel, undo. The stand-in is allowed only on a computer and on GitHub.
- **By hand, on dev, in test mode:** buy, move up, move down, cancel, and a failed monthly payment. Dodo lets us move the next payment date, so nobody waits a month.
- **Not tested in this phase:** real money, a real UPI app, GST on a real bill, and Dodo's emails.

## What you do

1. Say yes, or change numbers in the table.
2. **Done on 25 Dec 2026:** the Dodo account, in test mode, as an individual, and Dodo's plugin for Claude Code. **Leave "Start verification" for phase 8:** website, identity and bank are only needed for real payments.
3. **Sign the plugin in:** open `claude` in a terminal, type `/mcp`, choose `dodopayments`. On Dodo's page choose **test mode**. Then an agent can make the two monthly products for you and show them to you: Starter ₹999 and Growth ₹2,499, with tax included, for 20 years. With 1 month they would end after one payment. An agent never uses the plugin in live mode.
4. Switch **on**: Subscription Grace Period, 3 days, then "on hold"; and Collect Plan Change Payments by Payment Link. Switch **off**: both kinds of cancelling, and changing or pausing the plan, on the customers' page.
5. **For the trial:** about 15 minutes with an agent. You pay with Dodo's test card and test UPI while it records the messages. To catch them it needs Dodo's own small command line tool, or a tiny Worker of ours. I ask before installing anything.
   **Before B is merged:** make a webhook to `https://plugreply.bkads.in/api/webhooks/dodo`, and put its secret and the key in Cloudflare. I give you the exact commands. **Never put a key in the chat.**
6. Tell me which of your accounts may buy (decision 7).
7. After B is on dev: buy Starter with Dodo's test UPI on your phone, and cancel it again.
8. **Ask Dodo's support, before phase 8:** does an owner pay exactly ₹999 every month, also when the dollar rate changes? Can the plan and the page with the bills be in rupees, and can we be paid in rupees without the 4%? Is GST put on a sale to an Indian business, and at which rate? Does the bill show the buyer's GST number? Do you need your own GST registration? A tax adviser should confirm the last one.

## Not in this piece

- **Phase 8:** real payments, the page `/pricing`, terms and refund policy
- **Their own plans:** switching between websites, with pausing the ones over the limit; learning by itself every week or day; deleting an account, which must also cancel the plan at Dodo
- **Phase 7:** reports, emails about enquiries and the daily summary
- Yearly prices, discount codes, prices in dollars, pausing a plan
- The email "Your card needs an update", which docs/01 wants before a payment fails. The one after it is enough for now
- **The bot's instructions (`prompt.ts`) don't change**

## Risks

| Risk | What we do |
| --- | --- |
| **The free AI is too small for paying customers.** All businesses share about 360 answers a day, about 10,800 a month. One full Growth plan has 6,000, so two don't fit | Fine for the beta. Before the first real payment you decide about Workers Paid ($5 a month, then per use) |
| Old chats deleted by mistake | The 30 days are in A, before anybody can buy. The fresh agent attacks this first |
| Someone gets a plan without paying | Signature, the product from our own list, the account from our own table, and no plan from the browser |
| Dodo works differently from its docs | The trial comes before the code. What we recorded becomes the tests |
| A failed UPI payment is noticed only after about 48 hours | The 3 days start when Dodo tells us |
| Payment emails wait behind others: 50 a day for everybody, and Resend allows 100 with the sign-in emails | Enough for the beta. The banner doesn't depend on email |
| 30 more days with visitors' chats | The privacy page must say so. It is still on the list "Before the first real shop" |
| Computing time: the dashboard has 10 ms on the free plan too | The message door checks one signature, asks Dodo once and calls the database once. Waiting doesn't count. We measure it on dev |

Checked online on 25 Dec 2026: Dodo's [states and grace period](https://docs.dodopayments.com/features/subscription), [messages](https://docs.dodopayments.com/developer-resources/webhooks), Dodo's own guide for coding agents, [changing a plan](https://docs.dodopayments.com/developer-resources/subscription-upgrade-downgrade), [UPI and Indian cards](https://docs.dodopayments.com/features/payment-methods/india), [the customers' page](https://docs.dodopayments.com/features/customer-portal), [test cards](https://docs.dodopayments.com/miscellaneous/testing-process) and [fees](https://dodopayments.com/pricing): 4% + 15 cents in India, + 0.5% for monthly plans, nothing fixed. The page also speaks of extra international fees; I couldn't tell if they apply to us.

I am not a tax adviser or a lawyer.

## "Before the first real shop"

- **Closes nothing there,** but gives the beta its tool: `grant_beta`, and a warned ending.
- **Adds one:** the privacy page must name the 30 days.
- **For phase 8, new:** Workers Paid, the missing things from decision 8, and Dodo's answers about GST.

## Where the docs, the decisions and the code disagree

| # | What | This plan | Fixed in |
| --- | --- | --- | --- |
| 1 | After a smaller plan, pages over the limit stop being used and extra bots are paused (docs/01). The code does neither: learned pages stay, and are even read again | Decision 5. Pausing comes with switching websites | 2 |
| 2 | A timer every 5 minutes ends beta offers and failed plans (docs/03, 04). docs/02 calls it only a thought for later, and the code has one timer, at night | The one at night | 1, 3, 6 |
| 3 | `grant_beta` and its migration come in phase 6 (docs/00, 03). AGENTS.md names it as if it were there | Here: the same function ends plans | 1, 5 |
| 4 | In docs/03 `grant_beta` silently does nothing for a business that pays | It says so | 1 |
| 5 | docs/04 has a rule for each event, and lets `unpaused` end a failed payment. At Dodo that word is about pausing, and the order isn't sure | What Dodo says when we ask counts, not the event | 5, 6 |
| 6 | docs/04 and 02 save the message's id first, then change the plan. If the second step fails, the next try would be taken for a double | One step | 6, 3 |
| 7 | docs/03 has one subscription for each account, so the end of an old one can't be told from the end of a new one. It lists seven states, docs/00 calls them an assumption. Dodo has eight: `paused` is missing | One row for each subscription, all eight states | 1, 5 |
| 8 | docs/04 counts on `past_due`. At Dodo the grace period is off, and then a failed payment goes straight to `on_hold` | You switch it on; the code handles both | 6 |
| 9 | docs/05 compares the amount with our table. Tax and what is left of the old month change it | The product's number only | 6 |
| 10 | docs/04 promises an email when a payment is confirmed late. No doc has such an email | Other words, no email | 6 |
| 11 | The banner: on Home (docs/01), on every screen (screens) | Every screen | 2 |
| 12 | Growth has 3 websites. `POST /api/bots` allows them, but `Owner.tsx` loads only the first, and setup turns away who has one. screens puts the switch in phase 4 | Decision 8 | 2 |
| 13 | Learning by itself every week or day is in planning.md and in `plans.auto_relearn`. No phase in build-plan has it | Decision 8: needs a place | 7 |
| 14 | The free AI: 480 answers a day (docs/02, planning), 360 (decisions, `limits.ts`) | 360 | 3, 7 |
| 15 | planning keeps about 90% of the price. That leaves out GST | About 75% | 7 |
| 16 | The fifth place in the menu becomes "More" once "Plan" exists (docs/01) | It stays Settings until Reports exist | 2 |
| 17 | docs/03 says that not every email has a bot. In the code `alerts.bot_id` must be there | It may be empty | 1 |
| 18 | Old chats go right after a smaller plan (screens), after the plan's days (docs/03) | Decision 6 | 1, 2 |
| 19 | docs/06 catches the way to Dodo in the browser. Our server asks Dodo first, so the browser never sees that | A stand-in for Dodo | 1, 6 |
| 20 | AGENTS.md, rule 4: a plan changes only from Dodo or `grant_beta`. The night must also end plans whose time is over | The night may only end a plan, never give one | 1 |
