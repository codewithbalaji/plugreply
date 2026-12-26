# From PlugReply to BellReply: the clicks

Since the end of December 2026 the code says BellReply everywhere. This page says what is renamed **outside** the code, in which order, and what breaks when a step comes too early or too late. It is the only page that still needs the old name. The last step deletes the old addresses, and then this page can go too.

**Three websites show our chat with a line from `https://chat.plugreply.bkads.in`.** They need nothing until part 4, and their chat works all the time. What the code does for that is [at the end](#what-keeps-the-three-websites-alive).

```mermaid
flowchart TD
    A["Part 1: new addresses, sender and<br/>sign-in are allowed, next to the old"] --> B["The change is merged"]
    B --> C["Balaji renames the three Workers of dev,<br/>an agent starts the deploy again"]
    C --> D{"Does dev work,<br/>with the old line too?"}
    D -- "No" --> E["Repair it, or give the Workers<br/>their old names. No client notices"]
    E --> D
    D -- "Yes" --> F["Part 2: the same on production"]
    F --> G["Part 3: names that only we see"]
    F --> H["Part 4: the three websites get the new line"]
    H --> I["Two quiet weeks"]
    I --> J["The last step:<br/>the old addresses go"]

    classDef balaji fill:#FEF3C7,stroke:#B45309,color:#78350F
    class A,C,G,H balaji
```

## Before everything

The new addresses run next to the old ones (`feat/two-addresses`), on dev **and** on production. For that, this exists at Cloudflare, in the account with `bkads.in`:

1. The domain `bellreply.in`, **Active**, without old entries in its DNS for `bellreply.in` itself and `www` (A, AAAA, CNAME, from the shop where it was bought).
2. The API token of GitHub may change `bellreply.in` too: Zone Resources. The token itself stays the same.
3. Turnstile, the chat’s two widgets: the hostname `chat.bellreply.in` for production, `chat-dev.bellreply.in` for dev. **No deploy notices when this is missing:** the button shows, but no new chat starts at the new address.

Without 1 and 2 the deploy is red. Check: `https://chat.bellreply.in/api/v1/health` answers, and `https://bellreply.in` leads to the old address.

## Part 1: dev

### Before the merge, in any order

Always **add** the new next to the old. Take nothing away.

| # | Who | Where | What | Too late |
| --- | --- | --- | --- | --- |
| 1 | Balaji | Supabase (dev) → Authentication → URL Configuration → Redirect URLs | Add `https://dev.bellreply.in/auth/callback` | Google sign-in ends on the wrong page |
| 2 | Balaji | Google Auth Platform → Branding → authorised domains; then Clients, dev’s | Add `bellreply.in`; add the JavaScript origin `https://dev.bellreply.in` | Google may refuse |
| 3 | Balaji | Cloudflare → Turnstile, dev’s widget for sign-in | Add the hostname `dev.bellreply.in` | No sign-in with a password or by email |
| 4 | Balaji | Resend → Domains, then API Keys | Add `bellreply.in`, put its lines into Cloudflare, tracking off, wait for **Verified**. Then the four keys (`supabase-dev`, `learn-dev`, `supabase-prod`, `learn-prod`): from the old domain to all domains. Their value stays. The old domain stays | Emails about enquiries wait, for a week at most, and then go out |

### The merge and the three Workers

| # | Who | What | Too early | Too late |
| --- | --- | --- | --- | --- |
| 5 | Agent, on Balaji’s word | Merge. **No other merge until step 7 is green** | | |
| 6 | **Balaji** | Cloudflare → Workers & Pages → each of these → Settings → General → Name: `plugreply-learn-dev` → `bellreply-learn-dev`, `plugreply-chat-dev` → `bellreply-chat-dev`, `plugreply-dashboard-dev` → `bellreply-dashboard-dev`. After each one, look at [the list below](#after-each-new-name) | **Before the merge:** a deploy of the old code finds no Worker with the old name and makes an empty one | The deploy is red at “Are the three Workers there, by their names?”. Nothing has changed then |
| 7 | Agent | Is the deploy red at that step? Start it again. When it is green: delete the runs from before the merge ([how](07-operations.md#an-address-belongs-to-one-worker)) | | One of them, started again, would make three empty Workers with the old names, and they would take dev’s addresses |

**Never make a new Worker with one of these names,** old or new: it would be empty, and the next deploy would take it for the right one.

### When the deploy is green

| # | Who | Where | What | Too early | Too late |
| --- | --- | --- | --- | --- | --- |
| 8 | Balaji | Supabase (dev) → Authentication → URL Configuration | Site URL `https://dev.bellreply.in` | Nothing: the new address leads to the old one | Links in emails go to the old address, which leads to the new one |
| 9 | Balaji | The same → Emails → SMTP Settings | Sender `hello@bellreply.in`, name `BellReply` | **Before step 4 is done: no sign-in emails at all** | Emails say PlugReply |
| 10 | Balaji | The same → Templates, **twice**: Magic link and Confirm sign up | Subject `Your BellReply sign-in link`, body: everything in `packages/db/supabase/templates/sign-in.html` | | The same |
| 11 | Balaji | Dodo (test mode) → Developer → Webhooks → **our** address | Change it to `https://dev.bellreply.in/api/webhooks/dodo`. Don’t make a new one: it would have another secret. Shop and the two products: BellReply | Before “Before everything”: no messages | Nothing until the last step. Then payments don’t arrive |
| 12 | Agent | Dev | The check below | | |

**The check on dev:** sign in with a password, with Google and by email. Open a link from an old email. On the hidden test page: a chat with the old line that was open before goes on, a new chat starts, an enquiry arrives and its email says BellReply. Then the new line, on a phone: the same. Both lines on the page at once: one button. The next morning: the morning email came, so the timer runs.

## Part 2: production

**Only when dev has worked for a night,** and not in an hour in which a client’s website changes. Tell the clients the day before: “Powered by BellReply” is still us, and there is nothing to do.

From the merge on, production can’t be deployed until its Workers have their new names, not even an urgent repair. So don’t wait for weeks.

| # | Who | What | Too early | Too late |
| --- | --- | --- | --- | --- |
| 1 | Balaji | Supabase (prod): Redirect URL `https://bellreply.in/auth/callback`. Google, production’s client: origin `https://bellreply.in`. Turnstile, production’s widget for sign-in: hostname `bellreply.in` | | Nobody can sign in at the new address |
| 2 | **Balaji** | Rename the Workers, **the chat last**: `plugreply-learn` → `bellreply-learn`, `plugreply-dashboard` → `bellreply-dashboard`, `plugreply-chat` → `bellreply-chat`. After each one the list below. **If the old address of the chat doesn’t answer after a minute, give the Worker its old name back** and tell the agent | Before dev has shown that it works | Deploy to production stops at “Write down which versions are live now”. Nothing has changed then |
| 3 | Balaji, or agent on his word | GitHub → Actions → Deploy to production, right after it | | |
| 4 | Balaji | Supabase (prod): Site URL `https://bellreply.in`, SMTP sender and name, both templates. As steps 8 to 10 of dev | Sender before Resend is done: no sign-in emails at all | Emails say PlugReply |
| 5 | Balaji | UptimeRobot: **add** `https://bellreply.in` and `https://chat.bellreply.in/api/v1/health?deep=1`. Keep the watcher on the old chat address | It is red until “Before everything” is done | Nobody notices when the new address stops |
| 6 | Agent | The check from dev, and a look at each of the three websites | | |

Red deploy? The Workers go back to their versions before by themselves, under their new names. Both addresses work with those versions too. To go back for good: undo the merge, and give the Workers their old names **after** that merge, as in part 1.

Owners sign in once more, because a browser keeps a sign-in for one address only. They also see the welcome page’s sentences with the new name when they haven’t answered them yet. A yes that was saved with the old name stays as it was.

### After each new name

- [ ] Settings → Variables and Secrets: the secrets are listed as before
- [ ] Settings → Domains & Routes: the old **and** the new address
- [ ] Deployments: the old versions are there
- [ ] Learning Worker: Settings → Trigger Events has the timer and two queues. And from the other side: Queues → `learn-pages` (dev: `learn-pages-dev`) → the consumer has the **new** name, the same for `learn-dlq`
- [ ] Chat and dashboard: open both addresses

## What a new name of a Worker keeps

Cloudflare has no page about it, so the menu may be called a little differently: “Settings → General → Name” is from people who did it. What is known on 26 Dec 2026:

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
| Supabase, both projects | Project Settings → General → name: `bellreply-dev`, `bellreply-prod` | The short name in the address (project ref) stays, so nothing else changes |
| Turnstile, four widgets | `bellreply-dev`, `bellreply-chat-dev`, `bellreply-prod`, `bellreply-chat-prod` | Change the name, don’t make new ones: a new one has new keys |
| Google | The project’s name, Branding → app name, and the clients’ names | If Google wants to check the app’s name first, leave the old one and tell the agent |
| UptimeRobot | The names of the watchers | |
| GitHub | Settings → General → Repository name: `bellreply`. Then in the main folder `git remote set-url origin <the new address>` | GitHub [leads old links on](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository). **Never make a new repo with the old name:** that ends it. Our workflows take the repo’s name from GitHub |
| The backup key | The file’s name in the password manager and on the USB stick | **The key itself stays.** With a new one, the old backups don’t open. A backup from before the change is called `plugreply.age`: write that name in the commands of [Look into a backup](07-operations.md#look-into-a-backup) |
| The folder on the laptop | Last, when no agent works | Three things have the full path in them: git’s `core.hooksPath` (else the check before a commit is skipped without a word), each worktree (`git worktree repair`), and Claude’s memory of this project. Leaving the folder as it is harms nothing |

## Part 4: the three websites, and the last step

1. **Agent, on Balaji’s word, website by website:** the new line from **Your bot → Add to your website**, in place of the old one. Our own `bkads.in` first, the clients after a quiet week. Does the website have a safety rule (Content-Security-Policy) that names our old address? Then add the new one there first. An open chat starts anew on the day of the change, because the browser keeps it by address.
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
