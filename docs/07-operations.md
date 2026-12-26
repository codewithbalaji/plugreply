# BellReply deployment and operations

Dec 22, 2026 · @Balaji D

How BellReply is set up, configured, deployed, watched and recovered, on free tiers until there are paying customers. Accounts are created by Balaji, not by the coding agent: the agent writes config and workflows and lists what it needs.

## Environments

| Environment | Purpose | Supabase | Cloudflare | Address |
| --- | --- | --- | --- | --- |
| Local | Building and tests | `supabase start` (Docker) | `wrangler dev` with Miniflare | `localhost:3000` dashboard, `localhost:8787` chat API, `localhost:8788` learning worker |
| Dev | Shared testing | Project `bellreply-dev` (free) | Workers named `*-dev` | `dev.bellreply.in` and `chat-dev.bellreply.in` ([all addresses](02-architecture.md#web-addresses)) |
| Prod | Real businesses, the free beta included | Project `bellreply-prod` (free until the first spend) | Workers named without suffix | `bellreply.in` and `chat.bellreply.in` ([all addresses](02-architecture.md#web-addresses)) |

Each environment has a name under `env` in the three `wrangler.jsonc`. Their addresses are written only there: the workflows read them with `scripts/addresses.mjs`. The names at the top end in `-local`, so a deploy that forgets `--env` never touches production. Setting up production by hand: [production-setup.md](production-setup.md).

The free Supabase plan allows two active projects, which is exactly dev and prod. The limit counts every active project you own, including ones for other work. Each environment has its own keys for everything; nothing is shared between dev and prod.

## Accounts to create (Balaji)

All free. Each signs up with the BellReply business email, kept separate from any work account.

| Service | Used for | When |
| --- | --- | --- |
| GitHub | Repo, CI, backups | Phase 0 |
| Cloudflare | Workers, Queues, Workers AI, Turnstile, DNS | Phase 0 |
| Supabase | Two projects | Phase 0 (dev), phase 6 (prod) |
| Resend (suggested, open) | Sign-in and alert emails | Phase 1 |
| Dodo Payments | Test mode first, live at paid launch | Phase 5 (test), phase 8 (live: needs KYC) |
| Google Cloud | Google sign-in OAuth client | Phase 1 |
| UptimeRobot | Looks every 5 minutes if we are up | Phase 6 |
| Shopify Partners | A free development store for tests | Phase 6 |
| Domain registrar | `bellreply.in`, Balaji’s since 26 Dec 2026 | Now. Automatic renewal on |

PDFs and logos go in Supabase Storage (1 GB free), because R2 needs a checkout to switch on. The code reaches files only through `packages/shared/src/files.ts`, so switching is that file and `apps/dashboard/lib/upload.ts`, which sends one from the browser.

## Configuration

Every value is read through a zod-checked `env` object in each app; a missing value stops the app at start with the variable’s name. The ones for Dodo are different: while one is missing or wrong, nobody can buy a plan, the log names it (`dodo_settings`), and everything else works. `.env.example` (dashboard) and `.dev.vars.example` (each Worker) list every name with a fake value. On your computer the dashboard’s `SUPABASE_SECRET_KEY` is in `.env.local` and the Workers’ secrets are in each one’s `.dev.vars`: copy `.dev.vars.example`. Without it the chat Worker doesn’t start, so `pnpm dev` needs it too. CI does the same. Don’t give the dashboard a `.dev.vars`: Wrangler would then ignore its `.env.local`.

| Name | Dashboard | Chat API | Learning | Secret? |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` (dashboard pages), `SUPABASE_URL` (all Workers, also the dashboard’s for its security header) | ✓ | ✓ | ✓ | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓ |  |  | No |
| `SUPABASE_SECRET_KEY` | ✓ (server only) | ✓ | ✓ | Yes |
| `SESSION_SIGNING_KEY` (32 bytes, base64) |  | ✓ |  | Yes |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (dashboard), `TURNSTILE_SITE_KEY` (chat API) | ✓ | ✓ |  | No |
| `TURNSTILE_SECRET_KEY` (sign-in’s own is in Supabase’s Auth settings) |  | ✓ |  | Yes |
| `DODO_API_KEY`, `DODO_WEBHOOK_SECRET` | ✓ |  |  | Yes |
| `DODO_PRODUCT_STARTER_MONTHLY`, `DODO_PRODUCT_GROWTH_MONTHLY` (one id, or several with commas: the first is sold) | ✓ |  |  | No |
| `DODO_ENV` (`test_mode` or `live_mode`) | ✓ |  |  | No |
| `BILLING_ACCOUNTS` (the accounts that may buy: ids with commas) | ✓ |  |  | Yes |
| `DODO_API_ORIGIN` (the stand-in for Dodo; only on a computer and on GitHub) | ✓ |  |  | No |
| `RESEND_API_KEY` |  |  | ✓ | Yes |
| `EMAIL_FROM` |  |  | ✓ | No |
| `CONTACT_EMAIL` (where “Reply” on our emails goes, from the GitHub variable of the same name; empty: to `EMAIL_FROM`) |  |  | ✓ | No |
| `APP_URL` | ✓ | ✓ | ✓ | No |
| `NEXT_PUBLIC_CHAT_URL` (dashboard pages), `CHAT_URL` (the chat’s main address, for the line of new bots and the dashboard’s security header. The chat API answers at whichever address of ours was asked) | ✓ |  |  | No |
| `NEXT_PUBLIC_DELETING` (`on`: owners can delete their bot and their account. Anything else, or nothing: no buttons, and the server refuses) | ✓ (at build time) |  |  | No |
| `APP_ENV` (`local`, `dev` or `prod`) | ✓ | ✓ | ✓ | No |
| `MORNING_EMAIL_TO` (who gets the morning email, and one on a day when the chat finds the free AI used up. Missing: no email, and the log lines `morning_email` and `used_up_email` say `no_address`) |  |  | ✓ | Yes |
| `NEXT_PUBLIC_CAN_BUY` (`no` in `deploy-prod.yml`, else `yes`. `no`: no screen offers a plan to buy. It never opens buying: the server refuses without Dodo’s settings) | ✓ |  |  | No |
| `NEXT_PUBLIC_FEEDBACK_WHATSAPP` (the number behind “Tell us what you think” and “Write on WhatsApp” in Help, from the GitHub variable `FEEDBACK_WHATSAPP`; empty: no button) | ✓ |  |  | No |
| `NEXT_PUBLIC_CONTACT_EMAIL` (where our pages tell people to write, from the GitHub variable `CONTACT_EMAIL`; empty: `hello@bellreply.in`) | ✓ |  |  | No |
| `NEXT_PUBLIC_BY_INVITATION` (`yes` in `deploy-prod.yml`, else `no`: `yes`: `/signup` has no form, and the front page and sign-in say “by invitation”. Supabase’s own switch is what really refuses: production-setup, step 14) | ✓ |  |  | No |
| `VERSION` (the commit, set by the deploy) |  | ✓ |  | No |
| `AI_ANSWER_MODEL`, `AI_EMBED_MODEL` |  | ✓ | ✓ | No |

Supabase’s older `anon` and `service_role` keys are being phased out, so only the new publishable (`sb_publishable_...`) and secret (`sb_secret_...`) keys are used. `NEXT_PUBLIC_*` values are built into the browser code, so the deploy workflow needs them at build time, from GitHub. The chat’s address it takes from `CHAT_URL` in `workers/chat-api/wrangler.jsonc`, so it is written in one place, and gives it to the dashboard’s Worker too. The dashboard refuses a publishable key that doesn’t start with `sb_publishable_`, so the secret key can’t be pasted there by mistake. Never put a `NEXT_PUBLIC_*` name in the dashboard’s `wrangler.jsonc`: OpenNext prefers that file over the real value.

Bindings (in `wrangler.jsonc`, not env vars): `AI` (Workers AI), `LEARN_QUEUE` producers, and in the chat Worker five `ratelimits`: `REQUESTS_PER_IP`, `WINDOWS_PER_IP`, `NEW_CHATS_PER_IP`, `MESSAGES_PER_CHAT`, `MESSAGES_PER_BOT`. Their numbers must be those of `limits.ts` (a test compares them). A `namespace_id` belongs to the whole Cloudflare account, so prod has its own (7321 to 7325, dev 7311 to 7315), and no other website there may use the same: two Workers with one id would count together, and visitors on dev could use up the limit of production. Secrets are set with `wrangler secret put` for Workers and the Cloudflare dashboard for the Next.js Worker; GitHub Actions gets:

| At GitHub | Names |
| --- | --- |
| Secrets for both | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_ACCESS_TOKEN`, `WORKERS_AI_TOKEN` for the scores, and `BACKUP_REPO_TOKEN`, which can only write to the private repo with the backups |
| Secrets, each with `_DEV` and with `_PROD` at the end | `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, and four that aren’t really secret: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `TURNSTILE_SITE_KEY` (sign-in), `TURNSTILE_CHAT_SITE_KEY` (without it the chat Worker’s deploy fails) |
| Variables | `WORKERS_SUBDOMAIN`, `CONTACT_EMAIL` (production needs it), `FEEDBACK_WHATSAPP`, `BACKUP_PUBLIC_KEY` (starts with `age1`; until it is there, the nightly backup is skipped) |

Google sign-in and custom SMTP are set in each Supabase project’s Auth settings, with redirect URLs for that environment only. The sign-in email is `packages/db/supabase/templates/sign-in.html`: when it changes, paste it into both Supabase projects. The settings themselves are listed in `docs/sign-in-setup.md`.

### The learning worker before its first deploy

The deploy fails until these exist, once per environment:

1. Two queues: `learn-pages-dev` and `learn-dlq-dev`. The deploy token needs Account → Queues → Edit.
2. The secret `SUPABASE_SECRET_KEY` on the Worker `bellreply-learn-dev` (its own Supabase secret key, named `workers`). The Worker refuses to start without it.

It also needs `SUPABASE_URL`, which the deploy workflow passes in. `TEST_SITE_ORIGIN`, `AI_EMBED_MODEL=fake` and the chat Worker’s `AI_ANSWER_MODEL=fake` are for your computer and CI only.

For the emails “Your bot is ready” and “Your bot is live”, once per environment: a Resend key of its own (API Keys, Create. Name `learn-dev`, permission Sending access, domain `bellreply.in`), saved on the Worker `bellreply-learn-dev` as the secret `RESEND_API_KEY`. The deploy works without it: then emails wait in `alerts`, for a week at most, and learning goes on. `EMAIL_FROM` is in `wrangler.jsonc`. Resend’s free plan sends 100 emails a day and 3,000 a month, sign-in emails included, so at most 50 of these go in 24 hours (`waiting_alerts`).

### The timer of the nightly clean-up

The learning worker’s deploy also sets its timer (docs/02, “Scheduled jobs”). A free Cloudflare account has 5 Cron Triggers for all websites together, and each environment needs one.

- **Before the first deploy with it,** count them: in Cloudflare, Workers & Pages, open each Worker, Settings, Trigger Events. If 5 are in use, `wrangler` puts the new learning worker online, can’t set the timer and ends with an error. The database is changed by then, but the chat Worker and the dashboard stay on their old version.
- **Did it run?** Workers & Pages, `bellreply-learn-dev`, Settings, Trigger Events, View events. A new timer can take 15 minutes to start working. “Success” there only means that the run ended. What it did is in the Worker’s logs: look for `clean_up`. It looks like `{"event":"clean_up","chats":12,"files":0,"ms":840}`. 4,000 chats or 700 files mean that the next night goes on.
- **Something failed:** there is also a line `clean_up_failed` with the step (`delete_chats`, `list_files`, `delete_files` or `forget_files`) and a code. Never a file’s name. `TooSlow` means no answer within 10 seconds.
- **The morning email** goes out in the same run. `morning_email` says what became of it: `sent`, `no_address` (the secret `MORNING_EMAIL_TO` is missing), `no_key` (`RESEND_API_KEY` is missing), or an `error`. `morning_numbers_failed` means that the database didn’t give the numbers.
- **Dev and prod** each have a `triggers` line under their `env`, at the same time. Never put one at the top of `wrangler.jsonc`: every environment, and a computer too, would take that one over.
- **To take the timer away,** deploy `"crons": []`. Leaving the line out keeps the timer that is there.

### The chat Worker before its first deploy

The deploy fails until these exist, once per environment, and the old version stays online:

1. Three secrets on the Worker `bellreply-chat-dev`: `SUPABASE_SECRET_KEY` (its own Supabase secret key, named `chat`), `SESSION_SIGNING_KEY` (`openssl rand -base64 32`) and `TURNSTILE_SECRET_KEY`.
2. A Turnstile widget for the chat’s hostname. Its site key is the GitHub secret `TURNSTILE_CHAT_SITE_KEY_DEV`.
3. No DNS record for the chat’s address: the deploy makes it, as for the dashboard. Cloudflare also makes a certificate for it, which can take minutes. The last step waits up to 10. If the first run is red only there, open the address yourself and then run the job again.

It also puts messages in the queue `learn-pages-dev`, for the email “Your bot is live”. The learning worker and the dashboard need that queue already, so there is nothing new to make.

The deploy passes in `VERSION`, `SUPABASE_URL` and `TURNSTILE_SITE_KEY`. `APP_URL`, `CHAT_URL` and `AI_ANSWER_MODEL` are in `wrangler.jsonc`. To measure answers on dev: `workers/chat-api/scripts/measure.mjs`, which says how at its top.

### The places for PDFs and logos

Once per environment, in the Supabase dashboard under Storage, two buckets, without versioning and without policies:

| Name | Public | At most, a file | Only |
| --- | --- | --- | --- |
| `private-files` | No | 10 MB | `application/pdf` |
| `logos` | No | 100 KB | `image/png` |

While `logos` isn’t there, visitors see the first letters, and an owner who chooses a logo reads “Something went wrong. Please try again.” On your computer and in CI they come from `packages/db/supabase/config.jsonc`. `pnpm stack:start` leaves Storage out, to keep a laptop light; `pnpm stack:start:files` starts it too.

### The dashboard before it can start learning

Once per environment:

1. The queue `learn-pages-dev`, which the learning worker already needs. The dashboard sends to it through the binding `LEARN_QUEUE`.
2. The secret `SUPABASE_SECRET_KEY` on the Worker `bellreply-dashboard-dev` (its own Supabase secret key, named `dashboard`, so it can be changed without touching the Workers’ one). Without it the deploy still works and bots are saved, but nothing is learned and no page can be removed.

### The dashboard before owners can pay

Once per environment. Test mode and live mode at Dodo share nothing: each has its own products, key and webhook.

1. At Dodo, two monthly products in rupees with tax included, for 20 years. Their ids go into `apps/dashboard/wrangler.jsonc` (`DODO_PRODUCT_…`); they aren’t secret. **When a price changes,** make a new product and put its id in front, with a comma: `"pdt_new,pdt_old"`. The first one is sold. The old one must stay as long as anybody pays with it: without it our server doesn’t know the product, and at the next message a paying owner’s plan no longer follows Dodo.
2. At Dodo, Settings, Subscriptions. **On:** Subscription Grace Period, 3 days, then on hold; Collect Plan Change Payments by Payment Link. **Off:** customers cancelling, changing or pausing a plan by themselves; Allow Multiple Subscriptions.
3. At Dodo, Developer, API Keys: a key that may write customers, checkout sessions and subscriptions, and read payments.
4. At Dodo, Developer, Webhooks: the dashboard’s address with `/api/webhooks/dodo` at the end, and every kind that starts with `subscription.` or `payment.`. A plan starts with the money, so without the payment ones it can start late.
5. Three secrets on the dashboard’s Worker. Each command asks for the value, so it is never in the history of the terminal:

```sh
pnpm --filter @bellreply/dashboard exec wrangler secret put DODO_API_KEY --env dev --profile bellreply
pnpm --filter @bellreply/dashboard exec wrangler secret put DODO_WEBHOOK_SECRET --env dev --profile bellreply
pnpm --filter @bellreply/dashboard exec wrangler secret put BILLING_ACCOUNTS --env dev --profile bellreply
```

Without them the deploy still works, and owners read “You can’t buy a plan yet.” **Production has none of them until phase 8.** Its webhook then answers 500 and changes nothing. No screen there offers a plan (`NEXT_PUBLIC_CAN_BUY`): it becomes `yes` together with Dodo’s settings.

On a computer and on GitHub, `e2e/dodo.mjs` stands in for Dodo. Its first lines say how to start it and what a test can ask of it.

### Workers

Worker names: `bellreply-dashboard`, `bellreply-chat`, `bellreply-learn`, each with `-dev` on dev. Their settings are in the three `wrangler.jsonc`. `wrangler` builds the button and the chat window itself before every `dev` and `deploy` of the chat API, and gives them the headers of `workers/chat-api/_headers`.

This Cloudflare account also runs Balaji’s other websites, which share its free limits: 100,000 visits a day, the free AI, and 5 Cron Triggers. Dev uses one of those, and prod one.

The dashboard serves pages made at build time from its static files (OpenNext’s static assets cache), so they use almost none of the 10 ms CPU limit. Those pages change only with a deploy; a page that must refresh by itself needs the R2 cache.

## Repo and branches

- One repo, private (public only from 25 to 26 Dec 2026), `main` always deployable. Work on short branches named `feat/...`, `fix/...`; squash-merge pull requests with Conventional Commit titles (`feat(chat): stream answers`).
- Turborepo runs tasks only for changed packages.
- Node 26 LTS (`.nvmrc`), pnpm 12 (pinned in `package.json` `packageManager`). Use the latest stable version of every tool; Dependabot suggests updates weekly.

## Workflows (GitHub Actions)

| Workflow | Trigger | Does |
| --- | --- | --- |
| `ci.yml` | Pull request; also called by the deploy to dev | Everything in the testing doc’s CI list |
| `deploy-dev.yml` | Push to `main` | Run CI, without the slow tests that already passed with the same files (docs/06, “What runs again after a merge”), apply migrations to dev (`supabase db push --remote=<project>`; without `--remote` it goes to the local database), deploy both Workers and the dashboard to dev, smoke test |
| `deploy-prod.yml` | Manual (`workflow_dispatch`), only from `main` | You type `prod`. Then: backup, database, Workers, check. When something fails after the backup, the Workers go back to the version before. See “Deploying” |
| `backup.yml` | Nightly 20:37 UTC (2:07 AM India), before each deploy to prod, and by hand | The whole production database, locked, into the private repo `bellreply-backups`, kept for 14 days. See “Backups” |
| `restore-rehearsal.yml` | Manual (`workflow_dispatch`) | Makes a backup of dev or prod, brings it back into an empty database that exists only for that run, and compares |
| `keepalive.yml` | Every 3 days | One query to dev so the free project isn’t paused after a week idle |
| `evals.yml` | Manual (`workflow_dispatch`) | The search score or the answer score (docs/06), on a database that lives only for that run, or the score of the page check, which needs none. It asks which score, which AI and how many questions. Needs the secret `WORKERS_AI_TOKEN`, a Cloudflare token that can only use Workers AI |
| `woocommerce.yml` | Manual (`workflow_dispatch`) | Makes a WordPress with WooCommerce that exists only for that run, adds our line with WPCode, and chats on it |

Prod stays awake because UptimeRobot asks for `/api/v1/health?deep=1` every 5 minutes, and that asks the database.

### WooCommerce, and why WPCode

Run `woocommerce.yml` when the button, the steps on the screen or the plugin changes, and before a release. It always takes the newest WooCommerce and the newest WPCode, because owners do too. When it is red at the box “Footer” or at “Save Changes”, WPCode has changed its screen: change our steps too.

Our steps name [WPCode](https://wordpress.org/plugins/insert-headers-and-footers/) until our own plugin comes (set aside until the first owner with WordPress). Looked up on wordpress.org on 24 Dec 2026:

| Plugin | In use on | Last update | Tested with WordPress |
| --- | --- | --- | --- |
| **WPCode** (`insert-headers-and-footers`) | 3 million websites | 3 Dec 2026 | 7.2, the newest |
| Header Footer Code Manager | 600,000 | 26 Nov 2026 | 7.1.5 |
| Insert Headers And Footers (`wp-headers-and-footers`) | 200,000 | 8 Dec 2026 | 7.2 |
| Head, Footer and Post Injections | 200,000 | 28 Mar 2026 | 6.9 |
| Head & Footer Code | 100,000 | 31 Aug 2026 | 7.1.5 |

WPCode is used most by far, is kept up to date, and its free version has one box named Footer that goes on every page. Its code prints the line as it is. It also sells a paid version and shows adverts for it, so our steps say that the free one is enough.

## Deploying

GitHub → Actions → **Deploy to production** → Run workflow → type `prod`. It takes the newest `main`. The tests don’t run again: it only goes on when the same commit went to dev with everything green. It also stops at once when a setting is missing, or while dev still has one of production’s addresses.

What it does:

1. Backup (`backup.yml`).
2. Builds the dashboard, and writes down which versions of the Workers are live.
3. Database migrations. Migrations only add: new tables, new nullable columns, new functions. A column is removed only in a later release after no code reads it (expand, then contract), so old Workers keep working during the deploy.
   Before real owners use BellReply, a change that starts to refuse something goes out in two releases: first the new columns and the screen that fills them, then the refusal.
   With both in one release, as for the tick box on dev, owners can’t start learning until the new dashboard is live, or at all if its deploy fails.
4. Learning worker, then chat API, then dashboard. The button and the chat window are files of the chat API’s Worker, so they go out together with it.
5. Check: all addresses answer with this commit, and the chat reaches its database. An address of the dashboard that leads to the main one counts when the main one has this commit.
6. When 4 or 5 fails: `wrangler rollback` for each Worker, to the versions from step 2 (`scripts/versions.sh`). A version keeps its settings, its button and its chat window. The database, the queues, the timer and the addresses stay as they are; the expand-only rule makes that safe.

**The very first deploy has nothing to go back to.** Its “version before” is the empty Worker that `wrangler secret put` made. When it is red only at the check, Cloudflare is often still making the certificate for the address: run it again.

**To go back by hand,** for example an hour later: Cloudflare → Workers & Pages → the Worker → Deployments → the version before → Rollback. All three, the dashboard first.

### An address belongs to one Worker

On GitHub `wrangler deploy` never asks: **it takes an address away from another Worker**, and it takes away from a Worker each address that is no longer in its `wrangler.jsonc` (read in the code of wrangler 4.176, `publishCustomDomains`; [Cloudflare’s page](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) describes only the first). So:

- **An address stands under dev or under prod, never under both.** Production can’t be deployed while dev has one of its addresses: `scripts/addresses.mjs` refuses.
- **A Worker that isn’t there under its name would be made new,** empty, and take the addresses of the real one. Both deploys look first (`scripts/versions.sh save`).

**An old deploy to dev, started again,** has the settings of its day: production’s addresses (before 25 Dec 2026), or the old names of the Workers. Two things stop that:

- From production’s first green deploy on, `deploy-dev.yml` stops when dev’s settings have one of production’s addresses. That counts for each run made since 25 Dec 2026.
- Runs before that don’t have this check, and runs before the new name don’t look if the Workers are there. GitHub lets you start a run again for 30 days, so we delete them, each time such a change is merged. A deleted run can’t be started. Its log is gone too. First look at the list, then delete:

```sh
old() { gh run list --workflow deploy-dev.yml --limit 500 --json databaseId,createdAt,displayTitle \
  --jq '.[] | select(.createdAt < "<when the change was merged, like 2026-12-26T10:00:00Z>") | "\(.databaseId) \(.createdAt) \(.displayTitle)"'; }
old
old | cut -d' ' -f1 | xargs -n1 gh run delete
```

If it happened all the same, run Deploy to production again: that takes the addresses back.

Commands in the root `package.json`. The ones for tests in a browser, the widget, AI evaluation and volume data come with their features:

| Command | Does |
| --- | --- |
| `pnpm dev` | Dashboard on port 3000, chat API on 8787 and learning worker on 8788 (the widget joins when it is built). They don’t share a queue, so learning a website needs the next command |
| `pnpm --filter @bellreply/dashboard preview` | Builds the dashboard, then starts it on port 3000 together with the learning worker. `preview:start` skips the build |
| `pnpm lint`, `pnpm format` | Check or fix style and common mistakes |
| `pnpm typecheck`, `pnpm build` | Check types; build everything as the deploy does |
| `pnpm db:start`, `pnpm db:stop` | Local database in Docker, ports 54620 to 54629 |
| `pnpm test` | Unit, component, Worker tests |
| `pnpm test:db` | pgTAP |
| `pnpm test:e2e` | Playwright |
| `pnpm db:new <name>` | Migration made from the changes in `schemas/` |
| `pnpm db:check` | Fails when `schemas/` and `migrations/` don’t match |
| `pnpm db:reset` | Recreate local DB with seed |
| `pnpm db:types` | Regenerate `database.types.ts` |
| `pnpm evals search.eval` | The search score, on the local database |
| `EVAL_FAKE_AI=1 pnpm evals page-check.eval` | The page check without the real AI: do the parts fit, and how many units would the real test take (docs/06) |
| `EVAL_MODEL=… EVAL_ROUND=short pnpm evals answers.eval` | The answer score of one AI (docs/06). Run `pnpm db:reset` between two scores |
| `pnpm build:widget` | Build loader and window, check size |

## Being found on Google

**Today it is closed.** Every page asks Google to leave it out, until Balaji says yes. Nobody can promise a place on Google, and a new address can take months. The first goal: we come up for “bellreply”.

In this order. Steps 1, 2, 4 and 5 are by hand in the browser, and nothing here costs money.

1. **Open `https://bellreply.in` on a phone.** Read the front page, the prices, Help, Privacy and Terms. Is every sentence true? Write to the email that stands there: did it arrive?
2. **Look at Cloudflare’s own rules for `bellreply.in`.** It is a zone of its own, so what counts for `bkads.in` doesn’t count here. In the zone, look for the settings about AI crawlers and `robots.txt`. AI **training** may be told “Disallow” in `robots.txt`. Don’t choose “Block”: that can also stop programs that search. AI **search** stays allowed. Then open `https://bellreply.in/robots.txt`: nothing there may close the whole website to everybody (`User-agent: *` with `Disallow: /`), and the last line names our sitemap.
3. **Open the switch.** In `apps/dashboard/wrangler.jsonc`, under `prod`, change `"OPEN_TO_GOOGLE": "no"` to `"yes"`, as a pull request, and deploy to production. Then check, on a computer: `curl -sI https://bellreply.in/ | grep -i robots` shows nothing, and the same for `/signin` shows `noindex`. On dev both show `noindex`, always. **To close it again,** put `"no"` back and deploy.
4. **[Google Search Console](https://search.google.com/search-console).** Add `bellreply.in` as a “Domain”: Google gives one line of text, which goes into the zone’s DNS at Cloudflare. Then Sitemaps → `https://bellreply.in/sitemap.xml`. Then “URL inspection” for the front page and the prices → “Request indexing”.
5. **[Bing Webmaster Tools](https://www.bing.com/webmasters).** It can take everything over from Search Console. Some AI answers use Bing.
6. **Links from real websites:** our own first, then customers who are happy to. Never buy links or reviews.

**After that:** once a week, Search Console shows which words we come up for, and how many people tapped. After 4 weeks: does Google have the pages? After 3 months: which words bring people? When the words of a page change, change its date in `apps/dashboard/lib/site-pages.ts` too.

**The old address leads to the new one “for now” (302)** (`apps/dashboard/worker/forward.ts`). Google takes only “for ever” (308) as a sign that we moved. Change it when `bellreply.in` has worked on production for two quiet weeks and nobody wants to go back: browsers remember a “for ever”.

## Watching it

| What | Where | Alert when |
| --- | --- | --- |
| Up or down | UptimeRobot on `/api/v1/health?deep=1` and on the dashboard’s front page, every 5 minutes | It’s down, by email |
| Errors | Workers logs, kept for 7 days. Nothing counts them | You look |
| Workers AI daily use | The morning email. From 80% of about 360 answers it says “please look” | 80% |
| Workers requests | Cloudflare dashboard | Over 70,000 in a day |
| Queue backlog | Not watched: there is no 5-minute timer. The morning email counts pages that failed | |
| Nightly clean-up | `clean_up` and `clean_up_failed` in the learning worker’s logs | It failed two nights in a row, or there is no line |
| Database size | The morning email. From 80% of 500 MB it says “please look” | 80% |
| Backups | GitHub → Actions → Backup. GitHub emails when a nightly run fails | A red run |
| Emails | The morning email counts those that failed or are stuck. Then: the Resend dashboard; `alerts` with `last_error`; `"type":"alert"` with an `error` in the learning worker’s logs (400, 401 or 403: our key or domain). Dev and prod share one Resend account, so also its 100 emails a day | Any |
| Payments | The dashboard’s logs: `dodo_failed`, `dodo_message_failed` (`"code"` says why), and `dodo_message` with the result `unknown_customer` or `unknown_product` | Any |
| Two paid plans for one account | `two_subscriptions` in the dashboard’s logs | Any |
| Money for a deleted account | `paid_after_delete` in the dashboard’s logs | Any |
| Owners who wait | The morning email | You look twice a week |
| Signups and activation | `product_events` | Weekly look, no alert |

The operator gets one email each morning, sent by the nightly run (docs/02, “Scheduled jobs”). **No email in the morning also means something: the night didn’t run,** or the email couldn’t go out.

Not built, and not needed for a handful of businesses: a screen `/app/ops`, the table `settings`, and `pnpm ops:requeue`.

## Backups

Supabase’s free plan has none, so `backup.yml` makes one each night.

- **What is inside:** every table in `public`, who can sign in (`auth.users` and `auth.identities`), and the list of files in Storage. The counts are taken in the same moment as the dump, and compared with it before it is locked: a backup that isn’t complete is a red run. **Not inside:** the files themselves (logos, and PDFs that wait), who is signed in right now, Supabase’s own logs, and the settings of the Supabase project (docs/production-setup.md has them).
- **Tables come from our migrations,** not from the dump. A dump of `public` leaves out the extension `vector` and our trigger on `auth.users`, and then no new owner would get an account.
- **Locked** with [age](https://github.com/FiloSottile/age) before it leaves the machine that made it. GitHub has only the public key, which can lock but not open. **The key that opens it is only with Balaji, in two places. If it is lost, all backups are worthless.**
- **Kept** for 14 days in a private repo, [bellreply-backups](https://github.com/codewithbalaji/bellreply-backups/releases): one release for each backup, named by its UTC time, like `prod-2026-12-27T0230Z`, with one file, `bellreply.age` (1.7 MB on 26 Dec 2026; a file there may have 2 GB). Not in this repo, because it is public, and everybody who is signed in at GitHub can download its artifacts. After the upload the run fetches the file once and compares it. Only then it deletes the ones older than 14 days. A chat that was deleted stays in the backups for up to 14 days. A backup from before a deploy counts too.
- **When the private repo can’t be reached,** the locked file stays here as an artifact, as before, for 14 days, and the run is red. So there is a backup, but somebody has to look. A deploy to production stops there too. Without the secret `BACKUP_REPO_TOKEN` it also stays here, and the run is green with a warning.
- **When no backup reaches the private repo any more,** nothing is deleted there either. Then old ones stay longer than the 14 days that the privacy page promises. So repair a red run within days.
- **Skipped,** not red, until the variable `BACKUP_PUBLIC_KEY` exists.

### The token for the private repo

`BACKUP_REPO_TOKEN` can write to `bellreply-backups` and to nothing else. Somebody who steals it can download the locked backups, delete them, or put a false one there. They can’t open one, and can’t touch our code. If that happens: delete the token at GitHub at once, make a new one, and run Backup by hand.

It runs out after a year at most. GitHub sends an email before; after it, each night is red at “Did it reach the private repo?”. To renew it:

1. GitHub → your picture → Settings → Developer settings → Personal access tokens → Fine-grained tokens → `bellreply-backups` → **Regenerate token**, again for 1 year. Copy it.
2. The repo `bellreply` → Settings → Secrets and variables → Actions → `BACKUP_REPO_TOKEN` → paste it.
3. Actions → **Backup** → Run workflow. Green, and without a warning.
4. Delete the artifacts of the red nights: open each red run → Artifacts → the bin.

### Proving that they work

| What | How | When |
| --- | --- | --- |
| The method: dump, lock, open, bring back, compare | `restore-rehearsal.yml` with `dev` or `prod`, 5 minutes. CI does the same with the made-up shops when the database changes | Before the first business, then after big changes. **Done on 25 Dec 2026** for dev (run 51812088868) and production (run 51814148803): 45 of 45 counts the same, and the search works |
| Balaji’s own key opens a real backup, and every table is complete | “Look into a backup”, on his computer | Before the first business, then every 3 months. **The key opens one,** told by the session of 25 and 26 Dec 2026. Whether every table was looked at isn’t written down |

**Why two:** the key must never be at GitHub, so GitHub can’t open a real backup. Its rehearsal makes a key pair of its own that dies with the run. Everything else is the same: the same scripts, the same database. What it can’t show is whether Balaji still has the right key, and that is the second line. It also doesn’t touch the private repo: `backup.yml` itself fetches each backup from there once and compares it. For the minutes of a run, GitHub’s machine sees the rows; it is deleted afterwards. No log ever shows a row, also not when something fails: only names of tables and counts.

### Look into a backup

On your computer, with Docker running. The opened backup is never written to your disk.

1. Fetch the newest backup into an empty folder. It is one file, `bellreply.age`:

```sh
GH_TOKEN=$(gh auth token -u codewithbalaji) gh release download \
  --repo codewithbalaji/bellreply-backups --dir ~/bellreply-backup
```

   For an older one, write its name after `download`, for example `prod-2026-12-27T0230Z`; `gh release list --repo codewithbalaji/bellreply-backups` shows them. In the browser: the repo `bellreply-backups` → Releases → `bellreply.age`. A backup from before the private repo, or from a red night: this repo → Actions → Backup → the run → **Artifacts**, and unzip it.
2. Copy your key into the same folder as `key.txt`.
3. In the repo:

```sh
sh packages/db/scripts/in-postgres.sh ~/bellreply-backup sh /scripts/open-backup.sh bellreply.age key.txt /tmp/open
```

“The backup opens, and all … tables are complete.” Then delete the folder.

### Bring a backup back

For the day the database is lost. An agent helps, but only you have the key and the passwords. Practised so far only by the rehearsal, not with a real new Supabase project.

1. Make a new Supabase project as in docs/production-setup.md, step 2 (settings, buckets, sign-in). On the free plan the old one must be paused or deleted first.
2. Put production’s commit in your folder: `git switch --detach <commit>`. The last green Deploy to production has it.
3. Put our tables into the new project. First an access token of the Supabase account that has BellReply (Account → Access Tokens; delete it afterwards), because this computer is signed in with the account from work. Then it asks for the new database’s password:

```sh
read -rs SUPABASE_ACCESS_TOKEN && export SUPABASE_ACCESS_TOKEN   # paste the token, then Enter
(cd packages/db && pnpm exec supabase db push --remote=<the new project's ref>)
```

4. Do steps 1 and 2 of “Look into a backup”. Then, with the host from Supabase → Connect → Session pooler:

```sh
read -rs PGPASSWORD && export PGPASSWORD   # type the password, then Enter
export PGHOST=<the host> PGPORT=5432 PGUSER=postgres.<the new ref> PGDATABASE=postgres PGSSLMODE=require
sh packages/db/scripts/in-postgres.sh ~/bellreply-backup sh -c \
  'sh /scripts/open-backup.sh bellreply.age key.txt /tmp/open && sh /scripts/restore.sh /tmp/open'
```

It stops when the database isn’t empty or has other migrations, and it is all or nothing. At the end it counts everything again. Then close this terminal: it still knows the password.

5. Somebody may have deleted a bot or an account after the backup was made, and both are back now. Look in the old dashboard’s logs at Cloudflare for `bot_deleted` and `account_deleted` since then (they reach back 7 days). Delete each one again in the new project’s SQL Editor, before its website works again: `select public.delete_bot('<accountId>', '<botId>');` or `select public.delete_account('<accountId>');`. Not an account with a later `account_kept`. The owner gets the email again, and 7 new days.
6. Change the four `SUPABASE_…_PROD` settings at GitHub that name the project, its password and its address, and the secret `SUPABASE_SECRET_KEY` on the three Workers. Then run Deploy to production.
7. Owners sign in again. They have to upload their logo again, and a PDF that was still waiting too.

If only the rows are lost and the project and its files are still there, ask first: then the list of files can come back too (`FILES=yes`).

## New owners

A new owner answers the welcome page and waits. The morning email says “New accounts: 2. Waiting for you: 3”. Look at the list twice a week, in Supabase → SQL Editor:

```sql
select * from public.waiting_list();          -- email, website, kind, heard_from, days_waiting
select public.let_in('owner@example.com');    -- they can start at once, and get an email
```

- Open the website first, without signing in anywhere: is it real? Is it a Shopify shop? No clinic, school or coaching centre yet. At most 5 businesses at a time.
- “(welcome page not done)”: they opened our link, but didn’t answer yet. The morning email doesn’t count them.
- They start on Free. Starter is a second line, `grant_beta`, only after they said in writing that we may read their chats (docs/03, “Operator tools”).
- **`days_waiting` over 90: delete them by hand,** as our privacy page says: Supabase → Authentication → Users → the email → Delete user. Everything goes with it. Check that `let_in_at` is empty first: the list shows only those.
- **Inviting somebody yourself:** when sign-up is open, send them the link to `/signup`, and then `let_in`. While it is closed, add them in Supabase (docs/production-setup.md, step 11), then `let_in`. Without it they wait like everybody.
- **A bad day,** too many strangers: Supabase → Authentication → Sign In / Providers → “Allow new users to sign up” off. It counts at once, and `/signup` says “by invitation” after the button is pressed. Everybody who is in stays in.
- A sign-in whose link nobody opened for 7 days goes by itself at night.

Once a month, which businesses come, and from where:

```sql
select coalesce(kind, '(not answered)') as kind, coalesce(heard_from, '(not answered)') as heard_from, count(*)
from public.welcome_answers where created_at > now() - interval '1 month'
group by 1, 2 order by 3 desc;
```

Who said yes to news, before you write to anybody. Only the last word of each owner counts:

```sql
select u.email, y.what, w.whatsapp, y.created_at as since
from (select distinct on (account_id, what) * from public.owner_yeses order by account_id, what, id desc) y
join public.accounts a on a.id = y.account_id and a.deleted_at is null
join auth.users u on u.id = a.owner_user_id
join public.welcome_answers w on w.account_id = a.id
where y.is_yes and y.what in ('email', 'whatsapp') order by y.what, since;
```

No news email goes out before each one has its own “Stop” link. For WhatsApp the first message asks if it is the right person: nobody checked the number.

On dev the same rule holds. To let everybody in there: `update public.sign_up_rules set everybody_waits = false;`. **Never on production** before Balaji decides that sign-up is open for all.

## Runbooks

| Problem | Do |
| --- | --- |
| Workers AI daily allowance used up | Chat answers fall back to contact options automatically, until 5:30 in the morning in India. On production one email that day says so. If it happens twice in a week, that’s the signal to move to Workers Paid ($5 a month) |
| Supabase paused (dev) | Restore from the Supabase dashboard; check `keepalive.yml` ran |
| An owner’s website keeps refusing us (`refused` in `jobs.error`) | Look for `visit_refused` in the Worker’s logs. `x-request-id` and `Retry-After`: the website’s own limit. `cf-mitigated`: Cloudflare stopped us. Never try to get around it; see `plans/shopify-websites.md` |
| Queue messages in a dead-letter queue | The learning worker reads that queue itself and writes the page down as failed. Look for `learn_dead` in its logs, fix the cause, and ask the owner to press “Try again” |
| A business reports wrong answers | Read the chat, add an FAQ for them or fix their pages; if it’s the model, add the question to the golden set |
| A payment didn’t change the plan | Look for `dodo_message_failed` in the dashboard’s logs, and in `webhook_events` whether the message is there. Then send it again from Dodo’s website (Developer, Webhooks): that is always safe, because we ask Dodo for the state of today. Never change `plan_id` by hand |
| `billing_out_of_step` in the logs | Dodo and our database disagree about this subscription. Once is normal: Dodo’s message is some seconds behind. When it comes again after a few minutes, a message got lost: open the subscription at Dodo and send its newest message again (Developer, Webhooks). Never change our rows by hand |
| `two_subscriptions` in the logs | The owner has paid twice. The newer plan counts. At Dodo, cancel the older subscription at once and pay it back |
| `paid_after_delete` in the logs | Money came for an account that its owner deleted. Our server has ended the plan at Dodo, or tries again with Dodo’s next message. Open the subscription at Dodo: check that it is cancelled, and pay back what came after the deletion. A message that Dodo sent late can be about an older payment; then there is nothing to pay back |
| `plan_ended_not_deleted` in the logs | The plan ended at Dodo, but the database didn’t delete the account. The owner was asked to try again, and that is safe. Never set `deleted_at` by hand |
| Money paid back, or a payment disputed | Nothing happens here by itself. To end the plan, cancel the subscription at Dodo at once |
| `PLAN_CHANGE_PAYMENT_LINK_DISABLED` in the logs | Owners can’t move up: the switch for payment links is off at Dodo (“The dashboard before owners can pay”, step 2) |
| Abuse on one bot | Set `bots.status = 'paused'` and email the owner. The button is gone from new page views within a minute |
| Something is badly wrong | In Cloudflare, Workers & Pages, the chat Worker, Settings, Domains & Routes: switch off its addresses. No website shows the button then. After that, follow incident response in BellReply security |
| The database is lost | [Bring a backup back](#bring-a-backup-back). At most a day is missing |
| The nightly backup is red | Read its red step. “Did it reach the private repo?”: the backup is there, but the token has probably run out ([renew it](#the-token-for-the-private-repo)). Else: often Supabase was away: run it again by hand. If “Is it really locked?” is red, tell an agent before anything else |
| Production shows dev’s dashboard, or the button is gone from all websites, after a deploy to dev | Run Deploy to production. It takes the addresses back |

## Free tiers and the first spends

Nothing here costs money until one of these happens. The numbers are in BellReply architecture, Free-tier budget.

| Trigger | Spend | About |
| --- | --- | --- |
| Workers AI, requests or CPU limits hit more than twice a week (a run stopped with `exceededCpu` in the Worker’s logs), or the dashboard needs server rendering | Workers Paid | $5 a month |
| Database over 400 MB, or real customers who need daily backups and no pausing | Supabase Pro | $25 a month |
| Over 100 emails a day | Resend paid tier or a second free sender | Open |
| Done: `bellreply.in` is bought (26 Dec 2026) | Domain | Yearly |

The rule from Balaji stands: no spending until there are paying customers. Each trigger above is raised to him with the numbers before anything is bought.

## Open and assumed

- **Nobody receives emails to `hello@bellreply.in`** (looked up on 25 Dec 2026: the address has no mail server). Production’s pages name another address since 25 Dec 2026, from the GitHub variable `CONTACT_EMAIL` (docs/production-setup.md, step 7). Emails to owners are sent from it, but a “Reply” goes to `CONTACT_EMAIL`. Supabase sends the sign-in emails, and those have no such address: a “Reply” to one still reaches nobody.
- Production’s Supabase project is in Mumbai. The privacy page says so: change both together.
