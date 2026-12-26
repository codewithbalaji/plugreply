# Signing up, passwords and the welcome page

Status: **approved by Balaji on 26 Dec 2026. Built on `feat/welcome-page` and `feat/sign-up`, neither is merged yet** · Comes after [phase 6](phase-6-free-beta.md), side by side with the page that sells BellReply (`plans/landing-page.md`, on the branch `plan/landing-page`)

**Goal:** an owner makes an account alone, with email and password or with Google, answers three short questions, and we know who it is and whom we may write to. Signing in with a password, for owners we invited, is being built now (`feat/password-sign-in`): this plan takes it as there.

**Done when:**

- [ ] A stranger makes an account on a phone, both ways, and is through the welcome page in under a minute
- [ ] Until you let somebody in, they can't make a bot, so they use none of the free AI. The database refuses it, not only the screen
- [ ] Nobody can put a password of their own on an account made with somebody else's email
- [ ] Every "yes" is saved with its words and time, and can be taken back in Settings with one tap
- [ ] The morning email says that somebody waits, and you let them in with one line. Privacy and Terms are true on that day

## Decisions for Balaji

**All answered on 26 Dec 2026: yes to every suggestion.** For 1 that means: anybody can make an account, and Balaji lets them in. Built right after phase 6.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| **1** | **Does sign-up open to everybody?** | **Anybody can make an account and answer the questions. Then they wait until you let them in.** Today: only emails that you add by hand. Fully open: not yet | A waiting account costs no AI. Open to all, 8 busy Free bots (50 answers a day each) would use up the 360 free answers a day, and your two clients' bots would stop too. **Open it fully when all three are true:** Cloudflare's $5 plan is paid, deleting at night is built (it waits for the lawyer), and the first 5 to 10 owners ran for a month without your help |
| 2 | How many do you let in, and with which plan? | At most 5 businesses at a time. They start on Free. Starter for 3 months is a second line, after they said in writing that we may read their chats | The number is from the sales page plan. Everybody with a free Starter shows up in the list of chats we read (`beta_chats`), so nobody may get it by himself |
| 3 | When does the owner choose the password? | **After tapping the link in our email.** So: email, tap the link, choose a password. "Not now" is allowed | The other way: email and password on the first screen. Then somebody can type your customer's email with his own password. If the customer taps our link, the stranger can get in too ([more](#security)). It is one email either way |
| 4 | Which passwords do we refuse? | Shorter than 10 letters or numbers, and those on a public list of stolen passwords ([Have I Been Pwned](https://haveibeenpwned.com/API/v3), free). No rule about signs and capitals | Supabase's own check [needs its Pro plan](https://supabase.com/docs/guides/auth/password-security). Ours sends 5 letters of a scrambled code, never the password. The privacy page must name them |
| 5 | Which questions? | **Three:** website, kind of business, how they heard of us. Only the website is needed ("I don't have one yet" counts) | Each has a day on which you use it ([table](#the-questions)). Everything else I left out |
| 6 | May we send news and offers? | Two boxes, both empty: one for email, one for WhatsApp. **The phone number is asked only after the WhatsApp box is ticked** | A number without a yes is of no use to you, and it scares people off. India's data law wants a free, clear yes for each purpose from May 2027 |
| 7 | How do they accept the Terms? | One box that must be ticked: "I'm 18 or older and I accept the Terms." Owners you have already see it once too | Today no screen asks. A tick, with its date and the version of the Terms, is easy to show later |
| 8 | How long do we keep people who never get in? | Never tapped our link: deleted by itself after 7 days. Waiting: you delete them by hand after 90 days, or when they ask | Somebody may have typed another person's email. These have no bot and no chats, so I wouldn't wait for the lawyer with them. **If you would, say so** |

## The flow in one picture

```mermaid
flowchart TD
    A["Owner taps<br/>Make an account"] --> B{"Google<br/>or email?"}
    B -- "Google" --> F
    B -- "Email" --> C["Human check, then<br/>one email with a link"]
    C --> D["Taps the link"]
    D --> E["Chooses a password,<br/>or Not now"]
    E --> F["Welcome page:<br/>3 questions, Terms,<br/>news if they like"]
    F --> G["Your account is ready.<br/>We'll email you"]
    G --> H["The morning email says:<br/>2 are waiting"]
    H --> I{"Does Balaji<br/>take them now?"}
    I -- "Yes, one line" --> J["Email: you can<br/>start now"]
    J --> K["Setup. The website<br/>is filled in already"]
    I -- "Not yet" --> L["They stay on the list,<br/>90 days at most"]
    L --> I

    classDef owner fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef balaji fill:#FEF3C7,stroke:#B45309,color:#78350F
    class A,C,D,E,F,K owner
    class H,I,L balaji
```
Green: what the owner does. Yellow: you.

## How it fits the sales page

Both plans ask "how does a stranger get in?". That one has a button "Ask for an invitation" that opens WhatsApp. With this plan the same button opens the sign-up.

1. `feat/password-sign-in`, being built.
2. **Pull request 1 here:** welcome page and waiting, so nobody can sign up before waiting works. The sales page (its pull request 1) can be built at the same time: other files.
3. **Pull request 2 here:** sign-up and passwords. Then you switch sign-up on.
4. The sales page opens for Google (its pull request 2). Its button now works at night too.

**What changes in the sales page plan, if you say yes to 1:** the button says **"Ask for a place"** and opens `/signup`. Not "Start free": they would have to wait. WhatsApp and email stay below as "Questions? Write to us", so that page can start without your WhatsApp number. "By invitation now" becomes "We let businesses in one after the other". Its "done when" about WhatsApp and its picture change too. Until step 3 is live, its button stays as planned.

## What the owner sees

```text
 1. /signup                   2. after the link            3. /app/welcome
+--------------------------+ +--------------------------+ +--------------------------+
| (logo) BellReply         | | Choose a password        | | Welcome! Three quick     |
| Make your account        | | For signing in next time.| | questions                |
| Free. We let businesses  | |                          | | Your website             |
| in one after the other.  | | New password      [Show] | | [ yourbusiness.in      ] |
|                          | | [                      ] | | [ ] I don't have one yet |
| [G Continue with Google] | | At least 10 letters or   | | Kind of business         |
|           or             | | numbers. Three words are | | [ Choose, if you like v] |
| Your email               | | easy to remember.        | | How did you hear of us?  |
| [ you@yourbusiness.in  ] | |                          | | [ Choose, if you like v] |
| [   Send me the link   ] | | [    Save password     ] | | [ ] I'm 18 or older and  |
|                          | |  Not now, I'll use a link| |     accept the Terms.    |
| Have an account? Sign in | |                          | | News, only if you like:  |
+--------------------------+ +--------------------------+ | [ ] BellReply may email  |
                                                          |     me tips and offers.  |
                                                          | [ ] BellReply may send me|
                                                          |     tips and offers on   |
                                                          |     WhatsApp.            |
                                                          | [        Go on         ] |
                                                          | You can stop in Settings.|
                                                          | What we do with it:      |
                                                          | Privacy                  |
                                                          +--------------------------+
```

| Signing up | Words |
| --- | --- |
| On the sign-in page | "New here? Make an account" |
| After "Send me the link" | "We've sent a link to (email). Tap it to go on." **The same words when the email has an account already:** then the link signs them in, and nobody can find out who is with us |
| The password is on the list of stolen ones | "Many people use this password, and it was stolen from another website. Please choose another one." When the list doesn't answer, we go on without it |
| Google, or an account that has a password | No password screen |

**The welcome page** shows once, before everything else:

- After the WhatsApp tick one field opens: "Your WhatsApp number. Your visitors don't see it." It is never copied into the bot's WhatsApp button, which everybody sees.
- Without the Terms tick: "Please tick this box to go on." Without a website: "Type your website, or tick that you don't have one yet."
- **Owners you have already** see this page once, without the website, because we know it. Their bot goes on answering. For your two clients: they must tick the Terms themselves, you can't do it for them.

| Waiting: only this screen and Settings open | Words |
| --- | --- |
| Normal | **"Your account is ready. Now it's our turn."** "We let businesses in one after the other. You get an email when you can start. It can take some days. We keep your place for 90 days." [Change my answers] [Settings] [Sign out] |
| Clinic, or school and coaching | "We can't take clinics, schools and coaching centres yet. We keep your place for 90 days and write to you if that changes." |
| No website | "BellReply works on a website. When you have one, type it here." [Change my answers] |
| The email when you let them in | Subject "You can start with BellReply now". "Your place is ready. It takes a few minutes. Your website is filled in already." [Start] |

**Then setup, as today.** The website is filled in. The box "This is my website, or I'm allowed to use it" stays empty: we read nothing before that tick.

**Settings,** two new cards

- **Password:** "Set a password" or "Change password". The tap sends an email: "Choose your BellReply password", with a link that works once, for 1 hour. It opens the password screen above. **"Forgot password?" on the sign-in page does exactly the same.** One way for all three, and nobody has to remember the old one. "Email me a sign-in link" stays too.
- **News and offers:** the two switches, each with "You said yes on 3 January 2027". Off counts at once and deletes the number.

## The questions

| Question | Used for | When |
| --- | --- | --- |
| Website | You look at it: is it real, is it a Shopify shop? Then it is filled in at setup | The day you let them in |
| Kind of business: online shop · shop or showroom · food, hotel or travel · services and repairs · factory or wholesale · clinic or health · school or coaching · something else | Clinics and schools read the truth at once. And which trades come: the next example on the sales page | The same minute, and once a month |
| How did you hear of us: Google · a friend or another business · WhatsApp · Instagram, Facebook or YouTube · I saw the chat on a website · BellReply wrote to me · something else | Where your time pays off. **It is our only way to know:** we don't follow visitors | Once a month |

**Left out:** *your name* (Google often gives it, nothing uses it) · *business name* (we find it on the website) · *language of the visitors* (with Starter the bot answers in the visitor's language by itself, there is nothing to set) · *what should the bot do, how many visitors, how big is the business* (nothing would change).

## Marketing: what the rules say

| Way | Rule (read on 26 Dec 2026, not checked by a lawyer) | So |
| --- | --- | --- |
| Email | The DPDP Act (from May 2027) wants a free, clear yes for one purpose, and taking it back must be as easy ([our notes](../docs/legal-sources.md)). The telecom rules are about calls and messages over the phone network; email isn't named. I found no law only about advertising by email | Box, and Settings. **No news email goes out before each one has its own "Stop" link** |
| WhatsApp | [WhatsApp's own policy](https://whatsappbusiness.com/policy/): only to people who gave their number **and** said yes, and every "stop" counts. The yes must [name the business](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in) | Box with "BellReply" and "WhatsApp" in it. You write by hand. The first message asks if it is the right person |
| SMS, calls | [TRAI](https://trai.gov.in/advice-to-senders): register as a sender, register the sender name, every text and the customers' yes. [Stricter again since 18 Sep 2026](https://www.trai.gov.in/sites/default/files/2026-09/PR_No119of2026.pdf). About ₹5,900 to register, [say sellers of SMS](https://www.infobip.com/docs/essentials/asia-registration/dlt-registration) | **We do neither** |

## What changes on Privacy and Terms

| Page | Today | New |
| --- | --- | --- |
| Privacy, "What we keep about you" | "Your email. If you sign in with Google, also the name and picture that Google gives us." | Adds: "If you choose a password, it is kept scrambled. We can't read it." And two new points: the answers of the welcome page; each yes or no, with its words and the time, and your WhatsApp number if you gave it for news |
| Privacy, "What we keep for your bot" | "We use all this to sign you in, to run your bot, to count your messages, to send you emails about your bot and your account, and to see how well BellReply works. For nothing else." | "…and to see how well BellReply works. We use your answers to decide when you can start, to fill in your setup, and to see which businesses come to us and from where. We send you news and offers only if you said yes. You can stop them in Settings. For nothing else." |
| Privacy, "How long we keep it" | "As long as you have your account." | Adds: never opened our link, 7 days; waiting, 90 days at most; the WhatsApp number, until you take your yes back |
| Privacy, "What you can ask us" | "You can ask what we keep about you…" | Adds: "You can take back your yes to news in Settings." |
| Privacy, "Companies that help us" | GitHub's locked backup | It also holds the scrambled passwords. And a new point: Have I Been Pwned |
| Terms, "Your account" | "When you use BellReply with an account, you agree to these rules." And: "Keep your email safe. Whoever can open it can sign in to your account." | "You agree to these rules when you tick the box on the welcome page. We save the day and the version." And: "An account doesn't give you a bot at once. We let businesses in one after the other, and we can say no." And: "Keep your email and your password safe. Whoever has one of them can sign in to your account." |

"You are 18 or older" stays, and so does "we don't use it for adverts": that is about visitors.

## The data

| New | What | Who may |
| --- | --- | --- |
| `accounts.let_in_at` | Empty = waiting. The migration fills it for everybody who is there today | Owner reads. Only `let_in` writes |
| `welcome_answers` | One row per account: `account_id`, website, kind, heard from, WhatsApp number, times. Kind and heard from only from our lists | RLS: owner reads own row. Writing only through functions |
| `owner_yeses` | A row for each yes **and** each no: `account_id`, what (Terms, email, WhatsApp), the words, version of the Terms, time. Rows are only added | The same |
| `sign_up_rules` | One row without an account, like `plans`: "everybody waits". **On from the start,** so forgetting it is harmless. Off on a computer and in tests | Nobody through the browser |

- **For our server,** with the account of the signed-in owner: `save_welcome` and `set_yes`. **The words of a yes come from our code, never from the browser.** A no deletes the number. At most 20 changes a day.
- **For you, by hand:** `waiting_list()` and `let_in(email)`. No website and no server may call them, like `beta_chats`.
- **For the owner:** `has_password()`, a yes or no about themselves, for "Set" or "Change".
- **Changed:** `bots_enforce_limits` refuses a bot while `let_in_at` is empty (`WAITING`), and so does the door for buying a plan. `morning_numbers` gets two more numbers. `end_expired_plans` also deletes sign-ins whose link was never opened, after 7 days: in the same call, because the night has only 3 of its 50 calls left. And one new rule on Supabase's own list of sign-ins: see [security](#security).

Built in the usual order: zod schema, `schemas/`, migration (only adds), functions, screens. **Deleting:** both tables go with the account. The test "nothing forgotten" of [the plan for deleting](delete-account.md) finds them by `account_id`. **Backups:** both are in them, for up to 14 days more. After bringing one back, a "no" from that day is lost: so before the next news, look at the date of the backup.

## How you see it, and emails

- **Morning email,** one more line: "New accounts: 2. Waiting for you: 3." Only numbers, as today.
- **Supabase → SQL Editor:** `select * from waiting_list();` shows email, website, kind, how they heard of us, and days of waiting. Then `select let_in('owner@example.com');`. They can start at once. Their email leaves with the next visitor's or owner's activity, at the latest at 3 at night, because Supabase can't wake our email worker.
- **Once a month** a ready query in docs/07 counts kinds and sources. No new screen.
- **Inviting somebody yourself gets easier:** send them the link to `/signup`, then `let_in`. No more adding people in Supabase. Between pull request 1 and 2 you still add them there, then `let_in`.
- **Emails:** 2 for a sign-up by email (the link, "you can start"), 1 with Google, 2 for a new password (the link, "Your password was changed"). Sign-in and our own emails share Resend's [100 a day](https://resend.com/docs/knowledge-base/account-quotas-and-limits), and ours stop at 50. So about 20 new accounts a day fit. Supabase lets out 30 an hour; I would set 20. Google and a password work also when the day's emails are used up.

## Security

| Attack | What stops it |
| --- | --- |
| **Signs up with your customer's email and his own password, and waits until the customer taps the link.** Supabase [keeps the first password](https://github.com/supabase/auth/blob/master/internal/api/signup.go) of an email that isn't confirmed. Our screen never sends one so early, but anybody can call Supabase directly | A small database rule: the moment an email is confirmed by our link, a password set before is thrown away. The owner then chooses his own. **This must be proved on GitHub with a real Supabase before sign-up opens** |
| Same email, first a password, then Google | Supabase [joins them](https://supabase.com/docs/guides/auth/auth-identity-linking) into one account, because Google has checked the email. If the email wasn't confirmed yet, it [throws the old password away](https://github.com/supabase/auth/blob/master/internal/api/external.go) |
| Tries passwords, or sends many emails | Human check on sign-up, sign-in and "forgot". One email a minute for each address, 20 an hour for all, and Supabase's limits for each internet address |
| Finds out who has an account | Same words for known and unknown emails. **Better than today,** where Supabase says if an email is invited |
| Has the owner's open phone | After a day, changing the password needs a fresh link (Supabase's "Secure password change"). Every change sends an email and signs out all other devices |
| Goes round the waiting screen | The database refuses the bot. Without a bot there is no reading, no chat and no AI |
| Sends you a bad website through the list | It is the only text they choose. It must look like an address. Open it without signing in anywhere |
| Types somebody else's WhatsApp number | We don't check it. So you write by hand, and the first message asks |

## The work

| Pull request | What is in it | Tests |
| --- | --- | --- |
| **1** `feat/welcome-page` | The migration with everything above, wrappers in `packages/db`, `schemas/welcome.ts` and the words of each yes in `packages/shared`, `/app/welcome`, the waiting screen in `OwnerGate`, `/api/welcome`, `/api/account/yes`, "News and offers" in Settings, website filled in in `WebsiteForm`, the email "you can start" and the morning line in `workers/learn`, Privacy and Terms, docs 01, 03, 04, 05, 07, screens, legal-sources | pgTAP: two businesses can't see each other's answers; a waiting account can't make a bot or let itself in; old accounts are in; a no deletes the number; a link never opened goes after 7 days, a waiting owner doesn't. Vitest: words sent by the browser are ignored; **changing the Terms without a new version fails.** Playwright at 360 px, light and dark: all four waiting screens, no box ticked at the start |
| **2** `feat/sign-up` | `/signup`, the password screen, the link for choosing a password (its own email text), the check against stolen passwords, "Password" in Settings, one more address in the security header, `config.jsonc`, docs 05, sign-in-setup, production-setup | Playwright with a real Supabase: **the attack in the first row above**, new email, known email, link opened on another device, Not now, forgotten, changed (others are signed out). Vitest: stolen, too short, list doesn't answer |

A fresh agent tries to break each one before the push. No new dependency.

**Then by hand (you, with our steps), first on dev, then production:** passwords of at least 10, "Secure password change" on, the text for "Reset password", the email "Password changed" on, 20 emails an hour. Try it yourself with a second email. **Only then "Allow new users to sign up".** To stop new sign-ups on a bad day, switch it off again: everybody who is in stays in.

## Costs, risks, and what isn't in it

**Costs: ₹0.** Not needed: Supabase Pro, a paid plan at Resend, SMS. **Risks:** people wait, hear nothing and lose interest: please look at the list twice a week, and if that is too much, switch sign-up off. We hold strangers' data without a button to delete it: they write to us, and we delete by hand within 30 days, as today. The scrambled passwords are in the locked backup, which anybody can download: only your key opens it, and if the key ever leaks, everybody needs a new password.

**Not in it:** opening for everybody without waiting · sending news (its own small plan; until then you collect the yes, and write by hand on WhatsApp) · asking again when the Terms change (we write to owners) · a second person for one account · changing the email · deleting at night · a reminder for you when somebody has waited 90 days (later; until then you look at the days in `waiting_list()` and delete by hand).

## What I don't know

- If Supabase's hosted version does exactly what its public code of today says. That is why the attack gets a real test.
- If the email "Password changed" is free on our plan. The page about it names no plan. If it isn't, we leave it out.
- The official text of the DPDP Act and of TRAI's 2018 rules: I read copies. The 2026 notice is TRAI's own.
- What `feat/password-sign-in` will look like in the end. "Forgot password?" and the smallest length must fit it.

**Where the docs disagree:** docs/05 says "No passwords at launch", and [phase 6](phase-6-free-beta.md) and `decisions/how-we-work.md` (25 Dec) say that only invited owners can sign in on production. If you say yes to 1, each gets a new row or sentence.
