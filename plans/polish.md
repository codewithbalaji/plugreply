# The polish phase: an owner gets through alone

Status: **Balaji said to build it on 26 Dec 2026. Parts 1, 2 and 3 are built and joined on `feat/polish`, but no browser test has run on them yet. Part 4 isn't in it** · Written 26 Dec 2026 · Comes after the welcome page, side by side with [sign-up](sign-up-and-welcome.md) and the new name (`plans/new-name.md`, on the branch `docs/close-phase-6`). Phases 7, 8 and 9 wait

**Goal:** the owner of a printing shop sets up the bot alone on a phone, sees each day what it brings, and never stands in front of a dead end.

**Done when:**

- [ ] One person who isn't technical goes from "What's your website address?" to the message for the website person, on a phone, and asks nobody anything. **You find that person and watch. Nobody has seen this yet:** we did the setup of both clients
- [ ] After setup, visitors can reach the business: the WhatsApp number or the email is in the chat, or the owner chose "Later"
- [ ] A wrong answer can be corrected in the place where the owner reads it
- [ ] Every screen has a way on or a way back, also when it breaks
- [ ] No button leads to "You can't do that yet"

**How I looked:** nearly every screen on a phone, some in dark and on a computer, from today's browser tests, plus the code of all 25 pages and what we saw on 26 Dec.

## The owner's way, and where we improve

```mermaid
flowchart TD
    A["Signs in,<br/>welcome page"] --> B["1. Types the<br/>website address"]
    B --> C["2. Business name,<br/>WhatsApp, colour"]
    C --> D["3. Who takes care of<br/>your website?"]
    D -- "Somebody else" --> E["Sends the steps<br/>on WhatsApp"]
    D -- "I do" --> F["Copies the line"]
    E --> G["Home: first steps"]
    F --> G
    G --> H["Asks 5 questions,<br/>corrects wrong answers"]
    H --> I["Bot is live"]
    I --> J["Home: this week, and<br/>what it couldn't answer"]
    J --> H
    K["Page breaks,<br/>or a question"] --> L["Try again, Home<br/>or Help"]
    L --> G

    classDef better fill:#FEF3C7,stroke:#B45309,color:#78350F
    class C,D,G,H,J,L better
```
Yellow: what this plan changes.

## Now: 12 improvements, the most needed first

Names in brackets are today's pictures or files. S = small, M = medium. Nothing here is big.

| # | What | Why | Size |
| --- | --- | --- | --- |
| **1** | **Setup asks for the WhatsApp number and the email for visitors.** In "How your bot answers" they move to the top | Setup never asks. They stand below "Topics to avoid" (`phone-rules`). On our own website 11 of 20 questions ended in "I'm not sure", with no way to reach us (beta-log) | M |
| **2** | **"Ask these 5 questions" on Try your bot, and "Correct this answer" there and in Chats** | One answer of business 1 was wrong, one of business 2 sounded like a promise that no accident will happen. In Chats, "Add an answer" shows only when the bot didn't know, **never under a wrong answer** (`chats/one/page.tsx`) | M |
| **3** | **Home: first steps until the bot is live, then the last 7 days** | A live Home shows no chat and no enquiry, only "Messages left" (`phone-home-live`). A new one shows two green buttons, and "Add to your website" stands above "Start learning" (`phone-home-question`). docs/01 describes this Home; it was never built | M |
| **4** | **A page that doesn't load repairs itself, or says what to do** | `/app/setup/look` came back empty once. The app has no error page at all. "Page not found" leads a signed-in owner to our front page ([more](#the-empty-page)) | M |
| **5** | **"Who takes care of your website?" comes first** when adding the bot | Now: a line of code, then Shopify steps for everybody. "Send on WhatsApp" comes one and a half screens later (`phone-setup-install`). For many owners it's the only button they need (my guess) | S |
| **6** | **Setup asks for the business name, and we guess it better** | A bot was called "Crane Rental Chennai Help": no part of the page title was like the address, so we took the first part (`read-html.ts`). Setup shows only "Bot name". But **visitors read the business name** when they leave their number, and the AI uses it | S |
| **7** | **A Help page with our contact** | In the app nobody can find our email. "Tell us what you think" shows only when a WhatsApp number is set (`phone-settings`) | S |
| **8** | **Say it honestly when the AI is used up** | With a contact in the bot, the visitor reads "I'm not sure about that", as if the bot didn't know. docs/01 says "I can't answer right now" (`fallback.ts` does something else). The owner sees nothing | S |
| **9** | **No buy button while nobody can buy** | On production "Choose Starter" ends in "You can't buy a plan yet" (`phone-plan`, `door.ts`) | S |
| **10** | **"Your bot" becomes a list, with a way back on each screen** | Five buttons in a heap, and "Look" says little (`phone-your-bot`). What it knows, Look, How it answers, Try and Add to website have no way back | S |
| **11** | **Setup says "Step 1 of 3" and which email you're in with** | Nobody knows how long it takes (`phone-setup`). A saved password opened another account, and nothing showed it. "Not you? Sign out" stands below | S |
| **12** | **"What it knows" gets short rows** | 40 pages are 8 phone screens. Each row repeats the business name, the whole address and "Learned" (`phone-knows`). Only problems need a label | S |

