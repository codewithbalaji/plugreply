# The new name: BellReply

Status: **approved by Balaji on 26 Dec 2026. Nothing is live yet** · Comes after [phase 6](phase-6-free-beta.md), before sign-up opens and before the sales page

**Goal:** everything that people see says BellReply, at `bellreply.in`. **No website that has our chat needs to change anything, and no visitor loses a chat.**

**Why:** strangers registered the old name as `.com` and `.in` on 24 Dec 2026. The new name: a customer rings the shop bell and gets a reply. Balaji owns `bellreply.in` since 26 Dec.

**Done when:**

- [ ] Nobody finds the old name on a screen, in an email or in the chat, except in "was called the old name until…"
- [ ] The chat with the **old** line answers on `bkads.in` and on the clients' websites, checked by hand after each change
- [ ] A new bot gets a line with `chat.bellreply.in`, and that chat answers too
- [ ] Sign-in works at `bellreply.in` in all three ways: password, Google, link by email
- [ ] The old address opens the same page at the new one, also from a link in an old email

## The flow in one picture

```mermaid
flowchart TD
    A["Balaji: looks if the name is free<br/>as a trademark"] --> B["Balaji: bellreply.in to Cloudflare,<br/>new addresses added next to the old"]
    B --> C["First change: the new addresses exist.<br/>Nobody sees a change"]
    C --> D["Second change: name, logo and<br/>main address, on dev"]
    D --> E{"Everything<br/>works on dev?"}
    E -- "No" --> F["Repair it.<br/>Businesses notice nothing"]
    F --> D
    E -- "Yes" --> G["The same on production"]
    G --> H["Balaji: sender, email texts<br/>and watcher"]
    H --> I["Sign-up and the sales page<br/>open with the new name"]
    G --> J["Websites with the old line:<br/>the chat goes on as before"]
    G --> K["Old dashboard address:<br/>forwards to the new one"]

    classDef balaji fill:#FEF3C7,stroke:#B45309,color:#78350F
    classDef stays fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    class A,B,H balaji
    class J,K stays
```
Yellow: what you do by hand. Green: what keeps working.

## Decisions for Balaji

**All answered on 26 Dec 2026: yes to every suggestion, but 3:** logo **C**, a bell inside the chat bubble.

