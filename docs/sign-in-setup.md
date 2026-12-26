# Sign-in setup, click by click

For the dev project, `plugreply-dev`. About 25 minutes, all free. Production does the same with its own keys and address: [production-setup.md](production-setup.md) says what is different.

Dev lives at `dev.plugreply.bkads.in`. It moved there on 25 Dec 2026, from `plugreply.bkads.in`, which is production’s now: docs/07, “Dev moves to its new address”.

Never send a **secret** to anyone or paste it in chat. Copy each one straight from where it is made to where it goes. Menu names were checked in the official docs in December 2026; a button may be called slightly differently on your screen.

## 1. Supabase: our addresses

[Authentication → URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration)

1. **Site URL:** `https://dev.plugreply.bkads.in`
2. **Redirect URLs:** add `https://dev.plugreply.bkads.in/auth/callback`
3. Save.

## 2. Google

First get one address from Supabase: [Authentication → Sign In / Providers → Google](https://supabase.com/dashboard/project/_/auth/providers?provider=Google). Copy the **Callback URL**. It ends in `/auth/v1/callback`. Keep this page open.

Then in the [Google Auth Platform](https://console.cloud.google.com/auth/overview):

1. Make a project called `PlugReply` and press **Get started**.
2. App name `PlugReply`, your email as the support email, audience **External**. Don't upload a logo: that starts a check by Google.
3. **Data Access:** only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. Nothing else.
4. **Clients** → create a client → **Web application**:
   - Authorized JavaScript origins: `https://dev.plugreply.bkads.in`
   - Authorized redirect URIs: the Callback URL from Supabase
5. Copy the **Client ID** and **Client secret** into the Supabase page, switch Google on, and save.
6. **Audience:** press **Publish app**. While it says "Testing", only people you list can sign in.

Google's sign-in window will show the Supabase address, not PlugReply's name for it. That is normal on the free plan.

## 3. Resend: sign-in emails

1. Resend → **API Keys** → create a key called `supabase-dev`, permission **Sending access**, domain `plugreply.bkads.in`. Copy it.
2. Supabase → **Authentication → Emails → SMTP Settings** → switch on custom SMTP:

| Field | Value |
| --- | --- |
| Sender email | `hello@plugreply.bkads.in` |
| Sender name | `PlugReply` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | the key you just copied |

3. Save. Supabase now allows 30 emails an hour, which is plenty for dev.

## 4. The email itself

Supabase → **Authentication → Emails → Templates**. Do this twice, once for **Confirm sign up** (new owners) and once for **Magic link** (returning owners):

1. Subject: `Your PlugReply sign-in link`
2. Body: everything in `packages/db/supabase/templates/sign-in.html`
3. Save.

Then the texts and settings for passwords, before “Forgot password?” is used: [production-setup.md](production-setup.md), step 14, part A.

## 5. The human check

1. Cloudflare → **Turnstile** → add a widget. Name `plugreply-dev`, hostname `dev.plugreply.bkads.in`, mode **Managed**.
2. Copy the **Site key** into GitHub, next to the other two: Settings → Secrets and variables → Actions → `TURNSTILE_SITE_KEY_DEV`.
3. **Run the deploy again** (GitHub → Actions → Deploy to dev → the newest run → Re-run all jobs) and wait until it is green. The website needs the site key before the next step, or email sign-in stops working.
4. Supabase → **Authentication → Attack Protection** → switch on CAPTCHA protection, choose **Turnstile**, paste the **Secret key**, and save.

## 6. Try it

1. On your phone, `https://dev.plugreply.bkads.in/signin` → Google.
2. Settings → **Sign out everywhere**, then sign in with the email link.
3. Ask for a link on your computer and open the email on your phone.
4. Ask for a link with someone else's address. Is it in the inbox, not in spam?
5. Sign-up and passwords: [production-setup.md](production-setup.md), step 14, part B.
