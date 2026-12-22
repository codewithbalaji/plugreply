# Button

One clear action per button, written as a verb the owner understands: "Add website", "Make my bot live", never "Submit" or "Proceed".

- **Primary** (`action` fill, `on-action` text): the one thing the screen is for. One per view.
- **Secondary** (white with `border-strong`): other useful actions.
- **Ghost**: low-stakes actions like "Skip for now" or "Cancel".
- **Danger** (`error` fill): only for deleting. Always confirm in a modal first.
- Sizes: `control-lg` 56px for wizard and empty-state actions, `control-md` 48px default, `control-sm` 40px in tables. Never smaller: owners tap with thumbs.
- Put an icon before the label only when it adds meaning (plus, refresh). Never an icon alone without a label, except close and send.
- Keyboard focus shows `focus-ring`. Disabled buttons say why nearby.

Classes: `pr-btn` + `pr-btn--primary | --secondary | --ghost | --danger | --whatsapp` + optional `--sm | --lg | --block`.
