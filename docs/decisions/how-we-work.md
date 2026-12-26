# How we work

Plans, order of work, GitHub and testing.

| Date | Decision | By |
| --- | --- | --- |
| 22 Dec 2026 | Private GitHub repo; deploys wait for CI, because GitHub Free can’t protect `main` in a private repo | Balaji |
| 22 Dec 2026 | Latest stable versions of everything (Node 26, Next.js 16, Tailwind 4) | Balaji |
| 22 Dec 2026 | Production, its deploys and backups start in phase 6 | Balaji |
| 22 Dec 2026 | Every piece of work gets a plan in `plans/`, reviewed before building | Balaji |
| 22 Dec 2026 | Deleting a bot or an account is built in phase 4, with its screens. **Replaced on 24 Dec 2026** | Balaji |
| 22 Dec 2026 | Heavy tests run in GitHub CI. On Balaji’s laptop only light checks; ask before anything heavy, because it ran out of memory on 22 Dec | Balaji |
| 22 Dec 2026 | Every plan has one Mermaid diagram of the feature’s flow, in plain words, near the top | Balaji |
| 22 Dec 2026 | Decisions live in this folder. Rules and lessons live in `AGENTS.md`, kept short; `CLAUDE.md` only loads it | Balaji |
| 22 Dec 2026 | The “Your bot is ready” email, `alerts` and `product_events` move to phase 3, because the email says to ask the bot a question | Balaji, with the phase 2 plan |
| 22 Dec 2026 | The answer model is chosen at the start of phase 3. Phase 2 tests only the search | Balaji, with the phase 2 plan |
| 22 Dec 2026 | The search test (`pnpm evals`) runs by hand from GitHub until phase 3, not every night | Balaji, with the phase 2 plan |
| 22 Dec 2026 | `AGENTS.md` corrected: Node 26, every kind of business, plan first, change `schemas/` first | Balaji, with the phase 2 plan |
| 23 Dec 2026 | Rest of phase 2: Shopify pull request A first, then part E side by side with the first fixes for ordinary websites. The full order is in the phase 2 plan. Shopify was set aside the same day, after its pull request A | Balaji |
| 23 Dec 2026 | WooCommerce is tested in phase 3, on GitHub’s computer, with a WordPress that exists only for the test | Balaji, with the phase 3 plan |
| 24 Dec 2026 | Phase 3 is closed, although nine of its eleven goals aren’t fully proved. The open checks move to one list, “Before the first real shop” in [build-plan.md](../build-plan.md#before-the-first-real-shop). Phase 3 should end now, and the checks take time | Balaji, 24 Dec |
| 24 Dec 2026 | Phase 4 starts with the look: the chat window comes closer to the design, and owners choose its colour and look themselves | Balaji, 24 Dec |
| 24 Dec 2026 | Deleting a bot or an account gets its own small plan, and goes on the list “Before the first real shop”. Someone who knows the law must first check the 12 months we keep the owner’s yes, and chats and enquiries needn’t wait for that. This replaces the row of 22 Dec that put it in phase 4 | Balaji, with the plan for chats and enquiries |
| 25 Dec 2026 | Phase 4 is closed, with one open point: nobody has yet read the log line of the clean-up’s first night. Phase 5 is next | Balaji, 25 Dec |
| 25 Dec 2026 | Agents work side by side wherever they can, and nobody waits for CI: the next part starts while it runs, and when it fails, a new agent fixes it | Balaji, 25 Dec |
| 25 Dec 2026 | Phase 5 is closed, with Dodo in test mode. The four new emails and the end of an unpaid plan haven’t been seen for real; the open points are in phase 8’s launch checklist | Balaji, 25 Dec |
| 25 Dec 2026 | The beta runs on production, only for owners we invite. One business first, then 2 to 4 more after a quiet week. No Shopify shop, and no clinic or coaching centre, until someone who knows the law has answered | Balaji, with the plan for the free beta |
| 25 Dec 2026 | The first three websites are made with Next.js, and we add the button to their code. Our own `bkads.in` is the rehearsal and doesn’t count for the goal of three owners. Owners do everything inside BellReply alone | Balaji, 25 Dec |
| 25 Dec 2026 | In the beta we read visitors’ chats, but no enquiries, when the owner said yes in writing. The privacy page says so | Balaji, with the plan for the free beta |
| 25 Dec 2026 | The full round of Gemma 4 may start | Balaji, 25 Dec |
| 25 Dec 2026 | Deleting is built in two parts. Hiding, ending the plan and undo now, on dev only; deleting at night after the lawyer’s answer. Real owners get the buttons with the second part | Balaji, 25 Dec |
| 25 Dec 2026 | The GitHub repo is public while we build, and becomes private again later. So nothing about a real business or person goes into code, docs, pull requests or logs. It must be private before production’s backups start, although they are locked. This replaces the row of 22 Dec about a private repo | Balaji, 25 Dec; the part about backups is our suggestion |
| 25 Dec 2026 | The chat went live on every page of our own `bkads.in`, as the rehearsal, after 20 questions without a harmful answer. 11 of the 20 ended in “I’m not sure”, and that didn’t stop it | The rule in the plan for the free beta, approved by Balaji |
| 25 Dec 2026 | The address that production’s pages name for questions is set for now by the GitHub variable `CONTACT_EMAIL`. Another one later means changing the variable and deploying again. The address itself isn’t written in the repo | Balaji, 25 Dec |
| 26 Dec 2026 | The GitHub repo stays public, also now that production’s backups run. So the locked backups of the last 14 days lie in a public repo: anybody with a GitHub account can download them, and only Balaji’s key opens them. This replaces the part of 25 Dec that said private before the backups start. Nothing about a real business or person goes into the repo | Balaji, 26 Dec |
| 26 Dec 2026 | The other two websites of the beta belong to clients of ours. We set the bot up for them and put the line into their code. This replaces the goal that 3 owners set it up alone | Balaji, 26 Dec |
| 26 Dec 2026 | No more tests before the clients’ websites go live: not the 100 answers, the small checks on dev, the iPhone, nor people who read the Hindi and Tamil answers. The full round of 26 Dec stands as it is, with one mark missed (36 of 40). If answers get slow or are cut off, the 100 answers come back | Balaji, 26 Dec |
| 26 Dec 2026 | The privacy page and the terms are written from our own research, with the operator’s name, city and email. No lawyer reads them before the clients’ websites go live. Deleting at night (pull request 2) still waits for a lawyer’s answer; until then we delete by hand within 30 days | Balaji, 26 Dec |
| 26 Dec 2026 | After phase 6 comes a page that sells BellReply and is found on Google. It gets its own plan | Balaji, 26 Dec |
| 26 Dec 2026 | The Terms name no amount for what we pay when we make a mistake; the law decides | Balaji, 26 Dec |
| 26 Dec 2026 | The GitHub repo is private again since 11:10, and stays so: strangers can’t see the code or download the locked backups. This replaces “stays public” above. Still no real business or person in it, because it was public once and may be again | Balaji |
| 26 Dec 2026 | Phase 6 is closed: “its over we will note this proceed with next phase”. The chat of business 2 isn’t live yet, and the week with the owners’ questions falls away. What is open is in [build-plan.md](../build-plan.md#how-phase-6-ended). Next are sign-up and the sales page | Balaji, 26 Dec |
| 26 Dec 2026 | Anybody will be able to make an account, but Balaji lets new businesses in one by one. The [sign-up plan](../../plans/sign-up-and-welcome.md) is approved, and is built right after phase 6. Until it is live, only owners we invite can sign in | Balaji, 26 Dec |
| 26 Dec 2026 | Both clients said yes in writing to the chat on their website, and to us reading the chats. Balaji told us so (“Both said yes”) | Balaji, 26 Dec |
| 26 Dec 2026 | We did the setup of both businesses for them, in Balaji’s Chrome. Balaji typed the passwords himself | Balaji, 26 Dec |
| 26 Dec 2026 | Phases 7, 8 and 9 wait. First comes a **polish phase**: improve what is there, and build the pages that are missing and needed most. It gets its own plan, `plans/polish.md` | Balaji |
| 26 Dec 2026 | The page that sells the product is made in a session of its own, as marketing work, with other tools and another model. `plans/landing-page.md` is its starting point, not approved | Balaji |
| 26 Dec 2026 | Real payments come last, with a discount for the first months, for example 50% on our plans. How much, for how long and for whom is open, and gets a plan | Balaji |
| 26 Dec 2026 | **Everything becomes BellReply:** what people see, the code, package and Worker names, settings and accounts. “i dont want to see [the old name] any where change it.” No page says what we were called. What a client’s chat hangs on changes last: first the new names work next to the old ones, then the lines on the three websites change, then the old ones go. The past stays as it was: old commits, finished plans, the beta log | Balaji |
| 26 Dec 2026 | The old name leaves the finished plans, the decisions, the beta log and the drafts of the logo too. Real old addresses are written as `old-name.bkads.in` there. This replaces “the past stays as it was” in the row above | Balaji, 26 Dec: “just replace every where” |
| 26 Dec 2026 | Workers Paid ($5 a month): not yet, as long as new owners wait until they are let in | Balaji, with the plan to go live |
| 26 Dec 2026 | `hello@bellreply.in` replaces the Gmail address for questions, once its mail arrives | Balaji, with the plan to go live |
| 26 Dec 2026 | Paying stays its own launch, after sign-up opens | Balaji, with the plan to go live |
| 26 Dec 2026 | The locked backups go into a private repo of their own, `bellreply-backups`, whether the code’s repo is public or private. Once its token is set, the code’s repo gets no new backup file, except on a night when the private one can’t be reached. The seven old files there are deleted on Balaji’s word, after the first private backup and a green rehearsal. [Plan](../../plans/private-backups.md) | Balaji |
