# Text input

A labelled box for one piece of information. The label always sits above the box, in plain words ("Shop name", not "Entity title").

- Height `control-md` (48px), `radius-md`, 1.5px `border-strong` border so the box is easy to see.
- Put a hint under the field when the owner might wonder why we ask. Keep it one sentence.
- Errors: border turns `error`, a message under the field says exactly how to fix it ("Enter all 10 digits of your number"). Never only a red colour.
- Placeholders show an example, never replace the label.
- Focus: `action` border plus `focus-ring`.
