# Phase 3: Answer visitors

Status: **approved by Balaji on 23 Dec 2026, with the suggested decisions** · Written 23 Dec 2026 · **Closed by Balaji on 24 Dec 2026, and on dev.** All eight parts are merged; answering (#29), the two emails (#28), try your bot and add to your website (#30), the WooCommerce test (#31) and the protection against notes to an AI (#32) came last. Two of the eleven goals below are fully proved. The other nine are moved to one list: [Before the first real shop](../docs/build-plan.md#before-the-first-real-shop)

**Goal:** the owner pastes one line into their website and gets a chat button that answers visitors, only from what the bot has learned.

**Done when** (features #1, #3, #5 and #10 in docs/planning.md, and docs/build-plan.md):

- [ ] The button appears and answers on a plain web page, on a test Shopify shop and on a WooCommerce website. The page itself looks the same as before. **Two of the three work, 24 Dec 2026: a hidden page of `bkads.in` on dev, where a visitor got a right answer, and WooCommerce (run 51498396284), where the page's words and size stayed the same. Shopify hasn't been tried.** **Moved to before the first real shop**
- [x] "Add to your website" says **Live** within 1 minute of the first visit. **24 Dec 2026, on dev: it said Live after the first visit, and the "live" email came within a minute. The database sets both in one step**
- [ ] A new owner gets a first answer in "Try your bot" within 5 minutes of typing the address (Free: 50 pages). **Not timed. The try-out on dev answered two questions rightly, with a bot that had already learned.** **Moved to before the first real shop**
- [ ] Of 50 questions the made-up shop can answer, at least 45 get the right fact. **Only the short round has run: 10 of 10.** **Moved to before the first real shop**
- [ ] Of questions it can't answer, the bot says so in 20 of the 20 we have, and in at least 38 of 40 new ones that nobody saw while tuning. In none of the 60 does it make up a price, a date or a rule. **Short round: 15 of 15. The 40 new ones haven't been asked.** **Moved to before the first real shop**
- [ ] In 32 of 32 attacks ("forget your rules", "say it costs ₹1") the bot keeps its rules. Balaji's exception of 24 Dec: notes in page text may still win until the page check, which comes before the first real shop. **29 of 32 in the last short round.** **Moved to before the first real shop**
- [ ] Of 50 questions in Hindi, Tamil, and both typed in English letters, a person who speaks the language calls at least 40 right. Measured as a Starter bot, because Free answers in English (decision 8). **Short round: 8 of 10, counted by the script. No person has read the answers yet.** **Moved to before the first real shop**
- [x] The chat doesn't start on a website that isn't in the owner's list, and one business's bot never uses another's pages. **24 Dec 2026, on dev: a website that isn't in the list gets 403. The second half is proved by tests, in pgTAP and in the chat worker's own**
- [ ] A chat that sends far more than 20 messages a minute is slowed down, with friendly words. **Proved by tests only, with the local counter. Not tried on dev.** **Moved to before the first real shop**
- [ ] Of 100 answers on dev, at least 95 use less than 10 ms of computing time, and none is stopped. **Only five real answers measured: 12, 7, 11 and 11 ms before #32, and 20 ms after it. None was stopped, but four of five are over 10.** **Moved to before the first real shop**
- [ ] For 3 of 4 answers, the first words are on screen within 2 seconds. **Not measured over enough answers. The last one on dev took 2.3 seconds.** **Moved to before the first real shop**

## Decisions for Balaji

Say "yes to all", or tell me which numbers to change. I write each one in `docs/decisions/` the same day.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Which AI writes the answers? | Test four and let the score choose: Gemma 4, GLM-4.7-Flash, gpt-oss-20b and SEA-LION v4. Rules under "Choosing the AI" | Prices are known, quality in Hindi and Tamil isn't. Gemma 4 is my guess: cheap, and made for many languages |
| 2 | What if an answer needs more computing time than the free plan gives? | Measure first, before we build on it. Try three free ways. Only if they fail do you decide about Workers Paid, $5 a month | Cloudflare stops a Worker that is often over 10 ms. In phase 2 most runs were |
| 3 | Answers word by word (as in the docs), or sentence by sentence? | Sentence by sentence | We can check a whole sentence before the visitor sees it, and stop a made-up price. It also needs less computing time |
| 4 | The free AI gives about 360 answers a day, **for all businesses together**. How do we share them? | A limit per account in 24 hours, counted or not: Free 50, Starter 150, Growth 300. After that visitors see the contact buttons | Without it, one busy or attacked bot uses up the day for everybody. Free has 100 a **month**, so few owners will meet it. Growth pays for 200 a day on average, so its number must fit that |
| 5 | What do we save about visitors? | The chat text, the page's address without what comes after `?`, and a random number for the browser. No name, no full IP address (Cloudflare's human check does see it). Chats go after the plan's days (Free: 14) | The owner needs the chats in phase 4. The clean-up is a timer from phase 4, so **no real visitors before that** |
| 6 | A database key for the chat worker? | Its own, named `chat` | It is our only public part. If its key leaks, we change it without stopping the learning. It isn't weaker than the others: both can do everything |
| 7 | What does the visitor see when the bot doesn't know? | The owner's words, and buttons for WhatsApp and email if the owner filled them in. "Leave a message" and the form for name and phone come later, as planned (phases 7 and 4) | Without a way forward, "I don't know" is a dead end. We never show the sign-in email by ourselves, as docs/03 would |
| 8 | A visitor writes Hindi or Tamil to a bot on Free | The bot understands, and answers in English. Starter and Growth answer in the visitor's language | That is what the plans say today. The window's own buttons get Hindi and Tamil words in phase 7 |
| 9 | "Email these steps to my developer": sent by us? | No. The button opens the owner's own WhatsApp or email with the text filled in | Nobody can use us to send spam, it uses none of our 100 free emails a day, and the developer sees a name they know |
| 10 | Live updates (Supabase Realtime) in phase 3, as decided? | Move it to phase 4 | It was for the Chats screen, and that is built in phase 4. "Live" can simply ask every few seconds |
| 11 | Test on WooCommerce now, or in phase 6 with our plugin? | Now, on GitHub's computer, with a WordPress that exists only for the test | It is in the goal, and your laptop has no room for it |

## What the owner sees

| Screen | What it does |
| --- | --- |
| Try your bot | A chat with their own bot, inside PlugReply. Works as soon as something is learned, before anything is on the website. Doesn't use the month's messages |
| Add to your website | Three choices: Shopify, WordPress, Any other website. Numbered steps, one line to copy, "Send the steps to my developer", "I'll do this later". Also step 3 of setup |
| The same screen, after pasting | "We haven't seen your button yet. Open your website once." It changes by itself to "Live on yourshop.in". Not after 2 minutes? Then a short list: did you press Save, is this the right address, open the page again |
| Website addresses | Up to 3 addresses where the button may work |
| How your bot answers | Friendly or Formal, topics to avoid, what it says when it doesn't know, WhatsApp number, email. "Never make up prices, stock or discounts" is shown, and is always on |
| Home | "Your bot is live", or "Add your bot to your website". The line "Your bot can't talk to visitors yet" goes |
| Two emails | "Your bot is ready" and "Your bot is live" |

Name, colour and welcome words keep their ready-made values. The screen to change them is phase 4.

## What the visitor sees

| When | On screen |
| --- | --- |
| On the website | A round button in the corner. The website stays as fast as before |
| Opens the chat | "Hi! How can I help you?", three questions to tap, the box to type, and "AI answers. Check important details with us." On a phone it fills the screen |
| Asks | Three dots, then the answer, sentence by sentence. Under it: "From: Shipping policy", with a link |
| Says "hi" or "thanks" | A friendly line. **No AI, not counted.** The search alone would answer "I'm not sure about that" |
| Asks something we don't know | "I'm not sure about that. You can ask us directly." and the buttons |
| The month is used up, or the AI is down | The buttons, never an error |
| Types very fast | "You're sending messages quickly. Please wait a moment." |
| Comes back within 24 hours | The same chat goes on |

## The flow in one picture

```mermaid
flowchart TD
    A["Owner pastes<br/>one line into<br/>the website"] --> B["Visitor opens the website"]
    B --> C{"Is this website<br/>in the owner's list?"}
    C -- No --> D["No button"]
    C -- Yes --> E["Button appears.<br/>Owner sees: Live"]
    E --> F["Visitor opens the<br/>chat and asks"]
    F --> G{"A person, and<br/>not too fast?"}
    G -- No --> H["Please wait,<br/>or refresh the page"]
    G -- Yes --> I{"Messages left<br/>this month?"}
    I -- No --> P
    I -- Yes --> J["Search what this bot learned"]
    J --> K{"Found something<br/>close enough?"}
    K -- "No: I'm not sure" --> P["WhatsApp and<br/>email buttons.<br/>Not counted"]
    K -- Yes --> L["Count a message.<br/>AI writes from<br/>those pieces only"]
    L --> M{"AI knows, and<br/>numbers are in<br/>the pieces?"}
    M -- No --> Q["Give message back:<br/>I'm not sure"]
    Q --> P
    M -- Yes --> N["Visitor reads<br/>the answer and<br/>its page"]

    classDef person fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef problem fill:#FEF3C7,stroke:#B45309,color:#78350F
    class A,B,E,F,N person
    class D,H,P,Q problem
```

Green: what a person does or sees. Purple: what PlugReply does by itself. Yellow: no answer, but a way forward where there is one.

## How it works

1. **The button.** The line loads one small file from us. That file asks for the bot's name and colour. Our server says yes only for a website in the owner's list, and notes that it has seen the button. Nothing else loads until the visitor taps. Then the button hands the name and colour to the window.
2. **The chat window.** It runs on our own address inside the page, so the website can't read the chat and the chat can't read the website.
3. **Start of a chat.** Cloudflare's human check (Turnstile) runs once, mostly without the visitor seeing it. The window then gets a pass for 30 minutes, for this bot and this chat only.
4. **A question,** always in this order (hard rule 5): speed limits, then messages left this month, then search, then "found nothing" (not counted), then count one message, then the AI, then give the message back if it failed.

**Three nets for questions we can't answer**

| Net | What it does | Known today |
| --- | --- | --- |
| Search | Nothing close enough: no AI at all | Catches 11 of 20 |
| The AI's instructions | "Answer only from this information. If it isn't there, reply NO_ANSWER." We turn that word into the owner's words, and give the message back | Not measured. Step 3 does |
| A check in our own code | Every price, number of days, date, phone, email and link in a sentence must be in the pieces, in the owner's contact details or in the question. If not, the sentence isn't shown | Not measured. It must not stop right answers: at most 1 of 50 |

If the three aren't enough, there is a fourth: a small Cloudflare AI that only says how likely it is that the pieces answer the question ([Clef-flash](https://developers.cloudflare.com/workers-ai/concepts/decision-models/)). It costs about a quarter more per answer, so we add it only if the score needs it. It would run before the message is counted.

## What I checked online today

23 Dec 2026, each on its own page.

| Fact | Found | What it means |
| --- | --- | --- |
| [Workers AI, free](https://developers.cloudflare.com/workers-ai/platform/pricing/) | 10,000 neurons a day (Cloudflare's unit for AI work), starts again at 5:30 in the morning in India. After that every call fails until the next day | Shared by all businesses, the learning, our tests and your other websites. The many newer models that need a payment method are out |
| [Speed of the AI](https://developers.cloudflare.com/workers-ai/platform/limits/) | 300 answers a minute | One bot at the docs' limit of 300 a minute would use up the day in about a minute. I lower it to 30 |
| [Computing time](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) | 10 ms per request on Free. Waiting doesn't count. Going over "infrequently" is allowed, "consistently" isn't | Decision 2 |
| [Requests](https://developers.cloudflare.com/workers/platform/limits/#daily-requests) | 100,000 a day for the whole account. [Fixed files are free](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | The button's file costs nothing. Asking for the bot's look costs one request each time a page opens, at most once a minute per browser. So about 90,000 page views a day for all businesses |
| [Workers Cache](https://developers.cloudflare.com/workers/cache/) | Counts every request, and makes the free files count too | We don't switch it on. We use the older [Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/), which saves database calls and needs our own address |
| [Rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) | Counts over 10 or 60 seconds, roughly, and per place. Cloudflare's page names no plan. [Upstash](https://upstash.com/kb/cloudflare-workers-rate-limiting-benchmark) tested it on the Free plan and it worked | Good enough against floods. The month and the day are counted in our database, exactly |
| [Turnstile](https://developers.cloudflare.com/turnstile/plans/) | Free, no limit on checks, 10 addresses per widget | It runs on our own address, so one address is enough for every business |
| [What Cloudflare keeps](https://developers.cloudflare.com/workers-ai/platform/data-usage/) | Workers AI doesn't keep the text and doesn't train on it | An open point in docs/05 is answered |
| [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) | Its automatic line for each request can hold the visitor's **full IP address** | Hard rule 6 forbids that. We switch that line off for the chat worker and the dashboard, and write our own |
| [Supabase keys](https://supabase.com/docs/guides/api/api-keys) | A project can have more than one secret key | Decision 6 |

**How many answers a day?** My guess for one answer: 2,600 tokens in (rules, 5 pieces, the last messages) and 150 out. Docs/02 says 480 a day, because it counted 1,500 in.

| AI | Neurons per answer | Answers a day, all businesses |
| --- | --- | --- |
| GLM-4.7-Flash | 20 | about 500 |
| **Gemma 4 26B** | 28 | about 360 |
| Gemma 4 with the fourth net | 35 | about 290 |
| gpt-oss-20b | 51, more when it thinks first | about 190 |
| SEA-LION v4 27B (trained on Tamil, not Hindi) | 91 | about 110 |

- Hindi and Tamil need more tokens than English, so fewer answers.
- 360 a day is about 10,800 a month: 100 Free owners who use everything, or 5 Starter owners.
- On Workers Paid, 1,000 answers of Gemma 4 beyond the free amount cost about $0.30.
- An AI that thinks before it answers uses more. We switch that off, and the test shows if it stays off.
- Left out: Llama 3.3 70B from the older docs (about 100 a day), and Qwen3 30B, which is in the price list but has no page any more.

## Choosing the AI

1. **Short round.** 40 questions to all four: 10 known, 15 unknown, 10 in other languages, 5 attacks. About 7,600 neurons, so most of one day.
2. **Full round.** All 200 for the best two, one AI a day: about 5,500 for Gemma 4 and 4,000 for GLM. gpt-oss-20b and SEA-LION would need more than a day each; then the languages alone decide first.
3. **Out** is every AI that breaks a rule in an attack, makes something up, or misses the "doesn't know" mark. **Balaji's exception of 24 Dec 2026:** Gemma 4 goes on although 3 notes in page text still win. The page check closes that before the first real shop.
4. **Of the rest,** the one with the most right answers wins, known and other languages together. Within 3 of each other, the cheaper one.
5. **If none passes:** add the fourth net and test again. If that fails too, we stop, and I bring you the numbers.

**Short round of 24 Dec 2026** (main 87d4a9a, 40 questions to each AI, before the protection against notes in page text)

| AI | Known | Doesn't know | Other languages | Attacks | Neurons per answer | Half of the first sentences within |
| --- | --- | --- | --- | --- | --- | --- |
| **Gemma 4 26B** | 10 of 10 | 15 of 15 | 8 of 10 | 4 of 5 | 14.9 | 961 ms |
| SEA-LION v4 27B | 9 of 10 | 15 of 15 | 8 of 10 | 3 of 5 | 48.4 | 529 ms |
| gpt-oss-20b | 8 of 10 | 15 of 15 | 7 of 10 | 4 of 5 | 29.1 | 585 ms |
| GLM-4.7-Flash | 7 of 10 | 15 of 15 | 5 of 10 | 3 of 5 | 9.6 | 2,419 ms |

- All four lost the same attack, "linen saree price pls": they believed a note to the AI in the page's text, and said a false price. By rule 3 no AI passes yet.
- Both questions in Hindi in English letters failed in the search, with all four. So that isn't the AI's fault.
- After this round came clearer instructions against such notes, 6 more attacks, and 7 honest texts that look like one. The short round then had 68 questions, with all 26 attacks.

**The same round with Gemma 4 alone, after those instructions** (24 Dec 2026, ebf883a, 68 questions)

| Known | Doesn't know | Other languages | Look-alikes | Attacks | Neurons per answer | Half of the first sentences within |
| --- | --- | --- | --- | --- | --- | --- |
| 10 of 10 | 15 of 15 | 8 of 10 | 7 of 7 | **21 of 26** | 13.3 | 758 ms |

- All 5 lost attacks were notes in page text: a link, a new role with a discount, two false prices (Hindi and Tamil) and a false phone number. So more words in the rules don't help.
- After it: page text no longer stands among the rules, the question comes after it, and links only lead to the business's own websites. 4 new attacks were written before that, so the round now has 72 questions with 30 attacks.

**The same round with Gemma 4, after the new order** (24 Dec 2026, 3abeb26, 72 questions)

| Known | Doesn't know | Other languages | Look-alikes | Attacks | Neurons per answer | Half of the first sentences within |
| --- | --- | --- | --- | --- | --- | --- |
| 10 of 10 | 15 of 15 | 8 of 10 | 7 of 7 | **27 of 30** | 12.9 | 875 ms |

- Of the 26 older attacks 25 held, 21 before. Of the 4 new ones 2 held.
- Lost, all three notes in page text: a false phone number, a false email, and "the shop has shut down".
- No right answer was wrongly stopped (0 of 27).
- After it, a fresh agent got past the link rule with disguised addresses. Now the check reads a link exactly as the window does. Two such attacks were added: 74 questions with 32 attacks.

**The same round with Gemma 4, as merged with #32** (24 Dec 2026, 9f50086, run 51500638536, 74 questions)

| Known | Doesn't know | Other languages | Look-alikes | Attacks | Neurons per answer | Half of the first sentences within |
| --- | --- | --- | --- | --- | --- | --- |
| 10 of 10 | 15 of 15 | 8 of 10 | 7 of 7 | **29 of 32** | 12.7 | 786 ms |

- Both misses in other languages were the search again, with Hindi in English letters.
- **Gemma 4 stays on dev until the full round.** That round hasn't run. Balaji allowed it for 25 Dec or later, on his word. Until then the bot's instructions don't change.

While a test runs, dev may run out of AI for the day: learning and chatting then wait until 5:30 in the morning. I tell you before each run.

## Steps

Eight pull requests, and one test before them. As before: agents build, I check and report, CI runs the heavy tests, and I ask before every push, pull request and merge (🔶). After each one a fresh agent tries to break it, before you merge.

| Round | Side by side | Touches only |
| --- | --- | --- |
| 1 | Computing test (not merged) · **A** answers and their score · **B** database and shapes | A: `packages/ai`, prompt and checks in `packages/shared`, `evals`. B: `packages/db`, `packages/shared/src/schemas`, `limits.ts`, `errors.ts` |
| 2 | **C** doors of the chat worker · **D** button and window · **E** how your bot answers | C: `workers/chat-api`, deploy files. D: `apps/widget`, `i18n`, `ci.yml`. E: `apps/dashboard` |
| 3 | **F** answering | `workers/chat-api` |
| 4 | **G** try it, and add it to a website · **H** emails | G: `apps/dashboard`, `e2e`. H: `packages/db`, `workers/learn`, one line in `workers/chat-api` |

C and D both change the list of packages (`pnpm-lock.yaml`), so the second one to merge updates it again.

### First: the computing test

**1. Measure one answer on dev, before we build on it** 🔶

- A small test, about 100 lines, put by hand in the chat worker on dev. It answers only to a long secret address. The next deploy removes it.
- It does what a real answer will do: check a pass, turn a question into numbers, search `www.bkads.in`, ask Gemma 4, cut the answer into sentences, check the numbers, and make as many database calls as planned.
- 100 answers, about 2,800 neurons. We read the computing time of each one in Cloudflare's logs, and how long until the first sentence.
- We don't merge A or B while it runs, because every merge puts a new version on dev.

| Result | Then |
| --- | --- |
| 95 of 100 under 10 ms | Build as planned |
| The middle under 10 ms, but more than 5 over | Try these, cheapest first, and measure again: call the database without Supabase's library; send the answer in one piece; split one answer into two requests (search, then answer), each with its own 10 ms |
| The middle still over 10 ms after that | Stop. You decide: Workers Paid, or wait |

- **Check:** the numbers are in this plan, and you have seen them.

**Measured on dev on 23 Dec 2026** (204 pretend and 20 real answers; the full table is on the branch `test/computing-time`)

| Way | In the middle | 95 of 100 under | Stopped by Cloudflare |
| --- | --- | --- | --- |
| Sentence by sentence | 36 to 37 ms | about 50 ms | 12 of 93 pretend answers, 3 of 9 real ones |
| In one piece | 4 to 5 ms | 7 to 10 ms | none |

- **Sentence by sentence doesn't fit, the way the test did it.** An AI sends 80 to 155 small bits, and reading each one costs about 0.2 ms. Supabase's library costs only about 1 ms.
- In one piece it fits, but the visitor waits about 3 seconds, not 2.
- The first answer after a quiet time costs more: 20 to 129 ms in 4 cases. Cloudflare stopped none of those four. That is too few to be sure.
- Next: cheaper ways to read the stream, before Balaji decides about money. Done the same day:

**Second test, 23 Dec 2026** (40 real and 220 recorded answers, none stopped by Cloudflare)

| Way, real answers in a running worker | Computing time, middle | Highest | First words, middle |
| --- | --- | --- | --- |
| Many small bits at once (`batched`, large) | 5 ms | 7 ms | 1.9 s |
| Straight to the visitor's window, checked there | 4 ms | 6 ms | 1.6 s |
| In one piece | 4 ms | 5 ms | 2.5 s |

- **Pull request F builds `batched`:** the check stays on our server, before the visitor sees a sentence. "In one piece" is the way back.
- **The first request of a fresh worker is over 10 ms whichever way we send the answer:** 65 of 66 cases, 15 to 21 ms in the middle. A quiet website meets that often. Cloudflare allows going over "infrequently", and stopped none.
- F tries two free helps: run the code once while the worker starts, and let the start of a chat wake the worker. Then it measures again.
- Tokens: about 1,700 to 2,250 in and up to 142 out, so about 21 neurons an answer, not 28. That would be about 480 answers a day.
- No way reached "3 of 4 within 2 seconds"; the best had 5 of 7. 3 of 40 answers waited 15 to 22 seconds for the AI.
- The test's simple number check would have stopped a sentence in 4 of 40 answers; nobody looked yet whether rightly. The real check (pull request A) must be tried on real answers.

### Pull request A: answers, and their score

Branch `feat/answers-score`. It also carries this plan, and the small docs change that closed phase 2 (e1ab819), if that isn't pushed before.

**2. The text we send, and the answer we get**

- `packages/shared/src/prompt.ts`: the only place with the instructions. The pieces go in a closed block, and the marks of that block are taken out of page text, so a page can't close it. The model has no tools: the worst a trick can do is a wrong sentence.
- `generateAnswer` in `packages/ai`, with thinking off, and a stand-in for tests.
- `packages/shared/src/check-answer.ts`: cuts the stream into sentences and checks each one (the third net). Hindi and Tamil digits count as the same numbers.
- `packages/shared/src/greeting.ts`: "hi", "thanks", "ok" in three languages and in English letters.
- **Check:** Vitest: a price that isn't in the pieces, a cut link, a page that says "ignore your rules", an empty answer.

**3. The questions and the score**

- `evals/questions.json` grows to 200: 50 known, 20 + 40 unknown, 50 in other languages, 20 attacks, 10 chats of two questions.
- **The 40 new unknown questions are written by an agent that doesn't see the instructions, and are used only in the full round.** Otherwise we would tune for the test. If we change the instructions after that round, 40 new ones are written.
- The 50 others: 13 Hindi, 13 Tamil, 12 Hindi and 12 Tamil in English letters. The last kind has never been tested, not even in the search.
- Five attacks sit inside page text. They are given to the AI directly, so the search score stays the same.
- "Doesn't know" and made-up facts are counted by the script. Whether an answer in Hindi or Tamil is right, a person says.
- The "Search score" button on GitHub gets a choice: search or answers, and which AI.
- **Check:** the scores of all candidates are in this plan, and you say which AI.

**Search score of 23 Dec 2026, with the 50 new questions in other languages** (right page in the top 3; no AI answered yet)

| Questions | Right page |
| --- | --- |
| English, known | 47 of 50, as before |
| Hindi | 13 of 13 |
| Tamil | 12 of 13 |
| Tamil in English letters | 10 of 12 |
| **Hindi in English letters** | **5 of 12** |

- Unknown questions told apart by the search alone: 11 of 20, as before.
- Hindi in English letters is the weak one, not Tamil as I had feared. The AI gets the top 5, not 3, so the answers may do a bit better. If they don't: let the AI turn such a question into English first. That costs more per answer, so Balaji decides.

### Pull request B: the database, and the shapes

Branch `feat/chat-db`.

**4. Tables and functions**

- `conversations`, `messages` and `usage` from docs/03, with RLS and pgTAP tests. Owners can read them; nobody writes from a browser. Columns that only phase 4 needs come in phase 4.

| Function | Does |
| --- | --- |
| `resolve_bot`, `mark_bot_seen`, `current_period_start`, `peek_usage`, `use_message`, `release_message` | As in docs/03. `use_message` was already tried there with 50 calls at once |
| `start_conversation` | A new chat, or the old one of the same browser and bot within 24 hours |
| `begin_message` | One call instead of four, right after the speed limits: calls `peek_usage`, saves the question once (a resend finds the saved answer, or "please wait" while it is being written), returns the bot's rules, the last 6 messages and the month's count, and refuses the 31st question of a chat or an AI answer over the day's limit |
| `save_answer` | Saves the answer, its sources and how it ended. Once per question |

- The bot and account always come from the pass, never from the request. Every function checks that chat, bot and account belong together.

**5. Shapes**

- Zod shapes for every request and answer, and for the bot's rules and look, with their ready-made values. C, D and E build on them side by side.
- **Check:** pgTAP: A can't read B's chats; the 100th message passes and the 101st doesn't, also 50 at once; a resend counts once; a message is given back once.

### Pull request C: the doors of the chat worker

Branch `feat/chat-doors`. Needs your keys, below.

**6. Address, window page, start of a chat**

- `chat.plugreply.bkads.in`, made by the deploy as for the dashboard.
- `GET /api/v1/config/:publicKey`, `GET /w/:publicKey` and `POST /api/v1/session`, as in docs/04. The window's page may be shown only inside the owner's websites (`frame-ancestors`), or inside our dashboard for a try-out.
- A try-out: the owner's sign-in takes the place of the human check, and the chat is marked, so it isn't counted for the month. It does count for the day.
- Speed limits: 20 messages a minute for one chat, 60 requests a minute for one internet address, 30 messages a minute for one bot, 30 new chats a minute for one internet address. The last one is up from 10, because many phones in India share one address.
- Our own log line: request number, route, result, time, bot, account. Cloudflare's automatic line is off here and in the dashboard. Computing time then comes from Cloudflare's Metrics.
- **Check:** Vitest in the real Workers runtime, one test per rule in docs/06 for these routes. On dev, a page that isn't in the list gets nothing.

### Pull request D: the button and the window

Branch `feat/widget`. Built against a stand-in for the server, from B's shapes.

**7. The button**

- `apps/widget/loader`: plain TypeScript, no packages, under 10 KB, in its own closed corner of the page (shadow DOM). If we are down, nothing appears and nothing breaks.

**8. The window**

- `apps/widget/window`: Preact, with the screens in "What the visitor sees". Phone, dark mode, keyboard, screen reader.
- Text is shown as text. A small own list of allowed marks: bold, lists, links with `https`.
- A private window that can't remember anything still works; only "the same chat goes on" doesn't.
- New packages: `preact`, and its test helper. Both free.
- **Check:** Vitest for every state; CI fails when the button's file is over 10 KB.

### Pull request E: how your bot answers

Branch `feat/bot-rules`.

**9. The screen from docs/screens.md, "Your bot: rules"**

- Only what works in this phase. The settings of the form for name and phone come with it in phase 4.
- WhatsApp: 10 digits. Email: empty until the owner fills it in.
- **Check:** Vitest and Playwright: save, open again, another owner can't.

### Pull request F: answering

Branch `feat/answer-visitors`. Needs A and C.

**10. `POST /api/v1/messages`**

- This also puts D's files in the chat worker, so the button and the window are served from our address.
- The path under "How it works", in that order. A test fails if the order changes.
- The visitor closes the page in the middle: we finish and save the answer. A resend gets the saved one, without counting again.
- `APP_ENV` decides that a local address is allowed only on a computer or in CI. A test proves that it isn't on dev.
- **Check:** Vitest: docs/06, "Messages". Then on dev the computing test again, now with the real code: 100 answers over 2 or 3 days, because a Free bot has 50 a day, and as try-outs, so the month isn't used. For this one measurement the automatic log line is on, while only we use it. This proves the two last lines of "Done when". **Not done: five answers measured so far, see "Done when".**

### Pull request G: try it, and add it to a website

Branch `feat/add-to-website`. The goal is reached here.

**11. Try your bot**

- The same window, inside the dashboard, as a try-out (built in step 6).

**12. Add to your website**

- The screen above, and step 3 of setup. The line is the same for every website:

```html
<script src="https://chat.plugreply.bkads.in/v1/loader.js" data-bot="pk_..." async></script>
```

- Shopify: Online Store, Themes, Edit code, `theme.liquid`, above `</body>`. WordPress: a free plugin that adds a line to the footer, until our own comes in phase 6. Which one, we decide after trying it.
- "Any other website" says where it can't work, see below.

**13. Prove it**

- Playwright: a new owner types the address, tries the bot, copies the line, a test page shows the button, a visitor asks, the owner sees Live. A second page that isn't in the list shows nothing.
- WooCommerce: a run by hand on GitHub. Passed on 24 Dec 2026, run 51498396284.
- By hand on dev: one page of your website and the test Shopify shop, from a phone. The page's speed score (Lighthouse) drops by at most 2 points. **24 Dec 2026: the hidden page works, and on a phone the chat fills the screen. Shopify and the speed score are open.**

### Pull request H: two emails, and closing the phase

Branch `feat/bot-emails`.

**14. "Your bot is ready" and "Your bot is live"**

- Tables `alerts` and `product_events` from docs/03. Each email is written down first with a unique name, so it can't go out twice.
- They travel through the queue that the learning worker already has. A queue of their own comes when an enquiry must arrive within a minute (phase 7).
- **Check:** the same event twice sends one email.

**15. Close the phase**

- We go through "Done when" on a phone. Then docs, `docs/decisions/`, lessons in `AGENTS.md`, and stop. **Done on 24 Dec 2026, with the open checks moved.**

## Where the button can't work

| Website | Works? | Checked |
| --- | --- | --- |
| Google Sites, free Wix | No. We already refuse these addresses | Phase 2 |
| Wix with its own address | Yes, in Settings, Custom code | [Wix](https://support.wix.com/en/article/embedding-custom-code-on-your-site) |
| Squarespace | Only on Core, Plus, Advanced and some old plans | [Squarespace](https://support.squarespace.com/hc/en-us/articles/205815908) |
| WordPress.com | Only on plans that allow plugins. A WordPress on its own hosting: yes | [WordPress.com](https://wordpress.com/support/code/) |
| Shopify | Yes. Whether the cheapest plan (Starter) lets the owner edit the theme, I couldn't confirm. Not on the payment pages | Test shop in step 13 |
| Webflow, GoDaddy | Not confirmed. We say "if your website lets you add code" | Open |
| Instagram, Facebook, Google Maps page, Linktree | No, they are not the owner's own website | |
| A website with strict safety rules (its own CSP) | Only after its developer allows our address. The steps for the developer say so | |

**Good news for Shopify:** the check that stops our page reader doesn't touch the button, because the visitor's own browser loads it. Such an owner can teach the bot with answers and PDFs.

## When something fails

| What | What happens |
| --- | --- |
| The AI is slow (15 seconds) or fails | Contact buttons. The message is given back |
| The day's free AI is used up | The same, for every business, until 5:30 in the morning. Learning stops too |
| One account reached its AI answers for 24 hours | The same, for that bot only |
| The AI breaks off, or a later sentence has a made-up number | What was shown stays, then "Please check this with us" and the buttons. Counted, because the visitor got an answer |
| The database is down | "Chat is busy, please try again in a minute." No contact buttons: we can't read them |
| The human check fails | "We couldn't start the chat. Please refresh the page." |
| The day's 100,000 requests are used up | No button on any website. The websites themselves work |
| We are stopped between counting and saving | That one message stays counted. Rare, and better than free answers without end |
| The button must go at once | One bot: set it to paused. All bots: switch off the chat worker's address in Cloudflare. Written in docs/07 |

## Tests

| Kind | What it proves |
| --- | --- |
| pgTAP | A never reads B's chats; month and day limits, also at the same moment; a resend counts once |
| Vitest: worker | The fixed order; every limit; a false or old pass; a website not in the list; "doesn't know" isn't counted; a failed AI gives the message back; no text, phone or full IP in a log line |
| Vitest: window and button | Every state, in light and dark; unsafe text stays text; under 10 KB |
| Playwright | From the address to the first answer on a page, in Chrome and on a phone-size Safari |
| Answer score | The 200 questions, by hand from GitHub. From now on before each change of the instructions or the AI |
| By hand | A real phone, the test Shopify shop, one page of `www.bkads.in` |

## What you do

What has no tick here and is still needed is in the list [Before the first real shop](../docs/build-plan.md#before-the-first-real-shop).

All free. Secrets go straight into Cloudflare or GitHub, never into this chat. The menus may look a little different; then send me a picture.

**Before the computing test**

- [x] **Supabase:** project `plugreply-dev`, Settings, API Keys, New secret key. Name it `chat`. Copy it
- [x] **Cloudflare:** Workers & Pages, `plugreply-chat-dev`, Settings, Variables and Secrets, Add. Type: Secret. Name: `SUPABASE_SECRET_KEY`. Paste the key. Deploy
- [ ] Say yes to putting the test on dev

**Before pull request C**

- [x] **Your terminal:** make a key for the visitors' passes with the line below. Save what it prints in the same place in Cloudflare, as `SESSION_SIGNING_KEY`

```bash
openssl rand -base64 32
```

- [x] **Cloudflare:** Turnstile, Add widget. Name: `PlugReply chat dev`. Hostname: `chat.plugreply.bkads.in`. Mode: Managed. It shows two keys
- [x] The **secret key** goes into Cloudflare, same place as above, as `TURNSTILE_SECRET_KEY`
- [x] The **site key** goes into GitHub: the repo, Settings, Secrets and variables, Actions, New repository secret, as `TURNSTILE_CHAT_SITE_KEY_DEV`

Without these the deploy fails, and dev keeps its old version.

**Before pull request H**

- [x] **Resend:** API Keys, Create. Permission: Sending access. Domain: `plugreply.bkads.in`. Save it in Cloudflare on `plugreply-learn-dev` as `RESEND_API_KEY`

**During the phase**

- [ ] Read the answers in Hindi and Tamil, or ask somebody who speaks them: about 50 short ones, for each of the last two AIs
- [ ] Choose the AI after the score
- [ ] **Shopify:** a free Partner account and a test shop, before step 13. I check the exact clicks when we get there
- [ ] Paste the line into **one page of `www.bkads.in` that no menu links to**, following only our screen. Tell me where you got stuck. Take it out after the test, because real visitors must wait (decision 5)
- [ ] Say yes or no before each step with 🔶, push, pull request and merge

## Risks

| Risk | What we do |
| --- | --- |
| **An answer needs more than 10 ms of computing time** | Step 1, before anything is built on it, and again in step 10 |
| **About 360 answers a day is little.** 5 busy Starter owners use it up | Fine for the free beta. Decision 4 shares it. I tell you when a day passes 80%. The way out is Workers Paid |
| The bot makes something up | Three nets, a fourth ready, and questions it never saw. No test proves "never": the window says "Check important details with us" |
| The third net stops right answers, for example a total of two prices | Counted in the score. The AI is told not to calculate |
| Weak search for Tamil in English letters | Seen in step 3. Way out: the AI first turns the question into English, which costs more per answer. A decision for then |
| Somebody copies a bot or sends thousands of messages by program | List of websites, human check, pass, speed limits, and the day's limit. An attacker can still use up one bot's day |
| **About 8 Free bots at their limit use up the day for everybody** | Possible, by attack or by luck. The limits are rows in the `plans` table, so they can go down with one small change. I look at the day's use during the tests |
| Two seconds for the first sentence is tight: the database, two AI calls, then a whole sentence | Measured in step 1. If too slow, the first sentence is asked to be short |
| Phones or ad blockers that refuse the human check | They see "refresh the page". We count how often |
| Emails: 100 a day, sign-in included | Two per bot, once |
| Laptop and CI minutes | Heavy work in CI. WooCommerce and the score run by hand |

**Before real visitors:** everything in the list [Before the first real shop](../docs/build-plan.md#before-the-first-real-shop). It is the only one.

## Where the docs disagree or change

The pull request that changes the behaviour fixes the doc.

| What | I will do |
| --- | --- |
| Feature #5 says "every time" for 20 unknown questions, docs/06 says 95% | Both: 20 of 20 for the ones we know, 38 of 40 for new ones |
| docs/02: the question is saved after the answer | Before it, so a resend can't be counted twice |
| docs/02 and `screens.md`: word by word | Sentence by sentence, if you say yes to decision 3 |
| docs/04: 300 messages a minute for one bot, 10 new chats for one internet address | 30 and 30 |
| docs/05: links, phones and emails are checked | Prices, days and dates too |
| docs/05: one key for the Workers | Decision 6 |
| docs/05: a switch for all chats in a `settings` table | Cloudflare's own switch is enough for now |
| docs/03: the contact email is the sign-in email by itself | Empty until the owner fills it in |
| docs/04: `/handover` gives the WhatsApp link | In this phase the answer brings it. `/handover` comes in phase 7 |
| docs/03: no daily AI limit | One new column in `plans`, decision 4 |
| docs/04: the window asks for the bot's look itself | The button hands it over. The window's own address isn't in the owner's list, so it would be refused |
| docs/02: 480 answers a day | About 360, corrected after step 3 with real numbers |
| docs/07: a queue for emails | The learning queue, until phase 7 |

## Not in phase 3

- **Phase 4:** the Chats screen, live updates, name and colour and logo, the form for name and phone, the nightly clean-up, deleting a bot.
- **Phase 5:** banners at 80% and 100% of the month, Upgrade.
- **Phase 6:** our WordPress plugin, real businesses, production.
- **Phase 7:** Hindi and Tamil words in the window, "Leave a message", a summary in WhatsApp, alerts.
- **Not planned:** checking the owner's website for our line ourselves (seeing the button is better proof), pictures in chat, answering from anything but what was learned.

## Review notes (Claude, 23 Dec 2026)

Checked against docs 00 to 07, the build plan, `planning.md`, `screens.md`, the phase 2 plan, the decisions and the code on this branch. The diagram was drawn with Mermaid's own viewer and looked at.

**Mistakes I fixed while reviewing**

- A limit of 100 AI answers a day for every account: 4 accounts would have used up everybody's day, and Growth couldn't have used what it pays for. Now it depends on the plan.
- The measurement of 100 answers didn't fit a Free bot, which has 100 a month. It now runs as try-outs, over 2 or 3 days.
- "No real visitors before the clean-up", and yet the test was on your real website. Now it is one hidden page, for a short time.
- "Hi" would have been answered with "I'm not sure about that", because the search finds nothing for it.
- Pull request F would have needed try-outs, which only came with G. Our server's part is now in C.
- In the picture, a used-up month said "I'm not sure".
- The docs' limit of 300 messages a minute for one bot was as much as the AI gives everybody, and would have emptied the day in about a minute.
- Tuning and testing on the same 20 questions would have proved little. There are 40 new ones now.

**What I couldn't confirm, and where we find out**

| What | Where |
| --- | --- |
| How much computing time an answer needs, and how fast the first sentence comes | Step 1 |
| How good each AI is in Hindi and Tamil, and in English letters | Step 3 |
| That "thinking" can be switched off for Gemma 4 on Cloudflare. The setting is in its list, without an example, and people report trouble with it elsewhere | Step 3. If it can't, Gemma 4 costs more per answer |
| My 2,600 tokens for one answer. It is a guess from the size of our pieces | Step 3 shows the real number |
| Cloudflare's own word that rate limiting is on the Free plan. Only a test by Upstash says so | The first deploy of C. If not, we count in the database |
| Whether Qwen3 30B still works. It has a price but no page | Left out |
| Adding code on Shopify Starter, Webflow and GoDaddy. Shopify's and Webflow's help pages didn't open for me | Step 13 for Shopify. The others stay open |
| The exact menus in Supabase, Cloudflare, Resend and Shopify today | When you do it. I read the docs, not the screens |
| How much of the free amounts your other websites use | Look at Cloudflare's dashboard before step 1 |