**What we take away:** design, bot name and welcome words leave setup and stay in Look; the bot's name follows the business name. The "Learned" labels, the second green button on Home and the buy buttons that don't work go.

## Decisions for Balaji

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Setup asks for WhatsApp and email. Must the owner fill in one? | **No, but we ask clearly.** "Later" is allowed, and Home reminds | Some don't want their number on the website. Our own sign-in email is never used without asking |
| 2 | Do the four designs leave setup? | **Yes.** Setup keeps business name, contact and colour | The form would get longer otherwise. "Classic" is a good start, and Look has the rest |
| 3 | Must the owner ask the 5 questions before going live? | **No, a first step on Home with a tick** | A lock would stop owners who send the line to somebody else |
| 4 | What stands on the Help page: email, WhatsApp or both? | **Email now. WhatsApp when you have a number for the business** | Everybody sees it. With your private number you get private calls. We promise no answering time |
| 5 | Visitors read "I can't answer right now. You can ask us directly." when the AI is used up? | **Yes.** Words that the owner wrote stay as they are | It's true, and the contact buttons stand below |
| 6 | Buy buttons away until real payments start? | **Yes, on production.** Instead: "Paid plans aren't open yet. Need more? Write to us." Dev keeps them for tests | You hear at once who wants to pay |

## The new screens on a phone

```text
 SETUP, STEP 2 OF 3           SETUP, STEP 3 OF 3           TRY YOUR BOT
+--------------------------+ +--------------------------+ +--------------------------+
| (logo)       Step 2 of 3 | | (logo)       Step 3 of 3 | | < Your bot               |
| Make it yours            | | Add it to your website   | | Try your bot             |
| [ Reading: 8 of 40     ] | | Who takes care of your   | | Ask these 5. Is every    |
| Business name            | | website?                 | | answer right?            |
| [ Kaveri Prints        ] | | [ Somebody else        ] | | [ What do you offer?   ] |
| Visitors see it.         | | [ I do it myself       ] | | [ What are your prices?] |
| How can visitors reach   | |--------------------------| | [ How can I contact    ] |
| you?                     | | Somebody else:           | | [ you?                 ] |
| WhatsApp [ 98765 43210 ] | | We write the message,    | | [ Are you open on      ] |
| Email    [             ] | | you send it.             | | [ Sunday?              ] |
| They see it when the bot | | [ Send on WhatsApp     ] | | [ Do you give a        ] |
| doesn't know.            | | [ Send by email        ] | | [ guarantee?           ] |
| Colour  (o)(o)(o)(o)     | |--------------------------| | +----------------------+ |
| [ preview of the chat  ] | | I do it myself:          | | | (the chat)           | |
| [        Next          ] | | Shopify WordPress Other  | | +----------------------+ |
|          Later           | | 1. Copy  2. Paste        | | Wrong or a promise you   |
+--------------------------+ |        I'll do it later  | | don't make?              |
                             +--------------------------+ | [ Correct this answer  ] |
                                                          +--------------------------+
 HOME, NEW                    HOME, LIVE                   HELP (/help)
+--------------------------+ +--------------------------+ +--------------------------+
| Kaveri Prints            | | Kaveri Prints     * Live | | Help                     |
| First steps              | | Last 7 days              | | How do I add the chat?   |
| [x] 40 pages learned     | |  12       3       2      | | An answer is wrong       |
| [ ] Ask it 5 questions > | | chats enquiries couldn't | | My website has changed   |
| [ ] Add your WhatsApp  > | |                 answer   | | Why does it say "I'm not |
| [ ] Add it to your     > | | It couldn't answer       | | sure"?                   |
|     website              | | "Do you print on cloth?" | | The chat isn't there     |
| Messages left: 100 of 100| | [ Add an answer ]        | | Take the chat away       |
|                          | | Messages left: 61 of 100 | | Still stuck? Write to us |
|                          | |                          | | (email)                  |
+--------------------------+ +--------------------------+ +--------------------------+
```

