# BellReply API spec

Dec 22, 2026 · @Balaji D

Every endpoint BellReply exposes, with request and response shapes, errors and limits. Two surfaces: the public chat API on `chat.bellreply.in` (visitors, no login) and the dashboard’s server routes on `bellreply.in/api` (owners, Supabase login). Most owner reads and writes don’t need an endpoint: the dashboard talks to Supabase directly and RLS keeps each owner to their own rows (BellReply database design). Shapes are written as TypeScript types; the real source is the zod schemas in `packages/shared/src/api/`, and these types are generated from them.

## Rules for every endpoint

- JSON in and out, UTF-8, `Content-Type: application/json`, except the message stream (server-sent events) and file uploads (multipart).
- Every body is validated with its zod schema before anything else; unknown fields are rejected (only the welcome page leaves them out).
- Ids are UUIDs. Bots are addressed publicly only by `publicKey` (`pk_` + 36 hex characters), never by their UUID.
- Times are ISO 8601 in UTC (`2026-12-22T09:30:00Z`); the dashboard shows them in India time.
- Never trust `bot_id`, `account_id` or plan data sent by a browser. The chat API takes them from the signed session token; the dashboard takes them from the signed-in user.
- Every response carries `x-request-id` (a UUID); logs use the same id.
- Addresses here are the production ones. In code they come from `APP_URL` and `CHAT_URL`, so local and dev work the same way.
- Version is in the path (`/api/v1`). A breaking change means `/api/v2`, with v1 kept for at least 90 days because website pages cache the loader.

### Error shape

```ts
type ApiError = {
  error: {
    code: ErrorCode;      // stable, for code
    message: string;      // plain English, safe to show
    retryAfter?: number;  // seconds, with RATE_LIMITED
    fields?: Record<string, string>; // with VALIDATION_FAILED
  };
};
```

| Code | HTTP | When | Visitor sees |
| --- | --- | --- | --- |
| `BOT_NOT_FOUND` | 404 | Unknown, deleted or paused bot | Nothing: the button doesn’t show |
| `DOMAIN_NOT_ALLOWED` | 403 | Origin not in the bot’s website addresses | Nothing: the button doesn’t show |
| `TURNSTILE_FAILED` | 403 | Bot check failed | “We couldn’t start the chat. Please try again.” |
| `SESSION_EXPIRED` | 401 | Token missing, bad or older than 30 minutes | Nothing: the window gets a new session and resends once |
| `RATE_LIMITED` | 429 | Over a rate limit | “You’re sending messages quickly. Please wait a moment.” |
| `MESSAGE_TOO_LONG` | 413 | Over 500 characters | Counter turns red; Send is disabled before this happens |
| `CHAT_TOO_LONG` | 409 | 30 visitor messages in one chat | “This chat is full. Start a new chat to keep going.” |
| `VALIDATION_FAILED` | 400 | Body doesn’t match the schema | Field message, for example “Enter all digits. Outside India, start with + and your country code.” |
| `UNAUTHORIZED` | 401 | Dashboard route without a valid login | Redirect to sign-in |
| `FORBIDDEN` | 403 | Signed in but not the owner, or the plan doesn’t allow it | “This needs the Starter plan” (with Upgrade) |
| `NOT_FOUND` | 404 | Dashboard route: no such bot or page, or it belongs to another owner | “We couldn’t find that. Please open the page again.” (for a bot: “We couldn’t find your bot.”) |
| `LIMIT_REACHED` | 409 | A plan limit on pages, PDFs, FAQs or bots | Plain limit message, with Upgrade from phase 5. For answers: “Your plan is full. Remove an answer to add a new one.” |
| `CANT_BUY_YET` | 403 | Buying while the account isn’t on our list, during a free offer, or while Dodo isn’t set up | “You can’t buy a plan yet.” |
| `ACCOUNT_DELETED` | 403 | Any dashboard route but deleting and keeping, for an account that its owner deleted | “This account will be deleted. To keep it, open BellReply again.” |
| `WAITING` | 403 | Making a bot or buying a plan before we let the owner in | “Your place isn’t ready yet. You get an email when you can start.” |
| `TOO_LATE` | 409 | Keeping a deleted account after its 7 days | “The 7 days are over, so you can’t keep this account any more.” |
| `HAS_PLAN` | 409 | Buying a plan while one runs, isn’t paid, or is being paid, or the plan the owner has already | “You already have a plan. Open Plan and billing again.” |
| `PLAN_CLOSED` | 409 | The plan can’t change now: a payment is open or on its way, or the plan ends or has ended | What to do first, below |
| `PAYMENTS_DOWN` | 502 | Dodo refused or didn’t answer. Also cancelling, undoing and bills while Dodo isn’t set up: “That doesn’t work right now. Please try again later.” | “We couldn’t open the payment page. Please try again.” For cancelling and undoing: “That didn’t work. Please try again.” |
| `NOT_CONFIRMED` | 403 | The owner hasn’t said yet that we may use this website | “We have a new question about your website. Please open this page again.” Our own screens ask first, so only a page opened before we asked shows it |
| `JOB_RUNNING` | 409 | The bot is learning now | “Your bot is still learning. Please wait until it’s done.” |
| `HAS_PAGES` | 409 | Changing the address after a page was learned | “Your bot has already learned this website, so its address can’t change.” |
| `TOO_SOON` | 429 | Learning again within an hour of a run that worked or that the website refused, or an 11th run in 24 hours. For PDFs and answers: more than the day’s number | “Please try later. Your bot can learn once an hour, and 10 times a day.” PDFs and answers have their own words, below. For the form in the chat: “We can’t take your details right now. Please try again later.” |
| `INTERNAL` | 500 | Anything else | “Something went wrong. Please try again.” |

The chat window never shows an error for AI trouble or a used-up message limit: those come back as fallbacks inside a normal reply (below).

## Chat API (chat.bellreply.in)

Served by `workers/chat-api` with Hono. The chat window page and the API share one origin, so the API sends no CORS headers except on the config endpoint, which the loader calls from the business’s page. Every answer of the Worker has `X-Content-Type-Options: nosniff` and `Strict-Transport-Security: max-age=31536000`.

