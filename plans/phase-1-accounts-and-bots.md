# Phase 1: Accounts and bots

Status: **approved by Balaji on 22 Dec 2026, with all suggestions** · On 22 Dec he also said to go ahead and complete the phase without a stop at each step · **Finished on 22 Dec 2026**

**Goal:** an owner can sign in, create a bot for their website, and only ever see their own data.

**Done when** (from docs/build-plan.md):

- [x] Two test owners can each create a bot (browser test, and Balaji on the live dev site with two Google accounts, 22 Dec 2026)
- [x] Neither can read the other's bot (pgTAP and browser tests), even by calling the Supabase API directly with their own sign-in

## Decisions for Balaji

The address in number 1 is decided. For the rest, say "yes to all" or tell me which ones to change.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Which web address and email sender until we own our own `.com` address? | **Decided by Balaji, 22 Dec:** his own domain, `old-name.bkads.in`, and we move later. Still my suggestion: send the emails with a free Resend account, from `hello@old-name.bkads.in` | See "The address for now" below |
| 2 | What happens when the owner taps the link in the email? | It opens a BellReply page with one "Sign in" button | Some email apps open links by themselves to check them, which uses up a one-time link. The button prevents that. It costs one extra tap |
| 3 | Use `proxy.ts` to refresh the sign-in? (docs/05 says yes) | No. The browser refreshes it by itself | OpenNext calls it experimental on Cloudflare. Our owner pages are ready-made and load data in the browser, so nothing in phase 1 needs it. The cost: an iPhone owner who stays away for over 7 days may have to sign in again |
| 4 | How does the security header allow Next.js's inline scripts? | A nonce (a one-time code), added by a few lines in our own Worker file as the page is sent | Pages stay ready-made. See "The security header" below |
| 5 | Does setup open the website to read the store's name? (docs/04 says yes) | Not yet. The store name starts as the address, such as `priyasarees.in`. Phase 2 reads the real name | Opening an address that someone typed needs the safety rules for the page reader, and those come in phase 2 |
| 6 | Build "delete bot" and "delete account" now? (docs/03 lists the two functions here) | No, move them to phase 4 with their screens | Nothing would use them yet. Without them the dashboard needs no Supabase secret key in this phase, which is safer |
| 7 | Where do the heavy tests run? | In GitHub CI. On your laptop only the light checks, and I ask before anything heavy | Your laptop ran out of memory on 22 Dec |

**If you say no to 3:** step 1 also tests `proxy.ts` on dev, before any screen depends on it.

## The address for now

`bkads.in` is already managed by Cloudflare, so its sub-domains are free to use.

| What | For now | After the move |
| --- | --- | --- |
| Dashboard | `old-name.bkads.in` | our own `.com` address |
| Chat (from phase 3) | `chat.old-name.bkads.in` | `chat.` at our own `.com` |
| Email sender | `hello@old-name.bkads.in`, through Resend | `hello@` at our own `.com` |

- This is the address of **dev**. Prod still starts in phase 6.
- Your website at `www.bkads.in` and your Zoho mail don't change. We only add records under `bellreply`.
- Sign-in emails can now reach any owner, not only you. Resend's free plan allows 100 emails a day for the whole account.
- The address is written in settings, never inside the code, so moving is a change of settings.

**Moving later:** change the address in the Worker settings, Supabase, Google, Turnstile and Resend. Owners sign in once more, and their data stays. **Move before real stores add the chat button.** The code in their website contains our chat address, so after that the old address must keep working until every store has changed it.

## The security header

`Content-Security-Policy` tells the browser which scripts may run. Next.js puts small scripts inside every page (7 in a simple test page), and a strict header blocks them.

