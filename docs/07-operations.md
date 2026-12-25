# PlugReply deployment and operations

Dec 22, 2026 · @Balaji D

How PlugReply is set up, configured, deployed, watched and recovered, on free tiers until there are paying customers. Accounts are created by Balaji, not by the coding agent: the agent writes config and workflows and lists what it needs.

## Environments

| Environment | Purpose | Supabase | Cloudflare | Address |
| --- | --- | --- | --- | --- |
| Local | Building and tests | `supabase start` (Docker) | `wrangler dev` with Miniflare | `localhost:3000` dashboard, `localhost:8787` chat API, `localhost:8788` learning worker |
| Dev | Shared testing, nightly evaluation, beta before launch | Project `plugreply-dev` (free) | Workers named `*-dev` | `plugreply.bkads.in` dashboard, `chat.plugreply.bkads.in` chat API (its `workers.dev` address goes once the new one has worked) |
| Prod (from phase 6) | Real businesses | Project `plugreply-prod` (free until the first spend) | Workers named without suffix | `plugreply.com`, `chat.plugreply.com` once the domain is bought; `*.workers.dev` before |

The free Supabase plan allows two active projects, which is exactly dev and prod. The limit counts every active project you own, including ones for other work. Each environment has its own keys for everything; nothing is shared between dev and prod.

## Accounts to create (Balaji)

All free. Each signs up with the PlugReply business email, kept separate from any work account.

| Service | Used for | When |
| --- | --- | --- |
| GitHub | Repo, CI, backups workflow | Phase 0 |
| Cloudflare | Workers, Queues, Workers AI, Turnstile, DNS | Phase 0 |
| Supabase | Two projects | Phase 0 (dev), phase 6 (prod) |
| Resend (suggested, open) | Sign-in and alert emails | Phase 1 |
| Dodo Payments | Test mode first, live at paid launch | Phase 5 (test), phase 8 (live: needs KYC) |
| Google Cloud | Google sign-in OAuth client | Phase 1 |
| UptimeRobot (not checked) | Uptime pings every 5 minutes | Phase 6 |
| Shopify Partners | A free development store for tests | Phase 6 |
| Domain registrar | `plugreply.com` (costs money: open) | Before the beta (phase 6), because email to real owners needs it |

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
| `APP_URL` | ✓ | ✓ | ✓ | No |
| `NEXT_PUBLIC_CHAT_URL` (dashboard pages), `CHAT_URL` (chat API, and the dashboard’s for its security header) | ✓ | ✓ |  | No |
| `NEXT_PUBLIC_DELETING` (`on`: owners can delete their bot and their account. Anything else, or nothing: no buttons, and the server refuses) | ✓ (at build time) |  |  | No |
| `APP_ENV` (`local`, `dev` or `prod`) | ✓ | ✓ | ✓ | No |
| `VERSION` (the commit, set by the deploy) |  | ✓ |  | No |
| `AI_ANSWER_MODEL`, `AI_EMBED_MODEL` |  | ✓ | ✓ | No |

Supabase’s older `anon` and `service_role` keys are being phased out, so only the new publishable (`sb_publishable_...`) and secret (`sb_secret_...`) keys are used. `NEXT_PUBLIC_*` values are built into the browser code, so the deploy workflow needs them at build time, from GitHub. The chat’s address it takes from `CHAT_URL` in `workers/chat-api/wrangler.jsonc`, so it is written in one place, and gives it to the dashboard’s Worker too. The dashboard refuses a publishable key that doesn’t start with `sb_publishable_`, so the secret key can’t be pasted there by mistake. Never put a `NEXT_PUBLIC_*` name in the dashboard’s `wrangler.jsonc`: OpenNext prefers that file over the real value.