| Method and path | Purpose | Auth |
| --- | --- | --- |
| `GET /v1/loader.js` | The widget loader | None |
| `GET /w/:publicKey` | The chat window page (iframe) | None, CSP limits where it can be shown |
| `GET /api/v1/config/:publicKey` | Bot look and welcome text | None, Origin checked |
| `GET /logo/:bot/:file` | The bot’s logo | None |
| `POST /api/v1/session` | Start or resume a chat | Turnstile token |
| `POST /api/v1/messages` | Send a message, stream the answer | Session token |
| `POST /api/v1/leads` | Save the lead form | Session token |
| `POST /api/v1/handover` | Talk to the business | Session token |
| `GET /api/v1/health` | Uptime check | None |

### GET /v1/loader.js

Static file, under 10 KB gzipped, `Cache-Control: public, max-age=300` (`workers/chat-api/_headers`). Cloudflare sends it, and `/window/window.js` and `/window/window.css`, without starting the Worker, so they are free. The files belong to a version of the chat Worker: rolling that back brings the old button back too (docs/07), and browsers have it within 5 minutes. The script reads `data-bot` from its own tag; missing or malformed means it does nothing and logs one console warning. When the config doesn’t come (no answer, or a 5xx), it asks once more after 3 seconds. A 403 or 404 it never asks again, but a browser hides our 403 from a website that isn’t in the list (no CORS), so there it looks like no answer.

Optional tag attributes: `data-position='left|right'` (overrides the bot setting), `data-open='true'` (opens on load, for a contact page, without taking the cursor; not on a small screen, where it would cover the page, and not again in the same visit after the visitor closed it), `data-bottom='0'` to `'200'` (how many pixels the button sits above the bottom edge, 20 without it; whole numbers only, anything else counts as not given; docs/screens.md, “Setup step 3”). Nothing else is configurable from the tag, so owners don’t need to edit code after install.

### GET /w/:publicKey

Returns the chat window HTML. Headers: `Content-Security-Policy: frame-ancestors https://<each allowed domain> https://www.<each allowed domain>; default-src 'none'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin`. The address of the logos joins `img-src` in phase 4. No inline script or style runs. The page holds only the bot’s key, the Turnstile site key, the address of our privacy page (`APP_URL` and `/privacy`) and whether it is a preview, in `<div id="app" data-key data-turnstile data-privacy data-preview>`; `/window/window.js` and `/window/window.css` do the rest. Unknown or paused bot: 404 with an empty page. When something fails it is a line of plain text, because the visitor would read it. The dashboard preview uses `/w/:publicKey?preview=1`, which only `https://bellreply.in` may show, and never counts messages (preview questions go through the same API with `preview: true` on the session, see below).

### GET /api/v1/config/:publicKey

```ts
type BotConfig = {
  publicKey: string;
  name: string;                 // shown in the window header
  storeName: string;            // its first letters are the round mark in the window header; used in the consent line
  language: 'en' | 'auto';      // 'auto' = match the visitor, when the plan has more than English
  look: {
    color: string;              // #RRGGBB
    position: 'left' | 'right';
    logoUrl: string | null;     // /logo/<bot>/<random>.png on this server
    buttonText: string | null;  // null = icon only
    theme: 'auto' | 'light' | 'dark'; // auto = like the visitor’s phone, also while the chat is open
    design: 'classic' | 'clean' | 'friendly' | 'bold'; // how the button and the window are drawn
  };
  welcome: string;              // max 200 chars
  suggestedQuestions: string[]; // up to 3
  showPoweredBy: boolean;       // “Powered by BellReply”, from the plan
  turnstileSiteKey: string;
  status: 'ready' | 'learning'; // 'learning' still shows, answers may be thin
};
```

The shapes are in `packages/shared/src/schemas/chat.ts`. When the form for a name and phone shows is not here: it comes with the pass (`leadForm` in `POST /api/v1/session`).

`Access-Control-Allow-Origin` is set to the request Origin only when that Origin is allowed; otherwise 403 `DOMAIN_NOT_ALLOWED`. The Origin must be exactly `https://` and one of the bot’s websites or its `www.` form, without a port. Saved at the edge per `publicKey` and Origin with Cloudflare’s Cache API (not “Workers Cache”, which would make our free files count as requests). A saved answer counts for 60 seconds, and the browser keeps it only for the seconds that are left. Refusals are saved only at the edge, so a website the owner just added waits a minute at most. A look stays at the edge for an hour: when the database is down, or somebody asks too often, we send the old one, because the button must not disappear (`saved_old` in the log). The Cache API does nothing on `*.workers.dev`. Side effect, after the answer is sent: `mark_bot_seen`, only for an allowed website and only when the answer wasn’t a saved one (this is how “Your bot is live” appears in the dashboard). Contact details themselves (phone, email) are not in the config; the window only learns them with a `fallback`, so scrapers can’t harvest them from a public GET.

### GET /logo/:bot/:file

The logo that `look.logoUrl` names, from the closed bucket `logos`. The path must be exactly `/logo/<uuid>/<uuid>.png` (`packages/shared/src/logo.ts`), or nothing is asked. A name is never used for another picture, so browsers keep it for a year (`immutable`), and Cloudflare keeps a copy in each of its places: Supabase is asked once per place, not once per visitor. Only a logo without a copy counts for the speed limit. No such logo, or no bucket yet: 404, kept for a minute. Trouble at Supabase: 500, never kept. The window then shows the first letters.

### POST /api/v1/session

