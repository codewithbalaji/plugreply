# Production, step by step

What Balaji does by hand, once, in this order. Plan an hour or two; all free. An agent can sit next to you, but only you type secrets.

**Rules for secrets:** copy each one straight from where it is made to where it goes. Never into a chat, a file or an email. Commands that need one ask for it: paste it there and press Enter, nothing is shown. Production gets its own keys for everything; don’t use one of dev’s.

Menu names are from December 2026. A button may be called slightly differently on your screen. Nothing here has been done yet, so tell the agent when something looks different.

**Before you start**

- [ ] The pull request for production is merged, and dev has moved: steps 1 to 6 of “Dev moves to its new address” in [07-operations.md](07-operations.md). Until then the deploy refuses
- [ ] On your computer: the newest `main` (`git switch main && git pull && pnpm install`), and Docker runs
- [ ] Supabase shows room for one more active project (the free plan has 2 for you as a person)
- [ ] Cloudflare: at most 4 timers in use. Workers & Pages → each Worker → Settings → Trigger Events

All commands are for the main folder of the repo.

## 1. The backup key

```sh
sudo apt install age
age-keygen -o ~/plugreply-backup-key.txt
```

It shows a **public key** that starts with `age1`. That one isn’t secret; you need it in step 9.

The file is the only thing that opens the backups. Put it in two places that don’t burn down together, for example your password manager and a USB stick. Then delete it from your computer.

## 2. Supabase

New project: name `plugreply-prod`, region Mumbai if it is offered, else Singapore. Let it make the database password, and keep that in your password manager: you need it in step 9.

Then in the new project:

| Where | What |
| --- | --- |
| Authentication → Sign In / Providers | **Allow new users to sign up: off.** This is what makes it “by invitation” |
| Authentication → URL Configuration | Site URL `https://plugreply.bkads.in`. Redirect URLs: add `https://plugreply.bkads.in/auth/callback` |
| Authentication → Emails → Templates | For **Magic link** and for **Confirm sign up**: subject `Your PlugReply sign-in link`, body everything in `packages/db/supabase/templates/sign-in.html` |
| Storage | Two buckets, both **not public**: `private-files` (at most 10 MB, only `application/pdf`) and `logos` (at most 100 KB, only `image/png`) |
| Settings → API Keys | Three new secret keys, named `workers`, `chat` and `dashboard`. You need each one once, in step 6 |

## 3. Google

In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), the same project `PlugReply` as for dev:

1. **Clients** → create a client → Web application, name `plugreply-prod`.
2. Authorized JavaScript origins: `https://plugreply.bkads.in`
3. Authorized redirect URIs: the **Callback URL** from the new Supabase project (Authentication → Sign In / Providers → Google).
4. Copy the Client ID and the Client secret into that Supabase page, switch Google on, save.

## 4. Resend

Two API keys, both with permission **Sending access** and domain `plugreply.bkads.in`:

- `supabase-prod`: goes to the new Supabase project → Authentication → Emails → SMTP Settings, with the same values as in [sign-in-setup.md](sign-in-setup.md), part 3.
- `learn-prod`: for step 6.

Dev and production share Resend’s 100 emails a day.

## 5. Turnstile, the check for robots

Cloudflare → Turnstile → two new widgets, mode **Managed**:

| Name | Hostname | Site key goes to | Secret key goes to |
| --- | --- | --- | --- |
| `plugreply-prod` | `plugreply.bkads.in` | GitHub, step 9 | Supabase → Authentication → Attack Protection → CAPTCHA on, Turnstile |
| `plugreply-chat-prod` | `chat.plugreply.bkads.in` | GitHub, step 9 | The chat Worker, step 6 |

## 6. Queues and secrets at Cloudflare

Two queues:

```sh
pnpm --filter @plugreply/learn exec wrangler queues create learn-pages --profile plugreply
pnpm --filter @plugreply/learn exec wrangler queues create learn-dlq --profile plugreply
```

Then the secrets, one command each. The first one for each Worker asks if it should make the Worker: yes.

The learning Worker:

```sh
pnpm --filter @plugreply/learn exec wrangler secret put SUPABASE_SECRET_KEY --env prod --profile plugreply
pnpm --filter @plugreply/learn exec wrangler secret put RESEND_API_KEY --env prod --profile plugreply
pnpm --filter @plugreply/learn exec wrangler secret put MORNING_EMAIL_TO --env prod --profile plugreply
```

Supabase’s key `workers`, Resend’s key `learn-prod`, and the email address where you want the morning email.

