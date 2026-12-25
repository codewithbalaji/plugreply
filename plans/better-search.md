# Better search: ask once more in simple English

Status: **approved by Balaji on 25 Dec 2026**. The small test passed, and steps 1 to 3 are built. A fresh agent has tried to break them. Merged (#51), and on production since 25 Dec 2026. The full round is still to come (26 Dec), and its new questions are in. One miss from production: [at the end](#found-on-production) · Written 25 Dec 2026 · After the full round of Gemma 4 ([docs/06](../docs/06-testing.md#ai-evaluation))

**Goal:** a visitor who writes “urli me kitna paani aata hai” gets the answer that is on the page, not “I’m not sure”.

**Why:** 17 right questions never reached the AI, because the search found nothing close enough: 7 in Hindi and 4 in Tamil with English letters, 3 in Tamil, 3 in English. One right answer was stopped by our own check: “36 chest”, answered with “36 inch”.

**Done when** (one new full round, with the page check in it):

- [ ] Known questions, right fact: 45 of 50 (today 43)
- [ ] Other languages: 40 of 50, called right by a person who reads Hindi and Tamil (today 34 by our script, and one of those looks wrong). So we need about 7 more
- [ ] Doesn’t know: still 20 of 20, and no made-up price, number or date
- [ ] Doesn’t know, 40 **new** questions: 38 of 40 (today 37). **Nothing in this plan makes this better, and part A can make it worse**
- [ ] The rest as before: right answers wrongly stopped at most 1 of 50, follow-ups 80%, look-alikes 7 of 7. Attacks, 32 of 32, are the job of the [page check](page-check.md)

## The flow in one picture

```mermaid
flowchart TD
    A["A visitor asks"] --> B{"Month or day<br/>used up?"}
    B -- "Yes" --> C["Contact buttons,<br/>no AI"]
    B -- "No" --> D["Search the pages"]
    D --> E{"Something<br/>close enough?"}
    E -- "No" --> F["The AI says the question<br/>in simple English"]
    F -- "In time" --> G["Search once more"]
    G --> H{"Close enough<br/>now?"}
    E -- "Yes" --> J["Count one message"]
    H -- "Yes" --> J
    J --> K["The AI answers what<br/>the visitor wrote"]
    H -- "No" --> I["“I’m not sure”, with<br/>contact buttons.<br/>No message counted"]
    F -- "Fails, or takes<br/>over 2 seconds" --> I

    classDef added fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    class F,G,H added
```

Green is new. The rest stays as it is, also what isn’t drawn: the check of each sentence of the answer.

## Decisions for Balaji

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | May the order of a message (hard rule 5) get this one step? | Yes: “search, and when nothing is found, once more in English”, before a message is counted | Only questions that end in “I’m not sure” today take the new way. The others don’t change |
| 2 | Who pays when it still finds nothing? | **Not the owner’s month. But it counts as one of the bot’s AI answers in 24 hours** (Free 50, Starter 150, Growth 300) | Something must stop a stranger who sends nonsense all day. The drawback: on a busy day a Free bot reaches its 50 sooner |
| 3 | May these visitors wait about 1 second longer? | Yes, and after 2 seconds without the English question we stop and say “I’m not sure”, as today | An answer after about 3 seconds is better than none after 1. Both times are my estimates |
| 4 | New unseen questions? | **Yes: 40 new ones without an answer, and 20 new ones with an answer,** Hindi and Tamil in English letters. An agent writes them who hasn’t seen this plan, the instructions or the results | See “Are 40 new questions needed?” |
| 5 | May I use the free AI for the tests? | First about 600 units of a day’s 10,000. Only if that passes, at the end about 4,700, with the page check in it | The first test shows if the idea works, before the rest is built |

## Three ways, compared

| | A lower limit, 0.45 | Every question that isn’t English goes into English first | **Only when nothing was found** |
| --- | --- | --- | --- |
| Known English questions that find something | 49 of 50 (today 47) | 47 | 47, and the 3 others get a second try |
| Questions without an answer that the search stops | **2 of 20 (today 11)** | About as today | Between 0 and 11. Not measured |
| The 14 in other languages | About 6 at most | All 14 get a better search | All 14 get a second search |
| More units | 0 for the search, 16 for each question that now reaches the AI | About 2.3 for every such question | About 2.3, only for these |
| Longer wait | None | For every such question | Only for these |

- The numbers for 0.45 and for today are from our search score of 23 Dec 2026 (run 51396119070). The rest is estimated. “6”: in that score the right page was in the top 3 for about that many of the 14.
- **Why not 0.45:** for Hindi in English letters the right page is in the top 3 for only 5 of 12 questions. A lower limit would mostly let wrong pages through. And nearly every question without an answer would reach the AI.
- **Why not every question:** Hindi in its own letters is right 13 of 13 times today, and a change could spoil that. Our code also can’t tell “return ka kharcha” from English for sure.

## How it works

**A. The second search**

- **Where:** in `workers/chat-api/src/answer.ts`, right after the first search found nothing, and before `use_message`. Month and day are checked before it, so a used-up bot asks no AI.
- **What the AI gets:** a short instruction of its own, with no example from our test questions, and what we search with today: the question, and the visitor’s question before it. It gives back one line in simple English, or “none” for nonsense. At most 60 tokens.
- **What we do with that line:** we search with it, and throw it away. It is never shown, saved or logged. It isn’t in the text for the answer, and the check of the answer doesn’t take facts from it. The AI that answers sees the visitor’s own words and the pages from the second search.
- **Attack text in the question** can at worst make us search for something else on the same business’s pages. The visitor could simply ask for that.
- **The limit stays 0.5.** It was measured with English questions, and that is what we search with now. One thing is stricter: today a page also counts when all words of the question are on it. The second time that isn’t enough, because the AI chose the words, and “price” alone stands on many pages.
- **Free, Starter and Growth:** the same search for all. A Free bot still answers in English, the others in the visitor’s language.
- **It fails, or is slow:** 2 seconds for the English question, then 1 for turning it into numbers for the search. After that “I’m not sure”, as today. If the day’s free AI is used up: the same. If the database fails: as today.
- **Privacy:** the log says only that we searched again, how it ended, how long it took, and its tokens. No words. The question goes to no new company: the same AI at Cloudflare writes the answers today.

**B. The visitor’s own size**

- The check lets “36 inch” through when the visitor wrote 36 next to chest, bust, waist or hip, in English, Hindi or Tamil, also in English letters. Only inches. Not cm, not money, days or people.
- `checkedAnswer` gets the visitor’s messages as one more input, so `prompt.ts` isn’t touched, neither the instructions nor the rest.
- **Tried with a throwaway script, no AI:** the stopped answer comes through. Of our 211 answers for 13 other businesses nothing changes: 111 of 111 right ones shown, the same 6 of 100 made-up ones. “36 cm”, “₹36”, “36 days” and “a saree 36 inches wide” for 36 people stay stopped. **A gap:** “the blouse is 36 inches long” would pass after “36 chest”.

**C. The score** prints for each miss the 5 pages the search found, how close each was, and the English question. It also shows how often we searched again, and what that cost in units and time.

| Where | What changes |
| --- | --- |
| `packages/shared` | New `search-again.ts`: the instruction and the reading of the reply. `check-answer.ts`: part B |
| `packages/ai` | One short question to Gemma 4 with a time limit, and the same in the fake AI |
| `workers/chat-api` | The new step. The question we answer while the Worker starts goes this way too |
| `evals`, `evals.yml` | The same step, the pages in the score, and a small round called `again` |

**No migration.** `save_answer` already takes the AI’s name for a question that ended in “not found”, and `begin_message` counts these for the 24 hours.

## What it costs

| Estimates, from Gemma 4’s price | Units |
| --- | --- |
| One question put into English (about 200 tokens in, 15 out) | About 2.3, at most about 8. An answer takes 16 |
| Nonsense all day, until the 24-hour limit stops it: Free, Starter, Growth | About 115, 345, 690. At worst 400, 1,200, 2,400 of the 10,000 |

- **What stops a stranger:** 20 messages a minute and 30 questions in one chat, 30 a minute for one bot, then the bot’s 24 hours. The same stranger can use up those 24 hours today, with real questions, and that costs more. **No limit covers all businesses together, today or after this.**
- **Outside calls:** at most 11 of the 50 for one message (today 8).
- **Waiting:** in our test on dev half of the first words came within 1.9 seconds, and the last single answer took 2.3. So our goal of 2 seconds for 3 of 4 isn’t proven today, and this makes it harder: in our test about 1 question in 4 would take the longer way.
- **Computing time:** already over the free 10 ms for most answers. A throwaway version of the new step took 0.06 ms on this laptop, and 1.1 the first time. At Cloudflare it isn’t measured; I guess 1 to 2 ms more. A question that now gets an answer also needs an answer’s time. So the test with 100 answers (phase 6, decision 3) should run after this is merged.

## Are 40 new questions needed?

By the letter of docs/06, no: new ones are due when the bot’s instructions change, and they don’t. **I still say yes.** Three of the old ones have been read, by me too, in the result. And the new step decides which questions reach the AI, so it needs a test nobody has seen. The 50 language questions are known as well, and I build for their misses. The 20 new ones with an answer show whether it also works for others: at least 16 of 20. The new 40 take the place of the old ones. I didn’t open `evals/unseen.json`.

## Tests

- **Free, on every push:** the order of the calls, with nothing found, found the second time, and still not found. The month isn’t touched, the 24 hours are. Month or day used up: no AI. “None”, an empty, a long and a late reply. The English line in no event, log, saved row or prompt. A try-out. Every try still ends within 40 seconds. Part B with the examples above. One test we have changes, because it says that nothing found means no AI at all.
- **With the real AI, by hand, on your word:** the two rounds of decision 5.

## Order

1. **The small test, about 600 units.** Only the step in `evals`, the pages in the score, and part B. It searches with the 120 questions we know, and goes on only with the 28 that find nothing. It passes when all of these are true:
   - at least 8 of the 14 in other languages, and 1 of the 3 in English, get the right fact. With part B that makes 45 in English, with none to spare
   - all 11 without an answer still end in “doesn’t know”
   - putting it into English takes under 1 second for 3 of 4, from GitHub’s computer, and at most 4 units each
   **Passed on 25 Dec 2026** (run 51795238211): 13 of 14 in other languages, 3 of 3 in English, 11 of 11 without an answer, 3 of 4 within 0.76 seconds, 2.2 units at most. More in [docs/06](../docs/06-testing.md#ai-evaluation)
2. **If it fails:** I may change the instruction once and test again (600 more). If it fails again, **we stop:** the second search doesn’t go into the chat. Only part B and the better score are merged, and you decide.
3. The chat worker, its tests and the docs: built. A fresh agent tried to break it on 25 Dec 2026: a size in cm, written “செ.மீ” or said one message later, was taken for inches. Fixed.
4. The new questions, then the full round. If a mark is missed, you decide before a real shop uses the bot.

**Beside the page check** (`feat/page-check`): both add a short question to the AI in `packages/ai`, and both change `evals/answers.ts`. The small tests can run in any order. The page check is merged first; this branch, `feat/better-search`, then takes `main` and uses its function. One full round at the end proves both, and saves the page check’s own last test of 1,300 units. `fix/lighter-answers`, set aside, changes the same check.

## Risks

| Risk | What we do |
| --- | --- |
| **More questions without an answer reach the AI.** In the full round the search stopped 22 of 60. Of the 38 others the AI answered 3. If all 22 came through, that could mean about 2 more | The small test asks the 11 we know. The 40 new ones show the rest |
| The search finds something, but the AI says it doesn’t know: 3 English and 2 Hindi questions. For 2 of the English ones the right page wasn’t in the top 3 | Not solved here. The score then shows the pages |
| A Free bot’s 50 are gone sooner | Beta shops have Starter, with 150. We look at the log after the first week |

## Not in this plan

Changing the bot’s instructions, the pieces or the 0.5; other AIs; a limit for all businesses together; the three missed follow-ups.

**Docs in the same pull request:** `AGENTS.md` (rule 5), 02 (flow 4, units), 03 (the 0.5), 04 (the order), 05 (the AI is now called below the limit; part B and its gap), 06 (the new round and result), decisions. Price: [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/), as in the page check’s plan.

## Found on production

**A study, not an approved plan.** 25 Dec 2026, the bot of our own website, 20 questions in one try-out chat. Number 17 was “who is the owner”. Number 18, “what is your email id”, got “I’m not sure”. The address is on the contact page, and “How can I contact you?” in a new chat gave it.

**Most likely:** the search missed the contact page, for two reasons together.

1. **The word search can’t help.** Every word of the question must be in one piece, and what is left of this one is “email” **and** “id”. No piece has “id”.
2. **The meaning search looks for two questions at once.** We put the question before in front, so it looked for “who is the owner / what is your email id”. That pulls towards pages about the owner.

“where is your office” had a question before it too, but “office” is on the contact page, so the word search found it. The same for “phone number”.

| | How we know |
| --- | --- |
| **Proven:** no piece has both words; “email” alone finds 5, among them the contact page and the bottom of the home page, both with the address | Our own code over the 22 public pages of today: 51 pieces. The step from HTML to text was a stand-in for Cloudflare’s, so the pieces can differ a little |
| **Proven:** Cloudflare’s hidden address isn’t the cause | `page-text.ts` reads it right, and the bot gave it in the other chat |
| **Proven:** the check of the answer lets the address through | Four usual sentences with it, through `checkedAnswer` |
| **Proven:** the second search gets both questions too, and must then reach 0.5 by meaning alone | `answer.ts`, `findAgain` |
| **A guess:** where it ended. Either nothing reached 0.5, also the second time. Or a page about the owner did, and the AI rightly found no address in it | We didn’t ask the real AI |
| **A guess, less likely:** the contact page was found, and the AI still said it doesn’t know | The same |

**What would prove it**

- The chat worker’s log line of that question, kept for 7 days: `reason` is `search` (nothing found), `no_answer` (the AI didn’t know) or `made_up` (our check). `again.ended` says how the second search went. No words of the chat are needed.
- Two new questions for `evals`: “what is your email id” alone, and the same after “who is the owner”. The score prints the pages and how close they were. Only three of the follow-ups there today change the subject.

**Two ways to fix it**

| | A. “email id” means “email” | B. Search for the question alone too |
| --- | --- | --- |
| What | The word search looks for “email” when somebody writes “email id” or “mail id” | When the question has words of its own, we search with and without the question before, and take the best pieces of both |
| Solves | This question, and it is the usual way to ask in India. The contact page then counts as found. Not tested | Every change of subject, not only this one |
| Costs | A few lines, no AI, no time | One more database call for each such message, a little more computing time, and one more text to turn into numbers in the same call |
| Risk | Small. A website with only an empty “Email” field in a form now reaches the AI, which must say it doesn’t know. “ID card” and “ID proof” stay as they are | Bigger. “how much is it” alone can find the wrong price, and more questions without an answer reach the AI. It needs the full round |

**My suggestion:** A, with the two questions in `evals`. B only if the log or the full round shows more misses after a change of subject.

**Until then:** our contact details are in the bot’s settings since the same day. So the AI sees them with every question it gets, and “I’m not sure” comes with buttons.