```ts
type SessionRequest = {
  publicKey: string;
  origin: string;          // from the postMessage handshake (event.origin), without a path or a slash at the end
  pageUrl: string;         // the website page. What comes after ? or # is cut off, then 2,000 chars
  visitorId: string;       // UUID kept in the window's localStorage
  turnstileToken?: string; // left out only with preview: the owner’s sign-in takes its place
  conversationId?: string; // resume a chat from the last 24 hours
  preview?: boolean;       // dashboard preview only, see below
};

type SessionResponse = {
  token: string;           // HS256, 30 minutes
  expiresAt: string;
  conversationId: string;
  history: ChatMessage[];  // when resuming, up to the last 30. An old fallback has its `contact` again
  leadForm?: {             // left out: this chat has no form (the owner turned it off, or a try-out)
    when: 'start' | 'after_3' | 'when_stuck'; // at once, after the 3rd question, or with a fallback
    consentText: string;   // the sentence for right above the button
  };
};

type ChatMessage = {
  id: string;
  role: 'visitor' | 'bot';
  text: string;
  sources?: { title: string; url: string | null }[];
  contact?: { whatsapp: string | null; email: string | null }; // with a fallback, so its buttons are still there after a reload
  createdAt: string;
};
```

Steps: the speed limit for new chats, counted before anything is read; the body (at most 32 KB); `resolve_bot(publicKey)` and at the same time Turnstile, with the secret, the client IP and an idempotency key; check `origin` against `allowed_domains` (exactly `https://` and the host or its `www.` form; `http://localhost` and `http://127.0.0.1` only when `APP_ENV` is `local`, for tests); Turnstile must say yes and name the host that was asked, the old or the new address of the chat (on `local` any host, because Cloudflare’s test keys name `example.com`). If Turnstile doesn’t reply or says `internal-error`, we ask once more with the same key and then refuse. Then resume the conversation only if it belongs to this bot and visitor; otherwise insert a new one. Token claims: `{ bid, aid, cid, vid, org, prv, con, exp }` (bot, account, conversation, visitor, origin, preview flag, the form’s sentence, expiry). `con` is `leadForm.consentText`, and is left out when there is no form. Preview sessions need the owner’s Supabase access token in `Authorization: Bearer ...`, and `origin` must be `APP_URL`. We ask Supabase whether the sign-in still counts (`/auth/v1/user`) and, as that owner, for their account (`my_account_id`), which must be the bot’s: 401 `UNAUTHORIZED` without a good sign-in, 403 `FORBIDDEN` for somebody else’s bot. When Supabase itself has trouble it is 500, “Chat is busy, please try again in a minute.” They are stored with `is_preview = true` so they never count toward usage or show in Chats.

`leadForm` comes from the owner’s setting `leadMode` (`readRules`) and the business’s name, each time a pass is made. So a change of the setting or the name counts from the visitor’s next pass, and an open form can still be sent with the pass it came with. `leadRequired` isn’t used: a visitor can always skip the form (decided 24 Dec 2026).

### POST /api/v1/messages

Header `Authorization: Bearer <session token>`.

```ts
type MessageRequest = {
  text: string;            // 1 to 500 chars after trimming
  clientMessageId: string; // UUID, makes resends safe
};
```

Response: `text/event-stream`. Events, in order:

| Event | Data | Notes |
| --- | --- | --- |
| `meta` | `{ messageId, conversationId }` | Always first. `messageId` is the question’s, as in `history` |
| `delta` | `{ text }` | Zero or more pieces of the answer, one or more whole sentences each. The window puts them together as they are, so spaces and line ends belong in `text` |
| `sources` | `{ items: { title, url }[] }` | Up to 3, only when the answer used them. After the last `delta`, and after a `fallback` that follows it |
| `fallback` | `{ reason: 'not_found' \| 'limit_reached' \| 'ai_unavailable', text, contact }` | Instead of `delta`, or after it when the AI broke off or a later sentence wasn’t true. Trouble with the second search is `not_found`, not `ai_unavailable`. `text`: words that the owner wrote for “doesn’t know” stay, for each reason. The ready-made ones say what happened: `not_found` is “I’m not sure about that. You can ask us directly.”, the other two are “I can’t answer right now. You can ask us directly.” Without WhatsApp and email they end in “Please try asking in other words.” and “Please try again later.” (`fallback.ts`). English only, until phase 7. `contact` is `{ whatsapp, email }`: a ready link for each button, or null for none |
| `done` | `{ counted: boolean }` | Always last on success |
| `error` | `ApiError` | Ends the stream without `done`: the database failed after `meta` |

What is refused before `meta` is an ordinary JSON error with its status: 401 `SESSION_EXPIRED` (also when the chat was deleted, so the window starts a new one), 400 `VALIDATION_FAILED`, 413 `MESSAGE_TOO_LONG`, 429 `RATE_LIMITED`, 404 `BOT_NOT_FOUND`, 409 `CHAT_TOO_LONG`, 500 `INTERNAL`.

A repeat `clientMessageId` within the conversation returns the saved answer as one `delta` + `sources` + `done`, or the saved fallback with its buttons, without searching or counting again. An answer that was cut short comes back with “Please check this with us.” in its text and without buttons. While that answer is still being written (`begin_message` says `writing`), it returns `RATE_LIMITED` with `retryAfter: 4`. On 10 seconds or less the window waits and asks for that same question again, for up to a minute, without a word to the visitor. So “Try again” after an `error` works too, while the server still counts the first try as running. A longer `retryAfter` means really too fast, and the visitor reads it. The worker ends every try within 40 seconds, saving included: after 60 a resend may answer. The flow (rate limit, `peek_usage`, search, threshold, when nothing is found one more search in English, `use_message`, AI, `release_message`) is in BellReply architecture, flow 4; keep the order exactly, because it is what keeps not-found and failed answers from being counted.

### POST /api/v1/leads

```ts
type LeadRequest = {
  name?: string | null;     // max 80
  phone?: string | null;    // an Indian mobile number, or any other with + and its country code. Saved as + and 8 to 15 digits
  email?: string | null;    // max 254
  consentText: string;      // leadForm.consentText, unchanged. It must be the one in the pass
  consent: true;            // the visitor pressed the button right under that sentence. There is no box to tick
};
type LeadResponse = { saved: true };
```

Header `Authorization: Bearer <session token>`. The shape is `leadRequest` in `packages/shared/src/schemas/leads.ts`. An empty box is the same as one left out. Phone or email is required, the name isn’t. There is no note.

