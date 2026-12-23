# Reading Shopify websites

Status: **approved by Balaji on 23 Dec 2026, with all suggestions** · Written 23 Dec 2026, changed the same day after the experiments · Pull request A is merged (#16). **The rest is set aside by Balaji on 23 Dec 2026**, to finish phase 2 first. When to come back: see "What the real tests showed"

**Goal:** a business whose website is made with Shopify can teach its bot like any other business. Where a website still keeps us out, the owner is told the truth and has another way.

We say who we are, wait when we are asked to, and stop when we are told to. We never pretend to be a person's browser, and never try to get around a block.

**Done when:**

- [ ] When a website refuses us, our logs say who refused: the website's own limit, or Cloudflare
- [ ] A refused website gets no more than 4 tries in a row, and the owner reads the real reason
- [ ] A run that was refused halfway goes on with the pages it hasn't read
- [ ] A Shopify shop, whose owner agreed in writing, is learned completely on dev at 3 different times of the day
- [ ] The owner says "this is my website, or I may use it" before we read anything

## What the real tests showed (dev, 23 Dec 2026)

One shop whose owner agreed, read through the real app and the real worker:

| When | What happened |
| --- | --- |
| Morning, before pull request A | 0 pages. Refused 4 times in about a minute |
| 14:35, with A | **44 pages** in about a minute. Then refused at 14:36, 14:37, 14:39 and 14:43, and stopped |
| 16:08, "Try again" | Refused on the first visit. Let in a minute later: 1 more page. Refused again at 16:10, 16:11, 16:13 and 16:17, and stopped. The bot knows about 45 pages |

- **Every refusal in these logs was Cloudflare's own check** (429 with `cf-mitigated: challenge`), when we came from San Jose, Dallas and Los Angeles. The shop's own limit never stopped us. So "Cloudflare isn't the problem", below, was wrong for the real worker: that experiment ran from Chennai.
- **Waiting helps, but it depends on luck.** An hour's rest wasn't enough to be let in at once.
- **More workers side by side don't help.** They share the same addresses, and more visits look worse.
- **Signing may not help either:** this check comes before Shopify sees us.
- **The screens told the truth.** But "in a few minutes" looked stuck to Balaji. His wish, the time of the next try ("Next try at 4:13 PM"), is built with pull request B.

**Next thing to try, when we come back:** open Shopify pages from a Supabase Edge Function. Nobody knows if that gets in, so test it before building. The test should be a small function that:

- opens nothing but the shops that agreed, needs a password, and is deleted afterwards
- uses our real name, one visit at a time, and stops at the first refusal
- gives back only whether a page opened and who refused, never a page's text

First `robots.txt` and the home page of each shop, from two regions. Then about 50 pages of one shop. (A first draft of such a test was stopped halfway, and nobody has checked it. Write it again.)

**When to come back:** before we invite real owners with a Shopify shop. Until then such an owner gets the pages we could read, the honest message, and can add answers by hand (part E).

**Also seen: computing time.** A page of this shop took 14 ms of CPU in the middle, and 45 ms at most. The free plan promises 10 ms. Cloudflare allowed all of them. Look at this before launch, for every website.

## What we knew before the real tests (23 Dec 2026)

| Fact | How sure |
| --- | --- |
| Shopify doesn't keep Cloudflare out: 64 of 65 visits from there got in, at 7 shops, in 3 rounds over 50 minutes | Tried. Small test: at most 4 visits per shop and round, all from Chennai |
| The one refusal was Shopify's own limit: 429, "wait 60 seconds". The same address worked 24 minutes later | Tried |
| Cloudflare's own block, which we feared, was never met | Tried, on one morning only, and from Chennai. **The real worker does meet it** |
| `thehookproject.in` refused our real worker 4 times out of 4 that morning, from the first visit, and let the test in 77 minutes later | Our logs. **Not explained.** The real worker is started by a queue and may run in another place |
| Slow isn't enough: from the laptop, at 10 seconds a page, one shop refused after 12 pages (about 24 visits in all) | Tried once. The refusal's number wasn't saved |
| Its product pages stayed closed for the next 4 minutes, while its lists of pages still opened | Tried once, and we kept asking, which may have made it longer |
| We give up too early: all our tries are over in about a minute | Our code |
| Since May 2026 Shopify is strictest with bots that don't sign their visits | Shopify's site |

**One mistake to learn from:** a wrong setting hid the refusals from that test, so it asked the shop for 19 more pages after it had said no. Our own worker could do the same today: every page tries again by itself, up to 200 tries for 50 pages. Step 2 makes that impossible.

**Whom we test on:** only shops whose owner agreed get a test of many pages. On 23 Dec 2026 Balaji said that the owners of 7 shops agreed; he keeps those messages himself. The test uses three of them, one test account each: `thehookproject.in`, `hobbyindia.store`, then `craftpriyaa.com`.

## The flow in one picture

```mermaid
flowchart TD
    A["Owner starts learning"] --> B["Find the pages,<br/>most useful ones first"]
    B --> C["Read the next page<br/>and save it at once"]
    C --> D{"Refused?"}
    D -- No --> E{"More pages?"}
    E -- Yes --> C
    E -- No --> F["Bot has learned<br/>the website"]
    D -- Yes --> G["Write down who refused.<br/>Stop all visits and wait<br/>as long as the website asks"]
    G --> H{"4 times refused in a row,<br/>or 6 waits used?"}
    H -- No --> I["Go on, slowly, with the<br/>pages we haven't read"]
    I --> C
    H -- Yes --> J["Stop. Tell the owner why,<br/>and when to try again"]
    J --> K["Owner tries again later:<br/>unread pages first"]
    J --> L["Owner adds answers by hand"]
    K --> C

    classDef owner fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef problem fill:#FEF3C7,stroke:#B45309,color:#78350F
    class A,F,K,L owner
    class G,J problem
```

Green: what the owner does or sees. Yellow: a website refused us. Purple: what PlugReply does by itself.

## Decisions for Balaji

Balaji said "yes to all" on 23 Dec 2026. They are recorded in `docs/decisions/`.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | What do we build first? | Only pull request A: know the reason, wait properly, go on where we stopped | Small, and it helps on every website. Signing takes longer, and may turn out not to be needed |
| 2 | Which Shopify shop do we test on? | One whose owner you know and who says yes in writing | Without it we can build A but not prove it |
| 3 | Sign our visits and register the bot with Shopify? | (Set aside: the refusals we met come before Shopify sees us.) Decide after the test in step 4. Look now if your account can do it | It is Shopify's own, free answer to its limit. Nobody has tested it for us |
| 4 | Who starts again after we stopped? | The owner, one hour later. The screen says from what time | By ourselves would need a timer, and could knock on a closed door for ever. Look again in phase 4, when the first timer comes |
| 5 | Read a shop's products from its one product list (`/products.json`) instead of page by page? | Not now. It is the first thing to try if the test shows that mostly product pages are refused | One visit gives up to 250 products. But it has no delivery or return rules, it is a new way of saving pages, and we must ask Shopify if its terms allow it |
| 6 | Must owners confirm that they may use the website? | Yes, one tick box for every website, before real owners use PlugReply | Other people's terms often forbid copying, but accept the owner's own yes |

## What the owner will see

| Where | Words |
| --- | --- |
| While we wait | "Your website asked us to slow down. Next try at 4:13 PM." The count stays on screen. The time comes with pull request B |
| Stopped, nothing read | "Your website didn't let us in. Your address works, but the website limits automatic visits. You can try again after 4:30 PM." |
| Stopped halfway | "Your website didn't let us finish", then the same, and "Your bot knows the 12 pages it has read. Next time we start with the others." |
| After part E | Also a button: Add an answer |
| Setup and "Change the address" (pull request B) | ☐ "This is my website, or I'm allowed to use it for my bot." |

## How it works

**Who refused us.** On a refusal we log the status, and never the page's text or its address:

| We log | It tells us |
| --- | --- |
| `x-request-id` and `Retry-After` | The website itself answered, and how long it wants us to wait |
| `cf-mitigated` | Cloudflare stopped us before the website saw us |
| The end of `cf-ray`, such as `MAA` | From which city we came. This can explain the 4 refusals |

**Waiting.** One refusal stops the whole run, not one page:

1. The first refusal is written on the run, before anything else happens. It starts a new round. Page messages of an older round are dropped **without a visit**, so at most the few visits already on their way still go out.
2. We wait as long as the website asks, but at least 1 minute, then 2, then 4. An ordinary answer, also "no such page", makes it 1 again. A 503 counts as "wait" once we have the pages: many servers say that when they get too many visits.
3. Then the "find the pages" message comes back. For a run that has its pages, it now only opens `robots.txt` (one careful knock) and sends the unread pages, 10 seconds apart.
4. We stop at the 4th refusal in a row, after 6 waits, or when the website asks for more than 5 minutes. A plain "no" (403) to the home page stops at once. To another page, it skips that page and counts as a refusal, so 4 in a row stop the run too. While we look for the pages, 4 in a row stop it as well.
5. The run ends with its own reason, `refused`, and rests for an hour. Today it can start again at once.

**Can 50 pages finish?** Finding the pages takes about 8 visits. "Visits allowed" is what a shop gives us before each wait; nobody publishes that number.

| Visits allowed | Waits needed | Time |
| --- | --- | --- |
| No limit met | 0 | about 1 minute |
| 24 | 2 | 8 to 16 minutes |
| 12 | 5 | 13 to 33 minutes |
| 10 | 6, the most we do | 14 to 38 minutes |

**This works only if the door opens again after a few minutes, and that is a guess.** If it stays closed, the run stops after about 7 minutes of waiting, with the first 4 to 16 pages. Those are the useful ones: home, delivery, returns, FAQ and contact come first. A new run has to find the pages again, so the rest would take 3 to 12 more runs with an hour between. No owner will do that. **Then the honest answer is: not without signing** (or the product list, decision 5). The bigger plans, with 500 pages, would need more than 20 waits, so they need signing in any case.

**Why this fits our own limits:**

| Limit | Fits because |
| --- | --- |
| A run that is quiet for 15 minutes counts as dead | One wait is 5 minutes at most, and starting it counts as a sign of life |
| 10 runs a day for one account | All waits stay inside one run |
| The queue: 10,000 operations a day for all businesses | Going on costs 3 for each unread page. The worst case, 6 waits, costs 900. The case with 12 visits costs 360 |

**Going on where we stopped.** Pages are saved one by one already. But today the next run reads the learned pages again too, 2 visits each, and would waste its welcome on them. New: after a run that ended early, pages learned since the last complete run are left alone for a day, and in every run unread pages come first. Pages that we tried and couldn't use go last, or 4 closed pages near the top would stop every run. `robots.txt` is read once per round, not again for each known page. That halves the visits of "Learn again".

## Steps

### Pull request A: wait properly, and know why

Branch `feat/polite-reader`.

**1. Log who refused,** in `fetch-page.ts`.

- **Check:** Vitest with Shopify's answer, Cloudflare's answer and a plain 403. No text or address in the log.

**2. Stop the whole run and wait**

- Database: `paused_until`, `refusals` and `pauses` on `jobs`; a function `pause_job`; the hour's rest in `create_job`.
- Worker: `discover.ts`, `page.ts`, and the round's number in the queue message. Screens: the words above.
- **Check:** pgTAP: two refusals at the same moment start one wait; a waiting run isn't dead; a page read sets the count back. Vitest **counts the visits** to a made-up shop that always refuses: 4, not 200.

**3. Go on where we stopped,** in `add_sources` and `discover.ts`.

- **Check:** pgTAP: the next run leaves learned pages alone after an early end, and reads all of them after a complete run. Vitest: a made-up shop that refuses after every 12 visits is learned completely.

**4. Try it on dev, through the real app** (one shop tried, not finished; the others are set aside)

- With the three shops that agreed, one test account each: `thehookproject.in`, `hobbyindia.store`, then `craftpriyaa.com`. Learn each one, then "Learn again" at 2 other times of the day.
- **Check:** they all finish. The logs also give us the numbers we guess today:

| The logs show | Then |
| --- | --- |
| They finish, with few waits | Signing can wait until launch |
| Shopify's own limit, and the runs don't finish or take over 30 minutes | Pull request C |
| Mostly product pages are refused | The product list, decision 5 |
| Cloudflare's block | See "Not in this plan" |

### Pull request B: permission

Branch `feat/website-permission`. **Built on 23 Dec 2026, in review, not merged.** It also shows the time of the next try. Not needed for the test, but needed before real owners.

**5. The tick box**

- `POST /api/bots` and `/learn` need `mayUse: true`. We save who, when and for which address. A new address asks again; bots made earlier are asked once.
- The browser loses its right to change `website_url` directly, or the box could be skipped. `create_job` refuses a bot without it.
- **Check:** pgTAP and Vitest: no tick, no run. Playwright on a phone.

### Pull request C: sign our visits, if the test asks for it

Branch `feat/signed-reader`. I ask you again before starting.

**6. Keys, and registering**

- Two matching keys: the secret one signs, the public one is on our website, so anyone can check that a visit is really ours. The public key is a plain file at `https://plugreply.bkads.in/.well-known/http-message-signatures-directory`.
- The secret key is the Cloudflare secret `BOT_SIGNING_KEY` on the learning worker, with a copy in your password manager. To change it: publish both, wait a day, switch, remove the old one. If it leaks, remove the old one at once.

**7. Sign every visit to a website** in `fetch-page.ts`: our name and the website's host, valid for 5 minutes. Never our own database, AI or address lookups.

- One signature took 0.2 ms on this laptop. On Workers it isn't measured, so we make one per host and message, not one per visit.
- **Check:** Vitest checks a signature with the public key, and that nothing else is signed. Then step 4 again, signed. **Whether it raises the limit is exactly what this must show.**

## Tests

| Kind | What it proves |
| --- | --- |
| pgTAP | One wait at a time, going on, stopping, the hour's rest, nothing counted twice, no run without permission |
| Vitest: worker | Refused at the first visit, halfway, for ever, and let in again, with the visits counted |
| Vitest and Playwright | The waiting and stopped screens, no banned words, phone size, dark mode |
| By hand on dev | Only with shops that agreed |

## What you do

**Now**

- [x] Find Shopify shops whose owners say yes in writing. Done on 23 Dec 2026: 7 shops
- [ ] Have 3 email addresses ready, one for each shop, because a Free account has one bot
- [ ] 5 minutes: sign in at `shopify.com`, open **Settings → Users → Security**, and tell me if you see **Web Bot Auth** with **Add web bot**. Don't fill it in. Shopify's guide doesn't say that a free Partner account is enough. If you have no account, wait: we may not need one

**Only if we build C**

- [ ] Run the key script I give you, save the secret key in your password manager, and paste it into Cloudflare
- [ ] In Shopify, **Add web bot**: name `plugreplybot`, address `plugreply.bkads.in`, category **AI assistant**. Sign the **Challenge** text with the script; it works for one hour. One bot like ours waited about 10 days
- [ ] Before you accept Shopify's rules, ask its Partner Support: "Our bot answers visitors of a shop with that shop's own pages, and the owner agreed. Is that allowed, and may we also read its `/products.json`?"

## Risks

| Risk | What we do |
| --- | --- |
| The door doesn't open again after a wait | The run stops after about 7 minutes with the useful pages. Then C |
| The real worker is treated worse than our test | Step 1 logs from which city we came. Step 4 runs through the real worker |
| Our bot gets a bad name | One knock after each wait, an hour's rest, our real name, and the `/bot` page |
| Signing doesn't raise the limit, or Shopify says no | The honest message, and answers by hand (part E) |
| Someone ticks the box for a website that isn't theirs | The box is a promise, not proof. The other guards stay |

## Not in this plan

- **Opening pages from Supabase or another place.** The experiments didn't support it, so it was left out. Our logs now show **Cloudflare's block** every time, so it is the next thing to test. See "What the real tests showed".
- **The owner's own 90-day signature from Shopify.** Only if several owners ask. It can't be renewed, and is a secret we'd have to keep.
- **`Crawl-delay`.** Of 13 ordinary websites, one used it, for two other bots. We add it when we meet one that asks us.
- **Reading only what changed, by the dates in the sitemap.** With a wrong date the bot goes on giving an old price. Look again in phase 5, with the automatic "Learn again".
- Scrapy, Firecrawl, an app of our own in Shopify, and a paid server.

## Review notes (Claude, 23 Dec 2026)

- The first version of this plan started with signing and kept Supabase ready, because we thought Cloudflare was the problem. The experiments didn't support that, so waiting came first. The real tests then showed that it is Cloudflare after all: a test from another city proved less than we thought.
- It stopped at the 4th refusal of a run. A shop that allows 12 visits at a time would have stopped at about 40 pages. Now only refusals in a row count, with 6 waits as the end.
- It needed a new kind of queue message to go on. The "find the pages" message can do it.
- A waiting page can't simply be "tried again later" by the queue: that uses up its 3 tries.
- After part A was built, a fresh agent tried to break it. What it found is fixed. The most important: 4 closed pages near the top could have stopped every run.

**Known, and left as it is:**

| What | Why it can wait |
| --- | --- |
| Supabase may give the worker only 1,000 rows at once, so a website with more pages could be cut off and never finish | Only the Growth plan (2,000 pages) is that big, and nobody can buy it yet. **Check it before plans are sold** |
| A worker of the old version, still running during a deploy, drops new messages, and that run counts as dead after 15 minutes | Rare. Merge while no run is going |
| Changing to another address and back skips the hour's rest | At most 10 runs a day |
| If lists of pages say no (403) up to 3 times, the pages can still get 4 tries after that | The count starts again when the pages are known. 7 at most, not 200 |

**Not proven:** whether Supabase is let in; how many visits a shop allows; that signing helps; that a free account can register; that Shopify's terms allow our use with the owner's yes (I read them; I'm not a lawyer).

**Sources:** the two experiments of 23 Dec 2026. Shopify: [signing](https://shopify.dev/docs/api/usage/web-bot-auth), [notice of May 2026](https://shopify.dev/changelog/posts/bots-and-agents-should-identify-themselves-via-web-bot-auth), [API terms](https://www.shopify.com/legal/api-terms), staff on [Workers' shared addresses](https://community.shopify.dev/t/signed-web-bot-auth-crawler-receives-cloudflare-challenge-page-instead-of-rate-limit/39056), [a bot that waited 10 days](https://community.shopify.dev/t/follow-up-on-our-crawler-registration-productgale-web-bot-auth/39360) and [permission](https://community.shopify.dev/t/can-a-deal-aggregator-register-for-web-bot-auth-under-the-api-terms/39291). Cloudflare: [how to see its block](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/), [queue limits](https://developers.cloudflare.com/queues/platform/limits/) and [prices](https://developers.cloudflare.com/queues/platform/pricing/).
