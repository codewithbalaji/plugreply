# BellReply

BellReply puts a friendly AI chat helper on small online shops. The people using our dashboard are shop owners, not developers, and their customers are everyday shoppers on phones. So the whole system follows one rule: **easy to use, nothing fancy**. Plain words, big readable text, clear buttons, one thing at a time.

## Principles

1. **Calm, not clever.** White cards on a soft mint-grey page, one teal for actions. No gradients, no glass, no busy animation.
2. **One main action per screen.** It is the only filled teal button. Everything else is secondary or a link.
3. **Plain words.** "Add bot to my website", not "Deploy widget". "Chats", not "Conversations". Explain why we ask for something in one line under the field.
4. **Big and touchable.** Body text 16px minimum, buttons and inputs 48px tall (`control-md`), never under 40px.
5. **Show, don't make them imagine.** Every setting that changes the chat shows a live preview next to it.
6. **Colour backs up words, never replaces them.** A badge says "Live"; the green only confirms it.

## Voice

- Friendly, short sentences, second person: "Your bot answered 42 customers yesterday."
- Say what happens next: "This takes about 2 minutes."
- Errors say how to fix it: "Enter all 10 digits of your number." Never blame the user, never show codes.
- Rupees as ₹4,650, Indian number grouping (1,28,400) in money, times as 10:42 am.
- Light warmth is welcome ("Vanakkam!", one emoji in a greeting); jokes and hype are not.

## Colour

Brand colours come from the logo: **Teal `#0D9488`**, **Deep teal `#134E4A`**, **Bright teal `#5EEAD4`**, **Mint tint `#CCFBF1`**, **Night `#0B1F1E`**, **Mint white `#E6FFFA`**.

**Light and dark.** Light mode is Calm Teal: pale mint page, white cards, teal buttons. Dark mode is Dark Premium: a soft slate page (`#1C2430`) with lighter slate cards (`#263241`) and clear card edges, the same deep teal (`#0F766E`) with white text for buttons, the chat header and the shopper's bubble in both modes, and a gold `accent` (`#E6B450`) used sparingly for plan badges or one highlight. Shop owners pick the mode in Settings; default follows their phone or computer.

- `action` (`#0F766E` in both modes) is what buttons and selected states use; links use `action-text` (`#0F766E` light, `#7DD3C8` dark). It is one step darker than the logo teal because white text on `#0D9488` is only 3.7:1, below the 4.5:1 that small text needs. White on `#0F766E` is 5.5:1.
- `brand` (`#0D9488`) is for the logo, big headlines (24px+) and illustrations.
- Page `bg`, cards `surface`, wells and bot bubbles `surface-sunken`.
- Status: `success` green, `warning` amber, `error` red, `info` blue, each with a `-tint` background for badges and toasts.
- `whatsapp` green appears only on the WhatsApp handover button, with Night text.

### Contrast checks (all pass WCAG AA)

| Pair | Light | Dark |
| --- | --- | --- |
| `ink` on `surface` | 17.1 : 1 | 11.9 : 1 |
| `ink-muted` on `surface` | 7.0 : 1 | 7.2 : 1 |
| `on-action` on `action` (buttons) | 5.5 : 1 | 5.5 : 1 |
| `action-text` on `surface` (links) | 5.5 : 1 | 7.4 : 1 |
| `brand-tint-ink` on `brand-tint` | 6.7 : 1 | 9.1 : 1 |
| `success` on `success-tint` | 4.6 : 1 | 8.0 : 1 |
| `warning` on `warning-tint` | 6.4 : 1 | 8.7 : 1 |
| `error` on `error-tint` | 5.3 : 1 | 7.2 : 1 |
| `info` on `info-tint` | 5.5 : 1 | 7.4 : 1 |
| `border-strong` on `surface` (control edges, 3:1 needed) | 3.2 : 1 | 3.8 : 1 |
| `on-whatsapp` on `whatsapp` | 8.6 : 1 | 8.6 : 1 |
| Logo teal `#0D9488` with white text | 3.7 : 1, so 24px+ only | – |

## Type

- **Nunito** (Google Fonts, free) for headings, buttons and big numbers. Its rounded ends match the logo.
- **Nunito Sans** (Google Fonts, free) for body text, labels and tables. Same family feel, easier to read at small sizes.
- Tamil text falls back to **Noto Sans Tamil** (free) until we test Tamil answers.
- Scale: display 36, h1 28, h2 22, h3 18, body-lg 18, body 16, label 15, small 14, caption 13. Only the first page has two more, which grow with the screen: hero 36 to 84 and section 28 to 48. Nothing a customer must read is smaller than 14px.