Steps: the pass, before the body is read; the body (at most 8 KB) and its shape; 20 a minute for one chat; `save_lead`. Bot, account, chat and the saved sentence come only from the pass, so it is always what we showed. One enquiry per chat: sent again it corrects the first, so a double tap is safe. It isn’t counted as a message, and nothing of it goes to the AI. A new one writes the email “You have a new enquiry” in the same step (Starter and Growth, at most 5 a day for each bot). After the answer the Worker puts the waiting emails in the learning queue. When that fails, the visitor notices nothing, the log says `later_failed` with `enquiry_email`, and the email goes with a later visit or the night.

| Error | When | Visitor reads |
| --- | --- | --- |
| 400 `VALIDATION_FAILED` | A wrong box, no yes, another sentence than the pass’s, or an unknown field | `fields` names the box: `name`, `phone` or `email`. “Enter all digits. Outside India, start with + and your country code.”, “Enter an email like name@gmail.com”, “Fill in your phone number or your email.” (at `phone`) |
| 401 `SESSION_EXPIRED` | The pass is missing, false or old, or came without a `leadForm` (turned off, or a try-out), or the chat was deleted | Nothing: the window gets a new pass and sends once more |
| 404 `BOT_NOT_FOUND` | The bot is paused | “We couldn’t find this chat.” |
| 429 `TOO_SOON` | The 6th time in this chat, or the 101st new enquiry of this bot in 24 hours | “We can’t take your details right now. Please try again later.” |
| 429 `RATE_LIMITED` | Over 20 a minute in one chat | “You’re sending messages quickly. Please wait a moment.” |
| 500 `INTERNAL` | The database failed. Sending again is safe | “We couldn’t send your details. Please try again.” |

### POST /api/v1/handover

```ts
type HandoverRequest = {
  channel: 'whatsapp' | 'email' | 'message';
  message?: string;   // required for 'message', max 500
  contact?: { name?: string; phone?: string; email?: string }; // for 'message'
};
type HandoverResponse =
  | { channel: 'whatsapp'; url: string }   // https://wa.me/<number>?text=<summary>
  | { channel: 'email'; url: string }      // mailto: with subject and summary
  | { channel: 'message'; handoverId: string };
```

The summary is built without AI from the last 6 messages, under 500 characters, starting “Hi, I was chatting on your website about…”. A channel the owner turned off returns 400 `VALIDATION_FAILED`. Saves a `handovers` row and queues a `handover` alert for every channel.

### GET /api/v1/health

`{ ok: true, version: string }` without touching the database (so free-plan pings don’t use database time).

`GET /api/v1/health?deep=1` also asks the database: `resolve_bot` with a key that no bot has, because that is the question a visitor needs. UptimeRobot uses it every 5 minutes, and the deploy to production once. It answers 200, or 503 with `{ ok: false, version }`: never why, that is only in our log. Anybody may call it, so one answer counts for a minute at each of Cloudflare’s places, and before asking the database it uses the limit of 60 a minute for one internet address. An uptime check may use `HEAD`.

### Rate limits

| Limit | Value | Key | Over the limit |
| --- | --- | --- | --- |
| Messages per chat | 20 a minute | conversation | 429 `RATE_LIMITED` |
| Looks of a bot, and logos, without a saved copy, per IP | 60 a minute | IP | An older saved look, otherwise 429 |
| Chat windows per IP | 60 a minute | IP | 429, as a line of text |
| Messages per bot | 30 a minute | bot | 429 |
| Sessions per IP | 30 a minute | IP | 429 |
| Enquiries per chat, tries | 20 a minute | conversation, not counted with its messages | 429 `RATE_LIMITED` |
| Enquiries per chat, saved | 5 in all | conversation | 429 `TOO_SOON` |
| New enquiries per bot | 100 in 24 hours | bot | 429 `TOO_SOON` |
| Handovers per chat (phase 7) | 5 an hour | conversation | 429 |

The per-minute limits use the Workers rate limiting binding. It counts roughly, and in each Cloudflare place for itself. When it is missing or fails, people get through, and the log says so once (`no_speed_limit`): a chat that works matters more, and the month and the day are counted exactly in the database. IPv6 visitors count by the first half of their address (`/64`), because one phone has the whole half. Many phones in India share one IPv4 address, so each kind has its own count, and one person can’t use up the others: false bot keys and looks from a saved answer aren’t counted, and messages count only per chat and per bot. Over a limit, `RATE_LIMITED` says `retryAfter: 60`. The binding only counts over 10 or 60 seconds, so the database checks the longer limits: `save_lead` with a number in the enquiry’s own row and by counting the bot’s new rows, `save_handover` by counting rows. All values live in `packages/shared/src/limits.ts`.

## Dashboard server routes (bellreply.in/api)

These exist only for work the browser can’t do with RLS alone: anything needing a secret, a queue, a file upload or an outside service. Each checks the Supabase session from the cookie and loads the account from the database, never from the body. Mutating routes need the `Origin` header to be `https://bellreply.in` (CSRF guard) on top of the cookie being `SameSite=Lax`. Downloading enquiries has no route: the owner’s browser makes the file from the rows it may read anyway.

| Method and path | Purpose | Plan check |
| --- | --- | --- |
| `POST /api/bots` | Create a bot and start learning | Bot count |
| `DELETE /api/bots/:botId` | Delete a bot | Typed confirmation |
| `POST /api/bots/:botId/learn` | Learn again, or try again after a failure; can change the address first | Once an hour after a run that worked or was refused, 10 runs a day |
| `POST /api/bots/:botId/faqs` | Add or edit an FAQ, queue it | FAQ count |
| `POST /api/uploads/pdf` | Make room for a PDF, and give an address to send it to | PDF count, 10 MB each |
| `POST /api/uploads/logo` | Keep a logo | None. A small PNG only |
| `DELETE /api/sources/:sourceId` | Forget a page, an answer or a PDF | None |
| `POST /api/sources/:sourceId/learn` | Try again to learn an answer | None |
| `POST /api/billing/checkout` | Dodo’s page to pay for a first plan | No plan yet, and the account may buy |
| `POST /api/billing/change` | Move to a bigger or a smaller plan | Has a plan, and the account may buy |
| `POST /api/billing/cancel` | End the plan | Has a plan |
| `POST /api/billing/keep` | Undo a planned end or a planned smaller plan | Has a plan |
| `POST /api/billing/portal` | Dodo’s page with the bills and the payment method | Has been to a payment page |
| `POST /api/webhooks/dodo` | Dodo events | Signature, no login |
| `POST /api/welcome` | Save the welcome page | None |
| `PUT /api/welcome` | Change its three answers later | None, 20 changes a day |
| `POST /api/account/yes` | News by email or WhatsApp, on or off | None, 20 changes a day; off always works |
| `POST /api/account/delete` | Delete the account, after ending its plan at Dodo | Typed confirmation |
| `POST /api/account/keep` | Undo that | Within the 7 days |
| `GET /api/account/export` | Download all your data as JSON | None, once a day |

