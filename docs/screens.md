# BellReply screens (64)

Build notes for each screen in the prototype. Routes follow [01-product.md](01-product.md) and column names follow [03-database.md](03-database.md); the route labels inside the prototype are older.

## Website and help pages

### Landing page
- Route: /
- Phase: 1 · Build plan phase 8
- Features: #1 Sign up and create a bot, #15 Polish for production
- Shows: “Turn website visitors into customers”, next to an example chat that plays once; three steps; three reasons why BellReply is the best choice; the languages, with two example answers; the step from Free to Starter; the questions, also who has to wait and use outside India; the button again. There is no section about what it doesn’t do: limits stand in the questions.
- Main action: Get a free account, to `/signup`, and next to it “We email you when you can start. It can take some days.” While sign-up is closed (`NEXT_PUBLIC_BY_INVITATION`) “Ask for an invitation”, to the same page, which then says how.
- Data: Static page, without the database. Plans and prices come from `packages/shared/src/plans.ts`; a test compares them with the rows of the plans table.
- Rules: No made-up numbers or customer quotes. The example chat (`components/ExampleChat.tsx`) copies our real window in Classic, says that the business is made up, and nothing in it can be pressed. A change of the window’s look changes it too. Motion is only opacity and transform, in `globals.css`: the headline never moves, and with “reduce motion” or without scripts everything shows at once. Indian price format. Works at 320px wide. The bar on top (`SiteHeader.tsx`) is the same on `/`, `/pricing`, `/help`, `/privacy`, `/terms` and `/bot`, and stays there while scrolling: logo, How it works, Why BellReply, Prices, Help, Sign in, light and dark, and the account button. Below 1,120px wide there are only the logo, light and dark, and Menu, which opens the rest, also without scripts. It closes after a tap on a link or beside it, and with Escape. In the bar a button changes between light and dark (`ThemeSwitch.tsx`, `public/theme.js`): one tap, kept on the device, and every page of the dashboard follows. Sign-in, sign-up and Settings have the same button. Nothing chosen: like the device.

### Pricing
- Route: /pricing
- Phase: 1 · Build plan phase 8
- Features: #8 Plans and usage limits, #9 Billing
- Shows: 3 plans side by side, a full comparison, and common billing questions.
- Main action: Start free (or Choose Starter / Growth)
- Data: plans table (price_inr_paise, messages_per_month, max_bots, max_pages, history_days).
- Rules: Starter is highlighted as the most picked plan. GST wording still to confirm with Dodo.

### Help centre
- Route: /help
- Phase: 1 · plans/polish.md, part 4
- Features: #3 Add to your website, #15 Polish for production
- Shows: Seven questions, closed at first; a tap opens the answer: how to add the chat, an answer is wrong, my website has changed, why “I’m not sure”, the chat isn’t there, take the chat away, I can’t sign in. Below: “Still stuck? Write to us” with our email, and “Write on WhatsApp” only when `NEXT_PUBLIC_FEEDBACK_WHATSAPP` is set.
- Main action: None (reading page). At the end “Go to Home”, or “Go to the first page” for somebody who isn’t signed in
- Data: None. Static page, open to everybody.
- Rules: Reached from the first page, sign-in, sign-up, Settings, the waiting screen, “Page not found” and the error page. We promise no answering time. It names buttons and screens as they are called; a test compares them. Change an answer together with the screen it describes. Guides with pictures and a search can come in phase 8.

### Help guide: add to Shopify
- Route: /help/shopify
- Phase: 1 · Build plan phase 8
- Features: #3 Add to your website, #15 Polish for production
- Shows: 4 numbered steps with a screenshot each, and a 1-minute video.
- Main action: Copy code
- Data: The owner’s code is shown only when signed in; signed out it says where to find it.
- Rules: Video is phase 2 polish. Screenshots must match the current Shopify admin.

### Privacy, terms, refunds, data addendum
- Route: /privacy (and /terms, /refunds, /dpa)
- Phase: 1 · `/privacy` and `/terms` in build plan phase 6, the other two in phase 8
- Features: #10 Security
- Shows: One layout for the legal pages, with links between them. Today Privacy and Terms, open to everybody. Privacy speaks to visitors first, then to owners: what we keep, for how long (14, 90 or 365 days, 30 more after a smaller plan, 14 in backups), that an AI at Cloudflare answers, that we read chats in the beta, and which companies help us. It also says what a visitor under 18 should do, how to see, correct or delete data, and where to complain. For owners also the answers of the welcome page, each yes with its words, and how long we keep somebody who waits. Terms have the rules for owners, that they agree with a tick on the welcome page, that we let businesses in one after the other, what we do with their visitors’ data, what we answer for (without an amount), and the law and courts (India, Chennai). Both name who runs BellReply, and say they are for the beta.
- Main action: None (reading page)
- Data: Static pages.
- Rules: Needed before taking payments (feature doc). The text is complete. It comes from what the code does and from our own reading of the law ([legal-sources.md](legal-sources.md)); no lawyer has read it (decided 26 Dec 2026). Change the words and the date in `LegalPage.tsx` together with the code they describe. Other words in the Terms also need a new `termsVersion` (`packages/shared/src/yes-words.ts`); a test asks for it.

### Page not found
- Route: any unknown path
- Phase: 1 · plans/polish.md, part 4
- Features: #15 Polish for production
- Shows: “This page doesn’t exist”, “Maybe the address has a typing mistake, or the page has moved.”
- Main action: Go to Home when signed in, else Go to the first page. Then Sign in (only when signed out) and Help
- Data: None. Whether somebody is signed in it reads from the cookie of the sign-in, without asking anybody. When that sign-in is over, Home leads to the sign-in page.

### Error page
- Route: in place of any screen that breaks (`app/error.tsx`; `app/global-error.tsx` when even the frame around all pages breaks)
- Phase: 1 · plans/polish.md, part 4
- Features: #15 Polish for production
- Shows: “This page didn’t load”, “It’s our mistake, not yours.”
- Main action: Try again. Then Go to Home (or Go to the first page) and Help
- Data: None. It loads nothing and knows nothing of the owner, because it must work when the rest doesn’t.
- Rules: Try again loads the whole page, never by itself. All its ways out are plain links, which load the next page anew. When only something on a screen can’t load, that screen says so itself, as before.

## Sign up and sign in

### Sign up
- Route: /signup
- Phase: 1 · plans/sign-up-and-welcome.md
- Features: #1 Sign up and create a bot
- Shows: “Make your account”, “Free. We let businesses in one after the other.” Google button; under “or” the email and “Send me the link”. “Have an account? Sign in”.
- Main action: Continue with Google
- Data: Supabase Auth (Google, or an emailed link). The account row is made with the sign-in.
- Rules: No password here, on purpose (docs/05, “Owner sign-in”). Turnstile human check. The same words when the email has an account already: then the link signs in. While we only invite (`NEXT_PUBLIC_BY_INVITATION`): “By invitation for now”, how to ask, and no form. When only Supabase is closed, the button answers the same as at sign-in.

