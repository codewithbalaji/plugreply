# Docs review before phase 0

Status: **done, waiting for Balaji's review** · 22 Dec 2026

Every file in `docs/` and `SETUP.md` was read and compared with the others, the prototype and the official pages of the tools. `CLAUDE.md`, prices and plan limits were not changed.

## Mistakes that would have broken the build

All in the database doc. The old SQL was run on a throwaway Supabase Postgres 17 and failed in the first two places below. The corrected SQL was then run from the edited doc without errors.

| Problem | Fix |
| --- | --- |
| The first migration used the `accounts` table before it existed | `my_account_id` moved to the accounts migration |
| The search function used a setting Supabase doesn't allow there | The setting is now made inside the function |
| Supabase opened every new table and function to browsers by default | New ones are now closed unless a migration opens them |
| Deleting an account left the owner's email behind | The sign-in user is deleted, and everything else goes with it |
| A yearly plan would have got its messages once a year | Messages now reset monthly on every plan |
| Two bots added at the same moment could pass the plan limit | The account is locked while the limit is checked (written down, built in phase 1) |
| A name longer than 80 characters would have blocked sign-up | It is cut to 80 |

Also tested: one store can't read or change another store's bots, an owner can't change their own plan, and 50 calls at once with one message left let exactly one through.

## Places where docs disagreed

| Topic | Now |
| --- | --- |
| Days of grace after a failed payment | 3, as in the prototype and planning doc (some docs said 7) |
| How the bot talks | Friendly or Formal ("Short" removed) |
| When the bot asks for name and phone | Only when it can't answer (default), At the start, After 3 messages, Never |
| Web addresses of screens | As in the product spec; `screens.md` follows it. Labels inside the prototype are older |
| Home numbers | Last 7 days, as in the product spec (the prototype says today) |
| Setup step 1 | Asks only for the website; the store name comes from the site |
| Daily summary email | Off until the owner turns it on |
| Field limits, status names and alert types | The same in the product, database and API docs |

## Brought up to date

- Versions, Supabase key names, the renamed Cloudflare test tool, migration names, and what is set up in which phase.
- The rules for the coding agent were copied in docs/00. The copy is now a link to `CLAUDE.md`.
- Curly quotes inside code are now straight, so copied code works.
- `research.md` and `niche.md` are kept as history, with a note saying which docs win.

## Balaji decides

| Question | Needed by | My suggestion |
| --- | --- | --- |
| Three lines in `CLAUDE.md`: Node 22 to 26, "plan first", and "change `schemas/` first" | Phase 0 | Yes |
| When to buy our own `.com` address (costs money). Without a domain you own, Resend can't email real owners | Phase 6 | Just before the beta |
| Should Free owners get an email when a shopper leaves a message? Two docs disagree | Phase 7 | Yes: a missed shopper is a lost sale |

## To check later

| What | When |
| --- | --- |
| Next.js sign-in hook on Cloudflare: works locally, but OpenNext calls it experimental | Phase 1, on dev |
| Browser security header and Next.js inline scripts | Phase 1 |
| Keyword search needs every word to match, so full questions rarely match | Phase 2 |
| Rate limiting on Cloudflare's free plan | Phase 3 |
| Dodo's list of subscription statuses | Phase 5, test mode |
| Shopify stops script tags added by apps on 1 Mar 2027. Its page doesn't mention code pasted into a theme, which is what we use | Phase 3, on a test store |
