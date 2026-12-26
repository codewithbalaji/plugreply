# Go live: sign-up opens for everybody

Status: **Balaji said yes on 26 Dec 2026.** Parts 1 to 3, the dashboard look and the global work are built and joined on `feat/go-live`; no test has run yet. Part 4 (open the doors) waits for Balaji's checks · Written 26 Dec 2026 · Comes after [polish](polish.md), [sign-up](sign-up-and-welcome.md) and [the pages that sell](landing-page.md), which are all on production

**Goal:** anybody can create a free BellReply account on `bellreply.in`, and nothing on the way looks like a test.

**Done when:**

- [ ] `/signup` on production shows the form, and a new address gets an account
- [ ] No public page says "beta" or "test"
- [ ] Google may list the public pages
- [ ] An owner with weak internet never lands on Sign in, a dead "Try again" or an endless "One moment…"
- [ ] A shopper can read a long answer on a phone without being pulled away

**How I looked:** five agents read the code of the owner screens, the public pages, the chat window, the servers and every open box in the docs. They found no security hole and no fault that stops the launch. **Nobody opened a screen:** all of it is from reading code, plus a few live pages fetched without a browser.

## The way to the launch

```mermaid
flowchart TD
    A["Balaji says yes<br/>to this plan"] --> B["Three agents build<br/>side by side"]
    B --> B1["1. Owner screens<br/>on weak internet"]
    B --> B2["2. Public pages:<br/>launch words"]
    B --> B3["3. Chat window<br/>and servers"]
    B1 --> C["CI is green,<br/>Balaji says merge"]
    B2 --> C
    B3 --> C
    C --> D["Dev has the<br/>new version"]
    D --> E["Balaji: 4 checks<br/>on dev, 20 minutes"]
    E --> F["Balaji: Supabase switch<br/>'Allow new users'"]
    F --> G["4. Agent opens the doors:<br/>sign-up and Google"]
    G --> H["Deploy to production"]
    H --> I["Balaji signs up with<br/>a new address"]
```

## The work: four pull requests

Three run side by side, in different files. CI is the only test round. No new browser tests beyond one small check for each new piece of logic.

### 1. Owner screens on weak internet (`fix/weak-internet`)

Must:

- A dropped connection shows "Check your internet", not Sign in (`components/Owner.tsx`)
- "Try again" shows "One moment…" at once, on Home, Plan, Look, Try, What it knows, Enquiries and Install (`lib/until.ts` and four more)
- Every read ends after 20 seconds (`Owner.tsx`, `Learning.tsx`, the four lists under What it knows)
- "Change password" loads the safety check again when it failed, and says "Refresh the page" (`HumanCheck.tsx`, `Password.tsx`)

Also:

- Look and Rules: Save stays in view while something is unsaved, and the browser asks before leaving
- Each screen has its own tab title
- Home's "couldn't answer" number opens Chats with that filter
- A live bot without chats reads Home's words, not "Add to your website"
- The filled button is always the safe one
- Our outage says "Something went wrong", not "Check your internet"; a 401 goes to Sign in
- Days and sizes come from `limits`, the "cache plugin" sentence gets plain words, one time format

### 2. Public pages: launch words (`feat/launch-words`)

- Legal pages: no "beta", "test" or "free test" (`LegalPage.tsx`, Terms, Privacy). New `termsVersion`, so owners say yes again
- Footer: the line about who BellReply is not for goes; the question near the end keeps it, also on Pricing
- Help no longer offers Shopify steps
- `favicon.ico`, the iPhone icon, a title on the not-found page
- Privacy reads its days from `planFacts`; footer links don't load pages early
- Help, Privacy, Terms and `/bot` get the footer links; three awkward sentences; a share picture for `/signup`

### 3. Chat window and servers (`fix/chat-comfort`)

