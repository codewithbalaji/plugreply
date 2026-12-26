# The page that sells PlugReply, and being found on Google

Status: **written, waits for Balaji's yes. Nothing is built** · Written 26 Dec 2026 · Comes after [phase 6](phase-6-free-beta.md)

**Goal:** an owner who searches on Google, or gets our link on WhatsApp, understands PlugReply within a minute, tries it, and asks for an invitation.

**The honest part first:** nobody can promise a place on Google. [Google says so itself](https://developers.google.com/search/docs/fundamentals/do-i-need-seo): no one can guarantee first place, and a change shows after hours or after [several months](https://developers.google.com/search/docs/fundamentals/seo-starter-guide). We can make a good page, let Google read it, and measure. **The first customers will come from links you send yourself.**

**Done when:**

- [ ] Someone who isn't technical, and not from our team, reads the front page on a phone and can say what it does, what it costs and what to do next
- [ ] A tap on the button opens WhatsApp or email with the text filled in, and the message arrives
- [ ] Every sentence on the pages is true that day. No invented customers, numbers or reviews
- [ ] Search Console says that Google has both pages. The owner's screens and dev stay out. Google's own test (PageSpeed, phone) gives at least 90 for speed, and 100 for accessibility and for SEO

**How it fits the other phases:** phase 8 already has "landing page with pricing". This plan takes that line and does it now. Phase 8 then only changes the button to "Start free" and the prices from "planned" to "buy".

## The flow in one picture

```mermaid
flowchart TD
    A["Owner searches on Google,<br/>like: chatbot for website price"] --> C["Opens our page<br/>on the phone"]
    B["Balaji sends the link<br/>on WhatsApp"] --> C
    C --> D["Reads what it does,<br/>what it doesn't, the price"]
    D --> E{"Wants to<br/>see it work?"}
    E -- "Yes" --> F["Asks our own bot<br/>in the corner"]
    E -- "No need" --> G{"Interested?"}
    F --> G
    G -- "No" --> H["Leaves.<br/>We keep no name"]
    G -- "Yes" --> I["Taps Ask for<br/>an invitation"]
    I --> J["WhatsApp or email opens,<br/>the text is filled in"]
    J --> K{"Can we take this<br/>business now?"}
    K -- "Yes" --> L["Balaji invites the email.<br/>The owner signs in"]
    K -- "Not yet" --> M["Balaji says so,<br/>and writes when we can"]

    classDef owner fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef balaji fill:#FEF3C7,stroke:#B45309,color:#78350F
    class A,C,D,F,I,J owner
    class B,L,M balaji
```
Green: what the owner does. Yellow: what you do by hand.

## Decisions for Balaji

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Did you buy `plugreply.com` and `plugreply.in`? Both were registered on 24 Dec 2026 at GoDaddy, in the same minute. The owner's name is hidden | **If yes:** put the pages on `plugreply.com` from the first day. **If no:** start on `plugreply.bkads.in` and buy nothing now | Our notes of 25 Dec say "not bought yet". Before Google knows us, moving costs nothing in search. If a stranger has both, we should talk about the name before we advertise it. More under "The address" |
| 2 | What does the button do? | **"Ask for an invitation": WhatsApp, with email as second way.** No form. **I need a number that everybody may see.** Until then, email only | It needs no new screen and we save nothing. Open sign-up isn't ready: seven full Free accounts would use all the free AI of a day (7 × 50 of about 360), and deleting accounts at night still waits for the lawyer |
| 3 | Do we show prices? | **Yes, as "planned prices":** ₹0, ₹999, ₹2,499. Above them: "By invitation now: Starter free for 3 months" | People search for the price, and others show theirs. You called these prices "for now", and Dodo hasn't confirmed exactly ₹999, so the page says "planned" |
| 4 | Which languages? | **English first.** A Hindi page later, when someone who reads Hindi well checks it. Then Tamil | Google's suggestions in India were mostly English words, or Hindi in English letters ("chatbot kya hota hai"). A badly translated page costs trust |
| 5 | Whom do we show as an example? | **Only our own `bkads.in`.** The two clients later, each with a written yes | A client's name on the page would also stand in our public repo, and you decided against that. So a yes from the client isn't enough: you must change that rule too |
| 6 | Does our real chat run on the page? | **Yes, in the corner,** as on any customer's website. A bot of its own, with Starter by `grant_beta` (for a time you choose) | Best proof we have. At most 150 answers a day, about 40% of the free AI. With Free it would be 50 a day (14%), but only 100 a month and only in English. When the morning email says 80%, we take it off |
| 7 | Whom do we take now? | At most 5 invited businesses at a time. **Not yet: Shopify shops, clinics, coaching centres.** The page says so | That is your rule for the beta. Our bot, `bkads.in` and two clients on Starter could together already ask for 600 answers a day, and about 360 are free |
| 8 | When may Google see it? | After you have read both pages on your phone, and Privacy and Terms have no gaps | Until then the pages are online, you can send the link, and Google is told to stay away |

## The address

| | Stay on `plugreply.bkads.in` | Move to our own name now | Move later |
| --- | --- | --- | --- |
| Google | No known drawback: Google says [do what suits your business](https://developers.google.com/search/docs/fundamentals/seo-starter-guide), and a subdomain can have [its own name in the results](https://developers.google.com/search/docs/appearance/site-names) | Same | [A few weeks](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes) of ups and downs. The old address must forward for at least a year |
| Trust | "bkads" in the address may confuse | Best: short, easy to say on the phone | |
| Websites of customers | Nothing | **Nothing, if the chat stays at `chat.plugreply.bkads.in`.** Only moving the chat changes the line on every website | Same |
| Work | None | Domain at Cloudflare, forwarding, sign-in settings (Supabase, Google), human check, Terms and emails that name the address. Its own small pull request | Same, plus Google's "Change of address" |
| Cost a year | ₹0 | See "What it costs" | |

- `bkads.in` gives us no head start: on 26 Dec 2026 Google showed no page of it (`site:bkads.in`), and none of ours.
- **How to check a name:** [lookup.icann.org](https://lookup.icann.org) for .com, [registry.in](https://www.registry.in) for .in. On 26 Dec no registration was found for `plugreply.co.in`, `.net`, `.org`, `.app` and `.ai`. That can change any day.

## What people search, and who is there

Looked up on 26 Dec 2026 in Google's suggestions and first result pages, set to India. **One look, no numbers of searches:** Google's suggestions don't show them, and I made none up.

| What people type | Who is there today | For us |
| --- | --- | --- |
| "chatbot for website free" | tawk.to, Zapier, ChatBot, HelpJet, Reddit | Very hard. Big, old websites |
| "chatbot for website price in India" (Google suggests "chatbot price in india" and "chatbot for website pricing") | Blog posts of Indian agencies about building one (₹15,000 to lakhs), ChatMaxima's rupee prices, ChatBot, four adverts, and Google's own AI answer on top | **Best chance:** a short, honest page with real monthly prices |
| "ai chatbot for small business website india" | Lists ("11 best tools"), small agencies, ChatBot | Possible for the front page, later |
| "website chatbot in hindi and tamil" | Small Indian companies: Nimmi, Edesy, MyOperator, Konverze, MiniAI Labs | Possible, when people have checked our Hindi and Tamil |
| "how to add chatbot in website" | Step-by-step guides | Our third page: we know the steps |
| "whatsapp chatbot price in india" and many like it | WhatsApp companies | **Not us.** We don't answer on WhatsApp, and must say so clearly |
| "plugreply" | Google thinks it means "plugsupply" | Our first goal: be found by our own name |

**Prices of others, from their own pages that day:** Nimmi ₹999 a month with 2,000 answers, **the same as our Starter**, and it also does WhatsApp. ChatMaxima from ₹1,499. tawk.to: chat with people is free; its AI is free for a few chats, then from $29. Tidio $33 a month, paid yearly, for 50 conversations. So we aren't the only cheap one, and the page must not say so. What we can show: plain words, honest limits, and that it says "I'm not sure".

**What Google says matters:** pages [made for people, not for search](https://developers.google.com/search/docs/fundamentals/creating-helpful-content); no wished-for number of words; clear titles; a page that is quick and steady ([main part within 2.5 seconds](https://developers.google.com/search/docs/appearance/core-web-vitals)). It ignores the keywords tag, and special files for AI [aren't needed](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).

## The pages

**At the start: two.** Privacy, Terms and the page about our page reader (`/bot`) exist.

| | Front page `/` | Price page `/pricing` |
| --- | --- | --- |
| For whom | An owner with a website who answers the same questions all day | An owner who asks "what does it cost?" first |
| The search it answers | "website chatbot for small business", and "plugreply" | "chatbot for website price in India" |
| Title | Website chatbot for small businesses in India – PlugReply | Website chatbot price in India, per month – PlugReply |
| Description | PlugReply answers your website visitors' questions from your own pages, day and night, and collects enquiries. In English, Hindi and Tamil. By invitation now. | What a chatbot for your website costs with PlugReply: planned prices of ₹0, ₹999 and ₹2,499 a month, GST included. What you get, and what happens at the limit. |
| Parts, in order | First screen · example chat · three steps · what it does · what it doesn't do · price in short · worries · questions · button again · Privacy, Terms, Sign in | Free for invited businesses · three planned plans · what counts as a message · what happens at the limit · what isn't in the price (your website, changes to it) · questions · button |

**Later, one at a time, when we have something of our own to say:**
1. "How to add a chatbot to your website": WordPress, Wix, own code, with our own pictures.
2. "Website chatbot or WhatsApp chatbot?": what each is good for, also when the other one is better.
3. The front page in Hindi, then Tamil. Each language gets its own address, and every version names all versions, itself too ([hreflang](https://developers.google.com/search/docs/specialty/international/localized-versions)).
4. A client's story, with a yes and real numbers.

**Never:** the same page copied for each city or trade. [Google's spam rules](https://developers.google.com/search/docs/essentials/spam-policies) name such pages.

## The words of the front page (draft)

> # A chatbot for your website that answers your visitors
> It learns from your own pages and answers questions day and night. When it isn't sure, it says so and shows your WhatsApp or email.
>
> **[ Ask for an invitation ]**<br>
> By invitation now. Free for 3 months, no card.<br>
> *Try it: tap the chat button in the corner. That's our own bot.*
>
> **Example** *(a made-up business)*<br>
> Visitor: Are you open on Sunday?<br>
> Bot: Yes, on Sundays we're open from 10 am to 2 pm.<br>
> Visitor: Can I get a discount for 50 pieces?<br>
> Bot: I'm not sure about that. You can ask us directly. [WhatsApp] [Email]
>
> ## Three steps
> 1. **Type your website's address.** Your bot reads your pages. On our own website it read 22 pages in about a minute.
> 2. **Try it and make it yours.** Ask it questions. Choose the colour, add your logo, and add answers it doesn't know.
> 3. **Add one line to your website.** We show the steps, or you send them to the person who looks after your website.
>
> ## What it does
> - Answers from your pages, your PDFs and the answers you type
> - Replies in English, Hindi and Tamil (with the Starter plan)
> - Asks interested visitors for their name and phone number (they can say no), and sends you an email (Starter, up to 5 a day)
> - Shows you every chat, on your phone
>
> ## What it doesn't do
> - It doesn't answer on WhatsApp. It works on your website, and visitors can go on to your WhatsApp
> - It doesn't take bookings, orders or payments
> - You can't type into the chat yourself
> - It doesn't notice changes on your website by itself. You press a button, and it learns again
>
> ## What it costs
> Invited businesses use Starter free for 3 months. After that your plan becomes Free by itself. You pay only if you choose a plan yourself. Planned prices: Free ₹0, Starter ₹999, Growth ₹2,499 a month, GST included. **[See the prices]**
>
> ## You may be wondering
> **Can it give a wrong answer?** Yes. A computer (AI) writes the answers from what you taught it, and it can be wrong. So try it first, look at the chats, and add an answer where one is missing. The chat tells visitors to check important details.<br>
> **How good are Hindi and Tamil?** They are newer than English and less tested. Please read a few answers yourself before you rely on them.<br>
> **Who sees the chats?** You see only your own, and no other business can see them. We read them only if you say yes in writing. We don't sell anything or use it for adverts. **[Privacy]**<br>
> **I have no website person.** With WordPress you can follow our steps yourself. With other websites you need someone who can add one line. If you're stuck, write to us. Without a website, PlugReply can't help you yet.
>
> ## Questions
> **Which websites does it work with?** WordPress, and any website where you can add your own code. Wix only with your own web address. Not with Google Sites. **Not yet:** Shopify shops, clinics and coaching centres.<br>
> **What if my messages for the month are used up?** The bot stops answering until the next month. Visitors see your WhatsApp and email, if you added them. You never pay extra.<br>
> **Can I stop?** At any time. Take the line off your website, and the chat is gone.<br>
> **Who makes it?** Balaji D, one person in Chennai. *(The same name and city as on the Privacy page.)*
>
> **[ Ask for an invitation ]** or write an email

**The text in WhatsApp:** "Hello, I'd like an invitation to PlugReply. My website is: ". From the price page it starts "Hello, I read your prices.", so we know the page without following anybody.

**Checked against today's product:** all of it works on production, or is a rule you decided. We leave out what isn't there yet: 3 websites with Growth, learning by itself, reports, the WordPress plugin.

## The look

Our own look, not a new one: `packages/ui` colours, Nunito, the mint page, white cards, one filled teal button on each screen. No moving pictures, no stock photos, no gradients. The example chat is drawn with our own chat's shapes, so it is text and not a picture. Dark mode follows the phone, as today.

```text
+------------------------------+  360 px
| (logo) PlugReply    Sign in  |
|                              |
| A chatbot for your           |  28 px, bold
| website that answers         |
| your visitors                |
|                              |
| It learns from your own      |  18 px
| pages and answers day and    |
| night. When it isn't sure,   |
| it says so and shows your    |
| WhatsApp or email.           |
|                              |
| [ Ask for an invitation    ] |  48 px high, teal
| By invitation now. Free for  |
| 3 months, no card.           |
| Try it: tap the button (o)   |  our real chat button,
+------------------------------+  never on top of the teal one
```

| Speed | Today's front page | Goal |
| --- | --- | --- |
| Code the browser loads | About 190 KB, nearly all Next.js itself | Not more, plus our chat button (5 KB) |
| Letters (fonts) and style | 70 KB and 7 KB | The same files |
| Main part visible on a phone | Not measured | Under 2.5 seconds |
| Things that jump while loading | Not measured | None (under 0.1) |

## SEO checklist

| What | How | Who |
| --- | --- | --- |
| Titles and descriptions | As in the table above, one for each page | Agent |
| Which pages Google may show | One list in the code: `/`, `/pricing`, `/privacy`, `/terms`, `/bot`. **Everything else, all of dev, and the chat's own window say "noindex".** A new page is closed until someone adds it to the list | Agent |
| `robots.txt` | Open, with the sitemap's address. The owner's screens aren't blocked there, because then Google [couldn't read the "noindex"](https://developers.google.com/search/docs/crawling-indexing/block-indexing). Today Cloudflare makes this file; it lets Google in, keeps AI training out, and adds itself to ours | Agent |
| Sitemap, and one true address for each page (canonical) | From the same list | Agent |
| Data for Google | Only who we are: name, logo, website. **No stars:** Google's box for software needs [a real rating](https://developers.google.com/search/docs/appearance/structured-data/software-app), and we have none. No code for questions and answers: Google [stopped showing those in May 2026](https://developers.google.com/search/updates#removing-faq-rich-result) | Agent |
| Picture when the link is shared on WhatsApp | One small ready-made file, 1200 × 630: logo, headline, address | Agent |
| Search Console | Free. Add `bkads.in` with one DNS line at Cloudflare, send the sitemap, ask Google to read both pages | **Balaji**, 15 minutes with our steps |
| A link from our own website | `bkads.in` gets a page or line about PlugReply. First find out why Google doesn't show `bkads.in` itself | **Balaji** says yes, agent does it there |
| Google Business Profile | **Not for PlugReply:** Google [doesn't allow it for online-only businesses](https://support.google.com/business/answer/13763036?hl=en). BKads may have one if it meets customers in person | Balaji |

**What we measure, for ₹0 and without cookies or a script:** in Search Console how often we are shown, for which words, and the clicks; by hand how many people wrote, from which page; in Chats what they asked our bot. No Google Analytics.

**When we look:** after 4 weeks: does Google have both pages, and do we come up for "plugreply"? After 3 months: which words show us? Improve that page, or write the next one from the list. If we are shown almost never by then, Google isn't our way yet, and sending links and asking clients to recommend us comes first.

## The work

**It lives in `apps/dashboard`,** as docs/02 says. The pages are made once at each deploy, so a visit needs almost no computing time and no database. A second website would mean one more deploy, address and set of styles. **No new dependency.**

| Pull request | What is in it | Tests |
| --- | --- | --- |
| **1** `feat/sales-page`, closed to Google | `app/page.tsx`, `app/pricing/page.tsx`, top and bottom of the pages and the example chat in `components/`, WhatsApp and email in `ByInvitation.tsx`. Plan numbers in `packages/shared/src/plans.ts` (rule 10). `lib/site-pages.ts` (the list), `app/robots.ts`, `app/sitemap.ts`, share picture, titles in `layout.tsx`. "noindex" in `worker/security.ts` and for the chat window in `workers/chat-api`. `NEXT_PUBLIC_SITE_URL` from `scripts/addresses.mjs` in both deploys. Docs 01, 02, 05, 07, screens, build-plan | Vitest: plan numbers are the same as in the database's file, words with and without invitation, no WhatsApp number → email only, "noindex" for `/app`, `/signin`, dev and an unknown page. Playwright: both pages at 360 px and on a computer, light and dark, axe, touch sizes, titles, sitemap, no blocked files. `e2e/sign-in.spec.ts` changes with the front page |
| **2** `feat/sales-page-chat` | Our chat on the two pages (`NEXT_PUBLIC_SITE_BOT`; empty: no chat and no words about it), and a line on the Privacy page that this chat is ours. The security header allows the chat's address **only on these two pages**. The list opens for Google on production | Vitest: `/app` keeps the strict header. Playwright: the button shows, covers nothing, and the page works when the chat doesn't. By hand: 20 questions to our bot before Google may come |
| **Only if decision 1 is yes:** `ci/own-address`, before 2 | The new address for the dashboard; the old one forwards. The chat stays where it is | `scripts/addresses.test.mjs`, sign-in by email and Google on production |

**By hand, between 1 and 2 (Balaji, about 30 minutes):** read both pages on the phone; give the WhatsApp number (GitHub variable `FEEDBACK_WHATSAPP`, which also switches on "Tell us what you think"); invite a second email for our sales bot, let it learn the two pages, and give it Starter.

**Staying light:** links between the pages are plain links, because Next.js otherwise loads the next page early and each one counts as a visit. The share picture is a ready file, because drawing it on the server would make our Worker much bigger.

## What it costs

| | Money |
| --- | --- |
| Pages, Search Console, measuring | ₹0 |
| Visits | A visit is about 2 of the 100,000 free requests a day, shared with all your websites |
| Our bot | ₹0, but up to 150 of about 360 free answers a day. With Workers Paid ($5 a month) there is no such wall |
| .com, only if you want it | GoDaddy: little in the first year, then [₹1,699](https://www.hostinger.com/in/compare/hostinger-domains-vs-godaddy-domains) (Hostinger's comparison of 4 Dec 2026) and 18% GST, about ₹2,000 a year. Hostinger ₹1,499 and GST. Cloudflare about $11 every year ([list, not Cloudflare's own](https://cfdomainpricing.com)) |
| .in, only if you want it | First year about ₹199, then [about ₹999](https://zoutons.com/news/godaddy-in-domain-offer-may-2026) and GST (a coupon website, May 2026). Look at the renewal price in the basket before paying |

## Risks

- **Nobody comes from Google for months.** Likely at first: adverts and Google's own AI answer stand above every website. The page still helps everyone you send it to.
- **More people ask than we can take.** Then you answer "not yet" by hand. If that is more than a few a week, the page gets a line saying that we're full.
- **Our bot says something wrong about PlugReply.** It learns only the two pages and typed answers, and gets 20 questions first.
- **Someone plays with our bot and uses the free AI.** At most 150 answers a day, and we can pause it. **The page gets old:** a change of a feature or price changes the page in the same pull request, and our bot learns again by hand.

**Not in it:** open sign-up, buying, adverts, a blog, a help centre, videos, other languages, a new logo, buying links or reviews.

## What I don't know

- Who registered `plugreply.com` and `plugreply.in`, and how many people search for each phrase. Search Console shows ours after some weeks.
- What others see: Google's results change by person, place and day. I looked once, from this laptop.
- If our page reader can read our own pages on the same Cloudflare account. If not, we type the answers.
- The real speed on a cheap phone, and the official renewal price at GoDaddy.

**Where the docs disagree:** `screens.md` calls Starter "the most picked plan", but nobody has picked one, so we don't say it. docs/00 says a new address changes the line on every website; that is true only when the chat moves too. docs/00 and docs/01 name clinics and coaching centres as customers, but the beta doesn't take them yet.