### Sign in
- Route: /signin
- Phase: 1 · Build plan phase 1
- Features: #1 Sign up and create a bot
- Shows: Google button; under “or” email, password, “Sign in” and “Forgot password?”; under that “No password? We’ll email you a link.” with “Send me a sign-in link”, and “New here? Make an account”. While we only invite, instead of the last: how to ask.
- Main action: Continue with Google
- Data: Supabase Auth.
- Rules: Turnstile human check for the password and for both links. Error if the email looks wrong: "Enter an email like name@business.in". Enter signs in with the password. A new email still works with Google and with the sign-in link: it makes an account. Wrong email or password: "The email or password is wrong. Try again, or get a sign-in link below." It never says which one. “Forgot password?” takes the email from the field.

### Check your email
- Route: /signin/check-email
- Phase: 1 · Build plan phase 1
- Features: #1 Sign up and create a bot
- Shows: Tells the owner a link was sent, with resend and change email. After signing up: “We’ve sent a link to (email). Tap it to go on.” After “Forgot password?”: “If there is an account for (email), we’ve sent a link there. Tap it to choose a password.”
- Main action: Open Gmail, for Gmail addresses. A web page can’t open other email apps
- Data: Supabase Auth OTP email.
- Rules: Resend is disabled for 60 seconds. Used or expired link page: "This link didn’t work. Please get a new one." with the button "Get a new link". The link opens a page with one button: “Sign in”, or “Choose a password”.

### Choose a password
- Route: /signin/password
- Phase: 1 · plans/sign-up-and-welcome.md
- Features: #1 Sign up and create a bot
- Shows: The email it is for, one field with “Show”, and “At least 10 letters or numbers. Three words are easy to remember.”
- Main action: Save password
- Data: Supabase Auth, and the public list of stolen passwords (5 letters of a scrambled form).
- Rules: Opens after the first link of a new owner without a password, and after every link for a password. Not after Google. “Not now, I’ll use a link” goes on. Stolen: “Many people use this password, and it was stolen from another website. Please choose another one.” When the list doesn’t answer, it saves. A new owner goes on to the welcome page; everybody else reads that the other devices are signed out within an hour. Signed out: goes to Sign in. More than a day after signing in: “This took too long”, and get a new link.

### Welcome
- Route: /app/welcome
- Phase: 1 · plans/sign-up-and-welcome.md
- Features: #1 Sign up and create a bot
- Shows: “Welcome! Three quick questions”: your website with “I don’t have one yet”, kind of business, how did you hear of us. Then the box for the Terms, and under “News, only if you like” one box for email and one for WhatsApp. After the WhatsApp tick a field for the number: “Your visitors don’t see it.” Then a link to Privacy, and at the bottom the email the owner is signed in with, and Sign out everywhere.
- Main action: Go on
- Data: `POST /api/welcome`. OwnerGate reads accounts (let_in_at), welcome_answers and owner_yeses.
- Rules: Every owner sees it once, before every other screen, also Settings. With a bot it says “Two quick questions” and doesn’t ask for the website. No box is ticked at the start. All errors show at once, each at its field, and the first one gets the focus. Nothing typed is lost when saving fails. Terms and Privacy open in a new tab. When we can’t read where the owner is, the screen is the same “We couldn’t load your account” as for every other failed read.

### Waiting to be let in
- Route: every address under /app, but not /app/settings
- Phase: 1 · plans/sign-up-and-welcome.md
- Features: #1 Sign up and create a bot
- Shows: Normal: “Your account is ready. Now it’s our turn.” Clinic or school: “We can’t take clinics, schools and coaching centres yet.” No website: “BellReply works on a website. When you have one, type it here.” No menu.
- Main action: Change my answers (filled only when the website is missing)
- Data: `PUT /api/welcome` for changed answers.
- Rules: “Change my answers” has the three questions with the answers filled in, and doesn’t ask for the Terms and news again. A clinic without a website reads the words for clinics. The other buttons are Settings, Help and Sign out everywhere. In Settings the card Plan and billing is hidden, because the plan opens only for owners who are in.

## Setup: 3 steps to a live bot

### Setup step 1: your website
- Route: /app/setup?step=website
- Phase: 1 · Build plan phase 2
- Features: #1 Sign up and create a bot, #2 Teach the bot
- Shows: The website address, filled in from the welcome page, and one box to tick, always empty: “This is my website, or I’m allowed to use it for my bot.” Below, a link to Settings, which email is signed in, and Sign out everywhere. On top “Step 1 of 3”, as the next screens have it.
- Main action: Start learning
- Data: Creates bots row and a learn job (jobs table).
- Rules: Nothing starts before the box is ticked; pressing without it says why. Accept "priyasarees.in" without https. Google Sites and free Wix addresses are refused at once, with the reason: our chat button can’t be put there. The bot is saved at once; the learning worker checks whether the website opens.

### Setup step 1: website not found
- Route: /app/setup/reading (error), and the same card on Home and What it knows
- Phase: 1 · Build plan phase 2
- Features: #1 Sign up and create a bot, #15 Polish for production
- Shows: What went wrong and the ways forward: Try again, Change the address, and Add an answer (not for Google Sites or free Wix, where our chat button can’t be put).
- Main action: Try again
- Data: The bot is saved. jobs (error, error_detail).
- Rules: Never show error codes. Change the address asks the box again. A bot made before we asked shows its website and the box once, above Start learning, Try again or Learn again; what it knows stays. After a save that failed, typing another address takes the tick away. Change the address shows only while no page is learned, also after the owner removed every page. A website that refused us (`refused`) has its own words: “Your website didn’t let us in”, or “didn’t let us finish” when it read some pages, with the time from which Try again works. Before that time there is no Try again button. Some websites refuse without an answer and look like one that is down, so those words fit both. When the address opens another website and the bot knows pages, say that it can’t move yet.

### Setup step 1: reading your pages
- Route: /app/setup/reading
- Phase: 1 · Build plan phase 2
- Features: #2 Teach the bot
- Shows: Live progress of the first learn, and the 5 newest pages it learned.
- Main action: Next: make it yours. Also Try your bot, once a page is learned, and Go to Home
- Data: jobs (done, skipped, failed, total, paused_until), read every 3 seconds.
- Rules: The owner can move on while learning runs. Over the plan page limit: "We read your most important pages. 70 pages were left out, because your plan is full.", with See plans in the menu’s screens, but not during setup, because it leads out of setup. While the run waits for the website: “Your website asked us to slow down. Next try at 4:13 PM.”, in the phone’s own time, and “We’ll go on in a moment.” once that time has passed. The count stays. A run with no change for 15 minutes shows as stopped, with Try again. On a Google Sites or free Wix website there is no Next: our button can’t work there.

