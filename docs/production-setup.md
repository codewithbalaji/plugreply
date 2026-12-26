# Production, step by step

What Balaji did by hand on 25 Dec 2026, in this order. It is kept for the day we need a new project: then every tick starts again. The names are the new ones; on that day they were still the old ones, and changed on 26 Dec 2026. Plan an hour or two; all free. An agent can sit next to you, but only you type secrets.

**Rules for secrets:** copy each one straight from where it is made to where it goes. Never into a chat, a file or an email. (The one exception is the backup key in step 1.) Commands that need one ask for it: paste it there and press Enter, nothing is shown. Production gets its own keys for everything; don’t use one of dev’s.

Menu names are from December 2026. A button may be called slightly differently on your screen. Tell the agent when something looks different.

**Production runs since 25 Dec 2026** (run 51811569660, version cf7c573). **Still open:** the points without a tick in steps 11 and 12, and the watcher in step 13.

**Before you start**

- [x] The pull request for production is merged, and dev has none of production’s addresses ([why](07-operations.md#an-address-belongs-to-one-worker)). Until then the deploy refuses
- [x] On your computer: the newest `main` (`git switch main && git pull && pnpm install`), and Docker runs. The install sets git’s `core.hooksPath` to `.githooks`. In the main folder that is right, so leave it
- [x] Supabase, signed in as for `bellreply-dev`: GitHub’s key for Supabase must reach both projects. It shows room for one more active project (the free plan has 2 for you as a person)
- [x] Cloudflare: at most 4 timers in use. Workers & Pages → each Worker → Settings → Trigger Events

All commands are for the main folder of the repo.

## 1. The backup key

**First of all, and before the first deploy.** Deploy to production makes a backup before it changes anything, and stops when the public key isn’t at GitHub (step 9).

```sh
sudo apt install age
age-keygen -o ~/bellreply-backup-key.txt
```

It shows a **public key** that starts with `age1`. That one isn’t secret; you need it in step 9.

The file is the only thing that opens the backups. Put it in two places that don’t burn down together, for example your password manager and a USB stick. Then delete it from your computer.

## 2. Supabase

New project: name `bellreply-prod`, region Mumbai (production is there today). Another region means changing the privacy page. Let it make the database password, and keep that in your password manager: you need it in step 9.

Leave the switch for the **Data API** on: our servers talk to the database through it. “Automatically expose new tables” can be on or off.

Then in the new project:

| Where | What |
| --- | --- |
| Authentication → Sign In / Providers | **Allow new users to sign up: off.** This is what makes it “by invitation” |
| The same page → Email, manual linking, anonymous sign-ins | As in step 14, part A |
| Authentication → URL Configuration | Site URL `https://bellreply.in`. Redirect URLs: add `https://bellreply.in/auth/callback` |
| Storage | Two buckets, both **not public**: `private-files` (at most 10 MB, only `application/pdf`) and `logos` (at most 100 KB, only `image/png`) |

## 3. Google

In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), the same project `BellReply` as for dev:

1. **Clients** → create a client → Web application, name `bellreply-prod`.
2. Authorized JavaScript origins: `https://bellreply.in`
3. Authorized redirect URIs: the **Callback URL** from the new Supabase project (Authentication → Sign In / Providers → Google).
4. Copy the Client ID and the Client secret into that Supabase page, switch Google on, save.

## 4. Resend

1. An API key named `supabase-prod`, permission **Sending access**, domain `bellreply.in`.
2. Paste it in the new Supabase project → Authentication → Emails → SMTP Settings, with the same values as in [sign-in-setup.md](sign-in-setup.md), part 3.
3. Then, in the same place → Templates, for **Magic link** and for **Confirm sign up**: subject `Your BellReply sign-in link`, body everything in `packages/db/supabase/templates/sign-in.html`. And the three other texts of step 14, part A.

Dev and production share Resend’s 100 emails a day.

## 5. Turnstile, the check for robots

Cloudflare → Turnstile → two new widgets, mode **Managed**:

| Name | Hostname | Site key goes to | Secret key goes to |
| --- | --- | --- | --- |
| `bellreply-prod` | `bellreply.in` | GitHub, step 9 | Supabase → Authentication → Attack Protection → CAPTCHA on, Turnstile |
| `bellreply-chat-prod` | `chat.bellreply.in` | GitHub, step 9 | The chat Worker, step 6 |

## 6. Queues and secrets at Cloudflare

First look where you are signed in. It must show the account with `bkads.in`, not the one from work:

```sh
pnpm --filter @bellreply/learn exec wrangler whoami --profile bellreply
```

**Every command here ends with `--profile bellreply`.** Without it, wrangler uses the account from work.

Two queues:

```sh
pnpm --filter @bellreply/learn exec wrangler queues create learn-pages --profile bellreply
pnpm --filter @bellreply/learn exec wrangler queues create learn-dlq --profile bellreply
```

Then the secrets. Run the commands one at a time. The first one for each Worker asks if it should make the Worker: yes.

Make each key at the moment when the command asks for it, copy it, and paste it there. Resend shows a key only once, so there is nothing to keep in between. Supabase’s keys: the new project → Settings → API Keys → new **secret** key.

The learning Worker:

```sh
pnpm --filter @bellreply/learn exec wrangler secret put SUPABASE_SECRET_KEY --env prod --profile bellreply
pnpm --filter @bellreply/learn exec wrangler secret put RESEND_API_KEY --env prod --profile bellreply
pnpm --filter @bellreply/learn exec wrangler secret put MORNING_EMAIL_TO --env prod --profile bellreply
```

They ask for: a new Supabase key named `workers`; a new Resend key named `learn-prod` (Sending access, domain `bellreply.in`); the email address where you want the morning email.

The chat Worker:

```sh
pnpm --filter @bellreply/chat-api exec wrangler secret put SUPABASE_SECRET_KEY --env prod --profile bellreply
pnpm --filter @bellreply/chat-api exec wrangler secret put TURNSTILE_SECRET_KEY --env prod --profile bellreply
openssl rand -base64 32 | pnpm --filter @bellreply/chat-api exec wrangler secret put SESSION_SIGNING_KEY --env prod --profile bellreply
```

They ask for: a new Supabase key named `chat`; the secret key of the widget `bellreply-chat-prod`. The third line makes its own value, and nobody sees it.

The dashboard:

```sh
pnpm --filter @bellreply/dashboard exec wrangler secret put SUPABASE_SECRET_KEY --env prod --profile bellreply
```

It asks for a new Supabase key named `dashboard`. **Nothing from Dodo:** so nobody can buy a plan on production.

## 7. An email address that somebody reads

- [x] An address is set for now, 25 Dec 2026. Whether a test email to it arrived isn’t written down

**A must before the first business.** Our pages tell people to write to us: for an invitation, about their data (`/privacy`, `/terms`), and about our page reader (`/bot`). Without a setting they name `hello@bellreply.in`, and **nobody receives those emails.**

Choose an address that you read, and that everybody may see. It goes into step 9 as the variable `CONTACT_EMAIL`. Then write to it from another account: does it arrive?

- **Simple:** an address at `bkads.in` that you have already.
- Or `hello@bellreply.in` itself, sent on to you by your mail provider or by Cloudflare. **Never change the MX records of `bkads.in` itself:** your own email would stop. Look at this together with the agent.

The privacy page says that this mailbox is at Google. With another company, change that sentence too.

BellReply goes on sending from `hello@bellreply.in`. When an owner presses “Reply” on such an email, it goes to this address, from the next deploy on.

## 8. What stays off

Nothing to click. Production has no sign-up before step 14, no Dodo, and no address at `workers.dev`.

## 9. GitHub

Settings → Secrets and variables → Actions.

**Secrets:**

| Name | Value |
| --- | --- |
| `SUPABASE_PROJECT_REF_PROD` | The short name of the project in Supabase’s address: `supabase.com/dashboard/project/<this>` |
| `SUPABASE_DB_PASSWORD_PROD` | The database password from step 2 |
| `SUPABASE_URL_PROD` | `https://<the short name>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY_PROD` | Settings → API Keys, starts with `sb_publishable_` |
| `TURNSTILE_SITE_KEY_PROD` | Site key of `bellreply-prod` |
| `TURNSTILE_CHAT_SITE_KEY_PROD` | Site key of `bellreply-chat-prod` |
| `BACKUP_REPO_TOKEN` | The token for the private repo with the backups, see below |

**The token for the backups.** This repo is public, so the locked backups go into a private one, `codewithbalaji/bellreply-backups`. It can stay empty: the first backup writes its first file. GitHub → your picture → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token:

- Name `bellreply-backups`, owner `codewithbalaji`, expiration 1 year (or the longest that is offered)
- Repository access: **Only select repositories** → `bellreply-backups`, and no other
- Permissions → Repository permissions → **Contents: Read and write**. “Metadata: Read-only” comes by itself. Nothing else

Copy it straight into the secret. When it runs out, the nightly backup is red: [renew it](07-operations.md#the-token-for-the-private-repo).

**Variables** (the other tab):

| Name | Value |
| --- | --- |
| `CONTACT_EMAIL` | The address from step 7. Production refuses to deploy without it. Dev shows it too, from its next deploy on |
| `FEEDBACK_WHATSAPP` | The WhatsApp number that owners may see, only digits, with 91 in front. Leave it out for now if you haven’t decided: then there is no button |
| `BACKUP_PUBLIC_KEY` | The public key from step 1. **It must be there before the first deploy,** which refuses without it. From then on the backup also runs each night. Before step 2 is done a night’s run is red, so set it on the same day |

## 10. The first deploy

- [x] Done on 25 Dec 2026: run 51811569660, version cf7c573

Everything in step 9 must be set, the backup key too. Then GitHub → Actions → **Deploy to production** → Run workflow → branch `main`, type `prod`. About 10 minutes.

Red at “Check that this version is live”? Cloudflare may still be making the certificates. Wait 10 minutes and run it again. Red somewhere else: tell the agent.

## 11. Invite yourself, then try it

For each owner, you too (when sign-up is open, step 14, they use `/signup` instead, and you only do 2 and 3):

1. Supabase (prod) → Authentication → Users → **Add user → Create new user**. Their email, a password, and **Auto Confirm User: on**. The password is either one that the owner keeps (you too, for yourself): long, used nowhere else, kept in a password manager. Or a long made-up one that nobody keeps: then they sign in with Google or the link, or choose their own with “Forgot password?”. Not “Send invitation”: with that, the sign-in link is refused.
2. Let them in, or they only see that they have to wait: Supabase → SQL Editor, `select public.let_in('owner@example.com');`. They get an email that they can start.
3. For the free offer: Supabase → SQL Editor, with their email and the end date:

```sql
select public.grant_beta(
  (select a.id from public.accounts a join auth.users u on u.id = a.owner_user_id where u.email = 'owner@example.com'),
  'starter', '2027-03-31');
```

It says `NOT_FOUND`? Then the email is written differently under Users: there it has only small letters.

Balaji’s own account has Starter this way, until 25 March 2027.

Then try all of this. A tick means: seen on production on 25 Dec 2026, or on the day it names.

- [ ] Sign in by email with your invited address
- [x] Sign in with email and password. 26 Dec 2026: Balaji did it with the accounts of business 1 and business 2
- [x] Sign in with Google with your invited address
- [x] With Google, with an address you didn’t invite. You read “BellReply is by invitation for now, and this email isn’t invited.”
- [ ] The same by email
- [x] Set up a bot for our own website. Whether on a phone isn’t written down
- [x] Ask it something on the website, and leave an enquiry. It is in Enquiries
- [x] The email about it comes within a minute: sent after 3 seconds, and delivered, says Resend
- [x] Next morning: the morning email is there, told by the session of 25 and 26 Dec 2026

## 12. The backups

- [x] The first backup is there, then still a file under Artifacts. Deploy to production made it on 25 Dec 2026. By hand: GitHub → Actions → **Backup** → Run workflow
- [x] GitHub → Actions → **Restore rehearsal** → Run workflow → `prod`. Green on 25 Dec 2026: run 51814148803. For dev: run 51812088868. Both times 45 of 45 counts were the same, and the bots’ search worked
- [x] The first run by itself at night: 26 Dec 2026, run 51871081141
- [x] Your own key opens a backup: “Look into a backup” in [07-operations.md](07-operations.md). Done, told by the session of 25 and 26 Dec 2026

Then into the private repo ([plan](../plans/private-backups.md)), in this order:

- [ ] `BACKUP_REPO_TOKEN` is set (step 9)
- [ ] GitHub → Actions → **Backup** → Run workflow. Green without a warning, no file under Artifacts, and a new release in `bellreply-backups`
- [ ] **Restore rehearsal** → `prod` is green again
- [ ] Your own key opens the backup from the private repo
- [ ] The old backups under Artifacts are deleted (seven on 26 Dec 2026), after Balaji’s word

## 13. The watcher

- [x] Set up, told by the session of 25 and 26 Dec 2026. The two at `bellreply.in` were added on 26 Dec 2026

[UptimeRobot](https://uptimerobot.com), free account, two monitors of the kind HTTP(s), every 5 minutes, with an email to you:

- `https://bellreply.in`
- `https://chat.bellreply.in/api/v1/health?deep=1`

The second one also keeps the database awake.

## 14. Passwords, and opening sign-up

**The order matters.** Part A comes before the version with sign-up is on that project: without the new texts, “Forgot password?” sends Supabase’s own email, not in our words, and its link works only in the browser that asked for it. On another device the page says so and offers a sign-in link. First dev (before the merge), then production (before “Deploy to production”). The settings do no harm to the version before.

**A. The settings** (Supabase, about 10 minutes for each project)

| | Where | What | Dev | Prod |
| --- | --- | --- | --- | --- |
| 1 | Authentication → Sign In / Providers | **Allow manual linking: off. Allow anonymous sign-ins: off** | [x] | [x] |
| 2 | The same page → Email | **Confirm email: on.** Secure email change: on. **Secure password change: on.** Require current password: off. Minimum password length: **10**. Email OTP length: **10** (a code that we never show, but a stranger could guess a short one). Email OTP expiration: 3600. Leave “Prevent use of leaked passwords” off: it needs the Pro plan, and we check ourselves | [x] | [x] |
| 3 | Authentication → Multi-Factor | App Authenticator (TOTP): **Disabled**. We have no screen for it, and somebody with an owner’s open phone could lock the owner out of changing the password | [x] | [x] |
| 4 | Authentication → Emails → Templates → **Reset password** | Subject `Choose your BellReply password`, body everything in `packages/db/supabase/templates/password.html` | [x] | [x] |
| 5 | The same place → **Change email address** | Subject `The email of a BellReply account can't be changed`, body `email-change.html` from the same folder | [x] | [x] |
| 6 | The same place, the security emails → **Password changed** | Switch it **on**. Subject `Your BellReply password was changed`, body `password-changed.html`. If Supabase wants money for it, leave it off and tell the agent: everything else works, but owners get no warning | [x] | [x] |
| 7 | Authentication → Rate Limits | Emails: **20 an hour**. Leave the others | [x] | [x] |

An agent can check 1 and “Confirm email” without a secret, with the publishable key: `/auth/v1/settings` must say `"mailer_autoconfirm": false`, `"phone_autoconfirm": false` (else a direct sign-up tells who has an account; the switch is “Enable phone confirmations”, on, under Phone) and, under `external`, `"anonymous_users": false`.

**B. Try it, on dev** (sign-up is open there already). You need a second email address of your own, one at Google

- [ ] `e2e/takeover.spec.ts` was green on GitHub for this version. **Don’t go on without it**
- [ ] On a phone, `/signup` with the second address: link, password, welcome page
- [ ] “Not now”, then Settings → “Set a password”. The email comes, and so does “Your BellReply password was changed”
- [ ] “Forgot password?” with an address that has no account: the same words, and no email
- [ ] **Google and a stranger’s password.** Delete the second address under Authentication → Users. An agent signs it up directly at Supabase with a password of its own, and you don’t open that link. Then you press “Continue with Google” with the address. Now the agent’s password must be refused

**C. Open it, on production**

1. [ ] Part A is done there, the new version is deployed, and B is all ticked.
2. [ ] Supabase → Authentication → Sign In / Providers → **Allow new users to sign up: on**.
3. [ ] In `deploy-prod.yml`, `NEXT_PUBLIC_BY_INVITATION` becomes `"no"` (an agent’s pull request), then Deploy to production. Until then `/signup` says “by invitation”, although Supabase already lets new ones in. Whoever comes that way waits like everybody. **The front page changes with it:** to “Create your free account now” and “Start free”. So this step belongs together with the page that sells BellReply, or with other words there first.
4. [ ] Sign up with an address that was never used. In the morning email it stands under “New accounts”.

Close it again: only step 2, off. It counts at once.

## Later

### What is left of the new name

Our name changed on 26 Dec 2026: the six Workers, the settings at Supabase, Google, Resend and Dodo, the repository, and the lines on the websites. A Worker keeps everything when it gets a new name at Cloudflare (Settings → General → Name, saved with “Deploy”): secrets, queues, timer, versions and addresses. Seen on all six. Then the old addresses went.

- [ ] When the version without the old addresses is on production: take them out of Supabase (Redirect URLs), Google (the two clients and Branding), Turnstile and UptimeRobot, and the old domain out of Resend
- [ ] Look at each website with our chat: the button is there, and a chat opens
- [ ] On dev and production by hand: sign in with Google and with a password, “Forgot password?”, on a phone, light and dark
- [ ] The next morning: production’s morning email came, so the timer runs. (Dev has no `MORNING_EMAIL_TO`, so no email comes from there)
- [ ] When the free AI is back: a question to each live chat, and a page learned again
- [ ] The runs of Deploy to dev from before 26 Dec 2026, 18:00, are deleted ([how](07-operations.md#an-address-belongs-to-one-worker)), on Balaji’s word. Until then nobody presses “Re-run” on one
- [ ] At Dodo the shop is called BKads, not BellReply
- [ ] The sign-in of `wrangler` on the laptop: `pnpm --filter @bellreply/learn exec wrangler auth create bellreply`, choose the account with `bkads.in`, then delete the old profile
- [ ] The backup key’s name in the password manager and on the USB stick. **The key itself stays.** A backup from before the change has the old name in its file
- [ ] The folder on the laptop, last, when no agent works: git’s `core.hooksPath`, each worktree (`git worktree repair`) and Claude’s memory have the full path in them
