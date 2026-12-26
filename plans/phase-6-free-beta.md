# Phase 6: free beta with 3 to 5 real businesses

Status: **closed by Balaji on 26 Dec 2026**, with open points · Approved on 25 Dec 2026, with four changes ([below](#what-balaji-changed)) · Written 25 Dec 2026 · Comes after [plans and billing](phase-5-plans-and-billing.md)

**How it ended:** production runs, and one of the two clients' websites has the chat. The other one waits for a second look at a safety question, planned for 27 Dec 2026. No owner set it up alone, and the remaining tests were skipped. What was reached, skipped and is still open: [the build plan](../docs/build-plan.md#how-phase-6-ended). The text below is the plan as it was, so its empty boxes aren't up to date.

**Goal:** real owners put BellReply on their own websites without our help, and we learn what confuses them, before anybody pays.

This phase has two halves. First we make it safe for real visitors: the list [Before the first real shop](../docs/build-plan.md#before-the-first-real-shop). Then we invite businesses, one first, and watch.

**Done when:**

- [ ] Every point of "Before the first real shop" has a tick, or Balaji wrote down why it can wait
- [ ] Production runs with its own database, address and keys. A backup was brought back once, and the bot answered from it
- [ ] A new enquiry reaches the owner by email within 1 minute, on production
- [ ] Balaji gets one email each morning that says if all is well
- [ ] **At least 3 owners do everything inside BellReply without asking for help, and keep the bot on their website for 2 weeks.** Whoever looks after the website's code adds the button. Our own website is the rehearsal and doesn't count

## What Balaji changed

Balaji said yes on 25 Dec 2026, with these four changes. Where the text below says something else, this list wins.

1. **No domain now** (decision 2). Production takes `old-name.bkads.in` and `chat.old-name.bkads.in`. Dev moves to `dev.old-name.bkads.in` and `chat-dev.old-name.bkads.in`. Buying our own `.com` address later means changing the line on every website.
2. **No WordPress plugin now.** None of the first three websites uses WordPress. Part B waits for the first owner who does.
3. **The first three websites are made with Next.js,** and we can change their code. The first one is our own (`bkads.in`), as a rehearsal. The other two are real businesses, one after the other. **One more real business is missing** for the goal of three.
4. **Our button can sit higher.** Both real businesses have a WhatsApp button or a contact bar in the same corner. The line on the website gets an optional height (part A).

Still open: the WhatsApp number that owners may see. The button "Tell us what you think" stays hidden until it is there.

**On 26 Dec 2026 Balaji closed the open checks.** The two other websites belong to our own clients, so we set them up ourselves, and the goal “3 owners alone” is dropped. The remaining tests are skipped, and the privacy page is written from our own research. The exact words are in [the decisions](../docs/decisions/how-we-work.md). Phase 6 is done when both clients’ websites have the chat, and the privacy page and terms have no gaps.

### Names that several parts use

| Name | What it is | Made by | Set by |
| --- | --- | --- | --- |
| `new_enquiry` | The new `kind` in `alerts` | A | |
| `MORNING_EMAIL_TO` | Secret of the learning Worker: who gets the morning email. Not set: no email, and one log line says so | A | Balaji, with `wrangler secret put` |
| `NEXT_PUBLIC_FEEDBACK_WHATSAPP` | Number for "Tell us what you think", digits only with the country code. Empty: no button | A | C, from the GitHub variable `FEEDBACK_WHATSAPP` |
| `data-bottom` | On our line on a website: how many pixels our button sits above the bottom edge | A | Whoever adds the line |
| `/privacy`, `/terms` | Pages of the dashboard, open to everybody | A | |
| `dev`, `prod` | The two environments in each `wrangler.jsonc`. Workers of `prod` have names without a suffix | C | |

## Decisions for Balaji

All answered on 25 Dec 2026: yes, but 2 as above.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Do the first businesses use dev or production? | **Production.** Only owners you invite can sign in there | On dev every merge goes live at once, and tests run there. The docs say both. With open sign-up, strangers would use up the free AI |
| 2 | Buy our own `.com` address now? **This costs money** | Yes, before the first website gets our button. I guess ₹1,000 to ₹1,500 a year. I haven't looked up the price, or whether the name is still free | Every website keeps our address in its page, and changing it later means asking each owner. **Free way:** production on another `bkads.in` address, which you must then keep for as long as any website uses it |
| 3 | Pay $5 a month for Cloudflare (Workers Paid)? **This costs money** | First measure 100 answers. If they don't pass, pay, and stop the unfinished work on `fix/lighter-answers`. **I expect that they don't pass** | The free plan allows 10 ms for an answer. Four of the five we measured took 11 to 20. Our three free ideas save perhaps 15 to 30%, which isn't enough for 20 ms. Learning a page is over 10 too |
| 4 | Whom do we invite first? | One business, then 2 to 4 more after a quiet week. **None on Shopify yet, and no clinic or coaching centre** until someone who knows the law has answered | Cloudflare still keeps us out of Shopify shops after about 45 pages. At a clinic people write about their health, and at a coaching centre many are under 18. This changes build-plan, which names both |
| 5 | Which plan do they get? | Starter, free for 3 months. Growth only for a website with more than 500 pages. You can make it longer at any time | Growth allows 300 answers a day, and all businesses share about 360. One busy shop would silence the others. The docs say Growth |
| 6 | An email for each new enquiry, already now? | Yes. At most 5 a day for each bot, and the fifth says that more may be waiting. No name or phone number in the email | An owner who doesn't look for two days loses the customer, and then the bot looks useless. All our emails together may be 50 a day |
| 7 | How do owners tell us what they think? | A button "Tell us what you think" that opens WhatsApp to you. No form, nothing saved | Owners write on WhatsApp anyway, and you can answer at once. I need a number that owners may see |
| 8 | How do we notice problems? | A free watcher (UptimeRobot) looks every 5 minutes. One email to you each morning. Cloudflare's own logs, kept for 7 days. **No** error tracker, and no screen `/app/ops` | Enough for 5 businesses. The screen is planned in docs/07 and would be a piece of work of its own |
| 9 | Where do backups go? | Each night, locked with a key that only you have, stored at GitHub for 14 days | It's free and not at Supabase, so one lost account doesn't take both. R2 needs a checkout. A deleted chat stays in the backups for up to 14 days, and the privacy page says so |
| 10 | May we read the visitors' chats? | Yes, for the beta, when the owner said yes in writing. No enquiries, so no names or numbers from the form | Without it we can't see wrong answers. The privacy page says it too |
| 11 | Start the full test of the AI (Gemma 4) now? | Yes | It needs your word. It uses about 60% of one day's free AI. **You then need people who read Hindi and Tamil,** and finding them takes time |

**What it costs:** ₹0 if you say no to 2 and 3. Somebody who knows the law may want money too. With both, about $5 a month and the domain. If all 5 businesses use Starter to its last answer every day, that is 750 answers. The 390 above the free ones would cost about $0.12 a day more.

## The flow in one picture

```mermaid
flowchart TD
    A["We make it ready:<br/>safe, fast, seen working"] --> B{"Is every point<br/>on the list done?"}
    B -- "No" --> A
    B -- "Yes" --> C["Balaji invites<br/>one business"]
    C --> D["The owner sets it up alone.<br/>Balaji watches and<br/>notes each question"]
    D --> E["The chat is on<br/>the owner's website"]
    E --> F["Visitors ask,<br/>the bot answers"]
    F -- "Visitor leaves details" --> G["Email to the owner"]
    F --> H["Each morning Balaji<br/>gets one email"]
    H --> I{"A wrong or<br/>missing answer?"}
    I -- "Yes" --> J["Add an answer,<br/>or fix the cause"]
    J --> F
    I -- "Harmful" --> K["Pause the bot<br/>and call the owner"]
    K --> J
    I -- "No, for a week" --> L["Invite 2 to 4 more"]
    L --> D
    I -- "No, for 2 weeks,<br/>3 owners" --> M["Phase 6 is done"]
```

## What the owner sees

| Where | Today | After |
| --- | --- | --- |
| Front page | "We're still building it. Create your free account now." | "By invitation for now." |
| Sign-in with an email we didn't invite | | "BellReply is by invitation for now." and how to ask for one |
| Add to your website, WordPress | WPCode, and a line to paste | "Download our plugin", then "Paste this key". WPCode stays under "More options" |
| WordPress, Settings, BellReply | | One box for the key, Save, and one line: "Your chat is on this website", "This key isn't right", or "This key belongs to another website" |
| New email | | "You have a new enquiry", with a button to Enquiries |
| Settings | Plan, email, sign out | Also "Tell us what you think", "Privacy" and "Terms", and later "Delete my account" |
| Chat window (visitors) | "AI answers. Check important details…" | The same, with a link "Privacy" |

## What is there, and what is missing

| There | Missing |
| --- | --- |
| `grant_beta`, and an end that is announced | Someone who may use it: the first business |
| Emails that go out once, with a limit for the day (`alerts`) | The kind for a new enquiry, and the morning email |
| A deploy to dev, with a check that it is live | The same for production, by hand, with a backup first |
| A test with a real WordPress and WooCommerce (`woocommerce.yml`) | Our own plugin in it |
| `GET /api/v1/health` | `?deep=1`, which docs/04 describes, but the code doesn't have |
| `bots.status = 'paused'`, which takes the button away within a minute | |
| `accounts.deleted_at`, read by the functions | Everything that sets it, and the clean-up after it |
| | Privacy page, terms, page check, backups |

## The work

**Four pull requests now (B waits), side by side.** So far each merge cost about 27 of GitHub's free minutes. About 1,230 of 2,000 are used this month, and they start again on 1 January. So four are fine, each pushed once, after a fresh agent has tried to break it. I ask before every push and merge.

| Pull request | What is in it | Starts |
| --- | --- | --- |
| **A** `feat/first-shop` | Enquiry email, morning email, "Tell us what you think", privacy page and terms, the link in the chat | Now |
| **B** `feat/wordpress-plugin` | The plugin, its download, the steps on the screen, its test | **Set aside** until the first WordPress owner |
| **C** `ci/production` | Settings for production, its deploy, backups, the deep health check, by invitation only | Now |
| **D** `feat/page-check` | The check for notes to an AI in a page | After its own small plan, which I write now |
| **E** `feat/delete-account` | Deleting a bot or an account | After its own small plan. The law question comes first |

A, D and E change the database. They merge in this order: A, D, E.

**No code, side by side with these:** the full test of Gemma 4, the 100 answers, the hand checks, the accounts for production.

### A. What the first shop needs

- **Enquiry email:** `save_lead` writes one row to `alerts` in the same step (kind `new_enquiry`). At most 5 a day for each bot, counted in the database. The row has only ids. The chat Worker puts it in the queue at once, as for "Your bot is live". Starter and Growth only.
- **Morning email:** the nightly job (3:00) sends it to one address, kept as a secret at Cloudflare. One new function gives the numbers of the last 24 hours: chats, answers, "doesn't know", answers by the AI out of about 360, new enquiries, pages that failed, emails that failed, size of the database out of 500 MB. **Only numbers, no text and no names.** No email in the morning also means something: the night didn't run.
- **Reading the chats:** one function that you run by hand in Supabase, as with `grant_beta`. It shows yesterday's questions and answers of the beta businesses, the ones the bot couldn't answer first. No enquiries. But a visitor can type a phone number into the chat itself, and then we see it: the privacy page says so.
- The night may make 50 outside calls and uses up to 47. One round less for old files makes room.
- **The height of our button:** `data-bottom="96"` on our line lifts the button, its greeting and the open window's edge on a computer. From 0 to 200, anything else counts as not given. On phones the open window fills the screen as before.
- **Privacy page and terms:** I write a draft in plain words from what the code really does. It names the 14, 90 or 365 days, the 30 days after a smaller plan, the 14 days in backups, that an AI at Cloudflare writes the answers, and that we read chats in the beta. **I am not a lawyer:** someone who is must read it.

### B. The WordPress plugin (set aside)

- One small PHP file and one that cleans up when the plugin is deleted, in `apps/wordpress`. It saves the key and prints our one line in the footer. Nothing else: no visitor data, no adverts, no update of its own.
- On Save it asks our chat server once if this key belongs to this website. The door is there already (`/api/v1/config`). If our server doesn't answer, the key is saved all the same.
- **That door also sends "Your bot is live".** A question from the plugin must not count as a visitor, or the owner gets that email before the chat is on the website. So the plugin says who it is, and our server then skips that step.
- Only an administrator can change it, and the key must look like a key, so nobody can put code in the footer through it.
- Each deploy makes the zip with the right address inside. Owners download it from BellReply.
- `woocommerce.yml` gets a second run with our plugin in place of WPCode, and with a wrong key.
- **Known limit:** a website with a cache can show the button late. The plugin says so after Save. WordPress.com needs a plan that allows plugins.

### C. Production

- **Addresses:** production takes `old-name.bkads.in`, dev moves first. Dev must work at its new address before it gives the old one away.
- The same three Workers with names without `-dev`, a second Supabase project, own keys for everything.
- `deploy-prod.yml` runs only by hand, and you type `prod`. Backup, database, Workers, check. When the check fails, the Workers go back to the version before.
- `backup.yml`, each night: the whole database, locked with [age](https://github.com/FiloSottile/age). The key to open it is only with you. **If you lose it, the backups are worthless.** Logos aren't in it: an owner would have to upload the logo again.
- **We bring one back** into an empty database on GitHub's computer and compare the counts. That proves it before the first business comes.
- **Room at GitHub:** 1.6 GB of test pictures lie there now, and 500 MB are free. They stay 7 days; I make it 2.
- **By invitation:** sign-ups are off at Supabase on production, and you add each owner's email by hand. Both ways to sign in, by email and with Google, are tested with an invited and a strange address.
- **Nobody can buy** on production: the keys for Dodo aren't there, and the screen says so already.

### D. The page check

Three of 32 attacks still work: a note in a page's text gave visitors a false phone number, a false email, and "the shop has shut down". Its own plan, `plans/page-check.md`, says how we find such notes when a page is learned, what the owner sees, and what it costs in free AI. After it, the short test with all 32 attacks runs again. The bot's instructions stay as they are.

### E. Deleting a bot or an account

Its own plan, `plans/delete-account.md`. Deleting also has to end a plan at Dodo, take the files away, and keep the owner's yes for 12 months, if the law allows that.

## Every point of the list, and who does it

| Point | Who | How |
| --- | --- | --- |
| Computing time of an answer, and 100 answers on dev | Agent, then **you** (decision 3) | `measure.mjs`, on another day than the full test |
| Computing time of learning | The same decision | Workers Paid ends both; without it, smaller steps |
| Page check | D | |
| Full round of Gemma 4 | Agent, on **your word** | Decision 11 |
| Reading the Hindi and Tamil answers | **You find two people** | I make a sheet: question, answer, right or wrong |
| Hindi in English letters | **You**, after the round | Finds the right page for 5 of 12 today |
| Button on a Shopify test shop | **You** make the free Partner account, then an agent | The button only. Reading Shopify pages stays set aside (decision 4) |
| Over 20 messages a minute; Lighthouse; first answer within 5 minutes; "Your bot is ready" email | Agent, on dev | The email goes to you |
| Enquiry file in Excel and Google Sheets, with a Hindi and a Tamil name | **You** | 5 minutes |
| Real iPhone, large letters, screen reader; Firefox | **You**, or a friend with an iPhone; Firefox: agent | I give you a list of 10 things to try |
| Old chats deleted at night | Agent reads the log | The first real ones are due around 7 January |
| Privacy page and its link | A | |
| Deleting a bot or an account | E | |
| Law questions | **You** find someone | Below |
| Enquiry emails | Decision 6, A | |
| Our own domain | Decision 2 | |
| Hidden test page off `bkads.in` | **You**, or an agent if you tell me where it is | Last, because tests use it |

## Running the beta

1. **You** choose the business and get a written yes: reading its website, reading its chats, free until a date, and "this is a test, answers can be wrong". I write the message for you.
2. The owner gets the invitation and sets it up **alone**, while you watch on a call. Don't help. Note each pause, each question, and each word they didn't understand.
3. I ask the bot 20 questions about this business. Only when none of the answers is harmful does the button go on the website.
4. **Each morning:** the email, then the chats of the day. Wrong or missing: add an answer, or fix the cause and add the question to our test.
5. **After a week,** ask the owner:
   - What did you expect it to do that it didn't do?
   - Which answer were you unhappy with?
   - Did a customer say something about it?
   - When did you last open BellReply, and why?
   - What was the hardest part of the setup?
   - Would you miss it if it were gone tomorrow?
6. Every change for a beta business goes into `docs/beta-log.md`: date, "business 1", what we changed, and why. **No real names in the repo.**

**We pause a bot at once** when it gives a false phone number, price or promise, when it writes something insulting, or when the owner asks. You then call the owner. We don't invite the next business until the cause is fixed.

## What you do

1. Say yes, or change the table. For 7 I need the WhatsApp number, for 8 the email address. **Send me no keys in the chat.**
2. Look in Supabase whether you have room for a second project: free allows **2 active ones for you as a person**, and your other work counts too. Take Mumbai if it's offered.
3. Look in Cloudflare how many timers are in use. All your websites together have 5, and production needs one.
4. Buy the domain (decision 2).
5. When C is ready: about an hour for keys and settings at Supabase, Google, Turnstile and Resend, plus a free UptimeRobot account. I give you each step and each command.
6. Make the backup key on your computer, and keep it in two places.
7. **Find someone who knows the law** for four questions:
   - Visitors under 18, whose parents must say yes
   - Keeping an enquiry until the owner deletes it
   - Keeping an owner's yes for 12 months after the account is deleted
   - Us reading the chats during the beta, and whether the privacy page and terms are right
8. Find two people who read Hindi and Tamil.
9. Write down 5 businesses you could ask. You know them, I don't.

## When something goes wrong

| What | What happens |
| --- | --- |
| Our server is down | UptimeRobot writes to you within about 10 minutes. The website works as before, only the button is missing |
| The free AI of the day is used up | Visitors see the owner's words and the contact buttons. The morning email shows it. Twice in a week: decision 3 comes up again |
| A deploy to production breaks something | The Workers go back by themselves. The database only ever gets additions, so the old version still works |
| The database is lost | The newest backup, at most a day old |
| The enquiry email doesn't arrive | It's tried again, as our other emails are. The enquiry is in BellReply either way |
| The plugin breaks a page | It only prints one line. Switching it off in WordPress takes it away |
| An owner stops | Pause, say thanks, ask why. That answer is worth as much as a good review |

## Tests

- **Database:** the fifth and sixth enquiry of a day, two at the same moment, Free gets no email, the numbers of the morning with no business and with two; nobody but our server can read them.
- **Browser, on GitHub:** an enquiry leads to an email with no name in it; privacy and terms on phone and computer, light and dark; the link in all four chat designs; an email that isn't invited.
- **WordPress, on GitHub:** install the zip, right key, wrong key, another website's key, a key with code in it, no "Your bot is live" email from pressing Save alone, delete the plugin.
- **Production:** the check after each deploy, a backup brought back, one enquiry from start to email.
- **Not tested:** many visitors at once on production, other WordPress plugins next to ours, and real payments.

## Not in this phase

- **Phase 7:** the daily summary for owners, "Leave a message", reports, Hindi and Tamil on the chat's own buttons
- **Phase 8:** real payments, `/pricing`, refund policy, our plugin on WordPress.org, open sign-up
- **Set aside:** reading Shopify shops. We come back to it before the first Shopify owner is invited
- **Need their own plans before phase 8:** up to 3 websites, learning by itself
- A tracker for errors, `/app/ops`, and `pnpm ops:requeue`

## Risks

| Risk | What we do |
| --- | --- |
| **A bot tells a visitor something false,** and a real customer believes it | Page check, full test and 20 questions before it goes live; we read every chat; pause within a minute |
| Nobody answers the law questions | The first business can be a shop for adults. I wouldn't start without someone having read the privacy page. **You decide** |
| Dev and production share one Cloudflare account, so also the free AI, the timers and the 100,000 visits a day | No big tests on days when a business is live without looking at the numbers first |
| Three owners don't say yes, or stop | Ask 5. Two weeks start again for each one |
| We fix everything by hand for each business, and learn nothing | The beta log. The same fix twice becomes a change in the product |
| Owners are polite and don't complain | Look at what they do, not at what they say: do they open Enquiries? |

## Where the docs and the code disagree

| # | What | This plan | Fixed in |
| --- | --- | --- | --- |
| 1 | docs/07 has "beta before launch" on dev, and "real businesses" on production | Production | C |
| 2 | Backups go to R2 (docs/07), or R2 or Supabase (docs/02) | GitHub, locked | C |
| 3 | "Free plan with Growth limits" (build-plan), "Growth free for 3 months" (planning) | Starter for 3 months | A |
| 4 | docs/04 describes `health?deep=1`; docs/07 counts on it to keep production awake | Built here. It asks the database every 5 minutes | C |
| 5 | docs/07 watches old jobs with a "5-minute cron", and has `pnpm ops:requeue`, `/app/ops` and the table `settings`. None of them exists | The morning email. The rest is marked "not built" | A |
| 6 | docs/05: more than 20 errors in 5 minutes send an alert. Nothing does that | UptimeRobot, the morning email, the logs | A |
| 7 | The list of phase 5 in build-plan still has buying by hand, the webhook and the keys as open. Most of that is done | Corrected | A |
| 8 | build-plan wants a clinic and a coaching centre in the beta | Decision 4 | A |

Read on the official pages on 25 Dec 2026: [Workers logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) (7 days), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) (10 ms, 5 timers, 100,000 visits a day), [Workers AI prices](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Resend](https://resend.com/docs/knowledge-base/account-quotas-and-limits) (100 emails a day, 3 domains), [Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase) (2 projects for each person, no backups on Free), [UptimeRobot](https://uptimerobot.com/terms/) (free also for a business), [GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions) (500 MB). **Not found there:** whether Mumbai is offered on Supabase's free plan. [Google](https://support.google.com/cloud/answer/13464321) wants a front page on our own domain and a privacy page before it checks our name for "Sign in with Google", so A comes before that step.