| Where | Words |
| --- | --- |
| Email in setup | A button fills in the sign-in email, as "How your bot answers" does today. Never by itself |
| "Correct this answer" | Opens today's box "Add an answer" with the last question filled in. "Your bot uses your answer first" stands there **only if a test shows that it's true** |
| Home, while the bot learns or couldn't | Today's card stands on top, with its one green button. The first steps come below |
| Home, nothing in 7 days | "No chats in the last 7 days." |
| Home, the AI failed | "Our AI wasn't available, so your bot couldn't answer 4 questions in the last 24 hours. Visitors saw your contact buttons." Without a contact: "Add your WhatsApp number, so they can reach you." |
| Error page | "This page didn't load. It's our mistake, not yours." [Try again] [Go to Home] [Help] |
| Page not found | "This page doesn't exist." [Open my account] [First page] |
| Your bot, the list | Try it: ask what visitors ask · What it knows: pages, PDFs, answers · How it answers: contact, topics, enquiries · Look: colour, logo, first words · Add to your website |

## Which pages exist, and which don't

| People expect | Today | We do |
| --- | --- | --- |
| Help and contact | Missing | 7 |
| Error page | Missing | 4 |
| Page not found | There, wrong way out | 4 |
| Loading | There: "One moment…" everywhere | Nothing |
| Account | Email, sign out, news. Password comes with sign-up. Deleting is on dev only and waits for the lawyer. Business name is in Look | 6. Another email: write to us |
| Refunds | Only sentences in the Terms | With real payments: Dodo needs it |
| What's new | Missing | Not now: nobody asked |

## The empty page

**What we know.** Cloudflare’s numbers for `plugreply-dashboard` on 26 Dec show **no run that was stopped for computing time**, and no error of ours (no 5xx). “Client disconnected” stands there 4 times, 3 of them around 14:20, when the page was empty, and “Network connection lost” once. So my first guess, the 10 ms of computing time on the free plan, was wrong.

**Likely cause, not proven:** the connection between the phone or computer and Cloudflare broke off while the page was on its way. The tool that runs our pages sends “200, all fine” first and the page after it, so a break in between leaves a good number and no page. The numbers can’t say who broke it off: a weak network, or a browser that loaded again because the page stayed empty. In the second case the break came after the empty page and explains nothing.

1. **As planned:** our Worker reads the page to its end before it sends anything. Is it empty, it asks once more. Still empty: a small page "This page didn't load" that loads again by itself, once, with a button. It writes one line in the log, without anything about the owner.
2. **What that can't do:** it helps when the page breaks off on our side. When the connection to the phone breaks off, as I now suspect, nothing of ours arrives any more. The owner has to load the page again.
3. **Paying wouldn't have helped:** Workers Paid ($5 a month) buys computing time, and that wasn't short. Seen again: write down the minute, the network and the browser, and look at the same numbers.

## Not now

| What | Why not |
| --- | --- |
| "Closed on Sunday" from "Monday to Saturday" | Mostly right. Changing the AI's instructions needs a full test round, which eats a day of free AI. The question about Sunday shows it to the owner |
| Finding promises on a website by ourselves | Needs AI for each page. The question about a guarantee catches the usual one |
| Setup's tick that was there already | The code always starts with an empty box, and no picture shows another. Pull request 1 adds a test that it stays empty when the address is filled in |
| Learning goes on by itself after the free AI was used up | Rare so far, and it would take the next day's free AI from visitors. The owner reads "Please try again tomorrow" |
| Look is 4 phone screens long; plan cards are long | Seldom opened. The plan cards change with the discount |
| Reports, alerts, Hindi and Tamil words in the window, talk to a person | Phase 7, skipped by you |
| Help videos, WordPress plugin, Shopify pages | Phase 8 and own plans. The first owner who needs one decides |
| The thin light strip in a long Friendly chat, titles in the browser's tab, the 4 `shortcut:` notes in the code | Nobody is stuck because of them |
| The chat window itself | Looked at in all four designs: it's clear and finished. Only the words of 8 change |

