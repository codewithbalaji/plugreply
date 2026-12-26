# R&D before building the website chatbot SaaS

Dec 21, 2026 · @Balaji D

> This is the research behind the decisions, kept as it was on 21 Dec 2026. Where it differs from docs 01 to 07 or the planning doc (for example `tenant_id`, now `account_id`), those win.

## Decisions at a glance

You can build and run a free beta for 10 to 20 stores at ₹0, and the first spend you’d need is Cloudflare Workers Paid at $5 a month. All findings below were read from current sources on 21 December 2026. This is general information, not legal or tax advice.

| Area | Decision | What it costs |
| --- | --- | --- |
| Competitors | Win on flat rupee pricing, Hindi and Tamil, order and COD answers, and setup with no sales call | Free |
| Customers | Build for “where is my order” and COD confirmation first, with handover to the owner’s WhatsApp | Free |
| Tech | Gemma 4 26B-A4B for answers, bge-m3 for embeddings, Supabase pgvector with hybrid search, dashboard on Cloudflare (not Vercel Hobby) | Free tiers |
| Costs | About $0.23 (about ₹19) of AI per 1,000 messages; free AI covers about 480 messages a day | ₹0 until then |
| Payments | Start with Dodo Payments, move to Razorpay after GST registration | Fees per sale only |
| Distribution | Script tag and a free WordPress.org plugin first; Shopify app later | Shopify listing $19 once |
| Legal | You are the stores’ data processor: write a privacy policy, terms, refund policy and a data processing addendum | Free; a one-time CA talk is optional |
| Planning docs | Five short docs, written so the Claude Code agent team can build from them | Free templates |

## Competitors

Most AI chat tools cost $33 to $150 a month (about ₹3,000 to ₹13,000) before usage fees, and reviews keep naming confusing pricing, cluttered dashboards and weak onboarding. That leaves room for a simple tool with flat rupee prices.

