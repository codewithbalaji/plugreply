# Reading ordinary websites better

Status: **approved by Balaji on 23 Dec 2026, with all suggestions** · Written 23 Dec 2026 · Pull request 1 is merged (#17); pull request 2 is built, not merged

**Goal:** the bot knows what visitors ask most (phone, address, prices, products), and the owner is never told "Learned" about an empty page.

**Why:** we tried our reader on 13 small Indian business websites. 8 were read well, 2 partly, 3 not. Scrapy found the same pages and text, so we keep our own reader and fix it.

**Done when:**

- [ ] An owner with a free Google Sites or Wix address is told at once that it can't work, and why
- [ ] A phone number that is only at the bottom of the home page can be found by the search
- [ ] A page that is nearly empty says "Couldn't read"
- [ ] A shop's first 50 pages hold products before blog posts

## The flow in one picture

```mermaid
flowchart TD
    A["Owner types the address"] --> B{"Free Google Sites<br/>or Wix address?"}
    B -- Yes --> C["Say why it can't work,<br/>and what to use instead"]
    B -- No --> D["Find the pages"]
    D --> E["Put them in order: home, delivery,<br/>contact and prices, other pages,<br/>products, then blog posts"]
    E --> F["Read a page"]
    F --> G{"Enough words?"}
    G -- No --> H["Couldn't read this page"]
    G -- Yes --> I["Save it. From the home page,<br/>also the top and bottom parts"]
    I --> J["Bot knows the phone,<br/>the address and the products"]
    H --> K["Owner adds an answer<br/>(part E)"]

    classDef owner fill:#CCFBF1,stroke:#0F766E,color:#134E4A
    classDef problem fill:#FEF3C7,stroke:#B45309,color:#78350F
    class A,J,K owner
    class C,H problem
```

Green: what the owner does or sees. Yellow: something can't work, and we say so. Purple: what PlugReply does by itself.

## Decisions for Balaji

Balaji said "yes to all" on 23 Dec 2026. They are recorded in `docs/decisions/`.

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | Free addresses such as `sites.google.com/view/shop` and `name.wixsite.com/shop`: read them, or say that they can't work? | Say it clearly now. Don't build reading them | **Our chat button couldn't work there anyway.** Wix allows extra code only with your own domain, which needs a paid Wix plan. Google Sites puts code in a closed box inside the page. Reading them would be a big change for a bot nobody can use |
| 2 | Take the top and bottom of which pages? | Only the home page | Phone and address are the same on every page. On one shop, keeping them everywhere made the text 64% longer and full of repeats |
| 3 | When is a page "nearly empty"? | Fewer than 40 letters below the title, or fewer than 20 when it has at least 3 digits. Vowel signs count | Changed on 23 Dec 2026, after the review. With a plain 40, 13 of 14 short useful pages failed (a phone number, prices, opening hours), most of them in Hindi and Tamil. Now 12 of the 14 pass, and the empty app in our test, with 9, still fails |

## The fixes, best first

I checked each cause in our code.

### 1. Free addresses with a path

- **The owner notices:** "We couldn't open your website", though it opens on their phone.
- **Cause:** we keep only the name before the first `/`. For Google Sites that is Google's own front page.
- **Fix now:** `createBotRequest` in `packages/shared/src/schemas/bots.ts` refuses `sites.google.com` and names ending in `.wixsite.com`, `.wixstudio.io` or `.wixstudio.com`, with the words below. An address of the owner's own that leads there ends the run with the same words. The same check serves setup and "Change the address". Free addresses with a name of their own (`shop.blogspot.com`, Zoho, Netlify) keep working.
- **Words:** Google Sites: "Our chat button doesn't work on websites made with Google Sites. You need another website for your bot." Free Wix: "Our chat button doesn't work on free Wix websites. To use it, connect your own web address in Wix. That needs a paid Wix plan." One sentence for both would send the owner of a Google Site to buy an address that doesn't help.
- **Check:** Vitest for both, with and without a path, and for Blogger and Zoho, which stay allowed.

**If we ever read them,** a path touches all of this. That is why it isn't a small fix:

| Place | What would change |
| --- | --- |
| `websiteHost`, `bots.website_url` and its check | Both hold a name only |
| `change_website`, `name_business`, the two starting names | They build the business's name from the address |
| `allowed_domains`, and "is it live on your website" | They hold names only. `sites.google.com` would allow the bot on **everybody's** Google Site |
| "Same website" in `fetch-page.ts` and `addresses.ts` | Must stay inside the path, or we would read other people's websites |
| `discover.ts`: first page, sitemap, and "sent to the home page" | All start at `/` |
| `robots.txt` | Stays at the front, for the whole of Google Sites |

### 2. Contact details only at the bottom of the page

- **The owner notices:** the bot doesn't know the phone number, email or address (3 of 13 websites).
- **Cause:** Cloudflare's text converter drops `<header>` and `<footer>` unless we name the parts we want. `packages/ai/src/index.ts` names none.
- **Checked first (23 Dec 2026):** the real converter, from a small Worker that was never deployed, on four made-up pages. It is free for web pages.

| Page | As before | `body` | `header, footer` | Kept in the end |
| --- | --- | --- | --- | --- |
| Tailor, details in `<footer>` | Phone, address, email missing | All there | All there | All of them |
| Footer in a plain `<div>` | All there | The same | Nothing | Nothing to add |
| Two menus of 60 links | Phone only in the hidden data | 5,034 letters, nearly all menu | 4,951 letters | The one line with the phone number |
| The made-up shop | 1,232 letters | 2,207 | 976 | Nothing: there was no number yet |

- **Fix, a little different from the first plan:** not the whole page (`body`), because that brings the menus into the middle of the text. `page.ts` asks a second time, for the top and bottom only, and only for the home page. `contactText` looks at each line: does it hold a call, email, WhatsApp or map link, an email, about 6 digits (years don't count), or opening hours? Such a line stays wherever it stands: a heading, a link, beside the copyright. Of a line of links only those stay. Other lines stay too, so an address on three lines isn't cut. When no line is useful, nothing is kept. The rest becomes a piece of its own, and the page's other pieces stay as they were.
- **What the first search score showed (23 Dec 2026):** saved, but not found. Under the page's long title, "Shop phone: 90000 00007" came 13th for "what is your phone number?" (closeness 0.41). So the piece's heading now says what it holds, for example "Contact, phone number" (`nameContact`). With the real AI on the made-up shop it then came 3rd (0.51), also when asked in Tamil and Hinglish, and 4th in Hindi. The 50 questions stayed at 47.
- An address without any number, and with nothing else beside it, is still lost. So is a call button that is only a picture: the converter drops it.
- WhatsApp and call links now keep their number in every usual form, on every page, and emails that Cloudflare hides from robots can be read.
- A learned home page isn't replaced when only its bottom is left (a website that is down, or was rebuilt).
- `chunkVersion` in `packages/shared/src/chunks.ts` went up. Pages learned before keep their old text until the owner presses "Learn again", which then saves every page once more.
- **Check:** the made-up shop gets a phone number only in its footer, and the question "what is your phone number?" must find it, though the contact page has another number. It is counted apart from the 50. The search score stays at 45 of 50 or more.

### 3. A nearly empty page says "Learned"

- **The owner notices:** "Learned", but the bot knows nothing from that page. This happens with websites that need JavaScript.
- **Cause:** in `page.ts` one letter below the title is enough.
- **Fix:** ask for the letters of decision 3. The reason on screen becomes "We found almost no words on this page."
- **Check:** Vitest: 9 letters fail; short contact, price and opening-hours pages in English, Hindi and Tamil pass.
- It makes us honest; it doesn't read the page. Product pages with only their products missing still pass.

### 4. The wrong 50 pages

- **The owner notices:** the bot knows the blog but no products. On one shop, 24 of the first 50 were blog posts, and none was a product.
- **Cause:** in `addresses.ts`, products, blog posts and all other pages get the same place: 0. WordPress posts often have an ordinary address, such as `/my-post/`, so the address alone can't tell.
- **Fix:** other pages 10, products 5, blog posts 0. A page from a sitemap list of posts counts as a blog post, in `discover.ts`. Careful: WordPress calls its lists `wp-sitemap-posts-page-1` and `wp-sitemap-posts-product-1`, so "posts" in the name isn't enough.
- "contacts" joins the important words, and "feeds" the places we skip.
- **Check:** Vitest with the lists of WordPress, WooCommerce and Shopify.

**Built a little differently (pull request 1, 23 Dec 2026):** tags and authors go last with the posts, or a WordPress shop's tags would push its products out. Addresses with a date (`/2026/12/...`) count as posts. Lists of products are opened before lists of posts, because we open at most 10 lists. After the review:

- At most 10 collections or categories come before the products, or a shop with 45 collections had no product in its first 50. One of the 10 lists we open is always a list of products.
- The same page in another language goes last. A shop in 5 languages had 5 copies of each page, and no products.
- In a list that says "page", an address such as `/products/pump-1/` or `/news/` is an ordinary page.
- A page that was learned keeps its old text, whatever the new rule thinks of it. An empty page learned before this change therefore stays "Learned", now with "We found almost no words on this page." The owner can remove it.

**Known, and left as it is:**

- **A bot that is already full keeps its pages.** Learned pages keep their places in the plan, so "Learn again" gives a full bot no products until the owner removes some pages.
- **WordPress posts that are really service pages** (`/price-list/`, `/our-services/`) go last with the posts, because their list says "post". With more than 50 other pages they are left out.
- **Pages that only say "Page not found", "Coming soon", "Checking your browser" or a cookie notice** have more than 40 letters and still say "Learned". We found no small rule that works in English, Hindi and Tamil.
- **One short line without digits** ("Free delivery in Chennai. No returns.") says "Couldn't read". The owner can add an answer.
- **A website of the owner's own address, built with Google Sites**, looks like any other website to us.

## Steps

| Pull request | Holds | Files |
| --- | --- | --- |
| **1.** `fix/honest-reading` | Fixes 1, 3 and 4 | `schemas/bots.ts`, `page.ts`, `addresses.ts`, `discover.ts`, `learning-words.ts` |
| **2.** `feat/contact-details` | Fix 2, after its check | `packages/ai`, `page.ts`, `chunks.ts`, `evals/` |

After each merge: "Learn again" on `www.bkads.in` on dev, and compare what it knows.

## What you do

- [x] Say yes or no to the decisions
- [ ] Say yes before I press the "Search score" button for fix 2. It uses a little of the day's free AI

## Risks

| Risk | What we do |
| --- | --- |
| The converter's option doesn't work as its page says | It does: tried on 23 Dec 2026 |
| The bottom of the home page brings menus and rubbish into the search | Lines of links and copyright lines go. A menu made of plain words would stay. The search score must not fall |
| A short but useful page is called empty | The rule of decision 3 was tried on 14 short pages. A page learned before keeps its text, and the owner can add an answer (part E) |
| Learning everything again uses the free AI | Only when an owner presses "Learn again", and 50 pages cost under 1% of a day |

## Not in this plan

- **Packed sitemaps (`.xml.gz`).** Ours can't read them, but none of the 13 websites had one.
- **Websites that need JavaScript** (2 of 13). They need a real browser; Cloudflare's free one has 10 minutes a day. Look again when owners ask.
- **A website that checks for bots** (1 of 13): we don't get around it. **A hacked home page** (1 of 13): no small, safe fix.
- **Leftover pages of a website's theme:** the owner can remove them already.

## Review notes (Claude, 23 Dec 2026)

- I first planned to read addresses with a path, because the test called it the most serious problem. Then I checked whether our button can be put there at all. It can't.
- 13 websites show which problems exist, not how common they are. No Squarespace website, no Wix website with its own domain and no website fully in Tamil was tried.
- **Not proven:** the search score with the new piece, the numbers 40 and 20 on real websites, and the time our real worker needs on heavy pages.

**Sources:** the experiment of 23 Dec 2026; Cloudflare on [how pages become text](https://developers.cloudflare.com/workers-ai/features/markdown-conversion/how-it-works/) and [its options](https://developers.cloudflare.com/workers-ai/features/markdown-conversion/conversion-options/); Wix on [extra code](https://support.wix.com/en/article/embedding-custom-code-on-your-site) and [plans](https://support.wix.com/en/article/wix-premium-plans); [code on Google Sites](https://steegle.com/google-sites/how-to/insert-custom-code) (not Google's own page).