| Choice | Good | Bad |
| --- | --- | --- |
| Nonce, the Next.js way | Official | Every page is built on each visit: slower, and risky on the free 10 ms limit. Needs `proxy.ts` |
| Hashes from Next.js (`sri`) | Pages stay ready-made | Experimental. It covers script files; whether it also covers the inline scripts isn't proven |
| **Nonce added by our Worker (suggested)** | Pages stay ready-made. No `proxy.ts` | It trusts every script in the page we send, so owner and shopper text must never be built into a page on the server |
| Allow all inline scripts | Easy | Weak: the sign-in cookies depend on this header |

If the suggested one fails in step 1, the backup is our own list of hashes made during the build, sent by the same Worker file.

## How we work

- One step at a time: build, check, commit, explain each new file, then the next step.
- Four small pull requests, opened as drafts so CI can run the heavy tests while we work. I ask before every push, pull request and merge, because a merge deploys to dev.
- Secrets go straight from you into Supabase, Google, Resend or Cloudflare. Never into this chat, the code or a commit.
- **Heavy steps are marked 🔶.** I check free memory and CPU, tell you what will run, and wait for your yes. Never two at once.

| Light, on your laptop | Heavy 🔶, CI first |
| --- | --- |
| Lint, type check, the Vitest files for the change | Dashboard build, local Supabase, all pgTAP tests, Playwright |

Making a migration needs the local database for a short time, so that part of steps 4 and 5 can't move to CI.

## Steps

### Pull request A: safety first

Branch `feat/dashboard-security`. It also carries this plan and the commit that closes phase 0.

**1. Security headers** ✅ done, without a heavy build

- `apps/dashboard/worker/`: wraps the OpenNext Worker, adds the nonce and the headers in docs/05. `wrangler.jsonc` points to it.
- The header allows only our own site and Turnstile; step 2 adds the Supabase address. Inline styles stay allowed if Next.js needs them; scripts don't.
- `public/_headers`: the plain safety headers for files that skip the Worker.
- **Check:** in the local Cloudflare runtime the page loads and responds to a click with no blocked scripts, and an inline script without the nonce is blocked.

**2. Settings and the secret check** ✅ done; the clean build is checked in CI with the pull request

- `apps/dashboard/env.ts`: reads the settings with `parseEnv`. `turbo.json` learns the new names, so a build made with old settings is never reused.
- CI and deploy: the public settings come from GitHub. The CI build uses fake ones.
- `scripts/check-bundle.sh`: fails when browser files contain a Supabase secret key (`sb_secret_...`) or `service_role`. Runs in CI after the build.
- **Check:** a planted fake key makes the script fail; the clean build passes in CI.

**3. Prove it on dev** ✅ done

- You OK the push, the pull request and the merge.
- `old-name.bkads.in` already shows the dashboard: Balaji added it in Cloudflare on 22 Dec. This step also writes it in `wrangler.jsonc`, so the code and Cloudflare agree. The old `workers.dev` address of the dashboard is switched off, so there is only one. The live check in the deploy uses the new address.
- **Check:** `https://old-name.bkads.in` works on your phone, with the header there and nothing blocked. `www.bkads.in` still works.

### Pull request B: the database

Branch `feat/accounts-and-bots-db`. The SQL is already in docs/03; schema files first, then generated migrations.

**4. Plans and accounts** ✅ done

- `schemas/accounts.sql`: `plans`, `accounts`, `my_account_id`, the sign-up trigger, RLS, `revoke` for every table and function, then only the grants in docs/03.
- A hand-written migration adds the three plans, because rows can't live in `schemas/`.
- `tests/database/accounts.test.sql`, and the exact list of browser rights in `access.test.sql` grows.
- **Check:** the generated migration contains the sign-up trigger, which sits on Supabase's own `auth.users` table. If the tool leaves it out, it goes in by hand and the docs say so.

**5. Bots** ✅ done