| Tool | Cheapest paid plan | Free plan | Main complaints |
| --- | --- | --- | --- |
| [Tidio Lyro](https://www.tidio.com/pricing/) | $33/mo, 50 conversations | 50 human + 50 AI chats, AI ones don’t renew | Price rises with AI use, confusing pricing, AI sometimes wrong ([G2](https://g2.com/products/tidio/reviews?page=5)) |
| [Chatbase](https://www.chatbase.com/pricing) | $40/mo, 700 message credits | 7-day trial only | Generic bot, no store or COD features; branding removal $99/mo |
| [Intercom Fin](https://fin.ai/pricing) | $0.99 per resolved chat, $49/mo minimum + $19 seat | None | Built for SaaS and mid-size firms, too costly for small stores |
| [Shopify Inbox](https://apps.shopify.com/chat) | Free | Free, with an AI sales assistant | No email replies, no API, slow AI replies; Hindi and Tamil support not confirmed |
| [Gorgias](https://apps.shopify.com/helpdesk) | $10/mo, 50 tickets; AI agent extra | None | “Overkill for a small store” |
| [Interakt](https://apps.shopify.com/interakt-sales) | $41/mo + WhatsApp fees; AI only on $99 plan | None | Indian reviewers name poor onboarding and support |
| [AiSensy](https://aisensy.com/pricing) | ₹1,500/mo + ₹1,350 for 1,000 AI messages | None | WhatsApp only, AI is an add-on |
| [Zoko](https://www.zoko.io/pricing) | $49.99/mo; order-status AI $24.99 extra | None | Order-status bot sold separately |
| Manifest AI / BIK | $500/mo minimum ([eesel](https://www.eesel.ai/blog/manifest-ai-pricing)) | None | One Indian store reported denied service after paying |

Your product has to beat Shopify Inbox, which every Shopify store already has free. The four ways to beat it are Hindi and Tamil answers, real order and COD answers, WhatsApp handover, and WooCommerce support. Zoko selling order-status as a paid add-on shows stores value it.

Not checked: Gallabox and Haptik pricing, and Chatbase complaints.

## Customers

Indian store owners most want fewer “where is my order” messages and fewer failed cash-on-delivery orders, at a price they can predict.

1. **Order status:** about 18% of support tickets, up to 30% for some brands ([ClickPost](https://www.clickpost.ai/en-us/blog/wismo-statistics)). One merchant puts it near 40%, and says bots often show only a tracking link ([Shopify Community](https://community.shopify.com/t/how-do-you-handle-where-is-my-order-messages/644210)).
2. **COD returns:** COD orders come back 37.5% of the time against 5.3% for prepaid, mostly refusals, bad addresses and unreachable buyers ([ClickPost](https://www.clickpost.ai/blog/ecommerce-rto-statistics-india)). A chat that confirms the address and nudges buyers to pay online fits this pain.
3. **Fake COD orders:** owners check by hand with calls or messages ([Shopify Community](https://community.shopify.com/t/reducing-fake-cod-orders-on-shopify-looking-for-merchant-feedback/580137)).
4. **WhatsApp:** 86% of Indian adults message a business weekly ([Kantar for Meta, 2022](https://bestmediainfo.com/2022/10/86-of-indian-adults-message-a-business-at-least-once-a-week-highest-in-the-world-kantar-survey)). Handover and lead alerts should go to the owner’s WhatsApp.
5. **Flat pricing:** owners complain about hidden message fees ([Shopify Community](https://community.shopify.com/t/best-and-budget-friendly-whatsapp-api-for-shopify/321979)).
6. **Answers only from store data:** owners fear a bot inventing a policy or delivery promise, and want handover with context ([Shopify Community](https://community.shopify.com/t/discussion-where-is-ai-customer-support-actually-failing-merchants-and-what-would-make-it-genuinely-useful/629598)).
7. **Easy setup:** onboarding and support are the top complaints about Tidio and Interakt.
8. **Free tier size:** one merchant said free tools are enough at 5 to 10 chats a day and AI pays off above 20 a day.

Demand for Hindi and Tamil is not proven: the only data found is old, and Hinglish may matter more than pure Hindi. Ask about it in your interviews.

**Free places to talk to store owners:** [Shopify Community](https://community.shopify.com/), the Facebook groups “Shopify Entrepreneurs India” and “Shopify India Sellers” (activity not checked), WordPress.org support forums for WooCommerce chat plugins, and r/shopify, r/IndianStartups and r/ecommerceindia (Reddit pages could not be read).

## Tech

The planned stack works on free tiers, with one change: host the Next.js dashboard on Cloudflare, because [Vercel Hobby’s terms](https://vercel.com/terms) allow only personal, non-commercial use.

**Free-tier limits that matter**

| Service | Free limit | Watch out for |
| --- | --- | --- |
| [Supabase](https://supabase.com/pricing) | 500 MB database, 5 GB egress, 50,000 users, 2 projects | Pauses after 1 week idle; no backups; Pro is $25/mo |
| [Workers](https://developers.cloudflare.com/workers/platform/limits/) | 100,000 requests/day | 10 ms CPU per request; waiting on AI or the database doesn’t count, but page parsing can |
| [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) | 10,000 neurons/day | Paying past that needs Workers Paid ($5/mo), then $0.011 per 1,000 neurons |
| [R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB storage, free egress | Price per GB rises on 1 Jan 2027 |
| [Browser Rendering](https://developers.cloudflare.com/browser-rendering/limits/) | 10 minutes/day; 5 crawls/day of 100 pages | Too small for regular crawling |
| [Turnstile](https://developers.cloudflare.com/turnstile/plans/) | Unlimited | 10 hostnames per widget, so run it on your domain |

**Models (Workers AI).** Use [Gemma 4 26B-A4B](https://developers.cloudflare.com/workers-ai/models/) for answers: $0.10 in and $0.30 out per million tokens, long context, tool calling for the agentic phase. Use [bge-m3](https://huggingface.co/BAAI/bge-m3) for embeddings: 1,024 dimensions, 100+ languages. No official page confirms Tamil answer quality, so test 30 to 50 real Hindi and Tamil questions against Gemma 4, GLM-4.7-flash and Llama 3.3 70B before you commit. Keep the model name behind one function so you can swap it.

**RAG on Supabase.** Use an [HNSW index](https://supabase.com/docs/guides/ai/vector-indexes/hnsw-indexes) and Supabase’s [hybrid search recipe](https://supabase.com/docs/guides/ai/hybrid-search) (full text plus vectors). Use the `simple` text config for Hindi and Tamil, since `english` doesn’t stem them. Split pages by heading into chunks of about 300 to 500 tokens, store the URL and title for citations, and re-embed only pages that changed. Storing vectors as `halfvec` roughly halves space.

**Keeping stores’ data apart.** Put `tenant_id` on every table and turn on [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security). The chat Worker’s secret key skips row-level security, so the search function itself must filter by store, with a test that store A never sees store B’s chunks. Turn on `hnsw.iterative_scan` so a filtered search still returns enough results.

**Crawling and PDFs.** Read the site’s `sitemap.xml` (Shopify and WordPress always have one), respect `robots.txt`, fetch pages without a browser, and convert with Workers AI [`toMarkdown`](https://developers.cloudflare.com/workers-ai/features/markdown-conversion/), which also reads PDFs. Use Cloudflare’s [`/crawl`](https://developers.cloudflare.com/browser-rendering/rest-api/crawl-endpoint/) only for sites without a sitemap. Skip Firecrawl for now: self-hosting is AGPL and the cloud plan is $19/mo after 1,000 credits.

**Widget.** A small loader script draws the chat button inside a shadow DOM, so the store’s styles can’t break it. The chat window is an iframe on your own domain, which keeps it apart from the store’s scripts and lets Turnstile run once per chat. Each bot gets a public key and a list of allowed domains, checked on every request. Add [rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) per bot and session, plus monthly plan caps counted in Supabase.

## Costs

Answering 1,000 chat messages costs about $0.23 (about ₹19) on Workers AI, so even a ₹999 plan with a few thousand messages leaves a wide margin. The estimate assumes 1,500 input tokens (question plus retrieved text) and 250 output tokens per message.

| Model | Cost per 1,000 messages | Free messages a day |
| --- | --- | --- |
| Gemma 4 26B-A4B (pick) | $0.225 | about 480 |
| GLM-4.7-flash | about $0.19, more with reasoning tokens | about 575 |
| Llama 3.1 8B | about $0.16 | about 670 |
| Llama 3.3 70B | about $1.00 | about 110 |
| [Gemini 2.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/pricing) (paid) | $0.25 | Free tier trains on your data, so avoid it |

```latex
\text{per message} = 1500 \times \frac{9091}{10^6} + 250 \times \frac{27273}{10^6} \approx 20.5 \text{ neurons}
```

At $0.011 per 1,000 neurons that is $0.225 per 1,000 messages, and the free 10,000 neurons a day cover about 480 messages. Training one store’s site (about 400,000 tokens with bge-m3) costs about 430 neurons once.

**When the free tiers run out (estimates)**

- **Supabase storage:** a 200-page store makes about 1,000 chunks, about 12 MB with full vectors or 8 MB with `halfvec`. The 500 MB database fits about 30 to 50 stores. Chat logs add about 15 MB a month at 500 messages a day; move old ones to R2 if space gets tight.
- **Workers AI:** about 480 messages a day across all stores.
- **Spend order:** Workers Paid at $5/mo first (AI past the free limit, crawl CPU), then Supabase Pro at $25/mo past about 30 stores or when you need backups.

To stop Supabase pausing before launch, ping it daily from a free GitHub Action or Cloudflare cron.

## Payments

Start with Dodo Payments: it takes an individual with just a PAN, and as merchant of record it handles GST and invoices for you. Move to Razorpay once you register for GST and have steady sales, since it costs about half as much per sale.

|  | [Dodo Payments](https://dodopayments.com/pricing) | [Razorpay](https://razorpay.com/pricing) | [Cashfree](https://www.cashfree.com/payment-gateway-charges/) |
| --- | --- | --- | --- |
| India cards and UPI | 4% + ₹15, +0.5% on subscriptions | 2% + GST, +0.5% subscriptions add-on | 1.95% + fee per mandate |
| International cards | +1.5% | 3% + GST | 2.99% |
| UPI Autopay | Yes | Yes | Yes |
| Handles GST for you | Yes | No | No |
| Signup as an individual | PAN, ID with selfie, own bank account ([verification](https://docs.dodopayments.com/miscellaneous/verification-process)) | “Individual/Unregistered” type ([KYC](https://razorpay.com/docs/payments/kyc)) | Not checked |
| Fee on a ₹999 plan | about ₹60 | about ₹29 | Not worked out |
| Payouts | Twice a month, USD by SWIFT | About 2 days | Next day on promotion |

**What both need before going live:** a public HTTPS site showing what you sell, prices with billing period, Terms, Privacy Policy, Refund and Cancellation policy, and a contact ([Razorpay’s list](https://razorpay.com/docs/payments/dashboard/account-settings/business-website-details/)).

**RBI rules for recurring charges** ([RBI e-mandate framework](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13374)): the first charge needs extra authentication, later ones up to ₹15,000 don’t, the customer gets a notice 24 hours before each debit, and they can cancel any time. Both your plan prices are well under the limit.

**Others:** Stripe India accepts new accounts by invite only ([Stripe](https://support.stripe.com/questions/stripe-accounts-are-invite-only-in-india)). Lemon Squeezy is reported to have closed new sign-ups ([report](https://ecorpit.com/lemon-squeezy-shutting-down-stripe-managed-payments-migration-2027/), third-party).

**Ask Dodo support before launch:** its payout fee (the pages show both $25 per SWIFT payout and $5 under $1,000), and whether you still need your own GST registration.

## Distribution

Launch with the script tag plus a free WordPress.org plugin, both billed through your own checkout. Add the Shopify app once the product is stable, because Shopify requires its own billing and a review.

**Shopify App Store**

- **Cost:** free partner account; a one-time [$19 registration fee](https://shopify.dev/docs/apps/launch/distribution/revenue-share) to list publicly.
- **Revenue share:** 0% on your first $1M, then 15%, plus a 2.9% processing fee.
- **Billing:** merchants must pay through [Shopify Billing](https://shopify.dev/docs/apps/launch/billing), priced in USD, so Dodo or Razorpay can’t be used inside the app. Payouts arrive twice a month with a $25 minimum.
- **Adding the widget:** use a [theme app extension app embed block](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration), kept under about 10 KB. Script tags are [being shut off on storefronts](https://shopify.dev/docs/apps/build/online-store/script-tag-deprecation/storefront) from 1 Mar 2027.
- **Review must-haves:** the three [privacy webhooks](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance), an embedded admin with App Bridge, sign-in right after install, and an English demo video ([requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements)).

**WordPress.org plugin directory** ([guidelines](https://developer.wordpress.org/plugins/wordpress-org/detailed-plugin-guidelines/))

- Free to list; code must be GPL and readable.
- SaaS plugins are allowed if the readme names your service and links its terms and privacy policy.
- Plan limits must be enforced on your server, not locked in the plugin; “powered by” links inside the plugin must be opt-in. (Checked 22 Dec 2026: a hosted service may brand its own output, so the line inside our chat window is allowed.)
- The review queue was near zero in June 2026 ([team update](https://make.wordpress.org/plugins/2026/06/13/update-on-the-status-of-the-team-june-2026/)).

Skip the WooCommerce Marketplace for now: it keeps 30% of revenue ([Woo](https://developer.woocommerce.com/docs/woo-marketplace/payouts-and-revenue-share)).

## Legal basics

You can start as an individual with no company and no GST registration, but you need four public documents before taking payments: privacy policy, terms, refund policy and a data processing addendum for stores. This is general information, not legal or tax advice.

**DPDP Act and Rules** (newer and longer: [legal-sources.md](legal-sources.md))

- **When:** the core duties (notice, consent, security, deletion, breach reporting) start on 13 May 2027 ([PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)). A proposal to move this earlier was not confirmed as notified.
- **Your role:** each store is the data fiduciary for its visitors’ chats, and you are its data processor, so stores need a contract with you.
- **Your data processing addendum should cover:** processing only on the store’s instructions, security, breach notice to the store, deletion on cancel or uninstall, sub-processors (Supabase, Cloudflare, the AI model), a retention period, and help with visitors’ requests ([India Briefing](https://www.india-briefing.com/news/dpdp-rules-2025-india-data-protection-law-compliance-40769.html)).
- **In the widget:** a short line saying the chat is answered by AI, linking to the store’s privacy policy.

**GST**

- Registration isn’t needed below ₹20 lakh turnover a year for services, even when selling to other states ([India Briefing](https://www.india-briefing.com/news/gst-compliance-for-saas-and-cloud-computing-in-india-explained-39021.html), [TaxGuru](https://taxguru.in/goods-and-service-tax/gst-not-payable-on-inter-state-supplies-of-taxable-services-by-exempt-persons.html)).
- Once registered, SaaS is taxed at 18%; sales abroad can be zero-rated with a free yearly LUT.
- Ask a CA how Shopify payouts and Dodo sales count for GST.

**Income tax:** presumptive taxation for professionals (old 44ADA) likely doesn’t cover SaaS income ([IT Dept](https://www.incometaxindia.gov.in/w/who-is-eligible-to-take-advantage-of-the-presumptive-taxation-scheme-of-section-44ada-)). It will probably count as business income next to your salary, under the new Income Tax Act 2025; a CA can confirm.

**Registration:** [Udyam](https://www.udyamregistration.gov.in/) is free with Aadhaar if a bank later asks for business proof. Agents who charge for it are not authorised.

**Your day job:** check your employment contract for outside-work and IP clauses, and build only on your own time, devices and accounts.

**Free policy tools:** Shopify’s free [policy generator](https://www.shopify.com/tools/policy-generator) gives a starting privacy, refund and terms text. Add SaaS clauses yourself: subscription and cancellation, an AI-answer disclaimer, and the data processing addendum.

## Planning docs

Five short docs, each with a free template, are enough, and they double as the spec your Claude Code agent team builds from.

| Doc | What it holds | Free template |
| --- | --- | --- |
| 1. Product brief (1 page) | Problem, customer, one-line value, 3 to 5 core features, channels, revenue and costs, one key metric | [Lean Canvas](https://www.atlassian.com/software/confluence/resources/guides/how-to/lean-canvas); short [PR/FAQ](https://coda.io/@colin-bryar/working-backwards-how-write-an-amazon-pr-faq) |
| 2. Feature spec (PRD) | Problem, evidence, success measure, audience, features by phase, time budget, risky details, things left out, and per feature: user stories, “done when” checks, edge cases, plan limits | [Lenny’s PRD](https://www.atlassian.com/software/confluence/templates/lennys-product-requirements); [Shape Up pitch](https://basecamp.com/shapeup/1.5-chapter-06) |
| 3. Screens and user flow | List of every screen, one flow per key task with empty and error states, plain-language copy and defaults per screen; setup wizard in most detail | [NN/g wireflows](https://www.nngroup.com/articles/wireflows/); [Excalidraw](https://github.com/excalidraw/excalidraw), [Penpot](https://penpot.app/), [Figma Starter](https://help.figma.com/hc/en-us/articles/13838684089751-Starter-plan-overview) |
| 4. Tech design (1 to 3 pages) | Goals and non-goals, system diagram, APIs, tables, RAG pipeline, usage limits, alternatives considered, security and multi-tenant rules | [Design Docs at Google](https://www.industrialempathy.com/posts/design-docs-at-google/); [Supabase multi-tenant guide](https://supabase.com/kb/faqs/database/multi-tenant-isolation) |
| 5. Pricing and plans | Value metric (messages a month), 2 to 4 tiers with who each is for, limits, upgrade triggers, free plan vs trial, rupee pricing, discount rules | [Stripe pricing guide](https://stripe.com/resources/more/saas-pricing-and-packaging-strategy); [Lenny on SaaS pricing](https://www.lennysnewsletter.com/p/pricing-your-saas-product) |

**Writing them for AI agents** ([Claude Code best practices](https://code.claude.com/docs/en/best-practices), [GitHub Spec Kit](https://github.github.com/spec-kit/))

- The PRD is the “what and why”; the tech design is the plan; each feature’s “done when” checks become the agents’ definition of done.
- Keep CLAUDE.md under 200 lines: commands, environment variables and rules the code can’t show, pointing to the docs.
- The “things left out” list matters most, because agents tend to over-build.
- Have a subagent check each finished feature against the spec.

**Checking demand before you code (free)**

- Talk to 3 to 5 store owners using [The Mom Test](https://mtlynch.io/book-reports/the-mom-test/): ask how they handle customer questions today and what it costs them, not whether they’d use your bot. End each talk by asking for a small commitment, such as joining the beta.
- Optionally put up a [one-page waitlist](https://echai.ventures/startingup/validate-idea/how-to-run-a-landing-page-fake-door-test) with plan prices and see who signs up.

## Next steps and what costs money

Nothing has to be paid before your first customers; every cost below can wait until there is revenue.

1. Talk to 3 to 5 Indian store owners about order questions, COD and languages.
2. Run 30 to 50 real Hindi and Tamil questions through the three candidate models.
3. Write the five planning docs from this research.
4. Ask Dodo support about payout fees and GST before launch.

| Item | Cost | When |
| --- | --- | --- |
| Cloudflare Workers Paid | $5/mo | Above about 480 AI messages a day, or when crawls hit the CPU limit |
| Supabase Pro | $25/mo | Past about 30 stores, or when you need backups |
| Shopify App Store listing | $19 once | When you add the Shopify app |
| Dodo Payments fees | About 4.5% + ₹15 per sale | Each sale |
| CA consultation | Optional | Before or soon after the first paid customer |

Still unverified: Tamil answer quality, Shopify Inbox language support, demand for Hindi and Tamil, Reddit discussions, and the storage estimates.
