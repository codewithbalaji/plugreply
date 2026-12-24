import { limits } from "@plugreply/shared/limits";
import { lookColors } from "@plugreply/shared/schemas/bot-settings";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { Radio } from "@plugreply/ui/radio";
import { TextArea, TextInput } from "@plugreply/ui/text-input";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { LogoPicker } from "../../../../../components/LogoPicker";
import { useOwner } from "../../../../../components/Owner";
import { left } from "../knows/AnswerBox";
import { DesignPicture } from "./DesignPicture";
import { LookPreview } from "./LookPreview";
import {
  isNamedByUs,
  type Row,
  type ShownLook,
  saveLook,
  shortLook,
  shown,
  shownLook,
} from "./saved";

const designs = [
  {
    id: "classic",
    name: "Classic",
    about: "Coloured top and round bubbles. Feels like WhatsApp.",
  },
  {
    id: "clean",
    name: "Clean",
    about: "Calm, like a modern app. Your colour only in small places.",
  },
  {
    id: "friendly",
    name: "Friendly",
    about: "A big hello in your colour, very round, soft shadows.",
  },
  { id: "bold", name: "Bold", about: "Straight edges and strong lines. Stands out." },
] as const;
const corners = [
  { id: "right", name: "Bottom right" },
  { id: "left", name: "Bottom left" },
] as const;
const themes = [
  { id: "auto", name: "Same as the visitor's phone" },
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
] as const;

/** The form as it is filled in. There is a box for each question, also for an empty one. */
function fill(look: ShownLook) {
  const color = look.color.toUpperCase();
  return {
    ...look,
    color,
    isOwnColor: !lookColors.some((ready) => ready.color === color),
    suggestions: Array.from({ length: limits.suggestions }, (_, at) => look.suggestions[at] ?? ""),
    buttonText: look.buttonText ?? "",
  };
}
type Typed = ReturnType<typeof fill>;

/** Businesses write their colour as #0F766E or 0f766e. */
const toColor = (typed: string) => `#${typed.trim().replace(/^#/, "").toUpperCase()}`;

/** What would be saved. Empty questions are left out. */
const toLook = ({ isOwnColor: _, ...typed }: Typed): ShownLook => ({
  ...typed,
  color: toColor(typed.color),
  suggestions: typed.suggestions.filter((question) => question.trim()),
  buttonText: typed.buttonText.trim() || null,
});

/** What is wrong, by the name of its box. */
function problems(typed: Typed, fields: typeof shownLook | typeof shortLook) {
  const boxes = typed.suggestions.flatMap((text, at) => (text.trim() ? [`suggestion${at}`] : []));
  const errors: Record<string, string> = {};
  for (const { path, message } of fields.safeParse(toLook(typed)).error?.issues ?? []) {
    const [field, at] = path;
    const box = field === "suggestions" ? (boxes[Number(at)] ?? "") : String(field);
    errors[box] ??=
      field === "color" ? "Enter a code like #0F766E, or pick a colour next to it." : message;
  }
  return errors;
}

/**
 * What the preview shows after a change. A colour that isn't finished, or a text that is too long, can never reach a
 * visitor, so the preview keeps the last good one. An empty box shows as the window shows it: with ready-made words.
 */
function toPreview(typed: Typed, before: ShownLook): ShownLook {
  const look = toLook(typed);
  const issues = shownLook.safeParse(look).error?.issues ?? [];
  const wrong = issues.filter(({ code }) => code !== "too_small").map(({ path }) => path[0]);
  const old = Object.entries(before).filter(([field]) => wrong.includes(field));
  return { ...look, ...Object.fromEntries(old) };
}

function Choices({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-label">{title}</legend>
      {hint && <p className="mt-1 text-small text-ink-muted">{hint}</p>}
      {children}
    </fieldset>
  );
}

type Props = {
  /** The bot's row. A later one doesn't change the form, but for our new names in setup (takeNames). */
  row: Row;
  showPoweredBy: boolean;
  /** Under the preview. */
  note: ReactNode;
  /** In setup: the step after this one. The form is shorter then, and its button leads there. */
  next?: string;
};