- `schemas/bots.sql`: table, index, the triggers `bots_enforce_limits`, `bots_normalize` and `set_updated_at`, RLS, `revoke`, column grants.
- One addition to docs/03: the database itself accepts only `https://` website addresses. Owners can write this column straight from the browser, so the form's check isn't enough.
- `seed.sql`: Store A and Store B with one bot each, for local use only.
- `tests/database/bots.test.sql`; types regenerated.
- **Check:** all pgTAP tests in CI. For each policy I write the query that would try to leak another store's data, and you see it fail.

### Pull request C: sign-in

Branch `feat/sign-in`. Needs your accounts, below.

**6. Building blocks** ✅ done

- `packages/ui`: Button, TextInput, Card and EmptyState from the design system, using its colours only. 48 px touch targets.
- `apps/dashboard/lib/supabase/`: one browser client and one server client. Cookies are `Secure` online and `SameSite=Lax`; the library doesn't promise `Secure` by itself, so we set it.
- **Check:** Vitest for each component.

**7. Sign-in screens** ✅ done

- `/signin`: Google button, or email with the Turnstile human check. Same page for new and returning owners.
- `/signin/check-email`: send again after 60 seconds, change email. The email address is kept in the browser tab, never in the web address.
- `/signin/confirm`: the "Sign in" button from decision 2. The one-time code sits after a `#` in the link, so it never reaches our server or its logs. An old link shows "This link has expired. Send a new one."
- `/auth/callback`: finishes Google sign-in in the browser. An owner without a bot goes to setup, others go to Home. No address to go to is ever read from the link.
- `supabase/templates/sign-in.html`: the email, with the words in docs/01.
- **Check:** Vitest: each message, the saving state, and no banned words.

**8. Local sign-in** ✅ done

- `config.jsonc`: Auth, its API and the test mailbox, with links that last 1 hour and Cloudflare's public Turnstile test keys. Studio, storage and the rest stay off to save memory.
- **Check:** ask for a link, open it from the test mailbox, sign in. Then the same with the link opened in a different browser. Google is tested on dev only.

**9. Prove it on dev** ✅ done

- **Check:** you sign in with Google and with email on your phone, also with the email opened on a different device. A second person's email address gets a link too, and it doesn't land in spam.

### Pull request D: create a bot

Branch `feat/create-bot`.

**10. `POST /api/bots`** ✅ done

- `packages/shared`: the zod schema first, one function that cleans a website address, error codes with `AppError`, and `limits.ts`.
- `priyasarees.in` works without `https`; `http` becomes `https`; the path is dropped; IP addresses and `localhost` are refused.
- The route checks the `Origin` header, the signed-in user (`getUser()`), then the body. It finds the account from the user and inserts with the owner's own login, so RLS and the plan's bot limit apply. No secret key.
- It returns `botId` and `publicKey`. `jobId` joins in phase 2 with learning.
- **Check:** Vitest: good address, bad address, signed out, wrong origin, unknown field, limit reached.

**11. Setup and the dashboard frame** ✅ done

- `/app/setup`: "What's your website address?" and one button.
- Menu on the left, a bar at the bottom on a phone: Home, Chats, Leads, Your bot, Settings.
- Home shows the store's address and that learning comes next, without promising anything is running. Chats and Leads show their empty text. Your bot shows its name. Settings shows the email and "Sign out everywhere".
- A signed-out visitor to `/app` goes to `/signin`. The page itself holds no data, so nothing shows before that.
- **Check:** Vitest: loading, empty, error and filled; owner text such as `<img onerror>` shows as letters.

**12. First Playwright test** ✅ done: 12 tests, about 4 CI minutes

- `e2e/`, `pnpm test:e2e`, and a CI job that runs only when app code changed. Chromium, plus WebKit at 390×844.
- **Two owners:** each signs in and creates a bot. Then each asks the Supabase API directly for the other's bot and gets nothing, and can't change it either.
- **Same moment:** one Free owner sends two requests at once. One bot is made, the other gets the limit message.
- **Headers:** every screen has the security header and nothing is blocked.
- **Every screen:** accessibility check (axe), light and dark.
- **Check:** green in CI. I note how many CI minutes it takes.

