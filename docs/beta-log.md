# Beta log

What we changed for a business in the free beta, and why, so that we know later what fixed what. The newest entry is on top. How the beta runs: [the phase 6 plan](../plans/phase-6-free-beta.md#running-the-beta).

**Rules:** one row for each change. Businesses are “our own website”, “business 1”, “business 2”. No real names, numbers or addresses, and no words from a visitor’s chat.

| Date | Business | What we changed | Why |
| --- | --- | --- | --- |
| 26 Dec 2026 | Our own website and business 1 | The chat’s line has the new address, `chat.bellreply.in`. At business 1 also the safety rule (both addresses) and the privacy page | PlugReply is BellReply now. A chat that was open starts anew once |
| 26 Dec 2026 | Business 2 | Three typed answers: safety, tower cranes, and one load size. The one about safety is learned, the other two wait for the free AI. **Its chat isn’t live yet** | Asked if we guarantee that there will be no accident, the bot repeated a line from the home page that sounds like a promise. Tower cranes come only on request, and the answer didn’t say so |
| 26 Dec 2026 | Business 1 | The chat is on its website, looked at in phone and computer size | 19 of 20 answers were good, and the wrong one was corrected |
| 26 Dec 2026 | Business 1 | A typed answer: this kind of banner only in its own city | The bot said yes to a banner in another city, although the website says no. Asked again in three ways: right |
| 25 Dec 2026 | Our own website | “email id” and “mail id” are searched as “email”. Live on production since 26 Dec 2026 | “what is your email id” got “I’m not sure” twice, although the address is on the contact page. “what is your email” found it. [More](../plans/better-search.md#found-on-production) |
| 25 Dec 2026 | Our own website | The owner’s account has Starter as a beta offer, until 25 March 2027 | The same offer as the beta businesses get |
| 25 Dec 2026 | Our own website | Our contact details are in the bot’s settings now | 11 of our 20 questions ended in “I’m not sure”, and with it came no way to reach the owner |
| 25 Dec 2026 | Our own website | The chat is on every page, from production | The rehearsal, before the first real business. None of the 20 answers was harmful |

## Seen, nothing to change

| Date | Business | What we saw |
| --- | --- | --- |
| 26 Dec 2026 | All | The free AI of the day was used up at about 14:40, for the first time. The full test round, 93 pages and about 45 questions shared one day. Until 05:30 the next morning all bots showed only the contact buttons |
| 26 Dec 2026 | Business 1 | The live chat got one question, after the free AI was used up. So there we saw only the contact buttons, no answer |
| 26 Dec 2026 | Business 2 | 39 pages learned. 20 questions: 18 good, 1 harmful, 1 not exact |
| 26 Dec 2026 | Business 1 | 54 pages learned. 20 questions: 19 good, 1 wrong |
| 26 Dec 2026 | Not one business | `/app/setup/look` came back empty once (status 200, no content), and was fine after a reload. We don’t know why |
| 25 Dec 2026 | Our own website | 22 pages were learned 66 seconds after the first sign-in |
| 25 Dec 2026 | Our own website | The email about a new enquiry was sent 3 seconds after the form. It was delivered, and so were “bot ready” and “bot live” |
