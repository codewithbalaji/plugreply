# From PlugReply to BellReply: the clicks

Since the end of December 2026 the code says BellReply everywhere. This page says what is renamed **outside** the code, in which order, and what breaks when a step comes too early or too late. It is the only page that still needs the old name. The last step deletes the old addresses, and then this page can go too.

**Three websites show our chat with a line from `https://chat.plugreply.bkads.in`.** They need nothing until part 4, and their chat works all the time. What the code does for that is [at the end](#what-keeps-the-three-websites-alive).

```mermaid
flowchart TD
    A["Part 1: new addresses, sender and<br/>sign-in are allowed, next to the old"] --> B["The change is merged"]
    B --> C["The three Workers of dev get their<br/>new names, then the deploy goes on"]
    C --> D{"Does dev work,<br/>with the old line too?"}
    D -- "No" --> E["Repair it, or give the Workers<br/>their old names. No client notices"]
    E --> D
    D -- "Yes" --> F["Part 2: the same on production"]
    F --> G["Part 3: names that only we see"]
    F --> H["Part 4: the three websites get the new line"]
    H --> I["Two quiet weeks"]
    I --> J["The last step:<br/>the old addresses go"]

    classDef balaji fill:#FEF3C7,stroke:#B45309,color:#78350F
    class B,F,H balaji
```
Yellow: only on Balaji’s word.

## State

**26 Dec 2026, in the evening: parts 1 and 2 are done, and of part 4 the new lines.** Balaji wanted all of it on one day, so dev didn’t run for a night first. The old address of the chat was asked about every 4 seconds during both renames and the deploy, and answered every time.

Open:

- [ ] What is without a tick under [the check on dev](#d-the-check-on-dev), and the same on production: Google, a password, “Forgot password?”, a phone, light and dark
- [ ] The next morning: the morning email of production came, so the timer runs
- [ ] When the free AI is back: a question to each live chat, and a page learned again
- [ ] The old runs of Deploy to dev (step 7), on Balaji’s word. Until then: **never press “Re-run” on a run from before 26 Dec 2026, 18:00**
- [ ] At Dodo: the shop’s name and the two products (the rest of step 11)
- [ ] The third website, business 2. Its pull request still has the old line
- [ ] [Part 3](#part-3-names-that-only-we-see). Until its first row is done, wrangler’s profile on the laptop still has the old name
- [ ] The last step, not before 9 Jan 2027. On 26 Dec 2026, in the evening, 24 pages of the two live websites all had the new line

## For the agent that clicks

Written for an agent in Balaji’s Chrome, dev first. A step isn’t done until “Worked when” is true.

- **Passwords, keys and secrets: only Balaji types them.** Does a page ask for one, or to sign in? Stop and tell him.
- **Always add the new next to the old.** Take nothing away before part 4.
- Cloudflare: the account that has `bkads.in`, **not the one from work**. Look at its name before the first click.
- Supabase: the addresses here have `<dev>` or `<prod>`: the project’s short name, from [the list of projects](https://supabase.com/dashboard/projects). Read the project’s name at the top of the page before you save.
- A menu may be called a little differently. Addresses with (?) weren’t opened when this was written. If one opens nothing, go there by the menu.

**Done already, on 26 Dec 2026:**

- [x] Cloudflare: `bellreply.in` is there, and GitHub’s token covers all zones
- [x] Turnstile: all four widgets have their new names and the new hostnames next to the old
- [x] Supabase, both projects: the new Redirect URLs
- [x] Resend: `bellreply.in` is verified
- [x] Supabase, dev: the texts “Reset password”, “Change email address” and “Password changed” say BellReply

**Before everything:** the new addresses answer next to the old ones, on dev **and** production. Worked when `https://chat-dev.bellreply.in/api/v1/health` and `https://chat.bellreply.in/api/v1/health` both say `"ok":true`. Production’s doesn’t? Then the version with the two addresses isn’t on production yet. Dev can go on without it, part 2 can’t.

## Part 1: dev

### A. Before the merge, in any order

| # | Page | Do | Worked when | Too late |
| --- | --- | --- | --- | --- |
| 1 | [resend.com/api-keys](https://resend.com/api-keys) | For each of the four keys (`supabase-dev`, `learn-dev`, `supabase-prod`, `learn-prod`): ⋯ → Edit → Domain: from `plugreply.bkads.in` to **All domains**. Permission stays **Sending access**. Make no new key: the value stays | All four say “All domains” | Emails about enquiries wait, for a week at most, and then go out. With step 9 done first: **no sign-in emails at all** |
| 2 | [console.cloud.google.com/auth/branding](https://console.cloud.google.com/auth/branding) (?), the project of our sign-in | Authorised domains → Add: `bellreply.in`. Save. Does Google say that the change must be checked or verified? Don’t send it, and tell Balaji | `bellreply.in` stands there after loading the page again, next to the old one | Google may refuse the next step |
| 3 | [console.cloud.google.com/auth/clients](https://console.cloud.google.com/auth/clients) (?) → the client of dev | Authorised JavaScript origins → Add URI: `https://dev.bellreply.in`. Save. Don’t touch the redirect URI: it is Supabase’s | It stands there after loading again | Google may refuse to sign in |

### B. The merge and the three Workers

| # | Who | Do | Worked when |
| --- | --- | --- | --- |
| 4 | Agent, on Balaji’s word | Merge. **No other merge until step 6 is green** | The run stands under [Deploy to dev](https://github.com/codewithbalaji/plugreply/actions/workflows/deploy-dev.yml). The tests take a while before the deploy looks for the Workers |
| 5 | Agent | **Now, not before the merge.** One Worker after the other, in this order. Settings → General → Name, type the new name, save:<br>1. [`plugreply-learn-dev`](https://dash.cloudflare.com/?to=/:account/workers/services/view/plugreply-learn-dev/production/settings) → `bellreply-learn-dev`<br>2. [`plugreply-dashboard-dev`](https://dash.cloudflare.com/?to=/:account/workers/services/view/plugreply-dashboard-dev/production/settings) → `bellreply-dashboard-dev`<br>3. [`plugreply-chat-dev`](https://dash.cloudflare.com/?to=/:account/workers/services/view/plugreply-chat-dev/production/settings) → `bellreply-chat-dev` | After each one, [the list below](#after-each-new-name) is all true. **If one point isn’t: [go back](#when-a-new-name-goes-wrong)** |
| 6 | Agent | Is the run red at “Are the three Workers there, by their names?”? It only came too early, and nothing has changed. “Re-run failed jobs” | The run is green, and `https://chat-dev.plugreply.bkads.in/api/v1/health` and `https://chat-dev.bellreply.in/api/v1/health` have the new commit as `version` |
| 7 | Agent, on Balaji’s word | Delete the runs of Deploy to dev from **before** the merge ([how](07-operations.md#an-address-belongs-to-one-worker)) | The list has only new ones. An old one, started again, would make three empty Workers with the old names, and they would take dev’s addresses |

**Why not before the merge:** a deploy of the old code finds no Worker with the old name, and makes an empty one that takes the address. **Never make a Worker by hand with one of these six names.**

### C. When the deploy is green

| # | Page | Do | Worked when | Too early or late |
| --- | --- | --- | --- | --- |
| 8 | `https://supabase.com/dashboard/project/<dev>/auth/url-configuration` | Site URL: `https://dev.bellreply.in`. Save. The Redirect URLs stay, old and new | It stands there after loading again | Late: links in emails take the way over the old address. They work |
| 9 | `https://supabase.com/dashboard/project/<dev>/auth/smtp` (?), or Authentication → Emails → SMTP Settings | **Only after step 1.** Sender email: `hello@bellreply.in`. Sender name: `BellReply`. Host, port, username and password stay. Does it want the password again? Stop, Balaji types it | Ask for a sign-in link to Balaji’s address: it comes from `BellReply <hello@bellreply.in>` | Early: no sign-in emails at all. Late: they say PlugReply |
| 10 | `https://supabase.com/dashboard/project/<dev>/auth/templates` (?) | **Confirm sign up**, then **Magic link**, each: subject `Your BellReply sign-in link`; body: replace all of it with everything in `packages/db/supabase/templates/sign-in.html`. Save each | Load each one again: no “PlugReply” in it, and `{{ .SiteURL }}/signin/confirm#token_hash={{ .TokenHash }}` is there. The email of step 9 has the new name, and its button signs in | Late: emails say PlugReply |
| 11 | [app.dodopayments.com](https://app.dodopayments.com) (?), **test mode** on → Developer → Webhooks | Edit **our** webhook: `https://dev.bellreply.in/api/webhooks/dodo`. Don’t make a new one: it would have another secret. Then the shop’s name and the two products: `BellReply`, `BellReply Starter`, `BellReply Growth` | Send a test event from there: the answer is 200 | Late: nothing, until the last step |

### D. The check on dev

- [x] `https://dev.plugreply.bkads.in/signin?a=1` leads to `https://dev.bellreply.in/signin?a=1`
- [ ] Sign in with Google and by email. Balaji: with a password. “Forgot password?” sends an email that says BellReply. **Done: by email.** Open: the rest
- [ ] Home, Try your bot, `/help`, `/signup`, and an address that doesn’t exist: the new name and logo, light and dark. No “PlugReply”. **Done: no old name in these pages, and Home looked at in dark.** Open: the rest
- [x] The hidden test page, still with the **old** line: a chat that was open before goes on, an enquiry arrives and its email says BellReply
- [ ] Then the new line there, on a phone: a new chat starts. Both lines at once: one button. **Done on a computer**
- [ ] A page learned again. (The queue itself works: it carried the enquiry’s email. The morning email can’t come from dev, which has no `MORNING_EMAIL_TO`)

## Part 2: production

**Only when dev has worked for a night,** and not in an hour in which a client’s website changes. Tell the clients the day before: “Powered by BellReply” is still us, and there is nothing to do.

From the merge on, production can’t be deployed until its Workers have their new names, not even an urgent repair. So don’t wait for weeks.

| # | Page | Do | Worked when | If it is too early or too late |
| --- | --- | --- | --- | --- |
| 1 | Google → Clients → production’s client | As dev’s step 3, with `https://bellreply.in` | It stands there after loading again | Late: Google may refuse to sign in |
| 2 | Cloudflare, as dev’s step 5 | **The chat last:**<br>1. [`plugreply-learn`](https://dash.cloudflare.com/?to=/:account/workers/services/view/plugreply-learn/production/settings) → `bellreply-learn`<br>2. [`plugreply-dashboard`](https://dash.cloudflare.com/?to=/:account/workers/services/view/plugreply-dashboard/production/settings) → `bellreply-dashboard`<br>3. [`plugreply-chat`](https://dash.cloudflare.com/?to=/:account/workers/services/view/plugreply-chat/production/settings) → `bellreply-chat`. Have `https://chat.plugreply.bkads.in/api/v1/health?deep=1` open next to it | The list below, after each one. **The old address of the chat doesn’t answer after a minute? Give the old name back at once** | Late: the deploy stops at “Write down which versions are live now”, and nothing has changed |
| 3 | [Deploy to production](https://github.com/codewithbalaji/plugreply/actions/workflows/deploy-prod.yml) | On Balaji’s word, right after step 2: Run workflow → `main`, type `prod` | Green, and both addresses of the chat have the new commit as `version` | |
| 4 | Supabase, `<prod>` | Dev’s steps 8, 9 and 10, with Site URL `https://bellreply.in`. The three texts for passwords too, if they still say PlugReply: [production-setup.md](production-setup.md), step 14, part A | As on dev | Sender before the Resend keys: no sign-in emails at all |
| 5 | [dashboard.uptimerobot.com/monitors](https://dashboard.uptimerobot.com/monitors) (?) | **Add** two of the kind HTTP(s), every 5 minutes, email to Balaji: `https://bellreply.in` and `https://chat.bellreply.in/api/v1/health?deep=1`. Keep the one on the old chat address | All are “Up” | Late: nobody notices when the new address stops |
| 6 | The three websites | Look at each on a phone: the button is there, and a chat opens and answers. Then the check from dev | | |

Red deploy? The Workers go back to their versions before by themselves, under their new names. Both addresses work with those versions too.

Owners sign in once more, because a browser keeps a sign-in for one address only. They also see the welcome page’s sentences with the new name when they haven’t answered them yet. A yes that was saved with the old name stays as it was.

### After each new name

- [ ] Settings → Variables and Secrets: the secrets are listed as before. Learn: `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, on prod also `MORNING_EMAIL_TO`. Chat: `SUPABASE_SECRET_KEY`, `SESSION_SIGNING_KEY`, `TURNSTILE_SECRET_KEY`. Dashboard: `SUPABASE_SECRET_KEY`, on dev also Dodo’s. **Write the list down before you change the name**
- [ ] Settings → Domains & Routes: the old **and** the new address
- [ ] Deployments: the old versions are there
- [ ] Learning Worker: Settings → Trigger Events has the timer (`30 21 * * *`) and two queues. And from the other side: [Queues](https://dash.cloudflare.com/?to=/:account/workers/queues) → `learn-pages-dev` and `learn-dlq-dev` (production: without `-dev`) → the consumer has the **new** name
- [ ] Chat and dashboard: open both addresses. They answer
- [ ] Workers & Pages: there is no second Worker with the old name

### When a new name goes wrong

1. **Give the old name back,** in the same place. The code that runs doesn’t know its own name, so this needs no deploy. Then look at the list again. The next deploy is red at the names and changes nothing.
2. **To go back for good:** first undo the merge, on Balaji’s word. When that merge is on `main`, give the Workers their old names, and start its deploy again if it was too early. The same order as on the way there: **merge first, names second.**
3. **There are two Workers now, one with the old name and one with the new?** An old deploy ran in between. The one with the secrets is the real one. Run the newest deploy again: it takes the addresses back. Then Balaji decides about deleting the empty one.

## What a new name of a Worker keeps

**Seen on 26 Dec 2026, on all six Workers: everything came along,** the secrets, both queues, the timer, the versions and the addresses. The menu is Settings → General → Name, and the button to save is called “Deploy”. What was known before:

| | Kept? | Who says so |
| --- | --- | --- |
| The Worker itself | Yes, with the same ID. Deleting it and making it again gives another one | [Cloudflare](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/#worker-id) |
| Timer | It goes on; its list of past runs can stay empty for 30 minutes | [Cloudflare](https://developers.cloudflare.com/workers/configuration/cron-triggers/) names the case |
| Custom domains, queues | Very likely: they belong to the Worker, not to its name | [Cloudflare’s API](https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/methods/edit/) lists them as things that depend on the Worker. Two teams who did it write the same: [1](https://github.com/praveenjuge/teak/pull/1198), [2](https://github.com/geolonia/datamodels/pull/47) |
| Versions and going back | Very likely | [One team](https://github.com/geolonia/datamodels/pull/47) |
| Secrets | Very likely. They are part of each version | Nobody at Cloudflare says it. Look at the list |
| Address at `workers.dev` | **No, it changes.** Only dev’s chat has one, and only our own check uses it. The workflow knows the new one | [Cloudflare](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) |
| Old logs | Unknown. Perhaps they stay under the old name. They are gone after some days anyway | |

**So dev is the test for it.** Our Workers don’t call each other, and queues, limits and buckets don’t have our name in theirs: `learn-pages`, `learn-dlq` and the numbers of the speed limits stay.

**If a queue doesn’t follow** (its consumer still has the old name), the deploy can’t set the new one, because a queue has only one. Take the old one away and deploy again. Messages wait [24 hours](https://developers.cloudflare.com/queues/platform/limits/):

```sh
pnpm --filter @bellreply/learn exec wrangler queues consumer remove learn-pages-dev plugreply-learn-dev --profile bellreply
pnpm --filter @bellreply/learn exec wrangler queues consumer remove learn-dlq-dev plugreply-learn-dev --profile bellreply
```

**If secrets or addresses are lost on dev,** don’t do it on production. The safe way there is a new Worker next to the old one: put its secrets in first (new keys, because nobody can read the old ones), then deploy, which takes the addresses over, then delete the old Worker. It costs about an hour, no money, and for some minutes two of our timers of the five. A new `SESSION_SIGNING_KEY` ends no chat: the window gets a new pass by itself.

## Part 3: names that only we see

Any day, in any order, each on its own. Nothing here touches the three websites.

| What | Where | Mind |
| --- | --- | --- |
| The sign-in of `wrangler` on the laptop | `pnpm --filter @bellreply/learn exec wrangler auth create bellreply`, choose the account with `bkads.in`, then `wrangler auth delete plugreply` | **First of all.** Our docs say `--profile bellreply`. Until it exists, wrangler asks to sign in; it doesn’t use the account from work |
| The local database | **Before** the new `main` is on the laptop: `pnpm db:stop`. Too late? `pnpm --filter @bellreply/db exec supabase stop --project-id plugreply` | The old one holds our ports, and the new one can’t start. It starts empty: `pnpm db:reset` |
| Supabase, both projects | `https://supabase.com/dashboard/project/<dev>/settings/general` → Project name: `bellreply-dev`. For `<prod>`: `bellreply-prod` | The short name in the address (project ref) stays, so nothing else changes |
| Google | The project’s name, Branding → app name, and the clients’ names | If Google wants to check the app’s name first, leave the old one and tell the agent |
| UptimeRobot | The names of the watchers | |
| GitHub | [Settings → General](https://github.com/codewithbalaji/plugreply/settings) → Repository name: `bellreply` → Rename. Then in the main folder `git remote set-url origin github-personal:codewithbalaji/bellreply.git` | GitHub [leads old links on](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository). **Never make a new repo with the old name:** that ends it. Our workflows take the repo’s name from GitHub |
| The backup key | The file’s name in the password manager and on the USB stick | **The key itself stays.** With a new one, the old backups don’t open. A backup from before the change is called `plugreply.age`: write that name in the commands of [Look into a backup](07-operations.md#look-into-a-backup) |
| The folder on the laptop | Last, when no agent works | Three things have the full path in them: git’s `core.hooksPath` (else the check before a commit is skipped without a word), each worktree (`git worktree repair`), and Claude’s memory of this project. Leaving the folder as it is harms nothing |

## Part 4: the three websites, and the last step

1. **Agent, on Balaji’s word, website by website:** the new line from **Your bot → Add to your website**, in place of the old one. Our own `bkads.in` first, the clients after a quiet week. **Look for a safety rule first** (Content-Security-Policy, in the website’s code or its answer’s headers). The website of business 1 has one that names `https://chat.plugreply.bkads.in` in `script-src`, `connect-src` and `frame-src`. Add `https://chat.bellreply.in` to all three before the line changes, or in the same change; both at once is fine. Without it the button doesn’t show. An open chat starts anew on the day of the change, because the browser keeps it by address.
2. On the same day: the word and the link on the clients’ privacy pages.
3. **Wait two weeks.** Cloudflare → `bkads.in` → Analytics → the host `chat.plugreply.bkads.in` must have no visits but UptimeRobot’s. Is there still one? A website has the old line somewhere.
4. **Agent: the last step,** a small pull request:
   - `scripts/addresses.mjs`: take the rows out of `inLines`, so it is `{}`. Now `scripts/old-name.test.mjs` is red and shows each place that goes with it
   - The old `routes` in `apps/dashboard/wrangler.jsonc` and `workers/chat-api/wrangler.jsonc`
   - `window.PlugReply`, `oldClosedMark` in `apps/widget/loader/main.ts`; `oldPlace` in `apps/widget/window/memory.ts`; their three tests
   - The list `untilTheLastStep` in `old-name.test.mjs`, this page, and the links to it
5. **Balaji, after that is on production:** take the old addresses out of Supabase (Redirect URLs), Google, Turnstile, UptimeRobot, and the old domain out of Resend.

**Too early, and the chat on a website with the old line is gone at that moment.** The deploy itself takes the address away. To repair it: undo the pull request and deploy. **Too late costs nothing.**

After it, old emails, saved links and links to our old privacy page open nothing. For `bkads.in`: it needs to stay ours until then.

One thing stays for ever: our page reader still obeys rules that a website wrote for `PlugReplyBot` (`workers/learn/src/robots.ts`). Whoever closed a page to us did not open it because we have a new name.

## What keeps the three websites alive

| It hangs on | So |
| --- | --- |
| The address in the line | Both addresses answer, each by itself. `scripts/addresses.mjs` refuses a deploy without the old one |
| `window.PlugReply`, by which two buttons on a page see each other | The new button looks for both names and sets both. That also works with a button from before the change, which a browser may keep for 5 minutes |
| `plugreply:…` in the visitor’s browser: the open chat | Read once from the old place, then written to the new one. The old one isn’t deleted, so a deploy that goes back finds it |
| `plugreply-closed`: the visitor closed a chat that opens by itself | Both are read |
| `<plugreply-chat>`, our element on the page | Now `<bellreply-chat>`. **Look before part 2 if one of the three websites names it in its own code;** ours doesn’t need it |
| The messages between button and window (`pr:hello`, …) | Not changed, so an old button works with a new window |