**13. Prove it on dev and close the phase** ✅ done

- Two of your Google accounts each create a bot. We go through "Done when" on your phone.
- I look at the CPU time of `POST /api/bots` on Cloudflare. It is the first page or route that Next.js runs live. **Result, 22 Dec:** all requests of the day together, 1,120 of them: the slowest 1% used 172 ms, over the free 10 ms, with 0 errors. Not split by page or route yet. Cloudflare's docs allow going over now and then. Pages and links are served without starting Next.js; unknown addresses, which bots scan for, and `POST /api/bots` do start it.
- Docs updated: 00 (decisions), 03, 04, 05, 06, 07 and `screens.md`. Then stop; phase 2 gets its own plan.

## Tests

| Kind | What it proves |
| --- | --- |
| pgTAP: RLS | Store A reads only its own account and bot; can't add, change or delete Store B's |
| pgTAP: grants | The exact list of what browsers may touch. An owner can't set `plan_id`, `plan_source`, `plan_expires_at`, `public_key` or `status`. Signed-out visitors read only `plans` and call no functions |
| pgTAP: rules | Sign-up makes one Free account; a name over 80 letters is cut; a second bot on Free fails; a fourth website address fails; addresses are cleaned |
| Vitest | Screens, the address cleaner, `POST /api/bots` |
| Playwright | Two owners, headers, accessibility, phone size, dark mode. Two bots added at the same moment on Free: only one gets in (pgTAP can't test this, it uses one connection) |

## What you do

All free. Steps 1 and 2 can be built before any of this.

**Before step 3**

- [x] **Supabase** (`bellreply-dev` → Settings → API Keys): copy the project URL and the **publishable** key. Leave the secret key where it is
- [x] **Cloudflare:** connect `old-name.bkads.in` to the dashboard
- [x] **Cloudflare:** check that the API token from phase 0 may change `bkads.in` (Zone → Workers Routes → Edit)
- [x] **GitHub secrets** (Settings → Secrets and variables → Actions): `SUPABASE_URL_DEV`, `SUPABASE_PUBLISHABLE_KEY_DEV`. Both are safe to show, so Secrets or Variables would do; the deploy reads Secrets

**Before step 9**

- [x] **Google Cloud:** a project "BellReply", its consent screen, and an OAuth client of type "Web application". I give you the exact redirect address. Ask only for name, email and profile
- [x] **Resend:** add the domain `old-name.bkads.in`, with click and open tracking off
- [x] **Resend:** create an API key that can only send, for this domain only
- [x] **Cloudflare Turnstile:** a widget for `old-name.bkads.in`. Put its site key in the GitHub variable `TURNSTILE_SITE_KEY_DEV`
- [x] **Supabase → Authentication:** paste in the Google client ID and secret, the Resend key as custom SMTP, the Turnstile secret, our addresses, and the email text. The click list is `docs/sign-in-setup.md`

**During the phase**

- [ ] Say yes or no before each heavy step 🔶, push, pull request and merge
- [x] Have a second Google account ready for step 13

## Risks

| Risk | What we do |
| --- | --- |
| The laptop runs out of memory again | Heavy work goes to CI. On the laptop: ask first, one at a time, smallest set of services |
| The nonce in our Worker file fails on dev, though it works locally | Seen in step 3, before any screen depends on it. Backup: our own hashes |
| `POST /api/bots` goes over Cloudflare's free 10 ms | Not measured on its own; see step 13. The first step of phase 2 splits the CPU time by route. Backup: the browser adds the bot directly, which RLS and the limit trigger already guard |
| Sign-in emails land in spam, because the sender is new | Tested with Gmail in step 9. Google sign-in is the first button |
| Your other websites share the name `bkads.in` with the dashboard | Sign-in cookies stay on `old-name.bkads.in` only, and every change checks where the request came from |
| The phase 0 API token can't change the address | The deploy stops with an error and the old version stays. You widen the token, for `bkads.in` only |
| Turning on Turnstile in Supabase also affects Google sign-in | It doesn't: tested on the local Supabase on 22 Dec |
| A mistake in a policy shows one store's data to another | pgTAP, Playwright, and you read each policy with me |
| Private repo has 2,000 CI minutes a month | Browser and database tests run only when their code changed |
| Anyone who finds the dev address can sign in with Google | They get an empty Free account on dev. No real store data goes on dev in this phase |
| New packages | Five: `@supabase/supabase-js`, `@supabase/ssr`, `lucide-react` (the icons the design system names), `@playwright/test`, `@axe-core/playwright`. All free |

## Places where the docs disagree or are unclear

Step 13 fixes the docs. Tell me if you want any of these the other way.

| What | I will do |
| --- | --- |
| A website that doesn't open: docs/04 still creates the bot, `screens.md` saves nothing | Phase 1 doesn't open it. Phase 2 decides; docs/04 wins by our rule |
| Setup step 1 is phase 1 in the build plan, phase 2 in `screens.md` | The question and button now, learning and its progress in phase 2 |
| Phone menu: docs/01 ends with "More", the prototype with "Settings" | Settings now, since it is the only extra page. "More" when Insights and Plan exist |
| Does `www.store.in` use one of the 3 addresses? docs/01 says it counts as one with `store.in` | Save it without `www.`; phase 3 accepts both |
| docs/03 lists the bot's `look` and `rules` defaults, but nothing reads them until phase 3 | Leave them empty (`{}`), as the table does by default |
| docs/07 gives the dashboard a Turnstile secret | Not needed: Supabase does that check and holds the secret |

## Not in phase 1

Reading the website, PDFs, FAQs and the learning worker (phase 2); the chat button and chat window (phase 3); editing the bot, choosing light or dark by hand, alerts, deleting a bot or account (phase 4); more than one bot and the website switcher (phases 4 and 5); counting sign-ups in `product_events` (its table comes in phase 2); alert emails (phase 7); buying our own `.com` address and moving to it; prod (phase 6). The first page stays "Hello BellReply", with a link to sign in.

`CLAUDE.md` isn't changed. Your three suggested edits still wait for a yes: Node 22 to 26, "plan first", and "change `schemas/` first".

## Review notes (Claude, 22 Dec 2026)

Checked against docs 00, 01, 03, 04, 05, 06, 07, the build plan, `screens.md`, the phase 0 plan, the docs review and the code from phase 0.

- Fixed: the "two bots at the same moment" test needed an extra package. It moved to Playwright, which needs none.
- Fixed: steps 1 and 2 were said to need your accounts. Only step 3 does.
- Fixed: heavy tests can only run in CI once a pull request exists, so they open as drafts.
- Tested in a scratch copy: a dashboard page that needs clicks still comes out ready-made, with 7 inline scripts in it.
- Changed at Balaji's request: `old-name.bkads.in` for now instead of `workers.dev` and Resend's test sender. A public lookup shows `bkads.in` on Cloudflare, mail at Zoho, and `old-name.bkads.in` unused.
- Checked online on 22 Dec: `https://old-name.bkads.in` shows the phase 0 page with a valid certificate, `www.bkads.in` still works, and Resend shows the domain as verified.
- **Not checked:** what the API token may change. Only you can see that.
- Tested in step 1, in the local Cloudflare runtime: the page loads and React starts, all inline scripts carry the code, and scripts without it are blocked.
- **Not tested:** the Next.js hashes and `proxy.ts` on Cloudflare. We use neither.
- Read on the official pages: Supabase's sender and email text limits, Resend's sender and free plan limits, Cloudflare's rules for custom addresses, OpenNext's `proxy.ts` status, the Next.js header guide, and what Turnstile needs in the header. Google's page says apps that ask only for name, email and profile don't need a list of test users.