Bindings (in `wrangler.jsonc`, not env vars): `AI` (Workers AI), `LEARN_QUEUE` producers (`ALERTS_QUEUE` from phase 7), and in the chat Worker five `ratelimits`: `REQUESTS_PER_IP`, `WINDOWS_PER_IP`, `NEW_CHATS_PER_IP`, `MESSAGES_PER_CHAT`, `MESSAGES_PER_BOT`. Their numbers must be those of `limits.ts` (a test compares them). A `namespace_id` belongs to the whole Cloudflare account, so prod needs its own, and no other website there may use the same. Secrets are set with `wrangler secret put` for Workers and the Cloudflare dashboard for the Next.js Worker; GitHub Actions gets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD_DEV`, `SUPABASE_DB_PASSWORD_PROD`, `SUPABASE_PROJECT_REF_DEV`, `SUPABASE_PROJECT_REF_PROD`, `BACKUP_ENCRYPTION_KEY`, `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET`, plus `SUPABASE_URL_DEV` and `SUPABASE_PUBLISHABLE_KEY_DEV` (public values, but kept with the secrets), `TURNSTILE_SITE_KEY_DEV` (also public; until it is set, dev uses Cloudflare’s test key), `TURNSTILE_CHAT_SITE_KEY_DEV` (public too; without it the chat Worker’s deploy fails) and the variable `WORKERS_SUBDOMAIN`. Phase 0 needs only the Cloudflare ones, `SUPABASE_ACCESS_TOKEN` and the two dev ones; the rest come in phase 6.

Google sign-in and custom SMTP are set in each Supabase project’s Auth settings, with redirect URLs for that environment only. The sign-in email is `packages/db/supabase/templates/sign-in.html`: when it changes, paste it into both Supabase projects. The settings themselves are listed in `docs/sign-in-setup.md`.

### The learning worker before its first deploy

The deploy fails until these exist, once per environment:

1. Two queues: `learn-pages-dev` and `learn-dlq-dev`. The deploy token needs Account → Queues → Edit.
2. The secret `SUPABASE_SECRET_KEY` on the Worker `plugreply-learn-dev` (its own Supabase secret key, named `workers`). The Worker refuses to start without it.

It also needs `SUPABASE_URL`, which the deploy workflow passes in. `TEST_SITE_ORIGIN`, `AI_EMBED_MODEL=fake` and the chat Worker’s `AI_ANSWER_MODEL=fake` are for your computer and CI only.

For the emails “Your bot is ready” and “Your bot is live”, once per environment: a Resend key of its own (API Keys, Create. Name `learn-dev`, permission Sending access, domain `plugreply.bkads.in`), saved on the Worker `plugreply-learn-dev` as the secret `RESEND_API_KEY`. The deploy works without it: then emails wait in `alerts`, for a week at most, and learning goes on. `EMAIL_FROM` is in `wrangler.jsonc`. Resend’s free plan sends 100 emails a day and 3,000 a month, sign-in emails included, so at most 50 of these go in 24 hours (`waiting_alerts`).

### The timer of the nightly clean-up

The learning worker’s deploy also sets its timer (docs/02, “Scheduled jobs”). A free Cloudflare account has 5 Cron Triggers for all websites together, and each environment needs one.

- **Before the first deploy with it,** count them: in Cloudflare, Workers & Pages, open each Worker, Settings, Trigger Events. If 5 are in use, `wrangler` puts the new learning worker online, can’t set the timer and ends with an error. The database is changed by then, but the chat Worker and the dashboard stay on their old version.
- **Did it run?** Workers & Pages, `plugreply-learn-dev`, Settings, Trigger Events, View events. A new timer can take 15 minutes to start working. “Success” there only means that the run ended. What it did is in the Worker’s logs: look for `clean_up`. It looks like `{"event":"clean_up","chats":12,"files":0,"ms":840}`. 4,000 chats or 900 files mean that the next night goes on.
- **Something failed:** there is also a line `clean_up_failed` with the step (`delete_chats`, `list_files`, `delete_files` or `forget_files`) and a code. Never a file’s name. `TooSlow` means no answer within 10 seconds.
- **Prod** gets a `triggers` line of its own under its `env`, never one at the top of `wrangler.jsonc`: every environment, and a computer too, would take that one over.
- **To take the timer away,** deploy `"crons": []`. Leaving the line out keeps the timer that is there.

### The chat Worker before its first deploy

The deploy fails until these exist, once per environment, and the old version stays online:

1. Three secrets on the Worker `plugreply-chat-dev`: `SUPABASE_SECRET_KEY` (its own Supabase secret key, named `chat`), `SESSION_SIGNING_KEY` (`openssl rand -base64 32`) and `TURNSTILE_SECRET_KEY`.
2. A Turnstile widget for the hostname `chat.plugreply.bkads.in`. Its site key is the GitHub secret `TURNSTILE_CHAT_SITE_KEY_DEV`.
3. No DNS record for `chat.plugreply.bkads.in`: the deploy makes it, as for the dashboard. Cloudflare also makes a certificate for it, which can take minutes. The last step waits up to 10. If the first run is red only there, open the address yourself and then run the job again.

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
2. The secret `SUPABASE_SECRET_KEY` on the Worker `plugreply-dashboard-dev` (its own Supabase secret key, named `dashboard`, so it can be changed without touching the Workers’ one). Without it the deploy still works and bots are saved, but nothing is learned and no page can be removed.

### The dashboard before owners can pay

Once per environment. Test mode and live mode at Dodo share nothing: each has its own products, key and webhook.

1. At Dodo, two monthly products in rupees with tax included, for 20 years. Their ids go into `apps/dashboard/wrangler.jsonc` (`DODO_PRODUCT_…`); they aren’t secret. **When a price changes,** make a new product and put its id in front, with a comma: `"pdt_new,pdt_old"`. The first one is sold. The old one must stay as long as anybody pays with it: without it our server doesn’t know the product, and at the next message a paying owner’s plan no longer follows Dodo.
2. At Dodo, Settings, Subscriptions. **On:** Subscription Grace Period, 3 days, then on hold; Collect Plan Change Payments by Payment Link. **Off:** customers cancelling, changing or pausing a plan by themselves; Allow Multiple Subscriptions.
3. At Dodo, Developer, API Keys: a key that may write customers, checkout sessions and subscriptions, and read payments.
4. At Dodo, Developer, Webhooks: `https://plugreply.bkads.in/api/webhooks/dodo`, with every kind that starts with `subscription.` or `payment.`. A plan starts with the money, so without the payment ones it can start late.
5. Three secrets on the dashboard’s Worker. Each command asks for the value, so it is never in the history of the terminal:

```sh
pnpm --filter @plugreply/dashboard exec wrangler secret put DODO_API_KEY --env dev --profile plugreply
pnpm --filter @plugreply/dashboard exec wrangler secret put DODO_WEBHOOK_SECRET --env dev --profile plugreply
pnpm --filter @plugreply/dashboard exec wrangler secret put BILLING_ACCOUNTS --env dev --profile plugreply
```

Without them the deploy still works, and owners read “You can’t buy a plan yet.”

On a computer and on GitHub, `e2e/dodo.mjs` stands in for Dodo. Its first lines say how to start it and what a test can ask of it.

### Worker config sketch

Worker names: `plugreply-dashboard`, `plugreply-chat`, `plugreply-learn`, each with `-dev` on dev.

```jsonc
// workers/learn/wrangler.jsonc (prod; dev uses env.dev with -dev names)
{
  "name": "plugreply-learn",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "ai": { "binding": "AI" },
  "queues": {
    "consumers": [
      { "queue": "learn-pages", "max_batch_size": 1, "max_retries": 3, "dead_letter_queue": "learn-dlq" },
      { "queue": "alerts", "max_batch_size": 10, "max_retries": 5, "dead_letter_queue": "alerts-dlq" }
    ],
    "producers": [
      { "queue": "learn-pages", "binding": "LEARN_QUEUE" },
      { "queue": "alerts", "binding": "ALERTS_QUEUE" }
    ]
  },
  "observability": { "enabled": true },
  // The timer stands under each environment, never up here.
  "env": { "dev": { "triggers": { "crons": ["30 21 * * *"] } } }
}
```

