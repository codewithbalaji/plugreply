# Chat window

What the shop's customers see. It must feel like WhatsApp: familiar, fast, no learning.

- 376px wide (`widget-width`), up to 640px tall, `radius-xl`, `shadow-lg`. Full screen on phones.
- **Header**: shop's initials or logo, shop name, "Replies instantly", close. Fill is the shop's colour (default `action`) with `on-action` text; if an owner picks a light colour, switch header text to `night` automatically.
- **Bot messages**: `surface` bubbles with a `border` on the `bg` body, tail corner bottom-left. **Customer messages**: `action` fill, white text, tail bottom-right. 15px text.
- **Quick replies**: outlined pills under the welcome message; tapping one sends it. At most 4.
- **Product card**: picture, name, price, one link. Comes from the shop's own pages.
- **Typing**: three still dots (no animation when the visitor prefers reduced motion).
- **Input**: rounded box + round send button. Footer "Powered by BellReply" in 12px `ink-muted` (removable on paid plans).
