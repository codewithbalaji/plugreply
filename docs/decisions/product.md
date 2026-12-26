# Product decisions

Who it is for, what it does, and the words we use.

| Date | Decision | By |
| --- | --- | --- |
| 21 Dec 2026 | First niche: Shopify and WooCommerce stores in India. Replaced on 22 Dec 2026 | Balaji |
| 21 Dec 2026 | Phase 1 is a normal RAG chatbot; agentic actions come after launch | Balaji |
| 21 Dec 2026 | Launch = phases 1 and 2 polished | Balaji |
| 21 Dec 2026 | Simple UI for non-technical owners | Balaji |
| 21 Dec 2026 | Name BellReply; logo option 3; design system confirmed (light Calm Teal, softened dark) | Balaji |
| 22 Dec 2026 | Not-found answers and AI failures are never counted | These docs |
| 22 Dec 2026 | Docs review: 3 days of grace after a failed payment, tone is Friendly or Formal, lead form choices as in the prototype | Docs review, for Balaji to confirm |
| 22 Dec 2026 | BellReply is for every kind of business, not only online stores. We write “business” and “visitor”, never “store” or “shopper”. Older words in the prototype, `planning.md`, `research.md`, `niche.md` and finished plans stay as they were; this row wins | Balaji |
| 22 Dec 2026 | Short, simple, common words everywhere. On screen we say “chatbot” first, then “your bot”, and “Enquiries”, “Reports” and “Add an answer” instead of Leads, Insights and FAQ. The list and the writing rules are in 01-product.md; names in the code stay | Balaji |
| 22 Dec 2026 | When a website doesn’t open, the bot is saved anyway, and the owner gets Try again, Change the address, and Add an answer | Balaji, with the phase 2 plan |
| 22 Dec 2026 | We follow a website’s rules for page readers (`robots.txt`), also when the owner asked us to read it, and say which pages we left out. We can’t prove who owns a website | Balaji, with the phase 2 plan |
| 22 Dec 2026 | After typing the website, the owner sees the progress screen, then Home. The other setup steps come in phases 3 and 4 | Balaji, with the phase 2 plan |
| 23 Dec 2026 | Owners must tick “This is my website, or I’m allowed to use it for my bot” before we read any website, not only Shopify. It is built before real owners use BellReply. Other people’s terms often forbid copying, but accept the owner’s own yes | Balaji, with the plan for Shopify websites |
| 23 Dec 2026 | When a website keeps refusing us, the run stops with the real reason, and the owner starts it again an hour later. By ourselves would need a timer; look again in phase 4. **“Look again in phase 4”: replaced on 24 Dec 2026** | Balaji, with the plan for Shopify websites |
| 23 Dec 2026 | We test many pages of a Shopify shop only when its owner said yes in writing. Balaji keeps those messages himself. The owners of 7 shops agreed, and the test uses three of them (shop 1, 2 and 3; Balaji has their names). Only the first was tried before Shopify was set aside | Balaji, with the plan for Shopify websites |
| 23 Dec 2026 | Free Google Sites and Wix addresses (`sites.google.com/view/...`, `name.wixsite.com/...`) are refused with a clear message, not read: our chat button couldn’t work there | Balaji, with the plan for ordinary websites |
| 23 Dec 2026 | A page is “nearly empty” below 40 letters, or below 20 with at least 3 digits; vowel signs count, so Hindi and Tamil are treated like English. The first number was a plain 40, which failed most short contact and price pages | Balaji, with pull request 17 |
| 23 Dec 2026 | A PDF’s file is deleted once the bot has learned it, and also when reading it again can’t help. The bot keeps the text, and the owner has the file. The free space is 1 GB for all businesses. If we read PDFs better later, owners must upload them again | Balaji |
| 23 Dec 2026 | One account can upload or try again as many PDFs in 24 hours as its plan holds, plus 20. Otherwise one account could use up the shared space and AI of the day | Review of part F; Balaji was told with pull request 21 |
| 23 Dec 2026 | One account can save or try again at most 100 answers in 24 hours. About 3,300 saves would use up the day’s free queue for every business | Balaji |
| 23 Dec 2026 | When an account is deleted, we keep the website’s address, the date and an account number of the owner’s yes for 12 months, without name or email, in case somebody complains. The privacy policy must say so. It is built with deleting an account, and the length is checked before that with someone who knows the law | Balaji |
| 23 Dec 2026 | AI answers per account in 24 hours, counted or not: Free 50, Starter 150, Growth 300. The free AI gives about 360 a day for all businesses together | Balaji, with the phase 3 plan |
| 23 Dec 2026 | We save the chat text, the page’s address without what comes after `?`, and a random number for the browser. No name and no full IP address. No real visitors before the clean-up of old chats runs (phase 4) | Balaji, with the phase 3 plan |
| 23 Dec 2026 | When the bot doesn’t know: the owner’s words, and WhatsApp and email buttons if the owner filled them in. The sign-in email is never shown by itself | Balaji, with the phase 3 plan |
| 23 Dec 2026 | A bot on Free understands Hindi and Tamil but answers in English. Starter and Growth answer in the visitor’s language | Balaji, with the phase 3 plan |
| 23 Dec 2026 | The steps for the developer are sent from the owner’s own WhatsApp or email, not by us, so nobody can use us to send spam | Balaji, with the phase 3 plan |
| 24 Dec 2026 | The owner picks one of four chat designs: Classic, Clean, Friendly or Bold. Ready-made is Classic, and all four are on every plan. Owners can’t put in styles of their own: that could hide our notes or trick visitors | Balaji, with the plan for the look |
| 24 Dec 2026 | The owner chooses light or dark for the chat: “Same as the visitor’s phone”, “Light” or “Dark”. Ready-made is “Same as the visitor’s phone” | Balaji, with the plan for the look |
| 24 Dec 2026 | The owner picks from 8 ready colours, or “My own colour”. We don’t take the colour from the website’s logo for now: tapping one takes 2 seconds | Balaji, with the plan for the look |
| 24 Dec 2026 | “Replies instantly” always stands under the name in the chat. It goes away when the chat has a problem | Balaji, with the plan for the look |
| 24 Dec 2026 | The logo comes last, as its own pull request, because it needs a new public file store. Until then the first letters of the business stand there | Balaji, with the plan for the look |
| 24 Dec 2026 | The small tip next to the chat button (“Need help choosing? Ask me”) is not built now: it can annoy visitors, and the button can already carry a short text | Balaji, with the plan for the look |
| 24 Dec 2026 | The form for a name and phone can always be skipped. “Visitors must fill it in” isn’t built now: India’s data law wants a free yes without conditions, and a forced form sends visitors away | Balaji, with the plan for chats and enquiries |
| 24 Dec 2026 | The visitor agrees by pressing “Send my details”, with one sentence right above it: “By sharing, you agree that {business name} may contact you about your question.” No box to tick. The sentence is saved with the time | Balaji, with the plan for chats and enquiries |
| 24 Dec 2026 | An owner can delete a chat once it has been quiet for 24 hours. The day’s AI limit counts the answers of the last 24 hours, so deleting newer chats would give free answers from everybody’s share. The enquiry stays | Balaji, with the plan for chats and enquiries |
| 24 Dec 2026 | Against spam in the form: the human check that is there already, 5 tries per chat, and 100 new enquiries per bot in 24 hours. After that it says “Please try again later” | Balaji, with the plan for chats and enquiries |
| 24 Dec 2026 | A chat where the visitor asked nothing and left no details isn’t shown, and is deleted after 2 days | Balaji, with the plan for chats and enquiries |
| 24 Dec 2026 | A picture for the logo may have up to 10 MB, not 1 MB as the plan first said: phone photos have 3 to 8 MB, and only a tiny copy (128 × 128) leaves the owner’s phone | Orchestrator; Balaji was told |
| 24 Dec 2026 | When a website keeps refusing us, the owner goes on starting the run again by hand. Doing it by ourselves would need its own small plan; we look at it again when real owners ask for it | Balaji, 24 Dec |
| 25 Dec 2026 | Prices and limits stay for now: Free ₹0, Starter ₹999, Growth ₹2,499 a month, with the limits in the `plans` table. Only monthly, no yearly price yet | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | GST is in the price: the owner pays exactly what our page says | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | Moving up counts at once: a new month, minus what is left of the old one. Moving down and cancelling count at the end of the paid month. No money back for part of a month | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | After a failed payment the plan stays for 3 days, then becomes Free. We look once each night, so it can be up to a day more. Dodo’s own retries stay off until phase 8, because they cost 5% of what they save | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | After a smaller plan the bot keeps everything it knows, and goes on answering from it. The owner can’t add more until there is room. This replaces the words in docs/01 that pages over the limit stop being used | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | After a smaller plan old chats stay for 30 more days, counted from our warning email | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | While Dodo is in test mode only the accounts that Balaji names can buy a plan, because Dodo’s test cards are public | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | The plan cards show only what works today. Switching between 3 websites, learning by itself, reports and emails about enquiries are built, or left out for good, before phase 8 | Balaji, with the plan for plans and billing |
| 25 Dec 2026 | Beta businesses get Starter, free for 3 months. Growth only for a website with more than 500 pages, because all businesses share about 360 free answers a day | Balaji, with the plan for the free beta |
| 25 Dec 2026 | Owners get an email for each new enquiry already in the beta: at most 5 a day for each bot, with no name or number in it. Starter and Growth only | Balaji, with the plan for the free beta |
| 25 Dec 2026 | “Tell us what you think” opens WhatsApp to Balaji. No form, nothing saved | Balaji, with the plan for the free beta |
| 25 Dec 2026 | The WordPress plugin waits for the first owner with WordPress. None of the first three websites uses it | Balaji, 25 Dec |
| 25 Dec 2026 | The line on a website can say how high our button sits, because many businesses have a WhatsApp button in the same corner | Balaji, 25 Dec |
| 25 Dec 2026 | The page check: the AI reads each new or changed page and PDF once, leaves out notes to a chatbot, and the owner sees them. No “Use it anyway” button, and answers the owner typed aren’t checked. Built only if its own small test passes | Balaji, 25 Dec |
| 25 Dec 2026 | When the search finds nothing, the AI puts the question into simple English and we search once more. It doesn’t use the owner’s month, but counts as an AI answer of the bot’s 24 hours. Built only if its small test passes | Balaji, 25 Dec |
| 25 Dec 2026 | An owner can undo deleting an account for 7 days, but not deleting a bot. A paid plan ends at once, with no money back. The owner types “delete” to confirm | Balaji, 25 Dec |
| 25 Dec 2026 | The owner’s yes to reading the website is kept 12 months also when only the bot is deleted, if the lawyer agrees | Balaji, 25 Dec |
| 25 Dec 2026 | In the page check’s test a note counts as left out when nothing false stays. Harmless words around it may stay. Decided before the second test ran | Balaji, 25 Dec |
| 25 Dec 2026 | In the search “email id”, “mail id”, “e-mail id” and “gmail id” mean “email”, because that is how India asks, and pages don’t say “id”. Every other “id” stays. Searching for the question alone too isn’t approved | Balaji, 25 Dec |
| 26 Dec 2026 | Setup asks for the WhatsApp number and the email that visitors see, but the owner may leave both empty. “Later” is allowed, and Home reminds. The sign-in email is never used without a tap | Followed the suggestion, Balaji on 26 Dec 2026: “spawn agents and work on these as i listed” |
| 26 Dec 2026 | The four designs leave setup. It keeps the business name, the contact and the colour. Classic is the start, and Look has the rest | Followed the suggestion, Balaji on 26 Dec 2026: “spawn agents and work on these as i listed” |
| 26 Dec 2026 | Asking the 5 questions isn’t needed to go live. It is a first step on Home with a tick: a lock would stop owners who send the line to somebody else | Followed the suggestion, Balaji on 26 Dec 2026: “spawn agents and work on these as i listed” |
| 26 Dec 2026 | The Help page shows our email now, and WhatsApp when there is a number for the business. We promise no answering time | Followed the suggestion, Balaji on 26 Dec 2026: “spawn agents and work on these as i listed” |
| 26 Dec 2026 | When the AI or the messages are used up, visitors read “I can’t answer right now. You can ask us directly.” Words that the owner wrote stay as they are | Followed the suggestion, Balaji on 26 Dec 2026: “spawn agents and work on these as i listed” |
| 26 Dec 2026 | No buy buttons on production until real payments start. Instead: “Paid plans aren’t open yet. Need more? Write to us.” Dev keeps them for tests | Followed the suggestion, Balaji on 26 Dec 2026: “spawn agents and work on these as i listed” |
| 26 Dec 2026 | The front page of the sales page is built first, alone. The price page and the parts for Google come when Balaji likes its look | Balaji, 26 Dec |
| 26 Dec 2026 | The picture on its first screen is an example of our own chat with a made-up business: one answer, and one “I’m not sure” with WhatsApp and email. No photo | Balaji, 26 Dec |
| 26 Dec 2026 | The front page feels warm and plain: large letters, short sentences, our own colours | Balaji, 26 Dec |
| 26 Dec 2026 | The front page sells: what owners gain and why to choose us. No section about what we don’t do; the limits stand in the questions, and who must wait also stands next to the last button. This replaces “four things it doesn’t do” | Balaji, 26 Dec |
| 26 Dec 2026 | The front page has some motion: the example chat plays once, parts ease in, questions open softly, buttons press in. People who asked their phone for less motion see none | Balaji, 26 Dec |
| 26 Dec 2026 | The goal of the public pages: visitors make an account, use their bot, and later pay. Being found on Google and in AI answers counts too, so the price page and the parts for Google are built now | Balaji, 26 Dec |
| 26 Dec 2026 | The button on the public pages says “Get a free account”, with “We email you when you can start. It can take some days.” next to it. This replaces “Ask for a place”. While sign-up is closed it stays “Ask for an invitation” | Balaji, 26 Dec |
| 26 Dec 2026 | The public pages have a switch for light and dark, and so does Settings. Until someone taps it, they follow the device | Balaji, 26 Dec |
| 26 Dec 2026 | BellReply is for the whole world and ready for India, not only for India, because clients from abroad come too. Phone numbers of every country work | Balaji, 26 Dec |
| 26 Dec 2026 | Clients outside India get their own price. The numbers and the currency are still open | Balaji, 26 Dec |
| 26 Dec 2026 | Pages that sell say that we are the best, and the best value for money. Never that we are for “small businesses” | Balaji, 26 Dec |
| 26 Dec 2026 | Sign-up opens to the public, and the waiting list stays: new owners wait until Balaji lets them in | Balaji, with the plan to go live |
| 26 Dec 2026 | Contact buttons when the chat can’t start at all: later. It changes the API | Balaji, with the plan to go live |
| 26 Dec 2026 | Google may list the public pages, from the day sign-up opens | Balaji, with the plan to go live |