## The work: four small pull requests

1, 2 and 3 are built side by side from `main`, once the welcome page is merged. **4 waits for sign-up and the new name,** because all three change Settings.

| Pull request | Points | Its files (nobody else's) | Tests |
| --- | --- | --- | --- |
| **1** `feat/setup-polish` | 1, 5, 6, 11 | `app/app/setup/**`, `bot/look/LookForm.tsx` and `saved.ts`, `bot/rules/RulesForm.tsx`, `components/Install.tsx`, `workers/learn/src/read-html.ts` and `discover.ts` | Vitest: number and email are saved with the look, half a failure keeps what was typed; the name comes from the website's own name tag, else a title like the address, else the address. Playwright: setup on a phone, with "Somebody else" and with "I do it myself" |
| **2** `feat/check-answers` | 2, 8 (visitor) | `bot/try/**`, `chats/one/**`, `apps/widget/window/main.tsx`, `apps/widget/messages.ts`, `workers/chat-api/src/fallback.ts` | Vitest: a tapped question is asked only in a try-out, **never on a real website**; right words for each reason, the owner's own words stay. Playwright: ask, correct, ask again. By hand on dev: does a typed answer win over a page that says something else? |
| **3** `feat/home-polish` | 3, 8 (owner), 10, 12 | `(menu)/page.tsx`, `components/Live.tsx`, `bot/page.tsx`, a new `bot/layout.tsx` for the way back, `bot/knows/Pages.tsx` | Vitest: each first step, no chats, no internet, AI failed. The numbers leave out the owner's own try-outs. Playwright: numbers are the same as in Chats and Enquiries |
| **4** `feat/way-out` | 4, 7, 9 | `error.tsx`, `global-error.tsx`, `not-found.tsx`, `/help`, `worker/index.ts`, Settings, `plan/page.tsx`, `env.ts` and the deploy file for one new setting | Vitest: empty once, empty twice, a whole page, never a loop. Playwright: a screen that breaks shows the way out; Help without signing in |

- **For all:** docs/06 "Done means": phone, dark mode, 48 px, plain words, docs 01 and 04 and `screens.md` in the same pull request. No migration: the numbers come from tables that owners may read already. A fresh agent tries to break each one.
- **One test changes on purpose:** `answer.test.ts` holds today's "I'm not sure" for a used-up AI. With your yes to decision 5 it holds the new words.

| At the same time | Changes these files | So |
| --- | --- | --- |
| New name, first part (`feat/two-addresses`, built) | `worker/index.ts`, `wrangler.jsonc` | Merged before 4 |
| New name, second part (`feat/bellreply`) | Settings, `layout.tsx`, `learning-words.ts`, `en.json`, `PlanCards.tsx`, sign-in, Privacy, Terms, emails, docs | 1 to 3 touch none of them but the docs. Whoever merges later takes `main` in first. New words with our name in them: only on Help, so 4 comes after |
| Sign-up (`feat/sign-up`) | Sign-in, `/signup`, Settings, `worker/security.ts` | 4 comes after |
| Sales page (its own session) | `/`, maybe "Questions" | We leave `/` alone. It can link to `/help` |
| Real payments with a discount (last) | Plan and billing, refund page | It brings the buy buttons back |

## Costs and risks

**₹0.** No new service, no new dependency. The 5 questions use the owner's own daily limit and our free AI: about 5 of 360 answers a day for each new owner.

- **A number on the website by mistake.** The field says that visitors see it, and it's never filled in from the welcome page.
- **Reading the page to its end costs computing time,** and the free plan has only 10 ms. We measure on dev before and after; if it's clearly more, only the error page stays.
- **Fewer choices in setup:** somebody misses the designs. "You can change more in Look" stands there.

## What I don't know

- Why the page was empty. It wasn't computing time. A broken connection fits the numbers, but nobody saw it happen.
- If a typed answer always wins over a page that says the opposite. For business 1 it did, three times.
- Which kind of website most owners have, and how many have a website person.
- What I couldn't see: Chats and Enquiries **with** entries (today's pictures show them empty), the welcome and waiting screens (only their code), the error of a real iPhone, and anything on production.