The chat Worker:

```sh
pnpm --filter @plugreply/chat-api exec wrangler secret put SUPABASE_SECRET_KEY --env prod --profile plugreply
pnpm --filter @plugreply/chat-api exec wrangler secret put TURNSTILE_SECRET_KEY --env prod --profile plugreply
openssl rand -base64 32 | pnpm --filter @plugreply/chat-api exec wrangler secret put SESSION_SIGNING_KEY --env prod --profile plugreply
```

Supabase’s key `chat`, and the secret key of the widget `plugreply-chat-prod`. The third line makes its own value, and nobody sees it.

The dashboard:

```sh
pnpm --filter @plugreply/dashboard exec wrangler secret put SUPABASE_SECRET_KEY --env prod --profile plugreply
```

Supabase’s key `dashboard`. **Nothing from Dodo:** so nobody can buy a plan on production.

## 7. An email address that somebody reads

Our pages tell people to write to `hello@plugreply.bkads.in`: for an invitation, about their data, and about our page reader. **Today nobody receives those emails.** Tell the agent which of these you want, before the first business comes:

- **Simple:** an address at `bkads.in` that you read already. The agent changes it on our pages.
- Or `hello@plugreply.bkads.in` itself, sent on to you by your mail provider or by Cloudflare. **Never change the MX records of `bkads.in` itself:** your own email would stop. Look at this together with the agent.

## 8. What stays off

Nothing to click. Production has no sign-up, no Dodo, and no address at `workers.dev`.

## 9. GitHub

Settings → Secrets and variables → Actions.

**Secrets:**

| Name | Value |
| --- | --- |
| `SUPABASE_PROJECT_REF_PROD` | The short name of the project in Supabase’s address: `supabase.com/dashboard/project/<this>` |
| `SUPABASE_DB_PASSWORD_PROD` | The database password from step 2 |
| `SUPABASE_URL_PROD` | `https://<the short name>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY_PROD` | Settings → API Keys, starts with `sb_publishable_` |
| `TURNSTILE_SITE_KEY_PROD` | Site key of `plugreply-prod` |
| `TURNSTILE_CHAT_SITE_KEY_PROD` | Site key of `plugreply-chat-prod` |

**Variables** (the other tab):

| Name | Value |
| --- | --- |
| `FEEDBACK_WHATSAPP` | The WhatsApp number that owners may see, only digits, with 91 in front. Leave it out for now if you haven’t decided: then there is no button |
| `BACKUP_PUBLIC_KEY` | The public key from step 1. **Set this one last:** from then on the backup runs each night |

## 10. The first deploy

GitHub → Actions → **Deploy to production** → Run workflow → branch `main`, type `prod`. About 10 minutes.

Red at “Check that this version is live”? Cloudflare may still be making the certificates. Wait 10 minutes and run it again. Red somewhere else: tell the agent.

## 11. Invite yourself, then try it

For each owner, you too:

1. Supabase (prod) → Authentication → Users → **Add user → Create new user**. Their email, a long made-up password that you don’t keep, and **Auto Confirm User: on**. Not “Send invitation”: with that, the sign-in link is refused.
2. For the free offer: Supabase → SQL Editor, with their email and the end date:

```sql
select public.grant_beta(
  (select a.id from public.accounts a join auth.users u on u.id = a.owner_user_id where u.email = '<the owner>'),
  'starter', '<2027-03-31>');
```

Then try all of this:

- [ ] Sign in by email with your invited address
- [ ] Sign in with Google with your invited address
- [ ] Both ways with an address you didn’t invite. You read “PlugReply is by invitation for now, and this email isn’t invited.”
- [ ] Set up a bot for our own website, on your phone
- [ ] Ask it something on the website, and leave an enquiry. The email comes within a minute
- [ ] Next morning: the morning email is there

## 12. The backups

- [ ] GitHub → Actions → **Backup** → Run workflow. It is green, and there is a file under Artifacts
- [ ] GitHub → Actions → **Restore rehearsal** → Run workflow → `prod`. It is green
- [ ] Your own key opens a backup: “Look into a backup” in [07-operations.md](07-operations.md)

## 13. The watcher

[UptimeRobot](https://uptimerobot.com), free account, two monitors of the kind HTTP(s), every 5 minutes, with an email to you:

- `https://plugreply.bkads.in`
- `https://chat.plugreply.bkads.in/api/v1/health?deep=1`

The second one also keeps the database awake.

## Later

A week after production works: take the old addresses out of dev’s settings (step 7 of “Dev moves to its new address”).