## Spacing, shape and depth

- 4px grid: `space-1` 4 … `space-16` 64. Most layouts use 8, 16, 24, 32.
- Rounded and soft, like the logo bubble: buttons and inputs `radius-md` 12, cards `radius-lg` 16, modals and chat window `radius-xl` 24, pills `radius-full`.
- Three shadows only: `shadow-sm` cards, `shadow-md` dropdowns and toasts, `shadow-lg` chat window and modals. Borders do most of the separating.
- Every control shows `focus-ring` on keyboard focus.

## Icons

Use **[Lucide](https://lucide.dev)** (free, ISC licence): 24px grid, 2px stroke, round ends, `currentColor`. 20px (`icon-md`) inside buttons and nav, 24px (`icon-lg`) alone. Always put a word next to an icon; the only icon-only buttons are close (X) and send. Don't mix in filled icon sets.

## Logo

Use the files in Assets › Logos. The bubble with the bell sits left of the wordmark; "Bell" in Deep teal, "Reply" in Teal, Nunito ExtraBold. Use the light version on white or mint, the dark version on Night. Keep clear space equal to the bubble's height around it, and don't recolour, stretch or add effects.

## Chat widget

The widget lives on the shop's site, so it borrows the shop's colour (default `action`) and stays very simple: launcher bubble, chat window, quick replies, product card, lead form and WhatsApp handover. It must feel like WhatsApp so no customer needs to learn anything. It is full screen on phones and 376px wide on desktop.

## Using it in code (Next.js + Tailwind)

1. Load the fonts with `next/font/google`: `Nunito` (600, 700, 800) and `Nunito_Sans` (400, 600, 700).
2. Paste these variables into `app/globals.css`. Set `data-theme="dark"` on `<html>` for dark mode.

```css
:root, [data-theme="light"] {
  --bg: #F5FAF9;
  --surface: #FFFFFF;
  --surface-sunken: #EDF5F3;
  --border: #D7E5E2;
  --border-strong: #7A9592;
  --ink: #0B1F1E;
  --ink-muted: #4A5D5B;
  --action: #0F766E;
  --action-hover: #115E59;
  --action-text: #0F766E;
  --on-action: #FFFFFF;
  --brand: #0D9488;
  --brand-deep: #134E4A;
  --brand-bright: #5EEAD4;
  --brand-tint: #CCFBF1;
  --brand-tint-ink: #115E59;
  --logo-bell: #134E4A;
  --mint-white: #E6FFFA;
  --night: #0B1F1E;
  --success: #15803D;
  --success-tint: #DCFCE7;
  --warning: #92400E;
  --warning-tint: #FEF3C7;
  --error: #B91C1C;
  --error-tint: #FEE2E2;
  --on-error: #FFFFFF;
  --info: #1D4ED8;
  --info-tint: #DBEAFE;
  --accent: #92610A;
  --accent-tint: #FEF3D6;
  --whatsapp: #25D366;
  --on-whatsapp: #0B1F1E;
  --knob: #FFFFFF;
  --scrim: rgba(11, 31, 30, 0.55);
  --shadow-sm: 0 1px 2px rgba(11, 31, 30, 0.06), 0 1px 3px rgba(11, 31, 30, 0.08);
  --shadow-md: 0 4px 12px rgba(11, 31, 30, 0.10);
  --shadow-lg: 0 12px 32px rgba(11, 31, 30, 0.18);
  --focus-ring: 0 0 0 2px #FFFFFF, 0 0 0 5px #0F766E;
}
[data-theme="dark"] {
  --bg: #1C2430;
  --surface: #263241;
  --surface-sunken: #212B38;
  --border: #44546A;
  --border-strong: #7C8BA0;
  --ink: #F1F5F9;
  --ink-muted: #B6C2D0;
  --action: #0F766E;
  --action-hover: #115E59;
  --action-text: #7DD3C8;
  --on-action: #FFFFFF;
  --brand: #14B8A6;
  --brand-deep: #134E4A;
  --brand-bright: #5EC4B6;
  --brand-tint: #1E3F3E;
  --brand-tint-ink: #99F6E4;
  --logo-bell: #F1F5F9;
  --mint-white: #E6FFFA;
  --night: #0B1F1E;
  --success: #6EE7A0;
  --success-tint: #1C3A2C;
  --warning: #FCD34D;
  --warning-tint: #3D3218;
  --error: #FCA5A5;
  --error-tint: #45242A;
  --on-error: #0B1F1E;
  --info: #A5C8FD;
  --info-tint: #1F3354;
  --accent: #E6B450;
  --accent-tint: #3B3220;
  --whatsapp: #25D366;
  --on-whatsapp: #0B1F1E;
  --knob: #F1F5F9;
  --scrim: rgba(10, 14, 20, 0.6);
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.25);
  --shadow-md: 0 4px 12px rgba(0, 0, 0, 0.3);
  --shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.4);
  --focus-ring: 0 0 0 2px #1C2430, 0 0 0 5px #7DD3C8;
}
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --space-16: 64px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 24px;
  --radius-full: 999px;
  --control-lg: 56px;
  --control-md: 48px;
  --control-sm: 40px;
  --icon-md: 20px;
  --icon-lg: 24px;
  --sidebar-width: 248px;
  --widget-width: 376px;
  --font-heading: Nunito, "Nunito Sans", system-ui, sans-serif;
  --font-body: "Nunito Sans", Nunito, system-ui, "Noto Sans Tamil", sans-serif;
}
```

3. Add the tokens to Tailwind, so you can write `bg-action text-on-action rounded-md h-control-md`:

```js
// tailwind.config.js (Tailwind 3). Paste the CSS variables above into app/globals.css.
module.exports = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'bg': 'var(--bg)',
        'surface': 'var(--surface)',
        'surface-sunken': 'var(--surface-sunken)',
        'border': 'var(--border)',
        'border-strong': 'var(--border-strong)',
        'ink': 'var(--ink)',
        'ink-muted': 'var(--ink-muted)',
        'action': 'var(--action)',
        'action-hover': 'var(--action-hover)',
        'action-text': 'var(--action-text)',
        'on-action': 'var(--on-action)',
        'brand': 'var(--brand)',
        'brand-deep': 'var(--brand-deep)',
        'brand-bright': 'var(--brand-bright)',
        'brand-tint': 'var(--brand-tint)',
        'brand-tint-ink': 'var(--brand-tint-ink)',
        'logo-bell': 'var(--logo-bell)',
        'mint-white': 'var(--mint-white)',
        'night': 'var(--night)',
        'success': 'var(--success)',
        'success-tint': 'var(--success-tint)',
        'warning': 'var(--warning)',
        'warning-tint': 'var(--warning-tint)',
        'error': 'var(--error)',
        'error-tint': 'var(--error-tint)',
        'on-error': 'var(--on-error)',
        'info': 'var(--info)',
        'info-tint': 'var(--info-tint)',
        'accent': 'var(--accent)',
        'accent-tint': 'var(--accent-tint)',
        'whatsapp': 'var(--whatsapp)',
        'on-whatsapp': 'var(--on-whatsapp)',
        'knob': 'var(--knob)',
        'scrim': 'var(--scrim)'
      },
      spacing: {
        '1': 'var(--space-1)',
        '2': 'var(--space-2)',
        '3': 'var(--space-3)',
        '4': 'var(--space-4)',
        '5': 'var(--space-5)',
        '6': 'var(--space-6)',
        '8': 'var(--space-8)',
        '10': 'var(--space-10)',
        '12': 'var(--space-12)',
        '16': 'var(--space-16)'
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        full: 'var(--radius-full)'
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        focus: 'var(--focus-ring)'
      },
      fontFamily: {
        heading: ['Nunito', 'Nunito Sans', 'system-ui', 'sans-serif'],
        body: ['Nunito Sans', 'Nunito', 'system-ui', 'Noto Sans Tamil', 'sans-serif'],
      },
      fontSize: {
        display: ['36px', { lineHeight: '44px', fontWeight: '800' }],
        h1: ['28px', { lineHeight: '36px', fontWeight: '800' }],
        h2: ['22px', { lineHeight: '30px', fontWeight: '700' }],
        h3: ['18px', { lineHeight: '26px', fontWeight: '700' }],
        'body-lg': ['18px', '28px'],
        body: ['16px', '24px'],
        label: ['15px', { lineHeight: '20px', fontWeight: '600' }],
        small: ['14px', '20px'],
        caption: ['13px', { lineHeight: '18px', fontWeight: '700' }],
      },
      height: { 'control-lg': '56px', 'control-md': '48px', 'control-sm': '40px' },
    },
  },
};
```

4. The component classes (`pr-btn`, `pr-card`, `pr-chat` and the rest) are in `components/bundle.css` if you want plain CSS instead of Tailwind.

## Components

Actions: Button. Forms: Text input, Select, Toggle. Content: Card, Badge, Table. Navigation: Tabs. Feedback: Empty state, Toast, Modal. Onboarding: Setup wizard. Chat widget: Launcher, Chat window, Lead form, WhatsApp handover. Sample screens: Home, Bot setup, Chat inbox.