The chat API’s config adds `assets` for the widget build (`apps/widget/dist`), which `wrangler` builds itself before every `dev` and `deploy` and gives the headers of `workers/chat-api/_headers`, the address `chat.plugreply.com` once the domain exists, and producers only. This Cloudflare account also runs Balaji’s other websites, which share its free limits. Its 5 Cron Triggers too: dev uses one, and prod will use one.

The dashboard serves pages made at build time from its static files (OpenNext’s static assets cache), so they use almost none of the 10 ms CPU limit. Those pages change only with a deploy; a page that must refresh by itself needs the R2 cache.

## Repo and branches

- One private repo, `main` always deployable. Work on short branches named `feat/...`, `fix/...`; squash-merge pull requests with Conventional Commit titles (`feat(chat): stream answers`).
- Turborepo runs tasks only for changed packages.
- Node 26 LTS (`.nvmrc`), pnpm 12 (pinned in `package.json` `packageManager`). Use the latest stable version of every tool; Dependabot suggests updates weekly.

## Workflows (GitHub Actions)

| Workflow | Trigger | Does |
| --- | --- | --- |
| `ci.yml` | Pull request; also called by the deploy workflows | Everything in the testing doc’s CI list |
| `deploy-dev.yml` | Push to `main` | Run CI, without the slow tests that already passed with the same files (docs/06, “What runs again after a merge”), apply migrations to dev (`supabase db push --remote=<project>`; without `--remote` it goes to the local database), deploy both Workers and the dashboard to dev, smoke test |
| `deploy-prod.yml` | Manual (`workflow_dispatch`) or a tag `v*` | Same for prod, after a backup (from phase 6). GitHub Free has no approval step for private repos, so a manual run asks you to type `prod` |
| `backup.yml` | Nightly 20:30 UTC (2 AM India) | `pg_dump` prod, encrypt with `age`, upload to the R2 backups bucket, keep 14 daily + 8 weekly |
| `keepalive.yml` | Every 3 days | One query to dev so the free project isn’t paused after a week idle |
| `evals.yml` | Manual (`workflow_dispatch`) | The search score or the answer score (docs/06), on a database that lives only for that run. It asks which score, which AI and how many questions. Needs the secret `WORKERS_AI_TOKEN`, a Cloudflare token that can only use Workers AI |
| `woocommerce.yml` | Manual (`workflow_dispatch`) | Makes a WordPress with WooCommerce that exists only for that run, adds our line with WPCode, and chats on it |

Prod stays awake from real traffic once businesses use it; before that, the uptime monitor’s deep health check (one query every 5 minutes) keeps it active.

### WooCommerce, and why WPCode

Run `woocommerce.yml` when the button, the steps on the screen or the plugin changes, and before a release. It always takes the newest WooCommerce and the newest WPCode, because owners do too. When it is red at the box “Footer” or at “Save Changes”, WPCode has changed its screen: change our steps too.