### POST /api/bots

```ts
type CreateBotRequest = { website: string; mayUse: true }; // what the owner typed, cleaned to its host, and the tick box
type CreateBotResponse = { botId: string; publicKey: string; jobId: string | null };
```

`priyasarees.in/shop` is saved as `https://priyasarees.in`; an email, an IP address, a port, `localhost`, `www.priyasarees` without its ending, or a Google Sites or free Wix address (`sites.google.com`, `name.wixsite.com`, `name.wixstudio.io`, `name.wixstudio.com`) is refused with `VALIDATION_FAILED`, here and in `/learn`. Bots made before this rule keep their address. A bot over the plan’s limit is `LIMIT_REACHED`. The shared checks (origin, signed-in owner, one error shape, `x-request-id`) are in `apps/dashboard/lib/owner-route.ts`; every new route uses it.

The address stands in for the business’s name until the learning worker finds it on the home page: in the name that the website gives itself (`og:site_name`), else in the title ([docs/01](01-product.md), Look). When neither is sure, the address stays, and the owner changes it in setup. And the bot’s name is the business name plus “ Help”, cut to 40 characters; the owner can change both in Look. Inserts the bot through the user’s Supabase client (so RLS and the `bots_enforce_limits` trigger apply), then with the service key creates the job and sends the `discover` queue message. The route never opens the website; the learning worker does, some seconds later. So a website that doesn’t open still has its bot, and the progress screen says “We couldn’t open your website”, with Try again and Change the address. After 5 deleted bots in 24 hours the answer is `TOO_SOON`, “You’ve deleted 5 bots in 24 hours. Please try again tomorrow.”

`mayUse` is the box “This is my website, or I’m allowed to use it for my bot.” Without it the request is `VALIDATION_FAILED` and no bot is made. The word is kept with `confirm_website`, with the secret key, before the job is created. A bot inserted straight from a browser has no word, so it can’t learn until its owner is asked.

Once the bot is saved, a problem with learning isn’t an error. If the run can’t be created, `jobId` is null and Home offers “Start learning”. If the queue refuses the message, the run is marked failed (`not_started`) and the owner sees “Learning didn’t start” with Try again.

### POST /api/bots/:botId/learn

```ts
type LearnRequest = {
  website?: string;  // moves the bot to this address first; {} learns the same website again
  mayUse?: true;
  address?: string;  // with mayUse and no website: the address shown beside the box
};
type LearnResponse = { jobId: string };
```

The bot is found with the owner’s own login, so another owner’s bot is `NOT_FOUND`. A `website` always needs `mayUse`. Without one, `mayUse` is only needed once, for a bot made before we asked; until then the answer is `NOT_CONFIRMED`. It is also the answer when `address` isn’t the bot’s address, so a page that still shows the old website can’t say yes for the new one. The other refusals are `JOB_RUNNING` and `TOO_SOON`, and with a `website` also `HAS_PAGES`: the address changes only while no page is learned, so pages of two websites never mix. It is `LIMIT_REACHED` when the list already has 3 other website addresses, with words that say where to remove one. The address changes before the run starts, so after a `TOO_SOON` the address is already saved, and the message says so: “Your address is saved. Please start learning later: your bot can learn once an hour, and 10 times a day.” A new address doesn’t wait an hour for the old one, only for the 10 runs a day. A queue that refuses is handled as in `POST /api/bots`. A full plan isn’t an error: the run reads what fits and counts the rest in `jobs.left_out`. Learning extra page addresses isn’t built, because no screen asks for it.

### DELETE /api/sources/:sourceId

No body; answers `{ fileLeft: false }`. What the bot learned from the page is deleted. The page’s row stays, marked as removed, so “Learn again” doesn’t bring it back. An answer’s or a PDF’s row is deleted, and the PDF’s file too, if it still has one: a learned PDF doesn’t. Files that were left over before are tried again too. When a file can’t be deleted, also not the second time, the reply is still 200, with `fileLeft: true`: the PDF is gone, `removed_files` keeps the file’s name for the next time, and the owner reads that. Anything of another account is `NOT_FOUND`.

### POST /api/sources/:sourceId/learn

No body; answers `{}`. The answer waits again and a `faq` message is sent, with the text we have: the phone may show an older one. For a PDF the same route says that its file has arrived, or tries again, and sends a `pdf` message. Nothing happens when it is learned already, when a PDF is finished and has no file any more, or when it has waited for less than 2 minutes. Trying again counts for the day, see below. When it was removed meanwhile, its file is deleted. Anything of another account, and a page, is `NOT_FOUND`.

### POST /api/bots/:botId/faqs

```ts
type FaqRequest = { sourceId: string; question: string; answer: string }; // 300 / 2,000 chars
```

Changes the answer with this id, or adds it; answers `{}`. The browser picks the id of a new answer once, so saving again after a lost reply can’t make two. An id of another owner, another bot, a page or a PDF is `NOT_FOUND`. Spaces around both texts are dropped. The answer is saved with `save_faq`, then a `faq` message goes to the learning queue. The reply doesn’t wait for the learning: the screen reads the answer’s status every 3 seconds while it waits, and every 30 seconds after 2 minutes. If the queue refuses, the answer stays saved, marked failed (`stopped`), and the reply is still 200. A text that is learned already isn’t sent again. An account can save or try again 100 times in 24 hours (`TOO_SOON`, 429: “You’ve saved many answers in the last 24 hours. Please try again later.”); what was typed stays in the box.

