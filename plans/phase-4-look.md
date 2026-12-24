# Phase 4, first piece: the look

Status: **waiting for Balaji's yes** · Written 24 Dec 2026

**Goal:** the chat window looks like our design, and every owner gives it their own colour, name, words and logo.

**Done when** (feature #4 in docs/planning.md):

- [ ] The chat window matches the design in `design/system/components/ChatWindow`, on a phone and on a computer, light and dark
- [ ] An owner changes the colour, the names, the words, the questions, the corner and light or dark. The preview shows each change at once
- [ ] After Save, the website shows it within 60 seconds
- [ ] Any colour can be read: the text on it is white or dark by itself
- [ ] A new owner sees "Make it yours" as step 2 of setup, with everything already filled in
- [ ] An owner puts in their logo from a phone, and visitors see it

## Decisions for Balaji

| # | Question | My suggestion | Why |
| --- | --- | --- | --- |
| 1 | May the owner fix light or dark? | Yes, three choices: Same as the visitor's phone, Light, Dark. Ready-made: Same as the visitor's phone | A dark chat on a white website can look wrong. It is one small setting |
| 2 | How does the owner pick a colour? | 8 ready colours, and "My own colour" | Most people just tap one. The own colour is for a business with a brand |
| 3 | Take the colour from the website's logo by itself? | Not now | Docs/01 says to drop it when it takes more than a day. The owner taps a colour in 2 seconds |
| 4 | "Replies instantly" under the name? | Yes, always | It is in the design, and it is true: the first words come in about 2 seconds. When the chat has a problem, the line goes away |
| 5 | Logo now, or later? | Last, as its own pull request | It needs a new public file store at Cloudflare, and one step from you. The rest doesn't wait for it. Until then the first letters of the business stand there |
| 6 | The small tip next to the button ("Need help choosing? Ask me") | Not now | It is optional in the design, and it can annoy visitors. The button can already carry a short text |

## What the owner sees

| Screen | What it does |
| --- | --- |
| Your bot: Look | The preview on top on a phone, beside the form on a computer. Below it: colour, business name, bot name, welcome words, up to 3 questions, corner, text on the button, light or dark. One Save button |
| Setup, step 2 of 3: Make it yours | The same form, shorter: bot name, colour, welcome words. "Next: add to your website", or skip it |
| Your bot | A new button "Look" |

## What the visitor sees

| Today | After this |
| --- | --- |
| A chat bubble at the top | The logo, or the first letters of the business |
| Only the name | The name, and "Replies instantly" under it |
| No time | The time under each message, small |
| Always light or dark like the phone | As the owner chose |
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

- **Saving:** the owner's browser writes `bots.look`, `name` and `store_name`, as "How your bot answers" does with the rules. The database lets owners change only their own bot. No new server door, and no migration for steps 1 to 3.
- **Light or dark** is a new value in `look`: `theme`, with `auto`, `light` or `dark`. Saved looks without it count as `auto`, because `readLook` fills in what is missing. The button and the window both follow it.
- **The preview** is the real chat window in the frame that "Try your bot" already uses. The screen sends it the look that isn't saved yet. The window accepts that only in a try-out, only from our own dashboard, and checks each value as it does today.
- **Two tabs:** Save only goes through when nobody saved in between, as with the rules. Otherwise the owner reads "This was changed somewhere else".
- **Reaching the website:** the settings are kept for 60 seconds, so a change shows within a minute. That is built.
- **The logo:** PNG, JPEG or WebP, up to 1 MB. The browser makes it small first. The server looks at the first bytes of the file, never at its name, and refuses SVG. It gets a random name in a new public store. The window's safety rules allow pictures only from there.

## Steps

One pull request each. A fresh agent tries to break each one before you get the question to push it.

| # | Pull request | What | Size |
| --- | --- | --- | --- |
| 1 | `feat/window-look` | The chat window like the design: first letters, "Replies instantly", times, spacing. Light or dark as a value. In `apps/widget`, the shapes in `packages/shared`, and the settings the chat worker sends | Small |
| 2 | `feat/look-screen` | The screen "Look" with the live preview, and the button to it | Middle |
| 3 | `feat/setup-look` | Step 2 of setup, with the same form | Small |
| 4 | `feat/logo` | The logo: file store, upload, picture in the window | Middle |

Pull requests 1 and 2 bring most of what you asked for. After 2 you can try it on `www.bkads.in/chat-test`.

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
- Browser tests on a computer and a phone: an owner changes the colour and the name, saves, and a visitor sees both. Pictures of the window in light and dark for you to look at.
- The button's file stays under 10 KB.

## What you do

- Say yes to this plan, with or without changes to the six decisions.
- Look at the pictures of the new window before pull request 1 is merged.
- For step 4: one new file store in Cloudflare. I give you the exact steps.

## Not in this piece

The list of chats, visitors' names and phone numbers, the nightly clean-up (all later in phase 4), product cards, other languages on the chat's own buttons (phase 7), fonts, and the open checks before the first real shop.

## Risks

| Risk | What we do |
| --- | --- |
| The preview could open a way into the real chat window | Only in a try-out, only from our dashboard's address, and a test for each |
| A look saved by hand with odd values | Both the button and the window check every value again, as today |
| More work for the chat worker | None: the look is already part of the settings. The computing time of an answer doesn't change |
