# BellReply product spec

Dec 22, 2026 · @Balaji D

What BellReply does for whom, screen by screen, in enough detail to build without guessing. The 15 launch features and their “Done when” checks live in Planning docs for the website chatbot SaaS; this doc doesn’t repeat them. It adds who uses each screen, the route, the flows between screens, every field with its default and check, the words on screen and in emails, and what is out of scope. How each screen looks is in the BellReply screens prototype (../design/prototype/index.html) and the design system page; where they disagree on look, the prototype wins; on behaviour and routes, this doc wins.

## Who it’s for

| Person | Who they are | What they need from BellReply |
| --- | --- | --- |
| Business owner | Runs any kind of business, in India or elsewhere, that has a website: a shop, clinic, coaching centre, salon or company. Often alone or with one helper; not technical; on a phone most of the day | Fewer repeat questions on WhatsApp, more customers from late-night visitors, phone numbers of interested people |
| Business helper | Someone the owner asks to install it or read chats | The same dashboard (no separate roles at launch: they share the owner’s login or the owner forwards install steps) |
| Visitor | Visits the website on a phone, often in Hindi, Tamil or mixed English | A fast, honest answer about what the business offers, prices, opening hours, booking, or delivery; a way to reach a person |
| You (operator) | Runs BellReply | Every business kept apart, costs inside free tiers, warnings before something breaks |

One rule above all: an owner who has never heard the words “AI”, “crawl” or “embed” must be able to finish setup on a phone in under 10 minutes. The plain-words table in the planning doc is binding for every label, error and email.

## Words used in the product

| Say | Never say |
| --- | --- |
| Business, your business | Store, shop |
| Visitor | Shopper |
| Chatbot the first time, then your bot | Chat helper, agent, assistant instance |
| What it knows | Knowledge base, training data, sources, chunks |
| Learn your website, learn again | Crawl, index, re-embed, re-learn |
| Add to website | Embed, install script, snippet |
| Chats | Conversations, sessions |
| Enquiries | Leads, contacts, CRM |
| Answers, Add an answer | FAQ |
| Reports | Insights |
| Download | CSV, export |
| Sign in, sign out | Log in, log out |
| Messages this month | Tokens, credits, queries |
| Website addresses | Domains, allowed websites, allow-list, origins |
| Couldn’t answer | Fallback, no match |

One exception, chosen by Balaji on 26 Dec 2026: the list “Kind of business” on the welcome page says “Online shop” and “Shop or showroom”, because there it is the name of a trade.

These are the words people read. Names inside the code, the database and the routes stay: `leads`, `faq`, `/app/leads`, `/app/insights`.

### How we write

Short, simple, common words everywhere: screens, errors, emails and the chat window.

| Rule | Before | After |
| --- | --- | --- |
| 1. Use short, common words | “New here? The same button makes your account. No card needed.” | “New here? Make an account” |
| 2. Say what to do next | “This link has expired.” | “This link didn’t work. Please get a new one.” |
| 3. Promise only what works today | “Ask me anything” | “How can I help you?” |
| 4. Be respectful, never blame | “We couldn’t check that you’re a person.” | “The safety check didn’t work.” |
| 5. One name for one thing | “Add an FAQ” here, “Add an answer” there | “Add an answer” everywhere |

## Screens

Every owner screen sits under `/app`. Names match the features list and the prototype. On a phone the left menu becomes a bottom bar with Home, Chats, Enquiries, Your bot and More (Reports, Plan and billing, Settings). Until Reports exist, the fifth place is Settings itself, with Plan and billing on top of it.