### POST /api/uploads/pdf

```ts
type PdfRequest = { sourceId: string; botId: string; name: string; size: number }; // the file's name, and at most 10 MB
type PdfResponse = { uploadUrl: string };
```

The file doesn’t come here. The bot is found with the owner’s own login, and the name without “.pdf” becomes the title. The browser picks `sourceId` once per file, so asking again after a lost reply doesn’t take a second place. `add_pdf` checks the plan’s limit (“Your plan is full. Remove a PDF to add a new one.”) and the day’s: 20 more than the plan holds, in 24 hours (`TOO_SOON`, 429: “You’ve uploaded or tried again many times in the last 24 hours. Please try again later.”). `uploadUrl` is a signed address of Supabase Storage for `pdf/<accountId>/<uuid>.pdf` in the private bucket: it takes one file, once, for 2 hours, and never replaces one. The bucket refuses more than 10 MB and any type but `application/pdf`.

1. The browser sends the file with `PUT` and the header `Content-Type: application/pdf`.
2. Then it calls `POST /api/sources/:sourceId/learn`. The worker checks the first letters of the file, because a name or a type says nothing.
3. If the upload fails, the browser calls `DELETE /api/sources/:sourceId`, so it doesn’t hold a place in the plan.

### POST /api/uploads/logo

```ts
type LogoRequest = { botId: string; png: string }; // base64, at most 100 KB of picture
type LogoResponse = { logoUrl: string };           // for bots.look.logoUrl
```

The owner picks a PNG, JPEG or WebP of up to 10 MB. Their browser draws it into a PNG of 128 × 128 (`apps/dashboard/lib/logo.ts`) and sends only that. The server reads no more than it needs, and accepts only a whole PNG of at most 128 × 128 and 100 KB, by its bytes. A name or a type is never asked for, and an SVG can’t get in.

It goes into the bucket `logos` as `<botId>/<uuid>.png`. The bot doesn’t change: Save puts `logoUrl` into `bots.look`, like the rest of the look. Then the bot’s older logos are deleted, except the one that is saved now and the newest of the others: when the answer gets lost, the form still shows that one and can save it. So a bot has at most three files, for a moment four, and needs no clean-up job and no limit on uploads. When deleting fails, the upload still counts, and the next one tries again. Someone who saves a logo after two newer ones were uploaded, in another tab for example, sees the first letters, and has to choose the logo again.

### Billing

```ts
type ChoosePlanRequest = { planId: 'starter' | 'growth' };
type PageResponse = { url: string };          // checkout and portal: Dodo’s page
type ChangeResponse = { url: string | null }; // up: Dodo’s page; down: null, it is planned
```

`cancel`, `keep` and `portal` need no body; `cancel` and `keep` answer `{}`. **None of these routes changes the plan here.** They ask Dodo, and the plan changes when Dodo’s message arrives, usually some seconds later. A screen that has pressed one loads `my_plan` again until it sees the change.

- **Who may buy:** nobody whom we haven’t let in yet (`WAITING`). Then `checkout` and `change` work for the accounts in `BILLING_ACCOUNTS`, because in test mode anyone can pay with a public card number. An account with a free offer (`grant_beta`) can’t buy until it ends. Everybody else, and everybody while a setting is missing, gets `CANT_BUY_YET`. Somebody who has a plan can always cancel, undo and see the bills; while a setting is missing they get `PAYMENTS_DOWN`, never “You can’t buy a plan yet”.
- **Checkout** is refused with `HAS_PLAN` while a paid plan runs or has an open payment. The Dodo customer is made once, with the email and, when we have it, the name of the sign-in, and its number is saved before the payment page is made. An owner who has a customer number may have paid seconds ago, so our server first looks at all their subscriptions at Dodo that aren’t over, and at the payments of each:
  - One payment succeeded: refused, “You already have a plan. It can take a few minutes until you see it here.”
  - Money can still come: refused, “A payment was started and isn’t finished yet. If you paid, your plan changes by itself soon. If you didn’t, please try again in 30 minutes.” That is every payment that didn’t fail and wasn’t cancelled, also in a state we don’t know. With UPI it can take 3 days. Only a payment that was begun and left, on a subscription that is still `pending`, stops counting after 30 minutes.
  - All payments failed, or begun and left: that subscription is ended at Dodo first. When Dodo refuses that with a 409, the payment is on its way after all, and the answer is the one above. An `active` one without any payment in the list is never ended: the list can be behind.
- **One payment page.** The same plan within 15 minutes gives the same page again, also to somebody who began to pay and went back. Before that Dodo is asked if it is still open. In every other case the old page is closed first, and only then we look at the subscriptions, so a payment at the last moment is seen. Dodo closes a page by itself after 20 minutes. Two different plans at the very same moment can still open two pages; then `two_subscriptions` tells us.
- **Every other route first asks Dodo for the subscription as it is now.** Ours can be some seconds old, and then “cancel” could end a plan that was just paid.
- **Up:** a payment page. A full new month, less what is left of the old one. The plan changes only after paying.
- **Down:** planned for the next payment date.
- **Change is refused** with `PLAN_CLOSED` while a payment is open (“Your last payment didn’t go through. Please pay it first, or cancel the plan and choose again.”), while the plan is about to end (“Choose "Keep my plan" first, then change it.”), and while a payment for a change was started and isn’t finished (“If you didn’t pay, please try again later today.” When an owner leaves a UPI payment on the page for moving up, Dodo gives no new page for some minutes). We never undo a cancellation by ourselves: an owner who then doesn’t pay would be billed again.
- A monthly payment that is still being confirmed also stops a change, up and down: “Your last payment is still being confirmed. With UPI this can take 2 to 3 days.”
- **Cancel** ends the plan at the end of the paid month. When its payment is open, it ends at once, so the owner can choose again. But not while the money can still come, for example after “Update payment” with UPI: “A payment for this plan was started and isn’t finished yet. If you paid, your plan goes on by itself soon. If you didn’t, please try again in 30 minutes.”
- **Over at Dodo, but not here:** `change`, `cancel` and `keep` then send nothing and change nothing, because only Dodo’s message may change a plan. The owner reads “This plan has ended. It can take a few minutes until you see that here. Please try again later.” (`PLAN_CLOSED`), and the log says `billing_out_of_step` (docs/07, Runbooks).

