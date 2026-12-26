# BellReply logo files (not used yet)

A white counter bell in the Teal chat bubble. `preview.png` shows it next to the old logo. Nothing in the product uses these files until pull request 2 of `plans/new-name.md`.

## Which file replaces which

| Old file in `design/logo/` | New file here | Used in |
| --- | --- | --- |
| `plugreply-logo-light-outlined.svg` | `bellreply-logo-light-outlined.svg` | `apps/dashboard/components/Logo.tsx` |
| `plugreply-logo-dark-outlined.svg` | `bellreply-logo-dark-outlined.svg` | `apps/dashboard/components/Logo.tsx` |
| `plugreply-app-icon.svg` as the tab icon | **`bellreply-icon-small.svg`** | `apps/dashboard/app/layout.tsx` |
| `plugreply-app-icon.svg` as an app icon | `bellreply-app-icon.svg` | Nowhere yet. For a phone’s home screen, 40 px and up |
| `plugreply-logo-light.svg`, `-dark.svg` | `bellreply-logo-light.svg`, `-dark.svg` | Design only: they need the font Nunito |
| `plugreply-icon-light.svg`, `-dark.svg` | `bellreply-icon-light.svg`, `-dark.svg` | Design only. The two are the same picture: Teal works on both |
| `plugreply-icon-black.svg`, `-white.svg` | `bellreply-icon-black.svg`, `-white.svg` | Print and photos. The bell is a hole |

## In the swap

- `Logo.tsx`: the new logo is 217 × 48, not 230 × 48. Change `height * 4.8` to `height * 4.52`, and `alt` to "BellReply".
- 16 to 24 px: `bellreply-icon-small.svg` (bigger bell, fewer details). From 32 px: `bellreply-icon-light.svg` or `-dark.svg`.
- The old mark is also drawn inside these pages: `design/light-and-dark.html`, `design/prototype/index.html`, and `preview.html` of `BotSetupScreen`, `Cover`, `HomeScreen`, `InboxScreen` and `LightAndDark` in `design/system/components/`. `design/explorations/` is history and stays.
- `design/system` and `packages/ui/src/theme.css`: the text about the logo, and the colours `logo-prong` (no longer needed) and `logo-plug` (now for "Bell").

Letters: Nunito ExtraBold, same size and spacing as before, 4 units closer to the bubble. Keep clear space around the logo; never recolour or stretch it.