/** The look of the bot with a live preview: above the form on a phone, beside it on a computer. */
export function LookForm({ row, showPoweredBy, note, next }: Props) {
  const { bot, reload } = useOwner();
  const router = useRouter();
  const fields = next ? shortLook : shownLook;
  const [typed, setTyped] = useState(() => fill(shown(row)));
  const [preview, setPreview] = useState(() => toLook(typed));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [state, setState] = useState<"typing" | "saving" | "saved" | "failed">("typing");
  const [isChanged, setIsChanged] = useState(false);
  /** A logo is on its way. Save waits for it, or it would save without the logo. */
  const [isSending, setIsSending] = useState(false);
  /** What somebody else saved after this form opened. */
  const [theirs, setTheirs] = useState<Row>();
  /** What may be in the database: first the row as it was seen there, then what was sent from here (saveLook). */
  const known = useRef<[Row, ...Row[]]>([row]);
  const saveButton = useRef<HTMLButtonElement>(null);

  // Here and not in save: when the owner left meanwhile, nothing pulls them back.
  const isLeaving = state === "saved" && !!next;
  const isBusy = state === "saving" || isLeaving;
  useEffect(() => {
    if (isLeaving) router.push(next);
  }, [isLeaving, next, router]);

  // The boxes are off while saving, and that takes the focus away. The message is right above the button.
  useEffect(() => {
    if (state === "saved" || state === "failed" || theirs) saveButton.current?.focus();
  }, [state, theirs]);

  /**
   * In setup, learning can find the business's name while the form is open. It takes the place of the website's address
   * where the owner typed nothing. A box that the owner is in waits until they leave it.
   */
  function takeNames() {
    const [seen, ...sent] = known.current;
    const isInBox = document.activeElement?.getAttribute("name") === "name";
    if (!next || state === "saving" || isInBox || !isNamedByUs(seen, row)) return;
    known.current = [row, ...sent];
    const names = {
      name: typed.name === seen.name ? row.name : typed.name,
      storeName: typed.storeName === seen.store_name ? row.store_name : typed.storeName,
    };
    setTyped({ ...typed, ...names });
    setPreview(toPreview({ ...typed, ...names }, preview));
    reload(); // the menu's other screens show the bot's name
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: only for a new row, and after saving
  useEffect(takeNames, [row, state]);

  function change(box: string, values: Partial<Typed>) {
    const now = { ...typed, ...values };
    setTyped(now);
    setPreview(toPreview(now, preview));
    setErrors({ ...errors, [box]: undefined });
    setIsChanged(true);
    setState("typing");
  }

  /** Everything as in the database. */
  function show(row: Row) {
    known.current = [row];
    const now = fill(shown(row));
    setTyped(now);
    setPreview(toLook(now));
    setErrors({});
    setIsChanged(false);
    setTheirs(undefined);
    reload(); // the menu's other screens show the bot's name
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (next && !isChanged) return router.push(next);
    const wrong = problems(typed, fields);
    setErrors(wrong);
    const { data } = fields.safeParse(toLook(typed));
    if (!data) {
      setState("typing");
      // The first wrong box can be far above the button.
      for (const box of event.currentTarget.elements) {
        if (box instanceof HTMLElement && wrong[box.getAttribute("name") ?? ""]) return box.focus();
      }
      return;
    }
    setState("saving");
    setTheirs(undefined);
    try {
      const { row, isSaved } = await saveLook(bot?.id ?? "", data, known.current, !!next);
      if (isSaved) show(row);
      else setTheirs(row);
      setState(isSaved ? "saved" : "typing");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_376px] lg:items-start lg:gap-6">
      <section
        aria-label="Preview"
        className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-7 lg:order-last"
      >
        <LookPreview
          publicKey={bot?.public_key ?? ""}
          look={preview}
          showPoweredBy={showPoweredBy}
        />
        <p className="text-small text-ink-muted">{note}</p>
      </section>

      <Card>
        <form onSubmit={save} onBlur={takeNames} noValidate>
          <fieldset disabled={isBusy} className="flex min-w-0 flex-col gap-6">
            <Choices title="Design" hint="For the chat and the button on your website.">
              <div className="mt-3 grid grid-cols-2 gap-3">
                {designs.map(({ id, name, about }) => (
                  <Radio
                    key={id}
                    name="design"
                    checked={typed.design === id}
                    onChange={() => change("design", { design: id })}
                    about={about}
                    picture={
                      <DesignPicture design={id} color={preview.color} theme={preview.theme} />
                    }
                  >
                    {name}
                  </Radio>
                ))}
              </div>
            </Choices>

            <Choices title="Colour">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-x-3">
                {lookColors.map(({ name, color }) => (
                  <Radio
                    key={color}
                    name="colorChoice"
                    checked={!typed.isOwnColor && typed.color === color}
                    onChange={() => change("color", { color, isOwnColor: false })}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="size-6 shrink-0 rounded-full border border-border-strong"
                        style={{ backgroundColor: color }}
                      />
                      {name}
                    </span>
                  </Radio>
                ))}
              </div>
              <Radio
                name="colorChoice"
                checked={typed.isOwnColor}
                onChange={() => change("color", { isOwnColor: true })}
              >
                My own colour
              </Radio>
              {typed.isOwnColor && (
                <div className="flex items-start gap-3">
                  <label className="flex shrink-0 flex-col gap-1.5">
                    <span className="text-label">Pick it</span>
                    <input
                      type="color"
                      value={preview.color.toLowerCase()}
                      onChange={(event) =>
                        change("color", { color: event.target.value.toUpperCase() })
                      }
                      className="h-control-md w-20 cursor-pointer rounded-md border-[1.5px] border-border-strong bg-surface p-1 outline-none focus-visible:shadow-focus"
                    />
                  </label>
                  <div className="min-w-0 flex-1">
                    <TextInput
                      label="Colour code"
                      name="color"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      value={typed.color}
                      onChange={(event) => change("color", { color: event.target.value })}
                      hint="Only if your business has one."
                      error={errors.color}
                    />
                  </div>
                </div>
              )}
            </Choices>

            {!next && (
              <>
                <LogoPicker
                  botId={bot?.id ?? ""}
                  logoUrl={typed.logoUrl}
                  storeName={typed.storeName}
                  name={typed.name}
                  color={preview.color}
                  onChange={(logoUrl) => change("logoUrl", { logoUrl })}
                  onSending={setIsSending}
                />
                <TextInput
                  label="Business name"
                  name="storeName"
                  autoComplete="off"
                  value={typed.storeName}
                  onChange={(event) => change("storeName", { storeName: event.target.value })}
                  hint={
                    left(typed.storeName, limits.storeName, 15) ??
                    "The chat shows its first letters when there is no logo. Our emails to you use it too."
                  }
                  error={errors.storeName}
                />
              </>
            )}

            <TextInput
              label="Bot name"
              name="name"
              autoComplete="off"
              value={typed.name}
              onChange={(event) => change("name", { name: event.target.value })}
              hint={left(typed.name, limits.botName, 10) ?? "It stands at the top of the chat."}
              error={errors.name}
            />
            <TextArea
              label="Welcome words"
              name="welcome"
              rows={3}
              value={typed.welcome}
              onChange={(event) => change("welcome", { welcome: event.target.value })}
              hint={left(typed.welcome, limits.welcome, 50) ?? "Your bot says this first."}
              error={errors.welcome}
            />

            {!next && (
              <>
                <Choices
                  title="Questions to tap"
                  hint="Visitors see them until they ask something. Leave a box empty to show fewer."
                >
                  <div className="mt-3 flex flex-col gap-3">
                    {typed.suggestions.map((question, at) => (
                      <TextInput
                        // biome-ignore lint/suspicious/noArrayIndexKey: the boxes never move
                        key={at}
                        label={`Question ${at + 1}`}
                        name={`suggestion${at}`}
                        autoComplete="off"
                        value={question}
                        onChange={(event) =>
                          change(`suggestion${at}`, {
                            suggestions: typed.suggestions.map((old, i) =>
                              i === at ? event.target.value : old,
                            ),
                          })
                        }
                        hint={left(question, limits.suggestion, 15)}
                        error={errors[`suggestion${at}`]}
                      />
                    ))}
                  </div>
                </Choices>

                <Choices title="Corner of your website">
                  {corners.map(({ id, name }) => (
                    <Radio
                      key={id}
                      name="position"
                      checked={typed.position === id}
                      onChange={() => change("position", { position: id })}
                    >
                      {name}
                    </Radio>
                  ))}
                </Choices>

                <TextInput
                  label="Text on the button"
                  name="buttonText"
                  autoComplete="off"
                  placeholder="Ask us"
                  value={typed.buttonText}
                  onChange={(event) => change("buttonText", { buttonText: event.target.value })}
                  hint={
                    left(typed.buttonText, limits.buttonText, 10) ??
                    "Leave it empty to show only the icon."
                  }
                  error={errors.buttonText}
                />

                <Choices title="Light or dark">
                  {themes.map(({ id, name }) => (
                    <Radio
                      key={id}
                      name="theme"
                      checked={typed.theme === id}
                      onChange={() => change("theme", { theme: id })}
                    >
                      {name}
                    </Radio>
                  ))}
                </Choices>
              </>
            )}

            <div className="flex flex-col items-start gap-3">
              {isChanged && state === "typing" && !theirs && (
                <p className="text-small font-semibold">
                  {next ? "Not saved yet. Pressing Next saves it." : "Not saved yet. Press Save."}
                </p>
              )}
              {state === "failed" && (
                <p role="alert" className="text-small font-semibold text-error">
                  We couldn't save this. Check your internet and try again.
                </p>
              )}
              {theirs && (
                <>
                  <p role="alert" className="text-small font-semibold text-error">
                    This was changed somewhere else, so yours isn't saved. Look at what is saved
                    now, then make your changes again.
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      show(theirs);
                      setState("typing");
                      saveButton.current?.focus();
                    }}
                  >
                    Show what is saved now
                  </Button>
                </>
              )}
              <p role="status">
                {state === "saved" && !next && "Saved. Your website shows it within a minute."}
              </p>
              <Button ref={saveButton} type="submit" disabled={isSending} className="scroll-mb-20">
                {isSending
                  ? "Waiting for your logo…"
                  : isBusy
                    ? "Saving…"
                    : next
                      ? "Next: add to your website"
                      : "Save"}
              </Button>
            </div>
          </fieldset>
        </form>
      </Card>
    </div>
  );
}