After paying, Dodo sends the owner to `/app/plan?paid=1` and adds more to the address, also the owner’s email. The page believes none of it. It shows “Confirming your payment…” and asks `my_plan` until the plan has changed, for up to 2 minutes. Then: “This is taking longer than usual. Your plan changes by itself as soon as the payment is confirmed. You don’t need to pay again. If you didn’t pay, choose the same plan again. If that doesn’t work yet, try again in 30 minutes.”

The calls to Dodo are in `apps/dashboard/lib/dodo.ts`: plain web calls, tried once, at most 8 seconds each. When one fails, the log has `dodo_failed` with the step and Dodo’s own code.

### POST /api/webhooks/dodo

Dodo’s messages come late, twice, and in the wrong order. So a message is only a knock on the door:

1. Read the raw body. Check the signature with `standardwebhooks`, and that the message is at most 5 minutes old. If not: 401, and nothing is asked or saved.
2. For every kind that starts with `subscription.`, and every `payment.` that names a subscription, ask Dodo for two things at the same time: the subscription as it is now, and whether a payment for it of more than 0 ever succeeded (changing the card gives payments of 0; we ignore them everywhere). Only that counts, never the kind of message or its contents. Dodo doesn’t know the subscription, as with its button “Send example”: written down as `not_at_dodo`, and looked at again when Dodo sends it again. One thing comes from the message, because Dodo gives it nowhere else: `past_due_ends_at`, the deadline of a failed payment.
3. Our settings say which plan a product is. The amount isn’t compared: tax and what is left of the old month change it.
4. `apply_billing_event` saves the message’s id, the plan and the emails **in one step**. When two looks overtake each other, the newer one wins. Which account it is comes from Dodo’s customer number.
5. Waiting emails go to the learning queue. Trouble with that changes nothing: the night takes them along.

| Dodo says now | The plan |
| --- | --- |
| Any state, but no payment ever succeeded | No plan, no 3 days and no email. Dodo can say `active` before the money comes. The plan starts when it is both active and paid |
| `active` | The one of its product. With a planned end, it runs until that day |
| `past_due`, `on_hold` | A running plan stays until Dodo’s deadline, or 3 days. The nightly job then ends it. A second message doesn’t start the days again |
| `cancelled` | Free at once, or on the planned day |
| `expired`, `failed` | Free, when this subscription gives the plan. Otherwise nothing changes |
| `pending`, `paused` | No plan from it, and a running plan stays untouched |

| Answer | When |
| --- | --- |
| 200 | It is saved. Also for a message that came twice, one that is older than what we know, a customer or a product we don’t know, a subscription Dodo doesn’t know, and messages about something else. The log line `dodo_message` has the kind and the result |
| 401 | Wrong signature, or too old |
| 500 | Dodo or the database didn’t answer, or a setting is missing. Nothing is kept, and Dodo sends it again, 8 times in about 27 hours |

When an account has two paid subscriptions, the log says `two_subscriptions`, with the number of the one the message was about (docs/07, Runbooks).

When the account is deleted, the message is handled as always, and then the plan is ended at Dodo if it still runs. The log says `paid_after_delete` when money came (docs/07, Runbooks). When Dodo refuses to end it, the answer is 500: the same message comes again, is `repeated`, and tries again.

### The welcome page

Shapes: `packages/shared/src/schemas/welcome.ts`. The words of each yes: `yes-words.ts` beside it. **The browser only says which boxes are ticked. The words that are saved are ours,** and any words in the body are left out: these three routes ignore fields they don’t know, the others refuse them.

```ts
type WelcomeRequest = {
  website?: string | null;       // what the owner typed; null: “I don’t have one yet”; left out: the one of their bot
  kind?: string | null;          // a key of businessKinds; “” and null: not answered
  heardFrom?: string | null;     // a key of heardFromPlaces, the same
  terms: string;                 // termsVersion, when the box is ticked
  newsByEmail: boolean;
  newsByWhatsapp: string | null; // the number, when the box is ticked
};
type AnswersRequest = Pick<WelcomeRequest, 'website' | 'kind' | 'heardFrom'>; // PUT
type WelcomeResponse = { saved: true };

type YesRequest = { what: 'email'; on: boolean }
  | { what: 'whatsapp'; on: true; whatsapp: string } | { what: 'whatsapp'; on: false };
type YesResponse = { since: string | null }; // null: off
```

- The website is saved as a host, with its `www.`. Setup fills it in, and reads nothing before the owner ticks “This is my website”. Left out by an owner without a bot: `VALIDATION_FAILED` at `website`.
- `terms` is the version that the screen showed. Another one than today’s is refused: “Our Terms have changed. Please open this page again.” So nobody accepts words they didn’t see. Changing the Terms page without a new version fails a test.
- A box that isn’t ticked saves nothing. Both routes are safe to repeat. After 20 changes in 24 hours: `TOO_SOON`, “You’ve changed this many times today. Please try again tomorrow.” Before the welcome page is done, `PUT` and the switches are `NOT_FOUND`.
- The Terms can’t be taken back here: that is deleting the account.
- The browser reads `accounts.let_in_at`, `welcome_answers` and `owner_yeses` itself (`ownerWelcomeColumns`, then `ownerWelcome`).

### Deleting a bot or the account

Both doors take `{ confirm: "delete" }`, in big or small letters, and nothing else (`schemas/deleting.ts`). Both answer `FORBIDDEN`, “You can’t delete this here yet.”, unless the build has `NEXT_PUBLIC_DELETING=on` (docs/07). Both are safe to repeat.