- A long answer follows only when the shopper is at the end; the keyboard no longer hides the last lines
- The loader tries once more after 3 seconds; its console line blames the owner only for 403 and 404
- The text box grows on older iPhones; "Please try again" above "Try again"; no pulse with movement off
- `dir="auto"` and `lang` on bubbles, a taller Privacy link
- Our emails carry `reply_to` with the contact address
- The Dodo webhook stops reading at its size limit; the chat API sends `nosniff` and HSTS
- A time limit on database and AI calls
- On the day the chat finds the free AI used up, one email to the address of the morning email. (Instead of a second health address, which couldn't tell the truth)

### 4. Open the doors (`feat/open-sign-up`), last

- `NEXT_PUBLIC_BY_INVITATION` to `"no"` in `deploy-prod.yml`
- `OPEN_TO_GOOGLE` to `"yes"` in `apps/dashboard/wrangler.jsonc`
- The stale lines in `docs/production-setup.md`, `docs/07-operations.md` and two plans; this plan's ticks; `docs/decisions/` for what you decide below

## Added by Balaji on 26 Dec 2026, with his yes to this plan

All six suggestions below are taken as written. And:

- **The world, not only India.** BellReply sells everywhere and stays ready for India. Pages and docs stop saying "in India" as the limit. WhatsApp numbers of other countries work. Foreign clients get their own price: the numbers are Balaji's, and paying is still its own launch
- **Selling pages say we are the best, and the best value for money.** Never "for small businesses"
- **The front page gets much shorter** and easy to read, and every section reads well in light and in dark
- **Dashboard look** (`feat/dashboard-look`): the side menu opens and closes, a profile icon for the owner, and a tidy-up of the screens that need it. The look items of pull request 1 move here
- Pull request 2 is split: the selling pages (`feat/selling-pages`) and the legal pages with the icons (`feat/launch-words`). The global work is `feat/global`

## Decisions for Balaji

| | Question | My suggestion |
| --- | --- | --- |
| 1 | Do new owners still wait until you let them in? | **Yes, keep it.** The free AI gives about 360 answers a day for everybody, and ran out on 26 Dec. The words on the pages already fit |
| 2 | Workers Paid, $5 a month, now? | **Not yet,** as long as 1 is yes. It is the first thing to buy when you want to let everybody in or sell a plan |
| 3 | The four checks on dev (step 14 B), although you want no more tests? | **Do them, 20 minutes.** They are the only proof that a stranger can't take over an account by sign-up. Everything else is skipped |
| 4 | Google may list the pages now? | **Yes,** with pull request 4 |
| 5 | Contact buttons in the chat when it can't start at all? Then the WhatsApp number is readable before the human check | **Later.** The number is on the business's website anyway, but it changes the API |
| 6 | `hello@bellreply.in` in place of the Gmail address? | **Yes.** Free at Cloudflare (Email Routing), 10 minutes by hand, then the GitHub variable `CONTACT_EMAIL` |

## By your hand

Before the launch:

1. The four checks on dev, [step 14 B](../docs/production-setup.md#14-passwords-and-opening-sign-up). An agent helps with the last one
2. Supabase (prod) → Authentication → Sign In / Providers → **Allow new users to sign up: on**
3. Read the public pages once on a phone: is every sentence true?
4. If 6 is yes: Email Routing for `hello@`, and write to it from another account

After the deploy:

5. Sign up with an address that was never used. It is under "New accounts" in the next morning email
6. Supabase: emails to more than 20 an hour for the first days
7. Search Console, 15 minutes

## Not now

- **Paying.** Stays its own launch, as decided on 26 Dec. It needs: Workers Paid, Dodo in live mode, a refund page, a postal address and phone number, payment words in the Terms, and three small fixes (`mayBuy` refuses everybody in live mode, the deploy doesn't check Dodo's settings, "Paid plans aren't open yet" is fixed text)
- A cap per visitor, so one person can't empty a Free bot's month. The docs avoid limits by address on purpose
- Owners deleting their own account: the nightly purge isn't built. By hand within 30 days, as the Terms say
- CERT-In's contact and 180 days of logs, the trademark search, `bellreply.com`, a bot that moves to a new address
- The leftovers of the new name in [production-setup](../docs/production-setup.md#what-is-left-of-the-new-name)

## Costs and risks

- **Money:** nothing new. GitHub minutes: four pull requests, each pushed once
- **The free AI and the 100,000 requests a day are shared by all websites.** With the waiting list on, you decide how many use them. One busy shop can still use up a day
- **Changed Terms:** every owner sees the yes page once more
- **Resend sends 100 emails a day,** for dev and production together

## What I don't know

- How the screens look at 360 px and in dark after these changes: nobody opens them. The browser tests on GitHub cover part
- Whether the keyboard fixes feel right on a real iPhone
- Whether `e2e/takeover.spec.ts` itself was green: its job was, on #59 and #61
