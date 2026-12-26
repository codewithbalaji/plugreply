# Deleting a bot, and deleting an account

Status: **approved by Balaji on 25 Dec 2026. Pull request 1 is built on `feat/delete-account`, for dev only (its buttons need `NEXT_PUBLIC_DELETING=on` in the build); pull request 2 waits for the answer to the law question** ([below](#questions-for-the-lawyer)) · Written 25 Dec 2026 · Part E of [phase 6](phase-6-free-beta.md)

**Goal:** an owner can delete the bot or the whole account alone, on a phone. The chat is off the website within a minute, nobody goes on paying, and we keep only what we may.

**Done when:**

- [ ] The button is gone from a real website within a minute, for a deleted bot and for a deleted account
- [ ] A paid plan has ended at Dodo before the account counts as deleted. When Dodo doesn't answer, nothing is deleted
- [ ] An owner who signs in within 7 days gets the account back with one tap
- [ ] After the clean-up, a test finds no row and no file of that account, except what the lawyer allowed
- [ ] The privacy page says what stays, and for how long

## Decisions for Balaji

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Can an owner undo deleting the account? | **Yes, for 7 days.** Everything is hidden at once and deleted after that. The other way: delete at once, no way back | It saves an owner who pressed by mistake, or whose phone somebody else used. It also stops a trick: delete, sign up again, get 100 new messages the same day |
| 2 | Can an owner undo deleting a bot? | **No** | Free allows one bot. An old one waiting to come back would be in the way of the new one |
| 3 | When does a paid plan end? | **At once, with no money back.** The box says so first. The other way: let it run to the end of the paid month | A deleted account can't use the plan. It fits your rule "no money back for part of a month" |
| 4 | How does the owner confirm? | Type the word **delete**. Big or small letters, both count | A tap can happen by accident, a typed word can't. One box for both |
| 5 | May I build the first part before the lawyer answers? | **Yes, pull request 1:** hiding, ending the plan, undo. It runs on dev only. The deleting at night (pull request 2) waits, and real owners get the buttons with it | The answer can change what we delete, and deleted is deleted. Without the night, our own words "after 7 days we delete" would be false |
| 6 | Keep the owner's yes also when only the bot is deleted? | Yes, in the same way, if the lawyer agrees | You decided it on 23 Dec for accounts only. The website was read in both cases |

## The flow in one picture

```mermaid
flowchart TD
    A["Owner presses Delete<br/>and types the word"] --> B{"Bot or<br/>account?"}
    B -- "Bot" --> C["Hidden at once.<br/>What it learned is deleted"]
    B -- "Account" --> D{"Paid plan?"}
    D -- "Yes" --> E{"Did Dodo<br/>end it?"}
    E -- "No, or no answer" --> F["Nothing is deleted.<br/>Please try again"]
    E -- "Yes" --> G["All is hidden at once.<br/>Email to the owner"]
    D -- "No" --> G
    C --> H["Button gone from the<br/>website within a minute"]
    G --> H
    H -- "Bot: after a day" --> K["At night: chats, enquiries<br/>and files are deleted"]
    H -- "Account: 7 days" --> I{"Owner signs in and<br/>presses Keep?"}
    I -- "Yes" --> J["All is back. A paid plan<br/>is now the Free plan"]
    I -- "No" --> K
    K --> L["Account only: the sign-in<br/>is deleted last"]
    K --> M["The owner's yes stays<br/>for 12 months, if the<br/>lawyer says we may"]
```

## What the owner sees

At the bottom of Your bot, "Delete this bot" opens this box:

> **Delete your bot?**<br>
> The chat leaves your website within a minute. What your bot learned, its chats and its enquiries are deleted. You can't get them back.<br>
> Want to keep your enquiries? **Download them first.** Your plan stays, and used messages stay used.<br>
> To go on, type: delete · [Keep my bot] [Delete bot]

Then the first setup screen, with: "Your bot is deleted. You can take our line out of your website. If it stays there, it does nothing."

At the bottom of Settings, "Delete my account" opens this one:

> **Delete your account?**<br>
> Your bot leaves your website within a minute. After 7 days we delete your bot, chats, enquiries and your sign-in. Until then you can sign in and change your mind.<br>
> *With a paid plan:* Your Starter plan ends now. You won't pay again, and there is no money back for the rest of the month.<br>
> Want to keep your enquiries? **Download them first.**<br>
> To go on, type: delete · [Keep my account] [Delete account]

| When | Words |
| --- | --- |
| Deleted, and at each sign-in for 7 days. Nothing else opens | **"Your account will be deleted after 8 January."** "Your bot is off your website. Changed your mind?" [Keep my account] [Sign out everywhere] |
| Kept | "Your account is back. Your bot shows on your website again within a minute." After a paid plan also: "You're on the Free plan now." |
| Dodo doesn't answer | "We couldn't end your plan, so we deleted nothing. Please try again in a few minutes." |
| A payment is on its way | "A payment was started and isn't finished yet, so we deleted nothing. Please try again in 30 minutes. With UPI it can take up to 3 days." |
| The plan has ended, but our database failed | "Your plan has ended, but we couldn't delete your account. Please try again." |
| Email, at once | "Your BellReply account will be deleted after 8 January. If this wasn't you, sign in and press Keep my account." |
| A visitor in the middle of a chat | An answer being written still arrives. After that: "This chat isn't available right now." (there today) |

**Also needed:** an owner without a bot can open only the first setup screen today, so neither Settings nor Plan. Without a change, somebody who deleted the bot couldn't cancel the plan or delete the account. Both open without a bot, and the setup screen gets a link to Settings.

## How it works

**Two steps for both: hide at once, delete at night.** Deleting a year of chats in one go could take longer than the 8 seconds the database gives one request. And a bot's chats and learning runs must stay for 24 hours, because the day's limits count them. Else deleting the bot would give free AI again.

**Pull request 1, `feat/delete-account`** (after A and D, with a migration newer than theirs)

- **Database:** `bots.deleted_at` is new; `accounts.deleted_at` exists. `delete_bot` hides the bot, stops its learning run, deletes its pages, PDFs and answers (so their places in the plan are free), puts the names of PDF files on `removed_files`, and drops its waiting emails. `delete_account` only hides, stops the runs and writes the email (`account_deleted`, the only kind that goes out for a hidden account). `keep_account` undoes that within the 7 days, and drops the email if it still waits.
- **Who must look at `bots.deleted_at`:** `resolve_bot`, `lock_account`, `bots_enforce_limits`, and the two rules for reading and changing bots. Most other functions pass through `lock_account`.
- **Doors and screens:** `DELETE /api/bots/:botId`, `POST /api/account/delete`, `POST /api/account/keep`. `ownAccount` and the doors for paying must refuse a deleted account. Today they wouldn't, so it could buy a plan. Screens: one box for both, in `components/`; the "will be deleted" screen in `OwnerGate`.

**Ending the plan at Dodo.** The door for deleting does steps 1 to 4, in this order:

1. No customer number at Dodo (Free and beta): go to step 4.
2. Close an open payment page. Ask Dodo, not our database, for all plans of this customer. Money on its way: stop.
3. End each plan that isn't over (`endNow`, as Cancel does for an unpaid plan). [Dodo's docs](https://docs.dodopayments.com/developer-resources/ondemand-subscriptions) say that no charge can come after that; they say it for another kind of plan, so we try ours in test mode. Any error or no answer: stop, nothing is deleted. Trying again is safe.
4. `delete_account`. It doesn't touch the plan. That still changes only through Dodo's message, `grant_beta` or the night.
5. **A safety net, for money that comes after all:** when Dodo sends a message about a running plan of a deleted account, our webhook ends that plan at Dodo and logs `paid_after_delete`. You pay it back by hand. The night doesn't delete an account while one of its plans isn't over, and the morning email counts such accounts.

- **The button.** Our chat server keeps a bot's look for 60 seconds, the visitor's browser included. So it is gone within a minute, and at once for questions. **Two exceptions:** a page that is open already keeps its button until it loads again, and while our database is down an old look can show for up to an hour. In both cases the chat doesn't answer.
- **A bot that is learning.** The run is cancelled. Messages still waiting in the queue find no run or no page, and end. This is how "change the website" works today.

**Pull request 2, `feat/delete-at-night`** (after the lawyer's answer)

- The night asks `due_deletions` once: bots after 24 hours, accounts after their 7 days are fully over. It puts one message for each in the learning queue. That is 2 outside calls. **A must leave room for them** (47 of 50 are used now).
- Each message is a run of its own with its own 50 calls: at most 20 steps of 200 chats, then enquiries, then files, then the rows. About 30 calls. For an account the sign-in goes last, and takes with it what is left. If something fails or doesn't fit, the next night goes on.
- **A big account:** 4,000 chats a night. A Growth account with one chat for each of its 6,000 messages a month has 72,000 after a year: 18 nights, so day 25. That is inside the 30 days that docs/05 promises. The computing time isn't measured. The morning email counts deletions that wait for more than 20 days.

## The same email again

| When | What happens |
| --- | --- |
| Deletes the bot, makes a new one | One bot on Free, as before. The used messages, the day's AI answers and the 10 learning runs a day still count. The new bot needs a new line on the website |
| Within the 7 days | The same account, with "Keep my account". No new month. A beta offer is still there, a paid plan isn't |
| Later | A new, empty account on Free with a new month. The bot was off for over a week and needs a new line on the website, so I wouldn't guard against that: it would mean keeping the email. In the beta you must invite the owner again |

## Every place where data lies

| Place | What happens | Gone after |
| --- | --- | --- |
| Pages, PDFs, answers and their pieces | Bot: deleted at once. Account: hidden, then at night | At once, or about day 8 |
| Bot (name, look, rules with the WhatsApp number), chats, enquiries, learning runs, emails about the bot | Hidden at once, then at night | 1 to 2 days, or about day 8. A big account later |
| Account, used messages, milestones, emails about the account | Deleting only a bot: they stay. Account: hidden, then at night | About day 8 |
| Sign-in: email, name, link to Google | Works for the 7 days, deleted last. **Not checked:** Supabase's own list of sign-ins can hold the email too | About day 8 |
| PDF files | Bot: on the list `removed_files`, next night. Account: the folder is emptied | 1 day, or about day 8 |
| Logos | The bot's folder is emptied. **Cloudflare can keep a copy for a year;** I shorten that to 30 days. Nobody can guess the address | Up to 30 days more. A visitor's own browser: up to a year |
| Our numbers of the plan and customer at Dodo | With the account. Dodo's message numbers have no name in them and stay | About day 8 |
| **The owner's yes** (website, date, account number; no name, no email) | Moves to a table of its own, that only our server can read. The night deletes old ones | **12 months, if the lawyer agrees** |
| Our logs at Cloudflare: bot and account numbers | Run out | 7 days |
| Backups at GitHub, locked | Run out | 14 more days: about day 22, for that biggest account day 39 |
| Dodo: name, email, bills | **Stays at Dodo.** Dodo is the seller. I found no way in its docs to delete a customer | Dodo decides |
| Resend: the emails we sent | Stays there for a time. **I haven't checked how long** | Resend decides |
| Downloads, WhatsApp with you, beta notes; a random number in a visitor's browser | Not in our hands, or by hand | |

**After bringing a backup back:** what was marked before the backup is still marked, and the night deletes it again. What was marked later is back, also on the website. So the steps in docs/07 get one more: look in the logs for `bot_deleted` and `account_deleted` since the backup, and mark those again before the website goes live. The logs reach back 7 days. A single chat or enquiry that an owner deleted since then also comes back, and we can't know which.

## Questions for the lawyer

I am not a lawyer. This is what I read, not what the law means.

1. **Must we keep data for a year, even after somebody deletes the account?** A copy of the Rules says in rule 8(3) that personal data and logs are kept "for a minimum period of one year", and its example is about a deleted account. Does that count for a small service like ours? For which data: email, chats, enquiries, logs? From which day? **This can turn the plan around,** and it also touches what runs today: chats on Free go after 14 days.
2. May we keep the owner's yes ("I may use this website for my bot") for 12 months after deletion, in case the website complains? Is 12 months right? Is it the same when only the bot is deleted?
3. We would keep the website's address, the date and an account number, without a name or email. Is that still personal data, when the address is a person's name? Does it prove anything, if it doesn't say who said yes? Should we keep the email with it, or may we not?
4. What must the owner read about this, and where: in the box, on the privacy page, or both?
5. Visitors' chats and enquiries belong to the business, and we hold them for it. Is it right that they go about 8 days after the owner deletes the account, and are in locked backups for 14 more days? Must anybody tell the visitors?
6. Dodo sells our plans and keeps the bills. Must we keep something about payments too?

**Official texts:** [the Act of 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf) (sections 6, 8(7), 12, 17) and [the Rules of 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf) (rules 6, 8, seventh schedule). The [government's summary](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf) names both links, and says that requests to erase are answered within 90 days. **What I couldn't open:** both official files refused my program. I read the Act as the [bill brought to parliament](https://prsindia.org/files/bills_acts/bills_parliament/2023/Digital%20Personal%20Data%20Protection%20Bill,%202023.pdf), and rule 8 on [a lawyer's website](https://www.dpdpa.com/dpdparules/rule8.html), which says it isn't official. So the lawyer must check the wording too. Our docs say that the main duties start on 13 May 2027.

**Without an answer:** pull request 1 can be built and tried on dev. The buttons show on production only together with pull request 2. A beta owner who wants to leave before that tells you, and you pause the bot by hand.

## Tests

- **Database:** two businesses, and one can't delete the other's bot; the limits after deleting a bot (messages, day's AI, runs, one bot); a run and a late page message; keeping on day 7 and after it; steps that stop halfway; two nights at once; an account whose plan isn't over; a bot with 2,000 pages deleted in under 2 seconds on GitHub's computer.
- **Nothing forgotten:** one test goes through **every** table with an `account_id` and finds no row left. A new table that somebody forgets makes it fail.
- **Doors, with the stand-in for Dodo:** no answer, an answer that got lost, two plans, an open payment page, money on its way, a payment after deleting; a deleted account can't buy.
- **Browser, on GitHub:** both boxes and the 7-day screen on phone and computer, light and dark; a wrong word; keeping; Settings without a bot.
- **By hand on dev:** delete a bot that is on a website and look at the clock; delete an account with a plan in Dodo's test mode, then look at Dodo.
- **Not tested:** real money, and a year of real chats.

## Risks

| Risk | What we do |
| --- | --- |
| The lawyer says we must keep more, or doesn't answer | Pull request 2 isn't built before that. No answer also holds up the list "Before the first real shop" |
| Deleting 2,000 pages at once is too slow | The test shows it. Then they go at night too, and four counts must leave them out |
| Somebody deletes the account from the owner's open phone | Email at once, and 7 days. **For a bot there is no way back** |

## Not in this plan, and the docs

- Downloading everything (`GET /api/account/export` in docs/04), and a file with the chats. Enquiries can be downloaded today
- Old learning runs, sent emails and Dodo's message numbers of accounts that stay: docs/03 names days for them, and nothing deletes them yet
- **Docs that change with it:** 02, 03, 05, 07, screens.md, the privacy page, the decisions. And docs/04, which says that the owner is signed out and the bots are paused. Here the 7-day screen shows instead, and hiding is enough