### Setup step 2: make it yours
- Route: /app/setup/look
- Phase: 1 · Build plan phase 4
- Features: #4 Make it yours
- Shows: On top the same card about learning as the screen before: the progress, or why it stopped, with Try again and the other ways forward. Then: business name, “How can visitors reach you?” with the WhatsApp number and the business email, colour, and the same live preview as in Your bot, Look, in which the owner can ask something once the bot has learned.
- Main action: Next: add to your website
- Data: bots (name, store_name, look, and of the rules the number and the email), jobs (as on the screen before), the rest as in Your bot, Look. The colour is teal until the owner taps another; it isn’t taken from the site logo.
- Rules: The business name is filled in. The number and the email are always empty for a new bot: visitors see them, so the number from the welcome page is never used, and the sign-in email only with a tap on “Use …”. Neither must be filled in. The preview stands between the boxes and Next on a phone, beside them on desktop. Next saves when something changed, in one change of the bot, so never only a part of it, and goes on only when that worked; an error stays here with what was typed. “Later” goes on without saving, and under it stands “You can change this later in Your bot. There you can also choose a design, a logo and the first words.” The bot’s name isn’t shown: it becomes the business’s name with “ Help”, unless the owner chose another one in Look. What the form doesn’t show stays as it is saved. Learning can find the business’s name while the form is open: the name shows by itself, but not in a box that the owner is in, and a name that the owner typed stays and wins over it. We know a name as ours when both names were still made from the website’s address, or the address itself changed, the bot’s name is now the business’s name with “ Help”, and nothing else is new. Any other name that is new on both sides is somebody else’s work, as in Look; a number or email typed here stays then too. When the card changes its height above what the owner sees, the page moves along, so nothing jumps. Opened long after setup, it works the same.

### Setup step 3: who takes care of your website?
- Route: /app/setup/install
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website
- Shows: First only the question “Who takes care of your website?”, with nothing chosen. “Somebody else”: Send on WhatsApp and Send by email. “I do it myself”: the line with its copy button, three tabs (Shopify, WordPress, Other) with numbered steps, and if we have seen the button. Below both, the website addresses.
- Main action: Send on WhatsApp, or Copy the line
- Data: bots.public_key, bots.allowed_domains, bots.last_seen_at. The line’s address is the setting NEXT_PUBLIC_CHAT_URL.
- Rules: An owner who sends the message doesn’t read “We haven’t seen your button yet” in setup; once the button was seen, everybody reads Live. The line is the same for every kind of website. One thing can be added by hand, for a website that has something of its own in our corner, like a WhatsApp button: `data-bottom="96"` lifts our button, its note and, on a computer, the open window 96 pixels above the bottom edge. From 0 to 200, whole numbers only; anything else counts as not given, and then it is 20. On a very low screen, like a small phone held sideways, a high number counts for less, so that the button never leaves the screen. One number counts for phones and computers. A phone’s safe area comes on top of it, and the full-screen window on a phone stays as it is. 96 clears a button of 60 pixels that sits 24 from the edge, and a bar of 64. Only the message for the developer names it. "I’ll do it later" goes to Home; after “Somebody else”, and once the bot is live, it is "Go to Home". When the browser refuses to copy, the line is selected and we say so. Later: guess the kind of website and open its tab first.

### Setup step 3: Shopify steps
- Route: /app/setup/install, “I do it myself”, tab Shopify
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website
- Shows: 5 numbered steps: Online Store and Themes, the three dots and Edit code, theme.liquid, just above </body>, Save.
- Main action: Copy the line
- Data: bots.public_key in the line.
- Rules: Also says the way in the Shopify app on a phone, that a paid theme must be bought first, and that the button doesn’t show on Shopify’s payment pages.

### Setup step 3: WordPress steps
- Route: /app/setup/install, “I do it myself”, tab WordPress
- Phase: 1 · Build plan phase 3; our own plugin in phase 6
- Features: #3 Add to your website
- Shows: 5 numbered steps with the free plugin WPCode: Plugins and Add Plugin, install and activate, Code Snippets and Header & Footer, the box Footer, Save Changes.
- Main action: Copy the line
- Data: bots.public_key in the line.
- Rules: Says "Can’t change the box? Ask the person who manages your website." (WPCode shows "read-only" to users without full rights), and that WordPress.com needs a plan with plugins. Why WPCode: docs/07, "WooCommerce". In phase 6 our own plugin takes its place and only asks for the key.

### Setup step 3: any website
- Route: /app/setup/install, “I do it myself”, tab Other
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website
- Shows: 4 general steps, and where it works and where it doesn’t: Wix, Squarespace, Webflow, GoDaddy, Google Sites, Instagram and others, and websites with strict safety rules.
- Main action: Copy the line
- Data: bots.public_key.
- Rules: The line is the same for every website.

### Email the steps to my developer
- Route: /app/setup/install and /app/bot/install (two buttons)
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website
- Shows: After “Somebody else”: "Send them the steps", with Send on WhatsApp and Send by email.
- Main action: Opens the owner’s own WhatsApp or email app with the message filled in.
- Data: We send nothing and keep nothing.
- Rules: The message has the line, the place for Shopify and WordPress, the website addresses, and what a website with its own Content-Security-Policy must allow: our chat address in script-src, connect-src and frame-src, and the nonce on our line if the website works with one. Nothing for img-src: the logo is inside our own window. It also names `data-bottom`, for a corner that is taken.

## Home