- **`DELETE /api/bots/:botId`** calls `delete_bot` with the signed-in owner’s account, then deletes the PDF files that are left. Answers `{}`. The log line is `bot_deleted`.
- **`POST /api/account/delete`** answers `{ deletedAt }`:
  1. No customer number at Dodo (Free, and a free offer): go to step 4.
  2. Close an open payment page. Then ask Dodo, not our database, for all subscriptions of this customer that aren’t over, and for the payments of each. Money on its way, or a payment begun in the last 30 minutes: `HAS_PLAN`, “A payment was started and isn’t finished yet, so we deleted nothing. Please try again in 30 minutes. With UPI it can take up to 3 days.” Nothing is ended then.
  3. End each of them now, the ones that were never paid first: if Dodo refuses one, the owner still has the paid plan. When Dodo refuses or doesn’t answer, we look at that plan again, and go on if it is over. Otherwise: `PAYMENTS_DOWN`, “We couldn’t end your plan, so we deleted nothing. Please try again in a few minutes.”
  4. `delete_account`, the log line `account_deleted`, and the email into the queue. When only the database fails: “Your plan has ended, but we couldn’t delete your account. Please try again.”
- **`POST /api/account/keep`** calls `keep_account` and answers `{ wasPaid }`: whether “You’re on the Free plan now” is true. It works also while deleting is switched off, so nobody is stuck.
- The owner stays signed in. The browser reads `accounts.deleted_at` and shows only the way back. Row-level security hides everything else, and all other routes answer `ACCOUNT_DELETED`.

`GET /api/account/export` isn’t built: bots, sources (no files), chats, leads and usage as one JSON file.

## Messages between the loader and the chat window

`postMessage` with a fixed shape (`apps/widget/messages.ts`). Each side checks `event.origin` and that the message comes from the other side itself, not from another frame on the page. The window keeps to the first origin it heard; the loader only accepts the address its own script came from.

```ts
type FromWindow =
  | { type: 'pr:hello'; v: 1 }                      // on load
  | { type: 'pr:ready'; v: 1 }                      // the chat is drawn, after each pr:init; also the answer to pr:ping
  | { type: 'pr:resize'; v: 1; state: 'closed' }    // the visitor closed the chat
  | { type: 'pr:chat'; v: 1; busy: boolean; question: string | null }; // try-out only, see below

type ToWindow = Init
  | { type: 'pr:ping'; v: 1 }                       // while the chat is open: are you there?
  | { type: 'pr:ask'; v: 1; text: string; fresh: boolean }; // try-out only, see below

type Init = {            // after pr:hello, each time the chat opens again, and in the preview at each change
  type: 'pr:init'; v: 1;
  pageUrl: string;       // without what comes after ? or #
  open: boolean;         // true: the visitor opened it, so the cursor goes there. false: data-open, or a try-out
  config: BotConfig;     // the window can’t ask for it: its own address isn’t in the owner’s list
  fresh?: boolean;       // try-out only: begin a new chat, and don’t remember it. The preview in Look sends true
  accessToken?: string;  // try-out only: the owner’s sign-in. Sent again with each fresh one
};
```

The loader shows the window, and holds the page behind it still, only after `pr:ready`. It gives up, takes the window away and says “The chat is busy. Please try again in a minute.” next to the button when the window isn’t ready 15 seconds after the tap, when its page has loaded but says nothing for 3 seconds (our server answered with a line of text), or when an open window doesn’t answer three `pr:ping` in a row (one every 5 seconds). The next tap starts a new window. The dashboard’s try-out (`apps/dashboard/app/app/(menu)/bot/try/TryChat.tsx`) follows the same rules: it listens only to its own frame at our chat address, sends the sign-in only there, and gives up when `pr:ready` isn’t there after 15 seconds. It sends no `pr:ping`.

**A question from outside the window** (`pr:ask`, the five buttons and “Ask again” in Try your bot) is asked only in a try-out, and only when the page around the window has exactly our dashboard’s address. The window knows that address from `data-privacy`, which our own server writes from `APP_URL`, so it is the same at each address of the chat. On a website the window never asks it, whoever sends it: nobody can make a visitor say something. It is 1 to 500 letters, plain text, and is left out while an answer is on its way. `fresh` begins a new chat first, as the next visitor would, so the old answer isn’t in what the AI reads. A full chat gives way to a new one too. To the same address, and nowhere else, the window tells with `pr:chat` if it is busy, and the last question once its answer is there: for “Correct this answer”.

**A look that isn’t saved yet** comes only in a try-out. The preview in Look is the same frame, and sends `pr:init` again with each change; the chat, the cursor and what is typed stay. A real chat keeps the look of its first `pr:init`, whatever the page sends later. Only our dashboard can show a try-out: `/w/:publicKey?preview=1` has `frame-ancestors` with our dashboard’s address alone, the window hears only the page around it, and never another address later. Each value is checked as below. In a try-out, scrolling goes on to the page around the window; a real chat keeps it to itself.

The config comes through the website’s page, so the window doesn’t trust it: a colour must be `#RRGGBB`, texts are cut at their limits (an emoji counts as one letter and is never cut in half), the logo must be a path like `/logo/<uuid>/<uuid>.png` on our own server, or there is none, a `theme` that is missing (a config saved before we had it) or unknown is `auto`, and such a `design` is `classic`, in the loader too, and whatever else is wrong becomes the ready-made value. The bot’s key, Turnstile’s site key, the address of our privacy page and “this is a try-out” come only from the page that our own server made: `<div id="app" data-key data-turnstile data-privacy data-preview>`. An `accessToken` counts only when `data-preview` is `"true"`. There the close button is hidden too. A number for new answers on a closed button (`pr:unread`) isn’t built.

Anything else is ignored.

## Open and assumed

- Dodo’s messages and answers are tested with files made from its docs (`e2e/fixtures/dodo/`). What Dodo really does when a cancelled plan reaches its end, when a UPI payment takes two days, and when moving up with UPI is checked with test payments.
- Rate limit values are starting guesses; tune after the beta.
- Yearly prices are open, so there is only a monthly plan.
- `data-open` and `data-position` tag attributes are additions in this spec; drop them if they complicate the WordPress plugin.