**Changed the same day, and this wins over the text below:** Balaji doesn’t want to see the old name anywhere. So the inner names change too (packages, Workers, browser storage, the element on the page, the repo, the names at Supabase, Turnstile, Dodo and Google), no page says “was called the old name” (decision 5), and the old chat address goes once the lines on all three websites are changed (decisions 1 and 2). The order keeps every chat alive.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Does the chat's address change? | **Both, side by side.** New bots get `chat.bellreply.in`. `chat.old-name.bkads.in` works for as long as any website uses it | Only two or three websites have the old one today. After sign-up opens, each new website would add to the pile. It costs one more line in the settings and one small repair ([below](#three-things-that-would-break)). Changing it on the clients' websites isn't needed |
| 2 | How long does the old dashboard address forward? | **As long as the old chat address lives, and at least until the end of 2027** | It costs nothing. Clients' privacy pages may link to our old `/privacy`, and old emails to the old address |
| 3 | Which logo? | **B:** today's bubble, with a bell's button on top instead of the two plug pins ([three drafts](#the-logo)) | Closest to today's logo, same colours, and bell and chat in one shape |
| 4 | When? | **Now, side by side with the welcome page.** On production before sign-up opens and before the sales page | People will tick "the old name may email me", and we save those words. A yes should carry the right name from the first stranger on. Google doesn't know us yet, so nothing is lost there |
| 5 | Do we say "formerly the old name"? | **One sentence on Privacy, Terms and the page about our page reader:** "BellReply was called the old name until January 2027." For one year. Nothing at the bottom of the chat, on the front page or in emails | A visitor who reads "the old name" on a client's privacy page must find out that it's us. Everybody else doesn't care |
| 6 | Does our page reader change its name too? | **Yes: `BellReplyBot`.** Rules that a website wrote for our old bot name still count | It shows in the lists of websites we visit. If we ignored the old name, we would read pages somebody closed to us |
| 7 | When do you buy `bellreply.com`? | **Before the new name is public,** so before the second change on production. It only forwards | It's the same story as on 24 Dec. About ₹1,000 to ₹2,000 a year ([looked up for the sales page](landing-page.md#what-it-costs)). If you don't want it: nothing here needs it |
| 8 | Does dev move too? | **Yes, first:** `dev.bellreply.in` and `chat-dev.bellreply.in` | It's the rehearsal. A mistake there reaches no client. It costs you some more clicks |

## Three things that would break

Found in the code. A plain "search and replace" would run into all three.

1. **New chats on the clients' websites would stop.** After the human check, our server only accepts the one main address of the chat (`turnstile.ts`). With `chat.bellreply.in` as the main one, a visitor on the old address would be refused. So it must accept the address that the visitor is really on.
2. **The deploy would undo itself.** Its last check opens every address and looks for the version (`check-live.sh`). An address that forwards shows none, so it must follow the forwarding.
3. **Our emails would wait.** Resend's keys may send only for `old-name.bkads.in`. With a sender at `bellreply.in` it says no, and emails about enquiries wait until the key is changed.

**And one lock:** a deploy takes an address away as soon as it's missing in the settings. So a test refuses production settings without `chat.old-name.bkads.in`, and says why.

## What changes

268 files have the old name in them. In 155 of these it's only the inner name `@old-name/…`, which nobody sees and which stays.

| Group | What | Where |
| --- | --- | --- |
| Words people see | Page titles, sign-in, Settings, plans, Privacy, Terms, `/bot`, "Powered by", the WhatsApp text, error messages, emails, the sentence we suggest for owners' privacy pages, and what the welcome page adds (`yes-words.ts`, `schemas/welcome.ts`) | About 25 files in `apps/`, `packages/` and `workers/learn`, and their 19 test files |
| Logo | Ten files in `design/logo`, `Logo.tsx`, the small icon in the browser's tab. A share picture doesn't exist yet: the sales page makes it with the new logo. **Colours and the chat button on websites stay** | `design/`, `apps/dashboard` |
| Addresses | `routes`, `APP_URL`, `CHAT_URL`, `EMAIL_FROM`. They are written only here; security headers, allowed websites and workflows follow from them | The three `wrangler.jsonc` |
| Forwarding | Opening a page at any address that isn't the main one leads to the main one, same page. Messages between computers aren't forwarded, so Dodo's test messages still arrive. Also for `www.bellreply.in`, and later `bellreply.com` | `apps/dashboard/worker` |
| Page reader | `BellReplyBot/1.0 (+https://bellreply.in/bot)`; listens to both names in robots.txt | `workers/learn` |
| Docs | `AGENTS.md`, `SETUP.md`, `docs/`, `design/system`. One row in `docs/decisions/tech.md`. **Finished plans stay as they are:** they are history. The plans for the sales page and sign-up get the new name | |

**Stays as it is, on purpose:**

| Name | Why not now |
| --- | --- |
| Workers `old-name-chat`, `-learn`, `-dashboard` | A new name makes a **new, empty** Worker: no secrets, and the old one still holds address, queue and timer. It would need two more of the 5 timers |
| `window.OldName` in our button | It stops a second chat button when a page has the old and the new line at the same time |
| `old-name:…` in the visitor's browser | With another name, every visitor would lose the open chat |
| `<old-name-chat>` on the page | A website's own code may name it. Nobody else sees it |
| Packages `@old-name/*`, local database, wrangler profile, backup file, names of keys and widgets, the GitHub repo, the Supabase projects | Brings nothing: only we see them. The packages alone touch 155 files, and other branches are changing many of them now |

## What you do by hand

About an hour and a half in all, my guess. Always **add** the new address **next to** the old one; take nothing away. An agent sits next to you and has the exact fields.

**Before the first change.** Start with 1 and 2: waiting for the domain takes longest

| # | Where | What | If it's forgotten or too late |
| --- | --- | --- | --- |
| 1 | [ipindia.gov.in](https://ipindia.gov.in) → Trade Marks → Public search | Search "bellreply", "bell reply" and names that sound the same, in classes 9, 35, 38 and 42. **Something close in there? Stop and tell me** | We might have to change the name a second time |
| 2 | Cloudflare, the account with `bkads.in`, **not the one from work** | Add a domain → `bellreply.in` → Free. Cloudflare shows two name servers. Type them in at the shop where you bought the domain. Wait for "Active": minutes, sometimes a day. Delete the entries for `bellreply.in` and `www` that came along from the shop | The deploy is red |
| 3 | Cloudflare → My Profile → API Tokens → the one for GitHub | Edit → Zone Resources → add `bellreply.in`. The token itself stays the same | The deploy is red |
| 4 | Cloudflare → Turnstile, all four widgets | Add the hostname. Sign-in: `bellreply.in`. Chat: `chat.bellreply.in`. The two for dev: `dev.bellreply.in`, `chat-dev.bellreply.in` | No new chats and no sign-in by email at the new address |
| 5 | Supabase, both projects → Authentication → URL Configuration → Redirect URLs | Add `https://bellreply.in/auth/callback`, on dev `https://dev.bellreply.in/auth/callback`. **Site URL: not yet** | Google sign-in ends on the wrong page |
| 6 | Google Auth Platform | Branding → authorised domains: add `bellreply.in`. Then Clients, both: add the new address under JavaScript origins | Google may refuse to sign in |
| 7 | Resend | Domains → add `bellreply.in`, put its lines into Cloudflare, tracking off, wait for "Verified". Then edit the four keys: from `old-name.bkads.in` to all domains. The old domain stays | Our emails wait, sign-in emails don't go out |

**After the second change: first for dev, then the same for production, right when its deploy is green**

| # | Where | What | If it's forgotten or too early |
| --- | --- | --- | --- |
| 8 | Supabase → Authentication | Site URL → the new address. SMTP: sender `hello@bellreply.in`, name `BellReply`. Templates: subject and text again, for each one | Emails still say the old name. Their links work, because the old address forwards. **Sender before 7 is done: no sign-in emails at all** |
| 9 | UptimeRobot (only production) | Watch `https://bellreply.in` and the new chat address too. **Keep the watcher on the old chat address** | You wouldn't notice if the clients' chat stopped |
| 10 | Google → Branding: app name. Dodo (test mode): shop name and the two products | BellReply. If Google wants to check the name first, leave the old one: its window shows Supabase's address anyway | Nothing breaks. In phase 8 Dodo's papers get the new name |

## The clients, their visitors and owners

- **The line on their websites: nothing to do.** Tomorrow's second website gets the old line, as planned. Don't wait for this plan.
- **Visitors** see "Powered by BellReply" from one minute to the next. The colour, the bot's name and the button stay, and an open chat goes on. We tell both clients the day before, so nobody thinks that somebody else took over the chat.
- **Their privacy pages** may name the old name and link to our old page. The link forwards, and our page says that the name changed. We look after both websites, so we change the word there within a few days. No new consent is asked: the same person does the same thing. **No lawyer has checked that.**
- **`bkads.in`** gets the new line first, after a quiet week. Once a website has it, that address must stay as well. Changing a client's line later is allowed, never needed: a visitor in the middle of a chat would start a new one.
- **Owners sign in once more,** because a browser keeps a sign-in for one address only. Bots, chats, plans and passwords stay. It's in the same message.
- **The Terms get a new date.** If the welcome page reaches production together with the new name, owners tick once and only the new words. A yes that was saved with the old name is never rewritten.

## The work

| Pull request | What is in it | Tests |
| --- | --- | --- |
| **1** `feat/two-addresses` | The three repairs and the lock. The new addresses in `routes`, for dev and production; the main ones are still the old. So `bellreply.in` leads to the old address for now, and certificates and token are proven. Docs 02, 07 | Vitest: the human check says yes for the old and the new address, no for a strange one; a page forwards with everything behind its address, a Dodo message doesn't; the main address never forwards to itself. `addresses.test.mjs`: without the old chat address it refuses. A test for `check-live.sh` with an address that forwards |
| **2** `feat/bellreply`, made fresh from `main` after the welcome page is merged, and on production together with it. If the welcome page takes long, this goes first | Words, logo, page reader, sender, main addresses, the Terms' new date, all docs | Vitest: a new test looks for "the old name" in words people see, with a short list of what may stay; robots.txt with the old name, the new one and both. Playwright: the usual flows, 360 px, light and dark, logo readable at 16 px |

A fresh agent tries to break each one. **By hand on dev, then on production:** old line and new line, each with a new chat that passes the human check, on a phone; sign-in in three ways; a link from an old email; "Try your bot"; an enquiry and its email. In between, look at a client's website. **Order:** pull request 1 on dev, then production. Pull request 2 on dev, then production. Then sign-up, then the sales page. Not in the hour in which a client's website goes live. The sales page's own `ci/own-address` isn't needed any more.

## Going back

- **After pull request 1** nothing visible has changed. **After pull request 2** a red deploy goes back by itself, with the old name and the old main address. By hand: Cloudflare → each Worker → the version before. Both addresses work with either version. Then put the sender in Supabase back; that works because the old domain stays at Resend. Afterwards undo the pull request too, or the next deploy brings the new name again.
- **That is why forwarding is "for now" (302) at first.** Browsers remember a "for ever" (301), and then there is no quick way back. An agent changes it after a quiet month.

## Costs and risks

**₹0 besides the domains.** No new Worker, no new timer, no new service. Resend's free plan allows [3 domains](https://resend.com/docs/knowledge-base/account-quotas-and-limits), Turnstile [10 addresses for each widget](https://developers.cloudflare.com/turnstile/plans/).

- **`bkads.in` must never run out** while a website uses the old line. If it isn't renewed, the clients' chat is gone. Please switch on automatic renewal, for `bellreply.in` too.
- **Emails from a brand-new domain can land in spam.** We try Gmail first. Password and Google work without email.
- **Trademark:** I don't know of a search for BellReply in classes 9, 35, 38 and 42. Owning the domain gives no right to the name. Your own search isn't a lawyer's answer, and it doesn't protect the name: registering costs extra.

## The logo

Drafts, not files. All in today's Teal `#0D9488` and Deep teal `#134E4A`, looked at in four sizes from 120 down to 16 px. An agent shows them to you as a picture. Beside them stands "Bell" in Deep teal and "Reply" in Teal, in the same letters as today. **A** is a bell with the chat's three dots, but it can look like a cover for food. **B** is the bubble with a bell's button. **C** is a white bell inside the bubble; at 16 px the bell gets very small.

```html
<!-- A --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="21.5" y="5" width="5" height="8" rx="2.5" fill="#134E4A"/><path d="M6 34a18 18 0 0 1 36 0Z" fill="#0D9488"/><rect x="4" y="36" width="40" height="6" rx="3" fill="#134E4A"/><g fill="#fff"><circle cx="16" cy="27" r="2.6"/><circle cx="24" cy="27" r="2.6"/><circle cx="32" cy="27" r="2.6"/></g></svg>
<!-- B --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="17" y="3" width="14" height="4.5" rx="2.25" fill="#134E4A"/><rect x="22" y="5" width="4" height="7" fill="#134E4A"/><path d="M6 31v-2a18 18 0 0 1 36 0v2a5 5 0 0 1-5 5H21.5L10 44.5 12 36h-1a5 5 0 0 1-5-5Z" fill="#0D9488"/><g fill="#fff"><circle cx="16" cy="26" r="2.8"/><circle cx="24" cy="26" r="2.8"/><circle cx="32" cy="26" r="2.8"/></g></svg>
<!-- C --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="5" y="5" width="38" height="31" rx="11" fill="#0D9488"/><path d="M12.5 32 10 44.5 21.5 35Z" fill="#0D9488"/><g fill="#fff"><rect x="22.5" y="10" width="3" height="5" rx="1.5"/><path d="M14 26a10 10 0 0 1 20 0Z"/><rect x="12.5" y="27.8" width="23" height="3.2" rx="1.6"/></g></svg>
```

## What I don't know

- If somebody already uses the name BellReply, and if `bellreply.com` is still free. I didn't look it up online, so that the name doesn't get around before you have it.
- What is set today at Cloudflare, Supabase, Google, Resend, UptimeRobot and Dodo. I read our docs, not the accounts. The docs say that the GitHub token may change `bkads.in`; if it covers all domains, 3 is done already.
- If the clients' websites have a safety rule that names our chat address. It matters only when their line changes.
- If Cloudflare's short memory for answers works across the two domains. If not, the chat still answers but asks the database more often. We look at that on dev in pull request 1.

**Where the docs disagree:** docs/00, 02 and 07 say that a new domain changes the line on every website. With both addresses side by side it doesn't. Pull request 1 corrects that.