### Home: first steps
- Route: /app
- Phase: 1 · Polish phase
- Features: #1 Sign up and create a bot, #3 Add to your website
- Shows: The business’s name, then “First steps”: pages learned, Ask it 5 questions, Add your WhatsApp or email, Add it to your website. Each has a tick or an empty circle. The card about learning stands above while the bot learns or couldn’t. Messages left below.
- Main action: The next step without a tick. No button is filled but the one in the card about learning
- Data: One question to bots (last_seen_at, rules) with its sources (is anything learned) and the owner’s try-outs (conversations, is_preview), every 5 seconds while somebody looks at the tab, until it is live. jobs and sources for the card.
- Rules: Changes to the live Home by itself within 1 minute of the first widget load from an allowed website. No steps on a Google Sites or free Wix website. What each tick means: [01-product.md](01-product.md#home-screen).

### Home: live
- Route: /app
- Phase: 1 · Polish phase
- Features: #1 Sign up and create a bot, #6 Chats, #8 Plans and usage limits
- Shows: The business’s name with “Live”, the last 7 days (chats, enquiries, couldn’t answer), the newest question it couldn’t answer, messages left. A yellow box when the AI failed in the last 24 hours. “Add your WhatsApp or email” while visitors can’t reach the owner.
- Main action: Add an answer. It opens the box with the question filled in
- Data: Counts of conversations, leads and messages (outcome ai_unavailable), the newest 5 chats with an unanswered question, the newest 100 answers. All with the owner’s own sign-in, each time Home opens or the owner comes back to the tab.
- Rules: The numbers are the same as in Chats and Enquiries: [01-product.md](01-product.md#home-screen). Nothing in 7 days: “No chats in the last 7 days.” Once the box for an answer was open, that question stays until the owner leaves Home. When it can’t load, no number shows, only Try again. On a phone the menu sits at the bottom; on a computer on the left, where “Close menu” leaves only its icons and “Open menu” brings the words back. The browser remembers it. On every screen with the menu there is a round button with the first letter of the owner’s email, at the top right on a phone and at the end of the menu on a computer. It opens the email, Settings, Plan and billing (not while waiting), Help and Sign out everywhere. Each screen has its own title in the browser’s tab, like “Chats · BellReply”.

### Home: 80% of messages used
- Route: /app
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits
- Shows: An amber banner above every dashboard page: "You’re running low on messages", "20 of 100 left this month. New messages on 14 Jan."
- Main action: See plans
- Data: my_plan (used, msg_limit, resets_on). Asked when the dashboard opens, every minute while somebody looks, and when they come back to the tab.
- Rules: From 80% on. Only one banner at a time: payment failed, messages used up, old chats will be deleted, a free offer ends, 80% used. If it can’t load, there is no banner and the screen works as before. The email can come later on a quiet day.

### Home: messages used up
- Route: /app
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits
- Shows: A red banner: "This month’s messages are used up", "Your bot can’t answer until 14 Jan. Visitors see your contact buttons, if you added a WhatsApp number or email in ‘Your bot’."
- Main action: See plans
- Data: my_plan.
- Rules: The chat window shows contact options only (see "Messages used up" chat screen). No extra charges.

### Home: payment failed
- Route: /app
- Phase: 1 · Build plan phase 5
- Features: #9 Billing
- Shows: A red banner: "Your payment didn’t go through", "Your plan stays until 17 Jan."
- Main action: Update payment. It opens Dodo’s page with the bills and the payment method. On Plan and billing the button stands below, with Cancel it and choose again
- Data: my_plan (is_unpaid, ends_at).
- Rules: After 3 days the account moves to Free; we look once each night. The bot keeps what it knows, and old chats stay 30 more days after our email.

### Banner: a free offer ends
- Route: every screen of the menu
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits
- Shows: An amber banner: "Your free Growth plan ends on 1 May", "After that you’re on the Free plan. Your bot keeps what it has learned."
- Main action: See plans
- Data: my_plan (ends_at, ends_because).
- Rules: In the last 7 days of a free offer, until the night that ends it.

### Banner: old chats will be deleted
- Route: every screen of the menu
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits
- Shows: An amber banner: "Some of your old chats will be deleted", with the day from which chats older than the plan keeps go, that chats can’t be downloaded, and that enquiries stay.
- Main action: See plans
- Data: my_plan (chats_go_on).
- Rules: Only when there are chats that will be older than the plan keeps on that day, and only after our email went out: the 30 days start then.

### Switch website (Growth plan)
- Route: /app (menu open)
- Phase: not placed yet, needs its own plan; built or left out for good before phase 8
- Features: #8 Plans and usage limits
- Shows: The website switcher with each bot and "Add another website".
- Main action: Pick a website
- Data: bots for this account; plans.max_bots limit.
- Rules: Free and Starter see one website and an "Upgrade for 3 websites" line in place of Add.

## Chats and enquiries

### Chats
- Route: /app/chats
- Phase: 1 · Build plan phase 4
- Features: #6 Chats
- Shows: Every chat, newest first, 30 at a time: the first question, the time of the last message, and a mark for “Enquiry” or “Couldn’t answer”. A search box, and three choices: All, With an enquiry, Couldn’t answer.
- Main action: Open a chat
- Data: list_chats() (first question, last_message_at, unanswered_count, has_lead); the newest conversations.last_message_at.
- Rules: New chats appear within 5 seconds: the screen asks every 3 seconds for the time of the newest chat, not while the tab is hidden, and loads the list only when that changed. The list never moves while the owner is busy with it: scrolled down, a finger down, or anything touched in the last 2 seconds. Then a button lies over it, “2 new chats”, and pressing it goes to the top. A tap within half a second after the list moved by itself opens nothing. Older chats that were loaded stay. The search waits until the owner stops typing, and what they typed is never in the address. Back from a chat, the search, the choice, the older chats and the place are the same, until the owner leaves Chats. When a check for new ones fails, the list stays. Nothing found: “No chats found”, with Show all chats. Must stay fast at 10,000 chats.

### Chats: none yet
- Route: /app/chats
- Phase: 1 · Build plan phase 4
- Features: #6 Chats, #15 Polish for production
- Shows: Empty state with what to do next. No search box yet.
- Main action: Add to website
- Data: None.
- Rules: Every empty screen says what to do next. The first chat comes by itself.

### One chat
- Route: /app/chats/one?id=<id>, so that the page is ready-made like all others
- Phase: 1 · Build plan phase 4
- Features: #6 Chats, #7 Leads, #13 Talk to a person
- Shows: The enquiry on top, then every question and answer with its time, “From: Shipping policy” under an answer (up to 3), and “Couldn’t answer” with Add an answer where the bot didn’t know. Under every other answer “Correct this answer”, but not under a greeting, nor where our AI couldn’t answer.
- Main action: Reply on WhatsApp, or Send an email
- Data: conversations (last_message_at), messages (role, content, outcome, question_id, source_ids), sources (title), leads, plans (history_days, max_faqs).
- Rules: Owner can’t type into the chat window at launch (no live chat). All text is shown as text: bold words are bold, links can’t be tapped. New questions appear by themselves. A page or PDF that was removed has no “From:”. “Add an answer” opens the box with the question filled in, in one line and without phone numbers and emails, because its answer shows the question to others (“From: …”). A name can still be in it, so the box says: “Other visitors can see this question. Take out names and numbers.” “Correct this answer” opens the same box, or the owner’s own answer to exactly this question. It says: “Your new answer isn’t sent to the visitor in this chat. It is for the next visitors, and they can see this question. Take out names and numbers.” After saving: “Saved for the next visitors. Your bot learns it within a minute. It isn’t sent to the visitor in this chat.” Closed without saving, the text is there again until the owner leaves the chat. On a full plan the reason stands in its place, with See plans. “Delete this chat” asks first, and the enquiry stays. Then the list shows from its top, with “The chat is deleted.” Before 24 hours have passed: “You can delete this chat 24 hours after its last message.” Not there, or somebody else’s: “We couldn’t find this chat. Old chats are deleted after 14 days.”, with the plan’s number.

### Enquiries
- Route: /app/leads
- Phase: 1 · Build plan phase 4
- Features: #7 Leads
- Shows: How many there are, and 50 at a time, newest first: name or “No name”, date, phone and email, “Open chat”. A tap on the phone calls, on “WhatsApp” or the email writes. In place of “Open chat”: “The chat is deleted”. Delete, after a question.
- Main action: Download
- Data: leads (name, phone, email, consent_text, consent_at, created_at, conversation_id).
- Rules: Every 3 seconds, while the owner looks, the screen asks only for the number of enquiries and the newest consent_at, and loads the list again when that changed. As in Chats, new ones go in by themselves only while the top of the list is in view and nothing was touched for 2 seconds. Otherwise a button waits over the list: “2 new enquiries”, or “Show what changed”. A tap within half a second after the list moved does nothing, so nobody calls the wrong person. When a check or loading again fails, the list stays, and the next check tries again.
- The file: made in the browser, with all enquiries, newest first. A CSV (UTF-8 with BOM) with the date, name, phone, email, the sentence the visitor agreed to, and when. Dates are text like “24 Dec 2026 at 3:10 pm” in the owner’s time, so no program turns day and month around. A cell that begins with `=`, `+`, `-`, `@`, a tab or a new line gets a `'` in front, so nothing a stranger typed runs. After it, “Save it again” is there for phones that save only what is tapped.

### Enquiries: none yet
- Route: /app/leads
- Phase: 1 · Build plan phase 4
- Features: #7 Leads, #15 Polish for production
- Shows: Empty state.
- Main action: Enquiry settings, which leads to “Ask for name and phone” in How your bot answers (`/app/bot/rules#ask`).
- Data: None.

## Your bot

### Your bot
- Route: /app/bot
- Phase: 1 · Polish phase
- Features: #2 Teach the bot, #3 Add to your website, #4 Make it yours, #5 Bot rules
- Shows: Bot name and website, then a list: Try your bot, What it knows, How your bot answers, Look, Add to your website. Each row has a line that says what is behind it. Delete this bot below, where it is switched on.
- Main action: Open a row
- Data: bots (name, website_url).
- Rules: Each row has its screen’s own title. Every screen behind it starts with “Your bot”, the way back. Each has its own address, so the phone’s own back button works too.

### Your bot: what it knows
- Route: /app/bot/knows
- Phase: 1 · Build plan phase 2
- Features: #2 Teach the bot
- Shows: Pages, PDFs and answers with status, and Learn again.
- Main action: Add an answer
- Data: sources (type, url, title, status, status_reason, left_out), jobs, plans.
- Rules: Pages are short rows in one box: the title without the website’s own name, the address without the website, and a label only for Waiting, Skipped or Couldn’t read, with the reason. A learned page has none. 50 pages at a time. Removing a page asks first, and learning again doesn’t bring it back. Once it is being removed, the box stays until it worked or failed. Learn again only updates changed pages. Tabs: Pages, PDFs and Answers. Page, PDF and answer counts show against plan limits; after a smaller plan: "You have 500 pages, and your plan has room for 50. Your bot keeps what it has learned." A page we couldn’t read, or that the website closes to us, has Add an answer. Answer statuses: Waiting, Learned, Not learned, and Not updated (the old text is still used), with the reason and Try again. Newest answers first. When a note to a chatbot was left out of a page or PDF, a yellow box stands above that list, with Show and Hide. Show lists only those pages or PDFs, and below each what was left out, as plain text, what to do, and Add an answer with an empty box. Hide counts on this phone, until there is a new note.

### Add an answer
- Route: /app/bot/knows (dialog)
- Phase: 1 · Build plan phase 2
- Features: #2 Teach the bot, #12 Insights
- Shows: Question and answer boxes. Opened from Home, Reports or a chat with the question already filled in.
- Main action: Save answer
- Data: sources (type faq), one chunk, through the learning queue.
- Rules: Answered correctly within 1 minute of saving. Also changes an answer. Says how much is left to type near the end, and never cuts what was typed. The box stays open with the text until saving worked. A new answer that wasn’t saved comes back when the box opens again (Not now, Escape, the phone’s back gesture), until the owner leaves the screen. On a full plan no Add an answer opens the box, and the reason is shown, with See plans. After 100 saves in 24 hours: "You’ve saved many answers in the last 24 hours. Please try again later." From another screen: `/app/bot/knows#add-answer`.

### Upload a PDF
- Route: /app/bot/knows (the PDFs tab)
- Phase: 1 · Build plan phase 2
- Features: #2 Teach the bot
- Shows: The PDFs with status, how many the plan allows, and how far an upload is.
- Main action: Upload a PDF (the phone’s own file picker)
- Data: Supabase Storage for the file, sources (type pdf), plans.
- Rules: One upload at a time, up to 10 MB. It goes on while the owner looks at another tab or screen, but not when BellReply is closed. A failed upload has Try again with the same file. It stops when the PDF is removed on another phone. Statuses: Uploading (on another screen), Not finished, Waiting, Learned (also when only the first part fitted), Couldn’t read, with the reason, and Try again where it can help. On a full plan the button is off: "Your plan is full. Remove a PDF to add a new one.", with See plans. Always shown: "Once your bot has learned a PDF, we delete the file and keep only its text." Removing asks first. Only when the file is still there it says "We delete the file too."; when that fails, the owner reads that we’ll try again.

### Your bot: look
- Route: /app/bot/look
- Phase: 1 · Build plan phase 4
- Features: #4 Make it yours
- Shows: The preview, above the form on a phone and beside it on a computer: the real chat window, and under it the button, drawn with its design, colour, text and corner. Then the design: Classic, Clean, Friendly or Bold, each a small picture in the chosen colour, light or dark, with its name and one line, two in a row. Then colour (8 ready ones, or "My own colour"), logo (what visitors see now, “Choose a picture”, and “Remove” when there is one), business name, bot name, welcome words, up to 3 questions, corner, text on the button, light or dark. A picked picture is made small on the phone and sent at once. The preview shows it before Save, and Save waits until it has arrived. When it can’t be used or doesn’t arrive, a plain message stands there, with Try again where that can help, and the old logo stays.
- Main action: Save
- Data: bots (name, store_name, look), sources (is anything learned), plans.show_powered_by, plans.max_ai_a_day. The chat in the preview is a try-out, and starts anew each time.
- Rules: Reached from Your bot. The preview changes at once, and nothing is saved until Save. On a phone, scrolling on the messages goes on to the form when they are at their end. What can’t be saved yet (a text that is too long, an unfinished colour code) keeps the last good one in the preview. Questions asked in the preview count for the 24 hours, as in Try your bot, and the screen says so; a bot that has learned nothing has the preview too, and the screen says that it can’t answer yet. A wrong box says why, and the first one gets the cursor. After saving: "Saved. Your website shows it within a minute." When saving fails: "We couldn’t save this. Check your internet and try again.", and what was typed stays. When the look, or a name that the owner changed here too, was saved from somewhere else after the form opened, nothing is saved: "This was changed somewhere else", with Show what is saved now, which takes the place of what was typed. When only a name is new that the owner left alone, the form takes it over and saves the rest: learning gives a new bot the business’s real name, also while this form is open. Saved values that this screen doesn’t know stay. When the chat window isn’t there after 15 seconds: "The preview isn’t there right now", with Try again; the form still works. While something is changed: "Not saved yet. Press Save.", which stays in view with Save at the bottom of the screen. Closing or reloading the page then asks first (the browser’s own question), as in the rules. Going to another screen of BellReply doesn’t ask.

### Your bot: rules
- Route: /app/bot/rules
- Phase: 1 · Build plan phase 3
- Features: #5 Bot rules, #7 Leads, #11 Hindi and Tamil, #13 Talk to a person
- Shows: "How your bot answers": WhatsApp number, business email, how it talks, topics to avoid, what to say when it doesn’t know, "Ask for name and phone" (Only when it can’t answer, At the start, After 3 messages, Never), and the locked line "Never make up prices, stock or discounts". Later: Leave a message (phase 7), languages.
- Main action: Save
- Data: bots (rules; later languages).
- Rules: Bot answers only from the business’s information. Reached from Your bot. Saving changes only what the owner changed here; other saved rules stay, also those another tab saved meanwhile. The topics are saved as one list. A topic that is typed but not added yet is saved too. With no number and no email, it says what visitors then see. When saving fails, what was typed stays. After saving: "Saved. Visitors get the new answers within a minute." (The bot reads the rules again for each question.) While something is changed: "Not saved yet. Press Save.", which stays in view with Save at the bottom of the screen. Closing or reloading the page then asks first (the browser’s own question). Going to another screen of BellReply doesn’t ask; that is how it is now, not a decision. Languages are phase 2; Free plan sees "Upgrade to add Hindi and Tamil".

### Your bot: add to website
- Route: /app/bot/install
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website, #10 Security
- Shows: The same as setup step 3: who takes care of the website, then the message for them, or the line and the steps. Always: if we have seen the button, and website addresses.
- Main action: Send on WhatsApp, or Copy the line
- Data: bots.public_key, bots.allowed_domains, bots.last_seen_at.
- Rules: Before the first visit: "We haven’t seen your button yet", with Open my website. It changes by itself to "Live on yourshop.in". With more than one address it says "Live on your website", because we don’t note which one it was. 2 minutes after opening the screen or copying the line there is a short list to check. Website addresses: up to 3, each saved at once, typed in any form and kept as a bare name. The last one can’t be removed. After one is removed the button has to be seen again. On a Google Sites or free Wix website there are no steps: the card about learning says why, with Change the address.

### Your bot: try it
- Route: /app/bot/try
- Phase: 1 · Build plan phase 3
- Features: #2 Teach the bot, #5 Bot rules
- Shows: "Ask these 5. Is every answer right?" with five buttons: What do you offer? What are your prices? How can I contact you? Are you open on Sunday? Do you give a guarantee? Then the same chat window that visitors get, in a frame. Under it, once there is an answer: "Is the last answer wrong, or a promise you don’t make?" with Correct this answer.
- Main action: Ask a question
- Data: sources (is anything learned; the owner’s answer to this question; how many answers), bots (name, store_name, look), plans (show_powered_by, max_ai_a_day, max_faqs). The chat itself goes to the chat API as a try-out with the owner’s own sign-in.
- Rules: Works as soon as one page, PDF or answer is learned, also while the rest is still being read. Not counted for the month; it does count for the 24 hours, and the screen says so with the plan’s number (plans.max_ai_a_day). A tapped question goes into the chat, and the chat moves into view. The buttons wait while an answer is on its way. "Correct this answer" opens the box "Add an answer" with the last question filled in, or the owner’s own answer to exactly this question. After saving: "Saved. Your bot learns it within a minute. Then ask again and check the answer. If your website says something else, change it there too.", with Ask again, which begins a new chat. On a full plan the reason stands there, with See plans. Nothing learned yet: it says so, shows the card about learning with its next step, and opens by itself later. If the chat isn’t there after 15 seconds: "The chat didn’t open. Check your internet and try again." with Try again.

## Reports, plan and settings

### Reports
- Route: /app/insights
- Phase: 2 · Build plan phase 7
- Features: #12 Insights
- Shows: Chats per day, top questions, unanswered questions, enquiries and handovers, for 7 or 30 days.
- Main action: Add an answer to an unanswered question
- Data: Aggregates over conversations, messages, leads.
- Rules: Numbers match the Chats list. Free plan sees a locked card with Upgrade.

### Plan and billing
- Route: /app/plan
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits, #9 Billing
- Shows: The plan, the day of the next payment, messages left with a bar, a card for each plan with the current one marked, Bills and payment method, Cancel plan.
- Main action: Choose Starter, Choose Growth
- Data: my_plan, plans; `/api/billing/*` for each change.
- Rules: The cards show only what works today: messages a month and in 24 hours, pages, PDFs, answers, how long chats are kept, languages, "Powered by BellReply". A business with a free offer reads "You have Growth for free until 1 May" and sees no cards. In the menu this screen belongs to Settings. A paid plan raises limits within 1 minute of payment (webhook). Limits enforced on the server.
- After a change: The screen shows only what my_plan says. Until Dodo’s message has come, it asks every 5 seconds, says "One moment. We’re saving your change…", and offers no other change. After 2 minutes: "Your change is saved. It takes longer than usual to show here. You don’t need to do it again."
- Cancelled: "Your plan ends on 14 Jan", with Keep my plan. Moving down: "Your plan becomes Starter on 14 Jan", with Keep my plan. While a cancellation is planned, no other plan can be chosen; the screen says to choose Keep my plan first. When the day has passed, until the night: "Your plan has ended. You move to the Free plan within a day.", without the button.
- Payment date passed, no news yet (monthly UPI): "Your payment is being confirmed. With UPI this can take 2 to 3 days." Nothing can be changed or cancelled until Dodo’s message comes, for at most 4 days. After that the buttons are back, with "We haven’t heard about your last payment yet.", so that a lost message never locks the owner in.
- Payment failed: Update payment, and Cancel it and choose again, also when the plan has already become Free because of it. No other plan can be chosen until then. If the payment came just before the cancellation: "Your payment came after all", with the day the plan ends and Keep my plan.
- Bills and payment method: for everybody who had a paid plan at least once (my_plan, has_bills), also after it has ended.
- Who may buy: while Dodo is in test mode, only named accounts. Others see the buttons too, and read "You can’t buy a plan yet." after Continue to payment.
- While nobody can buy (`NEXT_PUBLIC_CAN_BUY=no`, production until real payments start): the cards stay to read, without Choose buttons, and "Paid plans aren’t open yet. Need more? Write to us:" with our email stands above them. A business with a free offer reads it too. The same words stand in place of every See plans: in the banners and next to each "Your plan is full".

### Upgrade: confirm and pay
- Route: /app/plan (dialog)
- Phase: 1 · Build plan phase 5
- Features: #9 Billing
- Shows: What changes, the price with GST, that it is paid each month until cancelled, then hands over to Dodo Payments’ checkout page. From Starter to Growth: the new month starts today, and what is left of the old one is taken off.
- Main action: Continue to payment
- Data: Creates a Dodo checkout session, or a payment page for the change; the result comes back by webhook.
- Rules: Payment happens on Dodo’s page. Back on BellReply (`/app/plan?paid=1`): "Confirming your payment…", then "You’re on Growth now" at the top, only when my_plan shows it. After 2 minutes: "This is taking longer than usual. Your plan changes by itself as soon as the payment is confirmed. With UPI that can take longer. You don’t need to pay again. If you didn’t pay, choose the same plan again. If that doesn’t work yet, try again in 30 minutes." The address never proves a payment; when Dodo says there that it failed: "The payment didn’t go through. You can try again." Dodo adds the owner’s email to the address, so all but `paid=1` and Dodo’s word for how it went is taken off before the app loads (`public/theme.js`).

### Cancel or move to a lower plan
- Route: /app/plan (dialog)
- Phase: 1 · Build plan phase 5
- Features: #9 Billing
- Shows: Until which day the plan stays, what changes then, what stays (the bot, what it has learned, enquiries), and that old chats go and can’t be downloaded.
- Main action: Keep my plan (cancel, or Move to Starter, is the second button)
- Data: `/api/billing/cancel`, or `/api/billing/change` for Starter; `/api/billing/keep` undoes both.
- Rules: Plan runs to the end of the paid month. One that isn’t paid ends at once. Chats that are older than the new plan keeps stay for 30 more days after our email.

### Settings
- Route: /app/settings
- Phase: 1 · Build plan phase 4
- Features: #14 Alerts, #9 Billing
- Shows: On top Plan and billing, with the plan’s name; then account, email alerts, appearance, Reports, sign out, delete account. Today: Plan and billing, the email, sign out, Password, News and offers, “Light or dark” with a button that changes it, Help with "Open Help", About BellReply with "Tell us what you think", Privacy and Terms, and at the bottom "Delete my account" (dev only). Opens without a bot and while waiting too.
- Main action: Save
- Data: accounts (name, alert_settings); owner_yeses and welcome_answers.whatsapp, changed with `POST /api/account/yes`; email from the sign-in; light or dark is kept on the device.
- Rules: Password has “Set a password” or “Change password”, with the human check: it emails a link to the screen “Choose a password”. News and offers has the two boxes of the welcome page. A tap saves at once and shows “You said yes on 3 January 2027.” A yes to WhatsApp needs a number first; a no deletes it. "Tell us what you think" opens the owner’s own WhatsApp with a short text to our number (`NEXT_PUBLIC_FEEDBACK_WHATSAPP`), and we save nothing. Without a number, or with one that isn’t only digits or starts with 0, it isn’t there. Alerts are phase 2. On a phone this page is where Reports and Plan and billing live in the menu.

### Delete a bot, delete the account
- Route: /app/bot and /app/settings (one box for both, `components/DeleteBox.tsx`)
- Phase: 1 · On dev since phase 6. On production with the second part of plans/delete-account.md
- Features: #10 Security
- Shows: What goes and when, a link to download the enquiries, what happens to a paid plan, and a field for the word “delete”.
- Main action: Keep my bot, Keep my account (deleting is the second button)
- Data: `DELETE /api/bots/:botId`, `POST /api/account/delete`.
- Rules: Opens at its title, so the words are read before the phone’s keyboard comes. Another word: “Please type the word delete.” After a bot the first setup screen says that our line in the website does nothing any more. When Dodo doesn’t answer, the box stays and says that nothing was deleted.

### Account deleted
- Route: every address under /app, for 7 days
- Phase: 1 · The same
- Features: #10 Security
- Shows: “Your account will be deleted after 8 January.” Nothing else opens, and there is no menu.
- Main action: Keep my account
- Data: accounts (deleted_at), `POST /api/account/keep`.
- Rules: The other button is Sign out everywhere. After keeping: “Your account is back”, that the bot shows again within a minute, and after a paid plan “You’re on the Free plan now”.

## Chat window (what visitors see)

### Chat button on the website
- Route: widget loader (/v1/loader.js)
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website, #4 Make it yours
- Shows: The round chat button in the chosen corner, with an optional first nudge. Its note and edges are light or dark, as the owner chose (`look.theme`). Its shape follows the design (`look.design`): Classic is a circle in the owner’s colour, Clean has the colour only as its edge, Friendly is wider, and Bold is a square with a strong line.
- Main action: Open chat
- Data: GET bot config by public key; session token after allowed-website check + Turnstile.
- Rules: 20 pixels above the bottom edge, or as `data-bottom` on our line says. Under 10 KB loader, shadow DOM so website styles can’t break it. Won’t start on a website that isn’t allowed.

### Chat open: welcome
- Route: widget iframe
- Phase: 1 · Build plan phase 3
- Features: #4 Make it yours, #10 Security
- Shows: On top, in the owner’s colour (Clean and Bold: on white or dark, with the colour in the mark and, in Bold, in a stripe): a mark with the first letters of the business, the bot’s name, and "Replies instantly". Then the welcome message, 3 suggested questions, "AI answers. Check important details with us.", a link "Privacy" that opens our privacy page in a new tab, "Powered by" on Free.
- Main action: Ask a question
- Data: bots (name, store_name, welcome, suggestions, color, theme, design).
- Rules: Full screen on phones, 376px wide on desktop. Light or dark as the owner chose; ready-made like the visitor’s phone. The four designs have the same parts in the same order, and only the styles differ. In Friendly the welcome is still the first message, drawn big in the owner’s colour, and it scrolls away with the others. "Replies instantly" goes away while the chat has a problem or the visitor is offline. The mark has two letters (Priya’s Sarees: PS), one for a name of one word, and one whole letter when it has signs, as in श्री or கோ. Letters that are too wide for it, or a phone with big text, make them smaller, never cut. A name with only a picture shows that; a name with neither shows the chat icon. It opens at the start of the welcome, however long that is; with messages, a problem or no internet it opens at the end.

### Chat: answer with its source
- Route: widget iframe
- Phase: 1 · Build plan phase 3
- Features: #5 Bot rules, #6 Chats
- Shows: The answer comes sentence by sentence, with the time and "From: page name" under it.
- Main action: Ask another question
- Data: POST message → chat API streams answer; saves messages with source_ids.
- Rules: First sentence in under 2 seconds. Max 500 characters per message, 30 turns per chat. A small time stands under each question and answer, in the visitor’s own time, with the day when it wasn’t today. A chat that goes on after a page change keeps its times. A screen reader reads a time only when the visitor goes to it.

### Chat: the bot doesn’t know
- Route: widget iframe
- Phase: 1 · Build plan phase 3
- Features: #5 Bot rules, #13 Talk to a person
- Shows: The owner’s "doesn’t know" reply and two ways to reach the business.
- Main action: Talk to us
- Data: Marks message unanswered (feeds Home and Reports).
- Rules: Never invents a price, policy or date. WhatsApp button only when the owner gave a number; else Leave a message only.

### Chat: lead form
- Route: widget iframe
- Phase: 1 · Build plan phase 4
- Features: #7 Leads
- Shows: A card among the messages: "Want us to contact you? Leave your phone number or email.", the boxes Name (optional), Phone number and Email, the sentence the visitor agrees to, and right below it Send my details and Skip. After sending, "Thank you. Priya Sarees has your details now." in its place.
- Main action: Send my details
- Data: `leadForm` from POST /api/v1/session; POST /api/v1/leads saves leads (name, phone, email, consent_text, consent_at).
- Rules: When it comes follows the owner’s choice, and Skip is always there. All rules and messages: [01-product.md](01-product.md#lead-form-in-the-chat-window). A message stands at its box, in red, and the cursor goes to the first one; what isn’t about a box stands above the sentence. Each box brings up the phone’s own keyboard and offers what the phone knows. A screen reader hears that the form came, not each box. After Skip or sending the cursor goes to the question box, on a phone to the title, so the keyboard stays down; whoever types a question meanwhile stays there. In each design the card and boxes have its corners and lines.

### Chat: talk to the business on WhatsApp
- Route: widget iframe → wa.me link
- Phase: 2 · Build plan phase 7
- Features: #13 Talk to a person
- Shows: Confirms WhatsApp is opening, with the summary that will be filled in.
- Main action: Open WhatsApp
- Data: Sets conversations.handed_over. Summary text built from the chat.
- Rules: Works on Android, iPhone and desktop (wa.me link with text).

### Chat: leave a message
- Route: widget iframe
- Phase: 2 · Build plan phase 7
- Features: #13 Talk to a person
- Shows: Short form when the owner has no WhatsApp number, or the visitor prefers it.
- Main action: Send message
- Data: handovers (channel message) + conversations.handed_over; email alert to owner within 1 minute (Starter and Growth).

### Chat: message sent
- Route: widget iframe
- Phase: 2 · Build plan phase 7
- Features: #13 Talk to a person
- Shows: Confirmation and when to expect a reply.
- Main action: Back to chat
- Data: None.

### Chat: this month’s messages used up
- Route: widget iframe
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits
- Shows: "I can’t answer right now. You can ask us directly." and the contact buttons, or "Please try again later." without them. Never an error. Words that the owner wrote for "doesn’t know" stay.
- Main action: Talk to us
- Data: Chat API returns limit_reached before calling the AI.
- Rules: Same view when the AI service is down or slow.

### Chat in Tamil
- Route: widget iframe
- Phase: 2 · Build plan phase 7
- Features: #11 Hindi and Tamil
- Shows: Replies in the visitor’s language; the window’s own words are translated too.
- Main action: Ask a question
- Data: conversations.language detected per message.
- Rules: Hinglish question gets a Hinglish or Hindi reply. Starter and Growth only.

## WordPress plugin

### WordPress plugin settings
- Route: wp-admin → Settings → BellReply
- Phase: 1 · Build plan phase 6
- Features: #3 Add to your website
- Shows: One box for the key, Save, and a status line.
- Main action: Save
- Data: Stores the key in wp_options; prints the script tag in the footer.
- Rules: The plugin asks for nothing else. Zip for the beta, WordPress.org listing at launch.

## Emails BellReply sends

### Email: sign-in link
- Route: Supabase Auth email template
- Phase: 1 · Build plan phase 1
- Features: #1 Sign up and create a bot
- Shows: One button to sign in.
- Main action: Sign in to BellReply
- Data: Supabase Auth.
- Rules: The link works once, for 1 hour.

### Email: choose a password
- Route: Supabase Auth email template “Reset password”
- Phase: 1 · plans/sign-up-and-welcome.md
- Features: #1 Sign up and create a bot
- Shows: One button. Two more emails belong to it: “Password changed”, and “Change email address”, which only says that nothing was changed.
- Main action: Choose a password
- Data: Supabase Auth.
- Rules: The link works once, for 1 hour. All texts are in packages/db/supabase/templates.

### Email: your bot is ready
- Route: transactional email
- Phase: 1 · Build plan phase 3
- Features: #2 Teach the bot
- Shows: How many pages the bot read, or that it learned what the owner added.
- Main action: Try your bot (/app/bot/try)
- Data: alerts, bots, sources.
- Rules: Once for each bot. No link to Settings, because there is nothing to turn off.

### Email: your bot is live
- Route: transactional email
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website
- Shows: That the button is on “your website”, without its address: a bot can have up to 3, and we don’t know on which one the button was seen.
- Main action: Open BellReply
- Data: alerts, bots.
- Rules: Once for each bot, also after another website address. Waits until the bot has learned something.

### Email: steps sent to your developer
- Route: transactional email
- Phase: 1 · Build plan phase 3
- Features: #3 Add to your website
- Shows: Not built: the owner sends the steps from their own WhatsApp or email, see "Email the steps to my developer".
- Main action: None

### Email: messages running low or used up
- Route: transactional email
- Phase: 1 · Build plan phase 5
- Features: #8 Plans and usage limits
- Shows: Sent at 80% and at 100%, each with its own words: how many are used, the day new messages come, and that visitors see the contact buttons if the owner added a WhatsApp number or email in “Your bot”.
- Main action: Open Plan and billing
- Data: usage, plans.
- Rules: Each sent once in a month of messages. The words of all emails: docs/01, "Emails".

### Email: new enquiry
- Route: transactional email
- Phase: 2 · Build plan phase 7
- Features: #14 Alerts
- Shows: Who, how to reach them, what they asked.
- Main action: Open chat
- Data: leads, conversations.
- Rules: Arrives within 1 minute. Never sent twice. Can be turned off in Settings.

### Email: visitor asked for the business
- Route: transactional email
- Phase: 2 · Build plan phase 7
- Features: #13 Talk to a person, #14 Alerts
- Shows: A left message or a WhatsApp handover, with the chat summary.
- Main action: Open chat
- Data: conversations.handed_over.
- Rules: Arrives within 1 minute.

### Email: daily summary
- Route: scheduled email, 9 am India time
- Phase: 2 · Build plan phase 7
- Features: #14 Alerts
- Shows: Yesterday’s chats, enquiries, handovers and questions the bot couldn’t answer.
- Main action: Add answers
- Data: Same numbers as Reports.
- Rules: Skipped on days with no chats.