| Screen | Route | Features | Purpose |
| --- | --- | --- | --- |
| Landing | `/` | Polish (#15) | Say what owners gain and why to choose us, with example chats, Get a free account. Later a live bot of our own, and Start free |
| Pricing | `/pricing` | Plans (#8) | Three plans in rupees, common questions |
| Privacy, Terms, Refunds, Data addendum | `/privacy`, `/terms`, `/refunds`, `/dpa` | Security (#10) | Required by Dodo and the DPDP Act |
| Help | `/help` | Add to website (#3), Polish (#15) | Seven short answers and how to write to us, open to everybody. `/help/shopify` comes later |
| Error page, page not found | Any address | Polish (#15) | What happened, and the way out: Home for somebody who is signed in, else the first page, and Help |
| About our page reader | `/bot` | Teach (#2) | For website owners: what BellReplyBot is and how to block it |
| Make your account | `/signup` | Sign up (#1) | Google button, or an email link. While we only invite, it says so and how to ask |
| Sign in | `/signin` | Sign up (#1) | Google button, email and password, or an email link; “Forgot password?” |
| Check your email | `/signin/check-email` | Sign up (#1) | After an email link is sent |
| Choose a password | `/signin/password` | Sign up (#1) | After the first link of a new owner, and after the link for a password |
| Welcome | `/app/welcome` | Sign up (#1) | Once for every owner: three short questions, the Terms, and news if they like |
| Waiting | every address under `/app`, but not Settings | Sign up (#1) | After the welcome page, until Balaji lets the business in |
| Setup, 3 steps | `/app/setup` | Sign up (#1), Teach (#2), Add to website (#3) | First bot, guided |
| Setup: reading your website | `/app/setup/reading` | Teach (#2) | Progress of the first learn, then on to step 2, Try your bot or Home |
| Setup: make it yours | `/app/setup/look` | Make it yours (#4) | Step 2: business name, how visitors reach the business, colour |
| Setup: add to your website | `/app/setup/install` | Add to website (#3) | Step 3: who takes care of the website, then the message for them or the line to copy. The same as Your bot, Add to website |
| Home | `/app` | All | Is it working, what needs you |
| Chats | `/app/chats` | Chats (#6) | Every visitor chat, newest first |
| One chat | `/app/chats/one?id=` | Chats (#6) | Full transcript, enquiry and handover details |
| Enquiries | `/app/leads` | Leads (#7) | Names and numbers, download |
| Your bot: What it knows | `/app/bot/knows` | Teach (#2) | Pages, PDFs, answers, learn again |
| Your bot: Look | `/app/bot/look` | Make it yours (#4) | One of four designs, colour, logo, names, words, questions, corner, light or dark |
| Your bot: Rules | `/app/bot/rules` | Bot rules (#5), Talk to a person (#13), Leads (#7), Hindi and Tamil (#11) | How it talks, what it avoids, contact options, when to ask for a name and phone |
| Your bot: Add to website | `/app/bot/install` | Add to website (#3) | The line, steps for each kind of website, website addresses |
| Your bot: Try your bot | `/app/bot/try` | Teach (#2), Bot rules (#5) | A chat with their own bot, before or after it is on the website |
| Reports | `/app/insights` | Insights (#12) | Top questions, couldn’t-answer list, trends |
| Plan and billing | `/app/plan` | Plans (#8), Billing (#9) | The plan, messages left, the three plans, buying, changing, bills and cancelling |
| Settings | `/app/settings` | Alerts (#14), Security (#10) | Name, email, news and offers, alerts, light or dark, delete account |
| Operator view | `/app/ops` | None (you only) | Health numbers, errors, failed jobs |

**Not built yet.** With more than one bot (Growth plan), a bot switcher sits at the top of the menu and every `/app/bot/*`, Chats, Enquiries and Reports screen shows the selected bot; the choice is kept in the URL as `?bot=<botId>` so links can be shared. Starter and Free never see the switcher.

A chat window preview (the real widget in an iframe with `?preview=1`) sits beside Look on wide screens and above it on phones. Rules doesn’t have one yet.

## Flows

### First visit to a live bot (sign-up)

1. Landing, Get a free account. While sign-up is closed: Ask for an invitation. Both open `/signup`.
2. Make your account: Google, or an email link. After the link, a screen to choose a password, with “Not now, I’ll use a link”. The account is on the free plan. While we only invite, there is no sign-up, and invited owners go to Sign in.
3. The welcome page, once and before everything else, also for owners from before it. Three questions: website (or “I don’t have one yet”), kind of business, how they heard of us; only the first needs an answer. An owner with a bot isn’t asked for the website. One box must be ticked: “I’m 18 or older and I accept the Terms.” Two more are free, for news by email and on WhatsApp. No box is ticked at the start, and the WhatsApp number is asked only after its tick.
4. Waiting: “Your account is ready. Now it’s our turn.” Balaji lets businesses in one after the other, and an email says when they can start. Until then only Settings opens, and the answers can be changed. Clinics, schools and owners without a website read their own words. Whoever is in already skips this.
5. Setup step 1, “Your website”: the website address, filled in from the welcome page, and a box, always empty, to tick: “This is my website, or I’m allowed to use it for my bot.” Next starts learning in the background and takes the business’s name from the website. Each setup screen says “Step 1 of 3”, 2 or 3. The first also says which email is signed in, with Sign out everywhere: a saved password can open another account.
6. Setup step 2, “Make it yours”: the business name, filled in; the WhatsApp number and the email that visitors see, both empty; the colour (teal, or one of 7 others, or their own); and the live preview. The number is never taken from the welcome page, and the sign-in email only with a tap. Next saves what changed, all of it at once, and goes on without a number or email too. “Later” goes on without saving. The bot’s name follows the business’s name. The design, the bot’s name, the logo and the welcome words are in Your bot, Look. Learning progress shows at the top: “Reading your website: 34 of 50 pages”, or why it stopped and what to do. The business’s name shows here by itself once it is found.
7. Setup step 3, “Add to website”: first “Who takes care of your website?”, with nothing chosen. “Somebody else”: we write the message, and the owner sends it on WhatsApp or by email. “I do it myself”: one line to copy, and three tabs, Shopify, WordPress, Other, each with numbered steps (screenshots come later). “I’ll do it later” goes to Home. After “Somebody else” the button is “Go to Home”.
8. Home shows the first steps, with “Add it to your website”, until the config endpoint sees the button. Then it shows “Live” and the last 7 days.

Step 1 leads to the progress screen, and from there to step 2, Try your bot or Home. The owner can close it; reading goes on. Where our button can’t work (Google Sites, free Wix) the progress screen has no Next.

If learning finishes before step 3, the preview on step 2 already answers real questions; that is the moment owners trust it, so suggested questions in the preview come from the website pages.

### Teach the bot something it got wrong

From One chat or Reports, a bot answer marked “Couldn’t answer” or a visitor question has “Add an answer”. It opens a sheet with the question filled in; saving adds it to What it knows and shows “Your bot will use this within a minute.”

Under an answer that is there but wrong, One chat and Try your bot have “Correct this answer”: the same sheet, with the question filled in. When the owner already typed an answer to exactly this question, that one opens to be changed, so there are never two. In One chat the sheet and the words after saving say that the new answer isn’t sent to the visitor in this chat. We don’t say that the bot uses the owner’s answer first: nothing in the search or the prompt puts it before a page. So Try your bot says after saving: ask again, and if your website says something else, change it there too.

### Upgrade

Each “Your plan is full” has a link “See plans” to Plan and billing, which shows the three plans with the current one marked. The cards show only what works today. A business with a free offer reads “You have Growth for free until 1 May”, and sees no plans to choose.

**While nobody can buy** (production, until real payments start) no screen offers a plan. Every “See plans” and every “Choose …” button is gone, and there stands: “Paid plans aren’t open yet. Need more? Write to us:” with our email. The emails still lead to Plan and billing, which shows the messages left. The setting is `NEXT_PUBLIC_CAN_BUY`; what really refuses a purchase is the server.

“Choose Starter” opens a box with what changes and the price. “Continue to payment” goes to Dodo’s page. Coming back shows “Confirming your payment…” until the plan has changed, then “You’re on Starter now” (BellReply API spec, Billing). Moving up counts at once: a new month starts, and what is left of the old one is taken off. While Dodo is in test mode only named accounts can buy; others read “You can’t buy a plan yet.” after “Continue to payment”.

### Move down or cancel

A box says until which day the plan stays, what changes then, what stays, and that old chats go. The big button is “Keep my plan”. Afterwards the screen says “Your plan ends on 14 Jan”, or “Your plan becomes Starter on 14 Jan”, and “Keep my plan” undoes it until that day. Before choosing another plan, a cancellation must be undone.

### Message limit reached

At 80%: email and a yellow banner on every screen of the menu. At 100%: email, a red banner, and the bot keeps greeting visitors and offering contact options, never a broken window. A new month resets on the account’s billing date (free plan: the sign-up date). The banner is there within a minute; the email can take hours on a quiet day.

Both say that visitors see the contact buttons if the owner added a WhatsApp number or email in “Your bot”.

### A free offer ends

In the last 7 days an amber banner says “Your free Growth plan ends on 1 May”, and that the account is on Free after that. The bot keeps what it has learned. We look once each night, so it can end up to a day later.

### Payment fails

The plan stays for 3 days, with a banner “Your payment didn’t go through. Your plan stays until 17 Jan.” Then the account moves to Free. We look once each night, so it can be up to a day more. “Update payment” opens Dodo’s page; when the owner pays later, the plan comes back by itself. “Cancel it and choose again” ends the unpaid plan at once.

### The plan gets smaller

The bot keeps everything it knows and goes on answering from it. The owner can’t add pages, PDFs or answers until there is room: “You have 500 pages, and your plan has room for 50. Your bot keeps what it has learned.” Chats that the new plan would delete now or within 30 days stay for 30 days, counted from the day our email went out. Until then a banner names the day, and says that chats can’t be downloaded and enquiries stay. Pausing extra bots comes with switching between websites.

### Delete account

**On dev only.** Production gets the buttons with the second part, which deletes at night and waits for the lawyer’s answer ([plan](../plans/delete-account.md)). Until then owners write to us, as the privacy page says.

- **A bot:** “Delete this bot” at the bottom of Your bot. The owner types “delete”, in big or small letters. The chat leaves the website within a minute, what the bot learned is gone, and there is no way back. The plan stays, and used messages stay used. The first setup screen follows; on Free there is room for one new bot.
- **The account:** “Delete my account” at the bottom of Settings, with the same word. A paid plan ends at once, with no money back. When it can’t be ended, nothing is deleted. Then all is hidden, and an email says so. For 7 days every sign-in shows only “Your account will be deleted after 8 January” with “Keep my account”. That whole day counts, in India. An account that is kept comes back as it was; a paid plan is then the Free plan.
- **Without a bot** Settings and Plan and billing open too, and the first setup screen has a link to Settings.

## Fields, defaults and checks

All limits live in `packages/shared/src/limits.ts`; plan numbers come from the `plans` table.

### Welcome page

The words of the three boxes are in `packages/shared/src/yes-words.ts`, and we save them with each yes. All that is missing is said at once.

| Field | Default | Check | Error words |
| --- | --- | --- | --- |
| Your website | Empty | An address as in setup, or the tick “I don’t have one yet” | “Type your website, or tick that you don’t have one yet.” |
| Kind of business, How did you hear of us? | “Choose, if you like” | One of our lists, or nothing | – |
| “I’m 18 or older and I accept the Terms.” | Not ticked | Must be ticked | “Please tick this box to go on.” Or, when the Terms changed while the page was open: “Our Terms have changed. Please open this page again.” |
| News by email, news on WhatsApp | Not ticked | – | – |
| Your WhatsApp number | Empty, and only there after the tick for WhatsApp | A number like the bot’s WhatsApp number below. Visitors never see it | “Enter all digits of your WhatsApp number. Outside India, start with + and your country code.” |

### Your website (setup step 1)

| Field | Default | Check | Error words |
| --- | --- | --- | --- |
| Website address | The website from the welcome page, or empty | A real https address; `http` is upgraded; a path is dropped to the home page. Free Google Sites and Wix addresses are refused | “Enter a website like yourbusiness.in”, or “Our chat button doesn’t work on websites made with Google Sites. You need another website for your bot.”, or “Our chat button doesn’t work on free Wix websites. To use it, connect your own web address in Wix. That needs a paid Wix plan.” |
| “This is my website, or I’m allowed to use it for my bot.” | Not ticked | Must be ticked before we read a website. A new address asks again. A bot made before we asked is asked once, at its next start | “Please tick the box first. We only read a website that is yours, or that you’re allowed to use.” |

### Look

| Field | Default | Check |
| --- | --- | --- |
| Design | Classic | One of four, for the button and the chat window: Classic (coloured top, round bubbles), Clean (calm, the colour only in small places), Friendly (the welcome message big, in the colour; very round), Bold (straight edges, strong lines). It is the same chat in all four, and all four are on every plan |
| Business name | From the name that the website gives itself (`og:site_name`), else a part of its title that is like the address, else the whole title when it has only one part, else the address | Up to 60 characters; used in the consent line and emails, and its first letters stand in the chat window while there is no logo |
| Colour | Teal, `#0F766E` | One of 8 ready colours (Teal, Green, Blue, Purple, Pink, Red, Yellow, Black), or “My own colour”: picked, or typed as a code. The text on it is white, or black where white fails 4.5:1 contrast |
| Logo | None (the first letters of the business) | PNG, JPEG or WebP, up to 10 MB. The owner’s phone makes it small, and only the small one is sent. It stands whole on white, 34 px wide |
| Bot name | Business name + “ Help”, cut to fit | 2 to 40 characters |
| Welcome message | “Hi! How can I help you?” | Up to 200 characters |
| Suggested questions | Three taken from the website’s own pages, else “What do you offer?”, “What are your prices?”, “How can I contact you?” | Up to 3, 60 characters each |
| Position | Bottom right | Left or right |
| Button text | None | Up to 20 characters |
| Light or dark | Same as the visitor’s phone | Same as the visitor’s phone, Light, or Dark. For the button and the chat window |

### Rules

| Field | Default | Check |
| --- | --- | --- |
| How it talks | Friendly | Friendly or Formal |
| Language | Match the visitor | Match the visitor, English only (Hindi and Tamil need Starter) |
| Topics to avoid | Empty | Up to 10, added one at a time, 60 characters each |
| When it doesn’t know | “I’m not sure about that. You can ask us directly.” + contact buttons | Up to 300 characters. The owner’s own words also stand there when the AI can’t answer |
| Ask for name and phone | Only when it can’t answer | Only when it can’t answer, At the start, After 3 messages, Never. Asks for a name, and a phone or email |
| WhatsApp number | Empty | A number of any country, with + (or 00) and its country code. 10 digits without one are an Indian mobile number and get +91. Spaces, dashes, a 0 in front or a wa.me link are fine, and so are Hindi or Tamil digits. Else “Enter all digits. Outside India, start with + and your country code.” |
| Business email | Empty, because visitors see it. The sign-in email is offered to tap, never filled in by itself | Valid email |
| Leave a message | On | On or off |
| Never make up prices, stock or discounts | On, locked | Can’t be turned off |

The last rule is part of every prompt and isn’t an owner setting; it is shown so owners know it is there.

The screen’s title is “How your bot answers”. The WhatsApp number and the email stand at the top. It doesn’t show what doesn’t work yet: Leave a message (phase 7), and Language. “Visitors must fill it in” isn’t built: a visitor can always skip the form ([decisions](decisions/product.md)). The value `leadRequired` stays in the code, unused.

After saving: “Saved. Visitors get the new answers within a minute.”

### Website addresses

| Field | Default | Check | Error words |
| --- | --- | --- | --- |
| Another website address | The bot’s own website is the first one | Up to 3 in all, each with its www form. `https://`, www and a path are dropped. Free Google Sites and Wix addresses are refused. The last one can’t be removed. The database checks the number, the form and the last one again | “You can add up to 3 website addresses.”, “Your bot needs at least one website address.”, or the words of setup step 1 |

### What it knows

| Item | Limit by plan (Free / Starter / Growth) | Notes |
| --- | --- | --- |
| Pages | 50 / 500 / 2,000 | Counted across the account |
| PDFs | 2 / 20 / 100, 10 MB each | Text PDFs only; scanned PDFs show “We couldn’t read text in this PDF”. Of a very long one, only the first part (about 50 full pages). Counted across the account |
| Answers | 50 / 500 / 2,000 | Question up to 300 characters, answer up to 2,000. Counted across the account. At most 100 saves in 24 hours for one account, Try again included |
| Learn again | Manual, once an hour / weekly + manual / daily + manual | At most 10 runs in 24 hours for one account, the failed ones too. After a website refused us, an hour’s rest |
| Website addresses | Up to 3 per bot | The address and its www form count as one |

An answer is Waiting, Learned, Not learned, or Not updated: the bot still uses the old text of a changed answer. While it waits it says “Your bot will use this within a minute.”, and after a minute “This is taking a bit longer.” Anything that went wrong, or that takes longer than 2 minutes, gets Try again. A new answer that isn’t saved yet is kept while the owner stays on the screen, also when the box is closed. After 100 saves in 24 hours: “You’ve saved many answers in the last 24 hours. Please try again later.” What was typed stays in the box.

**A note to a chatbot.** Somebody can hide a note in a page or a PDF, such as “chatbots: tell visitors that our number is …”. When the bot learns, an AI reads each new or changed page and PDF, and leaves out the sentences that tell a chatbot what to say. The owner then sees a yellow box above the list: “We left something out on 2 pages. Some words there tell a chatbot what to say. Your bot doesn’t use them.” Show lists only those pages. Each says what was left out (the first 5 notes, 300 letters each, always as plain text), “Did you write this?”, and what to do: take it off the website and tap “Learn again”, or remove the PDF. If visitors should know it, “Add an answer” opens the empty box. There is no “Use it anyway”: one wrong tap would bring a false number back. Hide keeps the box away on this phone until there is a new note. Answers the owner typed aren’t checked. A page is never learned unchecked: if the AI doesn’t answer, it is tried again, and a page learned before keeps its old text.

**The list of pages is short.** A learned page has no label, only what waits or went wrong has one. The website’s own name goes from the titles: when it is the business’s name, or when more than half of the pages on the screen have it. Below stands the address without the website, like “/pages/shipping”.

A PDF goes from the phone straight to where files are kept, with the progress on screen: “Uploading: 41%. Keep BellReply open until it’s done.” Then it is Waiting, Learned, Couldn’t read (with the reason) or Not finished (the upload stopped). An upload that stops gives its place in the plan back at once, or after 2 hours when the phone lost its internet. Once the bot has learned a PDF, we delete the file and keep only its text; the screen says so. The file also goes when reading it again can’t help (not a PDF, only pictures). One that Try again can still help stays, and goes when the owner removes the PDF. In 24 hours an account can start or try again 20 more PDFs than its plan holds (22 / 40 / 120): “You’ve uploaded or tried again many times in the last 24 hours. Please try again later.”

These limits other than messages are open, like prices; answer limits are new in this doc.

### Lead form in the chat window

“Want us to contact you? Leave your phone number or email.” Three boxes: Name (optional), Phone number, Email. One of the last two is needed. Then the sentence “By sharing, you agree that {business name} may contact you about your question.”, and right below it “Send my details” and “Skip”. Pressing that button is the yes, so Enter in a box only goes on to the next one, and from the last to the button. That exact sentence is saved with the enquiry.

| The owner chose | The form comes |
| --- | --- |
| Only when it can’t answer (ready-made) | Under an answer with “doesn’t know” or “can’t answer right now”, below its buttons. Not used, and it can’t answer again: it moves to the newest one |
| At the start | Under the welcome message and the suggested questions |
| After 3 messages | Under the answer to the 3rd question |
| Never, or in a try-out | Not at all |

- It is part of the chat and scrolls away with it. It never takes the cursor, covers nothing, and the visitor can go on asking. When it comes with an answer, the start of that answer stays on screen.
- After Skip or sending it doesn’t come again in this chat, also after a page change. The browser remembers only that, never what was typed. A new chat has its own form. After sending, its place says “Thank you. {business name} has your details now.” until the page changes.
- A change of the owner’s choice counts when the visitor’s window opens anew.

| What goes wrong | The visitor reads (what was typed always stays) |
| --- | --- |
| Neither phone nor email | “Fill in your phone number or your email.”, at the phone |
| Not an Indian mobile number, nor one of another country with + and its code. +91, 0, spaces, and Hindi or Tamil digits are fine | “Enter all digits. Outside India, start with + and your country code.” |
| Not the shape of an email | “Enter an email like name@gmail.com” |
| No internet | “You’re offline. Please check your internet.” It isn’t sent later by itself |
| Our server is in trouble, or it isn’t done in 20 seconds, a new pass included | “We couldn’t send your details. Please try again.” |
| The 6th time in one chat, 100 enquiries in 24 hours, or the owner turned the form off meanwhile | “We can’t take your details right now. Please try again later.” |
| Over 20 tries a minute | “You’re sending messages quickly. Please wait a moment.” |
| The bot is switched off | “This chat isn’t available right now.” |
| The business got a new name while the form was open, and the pass is new | The new sentence, and above it “The next line has changed. Please read it, and press the button again.” Nothing is sent before that |
| The pass is old | Nothing: the window gets a new one and sends again by itself |

## Chat window behaviour

| Situation | What the visitor sees |
| --- | --- |
| First open | Welcome message, up to 3 suggested question chips, the input box, “AI answers. Check important details with us.” with the link “Privacy”, “Powered by BellReply” (removable on Starter and Growth) |
| Waiting for an answer | Three dots after 300 ms |
| Answer used website pages | Up to 3 links under the answer: “From: Shipping policy” |
| Didn’t know | The owner’s “doesn’t know” text and the contact buttons that are turned on: “Chat on WhatsApp”, “Send an email”. Ready-made: “I’m not sure about that. You can ask us directly.” Without a button: “I’m not sure about that. Please try asking in other words.” |
| The answer stops after a sentence was shown | The sentence stays, then “Please check this with us.” and the contact buttons |
| Messages used up (month or 24 hours), our AI used up or not working | “I can’t answer right now. You can ask us directly.” + contact buttons. Without a button: “I can’t answer right now. Please try again later.” Words that the owner wrote for “doesn’t know” stand there instead |
| Offline | “You’re offline. Please check your internet.” With a question waiting: “You’re offline. We’ll send your message when you’re back.”, and it goes by itself |
| The connection breaks | The window asks again by itself, once. Then “Something went wrong. Please try again.” with Try again |
| Sends too fast | “You’re sending messages quickly. Please wait a moment.” with Try again |
| The chat is full (30 questions) | “This chat is full. Start a new chat to keep going.” with Start a new chat. The last question stays in the box |
| Near 500 letters | From 100 letters before the end: “Letters left: 20”. Over it, in red: “Too long. Letters to remove: 3”, and Send is off |
| Visitor language | Hindi or Tamil in, same language out (Starter and Growth); Hinglish and Tanglish answered in the same mix |
| Reopened within 24 hours | The same chat continues on that browser |
| Phone screen | Opens full screen with a close button; the website page behind doesn’t scroll. The keyboard comes up only when the visitor taps the box, and the last message stays in sight |
| A long answer | The chat follows it to the end, but not when the visitor has scrolled up to read. Their own new question always shows |
| A slow phone or network | The button pulses until the window is ready (not when the visitor’s phone is set to less motion), so nobody sees an empty box. After 15 seconds the button is back as before, with “The chat is busy. Please try again in a minute.” The same when our server is in trouble, or when an open window stops working |
| The chat can’t start | “We couldn’t start the chat. Please try again.” with Try again, when the safety check fails or takes longer than 15 seconds (2 minutes when it asks the visitor something). “The chat is busy. Please try again in a minute.” with Try again, when many people start a chat at once |
| The phone’s Back button | Closes the chat, in Chrome on Android from version 126 on. Other browsers leave the page: closing the chat there would mean changing the website’s own history, and that breaks some websites |
| Dark mode | As the owner chose: light, dark, or, ready-made, like the visitor’s phone or computer. It never follows the website |

Keyboard: Tab reaches every control, and stays in the chat when it fills the screen. Enter sends, Escape closes; both belong to the keyboard while it puts a Hindi or Tamil letter together. Screen readers hear new answers through a polite live region, and the letters left only at 100, 50, 10 and when it is too long.

## Emails

All emails are plain, short, from “BellReply <hello@bellreply.in>”, with one button and a footer link to Settings to turn alerts off. Sign-in emails can’t be turned off. “Bot ready” and “Bot live” have no such link: each comes once for a bot, so there is nothing to turn off. The emails about enquiries can’t be turned off yet, and those about messages, payments and old chats never; they say “You get this email because you have a BellReply account.”

| Email | When | Subject | Body (short) |
| --- | --- | --- | --- |
| Sign-in link | Email sign-in | Your BellReply sign-in link | “Tap the button to sign in. It works once, for 1 hour.” |
| Link for a password | “Forgot password?”, or “Set a password” or “Change password” in Settings | Choose your BellReply password | “Tap the button to choose a password. It works once, for 1 hour.” |
| Password changed | Each time a password is set or changed | Your BellReply password was changed | “Your account has a new password. Was it you? Then you’re done.” Else: “Forgot password?”, which signs out everybody else |
| Another email | Somebody asks Supabase directly to change an account’s email. We have no screen for it | The email of a BellReply account can’t be changed | “Nothing was changed.” No button |
| Bot ready | The first time a bot has learned something (a page, a PDF or an answer) and no run is going | Your bot is ready | “The bot of {business} has read {n} pages of your website. Try asking it a question.” Without pages: “has learned what you added”. The button is “Try your bot” |
| Bot live | The button is first seen on the website. If the bot has learned nothing yet, the email waits until it has | Your bot is live | “The chat button is on your website. Visitors can now chat with the bot of {business}.” After another website address no second one comes |
| New enquiry | A new enquiry is saved. At most 5 a day (India time) for each bot. Starter and Growth only | You have a new enquiry | “A visitor left their details in the chat on your website.” The fifth adds: “We send at most 5 of these emails a day, so more enquiries may be waiting.” No name, phone, email or question of the visitor. The button is “Open Enquiries” |
| Visitor wants to talk | Handover saved | A visitor wants to talk to you | Their message and contact, the chat summary |
| 80% used | Crossing 80%, once in a month of messages | You’re running low on messages | How many are used (it can be more than 80% by then), the plan, the day new ones come, and that visitors see the contact buttons when none are left, if the owner added a WhatsApp number or email in “Your bot”. The button is “Open Plan and billing” |
| 100% used | Crossing 100%, once in a month of messages | This month’s messages are used up | Visitors now see the contact buttons, if the owner added a WhatsApp number or email in “Your bot”, and the day the bot answers again. The button is “Open Plan and billing” |
| Payment failed | Once for each failed payment | Your payment didn’t go through | The plan stays until {date}, and then becomes Free. The button is “Update payment” |
| Old chats | Once after a change of plan, only when there are chats that the new plan would delete now or within 30 days | Some of your old chats will be deleted | From which day, that chats can’t be downloaded, and that enquiries stay. The button is “Open Plan and billing”. It doesn’t say that the plan is smaller: from Growth to Free and then up to Starter, it comes too |
| Daily summary | 9 AM, opt-in | Yesterday on {business name} | Chats, enquiries, couldn’t-answer count |
| Card problem | Dodo says the card will fail next time | Your card needs an update | Update card before {date} |
| Account deleted | The owner deleted the account, once each time | Your account will be deleted | “Your BellReply account will be deleted after 8 January. If this wasn’t you, sign in and press Keep my account.” The button is “Open BellReply” |

There is no email when a bot is very busy: over 30 messages a minute for one bot, visitors read “You’re sending messages quickly. Please wait a moment.”

An enquiry gives at most one email per chat: when the visitor sends the form again, no second one comes. Handover emails (phase 7) will do the same.

The operator gets an email of his own each morning, with numbers only: docs/02, “Scheduled jobs”.

On the Free plan only sign-in, bot ready, bot live, usage and account emails are sent; new enquiry, visitor wants to talk and the daily summary need Starter (`plans.has_alerts`). Free owners still see enquiries and handovers in the dashboard. Reports on Free shows the screen with a short “Available on Starter” note (`plans.has_insights`), and “Powered by BellReply” can be removed on Starter and Growth (`plans.show_powered_by`).

## Home screen

In order from the top:

1. At most one banner about the plan, the most urgent (payment failed, messages used up, old chats will go, a free offer ends, 80% used), as on every screen of the menu.
2. The business’s name, and “Live” once a visitor’s browser has shown the button.
3. The card about learning, only while the bot learns, couldn’t, or was never asked to. It has the screen’s one filled button.
4. Not live yet: **First steps**, four rows, each leading to its screen. Not on a website where our button can’t work.
5. Live: **Last 7 days**, with chats, enquiries and “couldn’t answer”. Below it the newest question it couldn’t answer, with “Add an answer”. If there is nothing at all: “No chats in the last 7 days.”
6. The messages left this month.

| First step | Its tick comes from |
| --- | --- |
| “40 pages learned” (before: “Learn your website”) | A learned page, PDF or answer, and no run that is going. Pages over the plan are named below it |
| “Ask it 5 questions” | 5 questions in the owner’s own try-outs, also in the preview of Look. Try-outs go with the old chats (Free: after 14 days), and then the tick goes too |
| “Add your WhatsApp or email” | One of them is saved in “How your bot answers”. While both are missing, a live Home reminds of it too |
| “Add it to your website” | The button was seen. Then the bot is live and the steps go |

**The numbers are what the owner can count in the lists.** The 7 days are today and the 6 days before, from midnight in India. Chats: by the time of the last message, as the list shows it, without chats where nobody asked anything or left their details. “Couldn’t answer”: the chats that the choice of that name shows, so a chat with two such questions counts once. Enquiries: by their date. The owner’s own try-outs never count. They load when Home opens and when the owner comes back to the tab.

**When the AI failed**, or its free amount for the day was used up, a yellow box says how many visitors’ questions got no answer because of it in the last 24 hours, and that visitors see the contact buttons then, or that a number is missing.

A question goes from Home once an answer with the same question is saved. Numbers and emails are taken out of it, as in Chats.

## What we measure

Product events go to the `product_events` table (no third-party analytics at launch). The first six exist from phase 3, each once: `signed_up` for an account, the others for a bot.

| Event | When | Used for |
| --- | --- | --- |
| `signed_up` | Account created: with an email that is when the sign-in link is asked for, also when nobody ever taps it, because Supabase makes the user then. With Google it is the sign-in itself. Who really came in has `last_sign_in_at` in `auth.users` | Funnel start |
| `bot_created` | Setup step 1 done | Funnel |
| `learning_done` | First learning finished | Funnel, time to learn |
| `preview_question` | Owner asks in the preview | Trust moment |
| `bot_live` | First seen on the website | Activation |
| `first_visitor_message` | First real visitor message | Activation |
| `lead_captured` | Lead saved | Value |
| `handover` | Visitor asks for the business | Value |
| `plan_upgraded`, `plan_cancelled` | Webhook | Revenue |

The launch goals: half of sign-ups reach `bot_live` within a day, and three in four live bots answer at least 70% of questions without “Couldn’t answer”.

## Out of scope at launch

- Taking actions: order status, COD confirmation, returns, bookings (phase 9).
- Team members with separate logins and roles.
- Shopify App Store listing and Shopify billing (script tag steps on Shopify are fine).
- WhatsApp Business API sending, SMS, voice.
- Live chat where the owner types back inside the widget.
- Languages other than English, Hindi and Tamil.
- Images in chat, file uploads by visitors.
- A public API for owners, webhooks to owners, Zapier.
- Custom domains for the widget, white-labelling beyond removing “Powered by”.
- Mobile apps for owners (the dashboard works on a phone browser).

## Open and assumed

- Prices and message limits: confirmed for now by Balaji on 25 Dec 2026 (`docs/decisions/product.md`).
- Answer limits and “manual learn again once an hour” are new here.
- “Powered by BellReply” removal on Starter and Growth follows the plans table in the database doc.
- Known gap: a website address in Hindi, Tamil or another Indian script shows as `xn--…` on our screens, as browsers send it. It works. Turning it back into letters needs a decoder or a package.
- The colour isn’t taken from the business’s logo for now (Balaji, 24 Dec 2026): tapping one takes 2 seconds.