Our steps name [WPCode](https://wordpress.org/plugins/insert-headers-and-footers/) until our own plugin comes (phase 6). Looked up on wordpress.org on 24 Dec 2026:

| Plugin | In use on | Last update | Tested with WordPress |
| --- | --- | --- | --- |
| **WPCode** (`insert-headers-and-footers`) | 3 million websites | 3 Dec 2026 | 7.2, the newest |
| Header Footer Code Manager | 600,000 | 26 Nov 2026 | 7.1.5 |
| Insert Headers And Footers (`wp-headers-and-footers`) | 200,000 | 8 Dec 2026 | 7.2 |
| Head, Footer and Post Injections | 200,000 | 28 Mar 2026 | 6.9 |
| Head & Footer Code | 100,000 | 31 Aug 2026 | 7.1.5 |

WPCode is used most by far, is kept up to date, and its free version has one box named Footer that goes on every page. Its code prints the line as it is. It also sells a paid version and shows adverts for it, so our steps say that the free one is enough.

## Deploying

Order for every release, done by `deploy-prod.yml`:

1. Backup (the backup job runs first).
2. Database migrations. Migrations only add: new tables, new nullable columns, new functions. A column is removed only in a later release after no code reads it (expand, then contract), so old Workers keep working during the deploy.
   Before real owners use PlugReply, a change that starts to refuse something goes out in two releases: first the new columns and the screen that fills them, then the refusal.
   With both in one release, as for the tick box on dev, owners can’t start learning until the new dashboard is live, or at all if its deploy fails.
3. Learning worker, then chat API, then dashboard.
4. The button and the chat window are files of the chat API’s Worker, so they go out together with it.
5. Smoke test: health endpoints, config for the demo bot, one preview chat with the demo bot.
6. If the smoke test fails: `wrangler rollback` for each Worker (Cloudflare keeps earlier versions, with their button and chat window). Migrations aren’t rolled back; the expand-only rule makes that safe.

Commands in the root `package.json`. The ones for tests in a browser, the widget, AI evaluation and volume data come with their features:

| Command | Does |
| --- | --- |
| `pnpm dev` | Dashboard on port 3000, chat API on 8787 and learning worker on 8788 (the widget joins when it is built). They don’t share a queue, so learning a website needs the next command |
| `pnpm --filter @plugreply/dashboard preview` | Builds the dashboard, then starts it on port 3000 together with the learning worker. `preview:start` skips the build |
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
| `EVAL_MODEL=… EVAL_ROUND=short pnpm evals answers.eval` | The answer score of one AI (docs/06). Run `pnpm db:reset` between two scores |
| `pnpm build:widget` | Build loader and window, check size |

## Watching it

| What | Where | Alert when |
| --- | --- | --- |
| Up or down | UptimeRobot on `/api/v1/health?deep=1` and the dashboard home | 2 failed checks in a row, by email |
| Errors | Workers logs (observability on), a daily error count in the operator view | Over 20 server errors in 5 minutes |
| Workers AI daily use | Neurons per day from the AI binding’s usage, stored daily | Over 80% of the free 10,000 |
| Workers requests | Cloudflare dashboard | Over 70,000 in a day |
| Queue backlog | Jobs older than 10 minutes in `jobs` | Any, from the 5-minute cron |
| Nightly clean-up | `clean_up` and `clean_up_failed` in the learning worker’s logs | It failed two nights in a row, or there is no line |
| Database size | `pg_database_size` stored daily | Over 400 MB of 500 |
| Emails | Resend dashboard; `alerts` with `last_error`; `"type":"alert"` with an `error` in the learning worker’s logs (400, 401 or 403: our key or domain) | Over 80 in a day (of 100) |
| Payments | The dashboard’s logs: `dodo_failed`, `dodo_message_failed` (`"code"` says why), and `dodo_message` with the result `unknown_customer` or `unknown_product` | Any |
| Two paid plans for one account | `two_subscriptions` in the dashboard’s logs | Any |
| Money for a deleted account | `paid_after_delete` in the dashboard’s logs | Any |
| Signups and activation | `product_events` | Weekly look, no alert |

Alerts to the operator are emails through the same `alerts` outbox, to an operator address in `settings`.

An operator view at `/app/ops`, visible only to accounts listed in the `settings` row `operator_user_ids`, shows these numbers, the newest errors, failed jobs and the DLQ size. It reads through security definer functions that check the caller is an operator.

## Runbooks

| Problem | Do |
| --- | --- |
| Workers AI daily allowance used up | Chat answers fall back to contact options automatically. If it happens twice in a week, that’s the signal to move to Workers Paid ($5 a month) |
| Supabase paused (dev) | Restore from the Supabase dashboard; check `keepalive.yml` ran |
| An owner’s website keeps refusing us (`refused` in `jobs.error`) | Look for `visit_refused` in the Worker’s logs. `x-request-id` and `Retry-After`: the website’s own limit. `cf-mitigated`: Cloudflare stopped us. Never try to get around it; see `plans/shopify-websites.md` |
| Queue messages in a dead-letter queue | Open the operator view, read the error, fix, then re-queue with `pnpm ops:requeue <jobId>` |
| A business reports wrong answers | Read the chat, add an FAQ for them or fix their pages; if it’s the model, add the question to the golden set |
| A payment didn’t change the plan | Look for `dodo_message_failed` in the dashboard’s logs, and in `webhook_events` whether the message is there. Then send it again from Dodo’s website (Developer, Webhooks): that is always safe, because we ask Dodo for the state of today. Never change `plan_id` by hand |
| `billing_out_of_step` in the logs | Dodo and our database disagree about this subscription. Once is normal: Dodo’s message is some seconds behind. When it comes again after a few minutes, a message got lost: open the subscription at Dodo and send its newest message again (Developer, Webhooks). Never change our rows by hand |
| `two_subscriptions` in the logs | The owner has paid twice. The newer plan counts. At Dodo, cancel the older subscription at once and pay it back |
| `paid_after_delete` in the logs | Money came for an account that its owner deleted. Our server has ended the plan at Dodo, or tries again with Dodo’s next message. Open the subscription at Dodo: check that it is cancelled, and pay back what came after the deletion. A message that Dodo sent late can be about an older payment; then there is nothing to pay back |
| `plan_ended_not_deleted` in the logs | The plan ended at Dodo, but the database didn’t delete the account. The owner was asked to try again, and that is safe. Never set `deleted_at` by hand |
| Money paid back, or a payment disputed | Nothing happens here by itself. To end the plan, cancel the subscription at Dodo at once |
| `PLAN_CHANGE_PAYMENT_LINK_DISABLED` in the logs | Owners can’t move up: the switch for payment links is off at Dodo (“The dashboard before owners can pay”, step 2) |
| Abuse on one bot | Set `bots.status = 'paused'` and email the owner. The button is gone from new page views within a minute |
| Something is badly wrong | In Cloudflare, Workers & Pages, the chat Worker, Settings, Domains & Routes: switch off its addresses. No website shows the button then. After that, follow incident response in PlugReply security |
| Restore a backup | Download the newest dump from R2, decrypt, restore into a new Supabase project, check it, then switch the Workers’ Supabase secrets; practise once before the paid launch |

## Free tiers and the first spends

Nothing here costs money until one of these happens. The numbers are in PlugReply architecture, Free-tier budget.

| Trigger | Spend | About |
| --- | --- | --- |
| Workers AI, requests or CPU limits hit more than twice a week (a run stopped with `exceededCpu` in the Worker’s logs), or the dashboard needs server rendering | Workers Paid | $5 a month |
| Database over 400 MB, or real customers who need daily backups and no pausing | Supabase Pro | $25 a month |
| Over 100 emails a day | Resend paid tier or a second free sender | Open |
| Launching publicly | Domain | Open, yearly |

The rule from Balaji stands: no spending until there are paying customers. Each trigger above is raised to him with the numbers before anything is bought.

## Open and assumed

- Domain not bought; all addresses assume `plugreply.com`. Resend sends only from a domain you own.
- Email provider (Resend suggested) and whether R2 needs a card on file are to confirm.
- UptimeRobot’s free plan wasn’t checked; any free 5-minute monitor will do.
- Supabase region for prod: Mumbai if offered on free, else Singapore.
