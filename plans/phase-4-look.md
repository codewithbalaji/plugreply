# Phase 4, first piece: the look

Status: **approved by Balaji on 24 Dec 2026, with the four designs and all eight suggestions** · Written 24 Dec 2026 · **All five pull requests are merged and on dev since 24 Dec 2026** (#35 window, #36 Look screen, #37 four designs, #38 setup step, #39 logo). Six of the seven goals below are proved. Balaji hasn't closed the phase yet

**Goal:** the chat window looks like our design, and every owner picks one of four designs and gives it their own colour, name, words and logo.

**Done when** (feature #4 in docs/planning.md):

- [x] The chat window matches the design in `design/system/components/ChatWindow`, on a phone and on a computer, light and dark. **By eye: #35 was looked at in both sizes, light and dark, Balaji saw the pictures of #35 and #37, and he has the new window on his own phone. No test compares it with the design. Product cards aren't in this piece**
- [x] An owner picks one of four designs: Classic, Clean, Friendly or Bold. The button on the website changes with it. **`e2e/look.spec.ts`, computer and phone size, run 51562048584. On dev Balaji's bot is Friendly**
- [x] An owner changes the colour, the names, the words, the questions, the corner and light or dark. The preview shows each change at once. **`bot/look/page.test.tsx` and `e2e/look.spec.ts`**
- [x] After Save, the website shows it within 60 seconds. **`workers/chat-api/test/config.test.ts`, with a set clock. Balaji saw his saved look on his website; nobody timed it there**
- [x] Any colour can be read: the text on it is white or dark by itself, in each design, light and dark. **`apps/widget/color.test.ts`, with about 4,000 colours**
- [x] A new owner sees "Make it yours" as step 2 of setup, with everything already filled in. **`e2e/website.spec.ts`**
- [ ] An owner puts in their logo from a phone, and visitors see it. **Only in the browser test, in phone size and with a store on GitHub's computer. Never yet on dev, with the real store, or from a real phone**

### What is still open

| What | Who |
| --- | --- |
| On dev, from your phone: Your bot, Look, "Choose a picture", Save. After a minute your website shows the logo | Balaji |
| The chat and the Look screen on a real iPhone with Safari, in Firefox, with a screen reader, and with large letters set on the phone. A browser test now puts long Hindi and Tamil words into all four designs, 320 px wide and with the text twice as big (`e2e/look.spec.ts`); it first runs on GitHub with the pull request that closes this phase | Balaji with real phones |
| With text twice as big and a very long bot name, on a low phone (320 × 568), the name takes the room of the messages: only a strip of 32 px is left, and no message can be read. Friendly keeps 64 px. Smallest repair: its `min-height: 64px` for `.log` in all designs (`apps/widget/window/window.css`) | An agent |
| The ready-made button and window on a dark website: only the contrast is tested, nobody has looked | Balaji, one look |
| On computers with wide scrollbars, a long Friendly chat shows a thin light strip beside the big hello. Known since #37 | An agent, when we polish |

What must be done before real visitors is in [Before the first real shop](../docs/build-plan.md#before-the-first-real-shop).

## Decisions for Balaji

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | May the owner fix light or dark? | Yes, three choices: Same as the visitor's phone, Light, Dark. Ready-made: Same as the visitor's phone | A dark chat on a white website can look wrong. It is one small setting |
| 2 | How does the owner pick a colour? | 8 ready colours, and "My own colour" | Most people just tap one. The own colour is for a business with a brand |
| 3 | Take the colour from the website's logo by itself? | Not now | Docs/01 says to drop it when it takes more than a day. The owner taps a colour in 2 seconds |
| 4 | "Replies instantly" under the name? | Yes, always | It is in the design, and it is true: the first words come in about 2 seconds. When the chat has a problem, the line goes away |
| 5 | Logo now, or later? | Last, as its own pull request | It needs a place for files that visitors may see, in Supabase Storage (Balaji, 24 Dec). The rest doesn't wait for it. Until then the first letters of the business stand there |
| 6 | The small tip next to the button ("Need help choosing? Ask me") | Not now | It is optional in the design, and it can annoy visitors. The button can already carry a short text |
| 7 | Which designs can the owner choose? (Balaji's wish of 24 Dec) | Four: **Classic** (round bubbles, like WhatsApp), **Clean** (calm, little colour), **Friendly** (a big hello, very round), **Bold** (straight edges, strong lines). Ready-made: Classic | See them in [chat-designs.html](../design/explorations/chat-designs.html), with colours, light and dark. Four is enough to look different, and few enough to test each one well |
| 8 | Are all designs on every plan? | Yes | A nice chat makes a Free owner stay. If you want a reason to upgrade later, it is one line to change |

## What the owner sees

| Screen | What it does |
| --- | --- |
| Your bot: Look | The preview on top on a phone, beside the form on a computer. Below it: the four designs as small pictures to tap, then colour, business name, bot name, welcome words, up to 3 questions, corner, text on the button, light or dark. One Save button |
| Setup, step 2 of 3: Make it yours | The same form, shorter: design, bot name, colour, welcome words. "Next: add to your website", or skip it |
| Your bot | A new button "Look" |

## What the visitor sees

| Today | After this |
| --- | --- |
| A chat bubble at the top | The logo, or the first letters of the business |
| Only the name | The name, and "Replies instantly" under it |
| No time | The time under each message, small |
| Always light or dark like the phone | As the owner chose |
| One design for everybody | One of four, for the button and the window |
| Teal for everybody | The owner's colour, on the button and in the window |

The words, the three questions, the corner and the button's text already work in the chat. Only the screen to change them is missing.

## The flow in one picture

```mermaid
flowchart TD
    A["Owner opens Look"] --> B["Form with the values of today,<br/>and the real chat window as preview"]
    B --> C["Owner changes a colour or a word"]
    C --> D["The preview changes at once.<br/>Nothing is saved yet"]
    D --> C
    D --> E["Owner presses Save"]
    E --> F{"Is everything right?"}
    F -- No --> G["A plain message<br/>next to the box"]
    G --> C
    F -- Yes --> H["Saved. Your website shows it<br/>within a minute"]
    H --> I["A visitor sees the new look"]
```

## How it works

- **Saving:** the owner's browser writes `bots.look`, `name` and `store_name`, as "How your bot answers" does with the rules. The database lets owners change only their own bot. No new server door, and no migration for steps 1 to 4.
- **Light or dark** is a new value in `look`: `theme`, with `auto`, `light` or `dark`. Saved looks without it count as `auto`, because `readLook` fills in what is missing. The button and the window both follow it.
- **The designs** are one more value in `look`: `design`, with `classic`, `clean`, `friendly` or `bold`. A saved look without it is Classic. It is the same chat every time: the same parts, the same order for screen readers, the same checks. Only the styles differ, so a repair reaches all four at once. No owner can put in styles of their own: that could hide our notes or trick visitors.
- **The preview** is the real chat window in the frame that "Try your bot" already uses. The screen sends it the look that isn't saved yet. The window accepts that only in a try-out, only from our own dashboard, and checks each value as it does today.
- **Two tabs:** Save only goes through when nobody saved in between, as with the rules. Otherwise the owner reads "This was changed somewhere else".
- **Reaching the website:** the settings are kept for 60 seconds, so a change shows within a minute. That is built.
- **The logo:** PNG, JPEG or WebP, up to 10 MB, because phone photos have 3 to 8 MB. The owner’s browser makes a small PNG from it and sends only that; the picked file never leaves the phone. The server looks at the bytes, never at the name, and refuses everything else, SVG too. It gets a random name in a new store of its own that is closed to the public. Visitors get it from our chat server, which keeps copies, so the window’s safety rules stay as they are: pictures only from our own server.

## Steps

One pull request each. A fresh agent tries to break each one before you get the question to push it.

| # | Pull request | What | Size |
| --- | --- | --- | --- |
| 1 | `feat/window-look` | The chat window like the design: first letters, "Replies instantly", times, spacing. Light or dark as a value. In `apps/widget`, the shapes in `packages/shared`, and the settings the chat worker sends | Small |
| 2 | `feat/look-screen` | The screen "Look" with the live preview, and the button to it | Middle |
| 3 | `feat/chat-designs` | Clean, Friendly and Bold, for the window and the button, and the small pictures to choose from | Middle |
| 4 | `feat/setup-look` | Step 2 of setup, with the same form | Small |
| 5 | `feat/logo` | The logo: file store, upload, picture in the window | Middle |

After 2 you can give your bot its colours on `www.bkads.in/chat-test`, after 3 its design.

## When something fails

| What | What happens |
| --- | --- |
| The preview can't load | The form still works. "The preview isn't there right now", with Try again |
| Saving fails | "We couldn't save this. Check your internet and try again." What was typed stays |
| A very light colour | Dark text on it by itself. No error |
| A name that is too long, or empty | A plain message next to that box |
| The logo can't load on a website | The first letters show |

## Tests

- Light tests: each value, wrong values from an old or a changed row, the contrast for 1,000 colours, the preview's messages from a wrong page, two tabs.
- Browser tests on a computer and a phone: an owner changes the colour and the name, saves, and a visitor sees both. Pictures of all four designs in light and dark for you to look at.
- Each design is tested with a very light, a very dark and a bright colour, with long Hindi and Tamil words, and with large letters set on the phone.
- The button's file stays under 10 KB. Today it is 3.7 KB.

## What you do

- Say yes to this plan. **Done on 24 Dec 2026, with all eight suggestions.**
- Look at the pictures of the new window before pull requests 1 and 3 are merged.
- For step 5: make the bucket `logos` in Supabase, once for dev and once for production, as for the PDFs. The steps are in SETUP.md. Nothing to create at Cloudflare.

## Not in this piece

The list of chats, visitors' names and phone numbers, the nightly clean-up (all later in phase 4), product cards, other languages on the chat's own buttons (phase 7), fonts, and the open checks before the first real shop.

## Risks

| Risk | What we do |
| --- | --- |
| The preview could open a way into the real chat window | Only in a try-out, only from our dashboard's address, and a test for each |
| A look saved by hand with odd values | Both the button and the window check every value again, as today |
| Four designs are four times the looking | One set of parts, only the styles differ. Browser tests take a picture of each |
| More work for the chat worker | None: the look is already part of the settings. The computing time of an answer doesn't change |
