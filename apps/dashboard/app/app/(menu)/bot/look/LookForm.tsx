import { limits } from "@bellreply/shared/limits";
import { lookColors, readRules } from "@bellreply/shared/schemas/bot-settings";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { Radio } from "@bellreply/ui/radio";
import { TextArea, TextInput } from "@bellreply/ui/text-input";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { LogoPicker } from "../../../../../components/LogoPicker";
import { useOwner } from "../../../../../components/Owner";
import { aboveSaveBar, SaveBar, useAskBeforeLeaving } from "../../../../../components/SaveBar";
import { botNameFor } from "../../../../../lib/names";
import { left } from "../knows/AnswerBox";
import {
  type Contact,
  ContactBoxes,
  fillContact,
  shownContact,
  toContact,
  wordsFor,
} from "../rules/Contact";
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

/** The look of the bot with a live preview: beside it on a computer. On a phone above it, and in setup between the boxes and Next. */
export function LookForm({ row, showPoweredBy, note, next }: Props) {
  const { bot, reload } = useOwner();
  const router = useRouter();
  const fields = next ? shortLook : shownLook;
  const [typed, setTyped] = useState(() => fill(shown(row)));
  const [preview, setPreview] = useState(() => toLook(typed));
  /** Only in setup. Later it stands in "How your bot answers". */
  const [contact, setContact] = useState(() => fillContact(readRules(row.rules)));
  /** The boxes of `contact` that the owner changed since it was saved. Only these are saved. */
  const [newContact, setNewContact] = useState<ReadonlySet<string>>(new Set());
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
  /** Also after saving, so that the words about it are seen. */
  const saveStays = !next && (isChanged || state !== "typing");
  useAskBeforeLeaving(isChanged);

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
    const isInBox = document.activeElement?.getAttribute("name") === "storeName";
    if (!next || state === "saving" || isInBox || !isNamedByUs(seen, row)) return;
    known.current = [row, ...sent];
    const storeName = typed.storeName === seen.store_name ? row.store_name : typed.storeName;
    const names = {
      name: typed.name === seen.name ? botNameFor(storeName.trim()) : typed.name,
      storeName,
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

  /** In setup the bot's name isn't shown. It follows the business's name, but not when the owner chose one in Look. */
  function changeStoreName(storeName: string) {
    const isOurs = typed.name === botNameFor(typed.storeName.trim());
    const name = next && isOurs ? botNameFor(storeName.trim()) : typed.name;
    change("storeName", { storeName, name });
  }

  function changeContact(field: keyof Contact, value: string) {
    setContact({ ...contact, [field]: value });
    setNewContact(new Set([...newContact, field]));
    setErrors({ ...errors, [field]: undefined });
    setIsChanged(true);
    setState("typing");
  }

  /** The names and the look as in the database. A contact that isn't saved yet stays: nobody else's is in its way. */
  function show(row: Row) {
    known.current = [row];
    const now = fill(shown(row));
    setTyped(now);
    setPreview(toLook(now));
    setErrors({});
    setIsChanged(newContact.size > 0);
    setTheirs(undefined);
    reload(); // the menu's other screens show the bot's name
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (next && !isChanged) return router.push(next);
    const wrong = problems(typed, fields);
    const checked = next ? shownContact.safeParse(toContact(contact)) : undefined;
    for (const issue of checked?.error?.issues ?? [])
      wrong[String(issue.path[0])] ??= wordsFor(issue);
    setErrors(wrong);
    const { data } = fields.safeParse(toLook(typed));
    if (!data || checked?.error) {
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
      const look = { name: typed.name, ...data };
      const changes = Object.entries(checked?.data ?? {}).filter(([field]) =>
        newContact.has(field),
      );
      const { row, isSaved } = await saveLook(
        bot?.id ?? "",
        look,
        known.current,
        !!next,
        Object.fromEntries(changes),
      );
      if (isSaved) {
        show(row);
        setNewContact(new Set());
        setIsChanged(false);
      } else setTheirs(row);
      setState(isSaved ? "saved" : "typing");
    } catch {
      setState("failed");
    }
  }

  const showsPreview = (
    <section
      aria-label="Preview"
      className={`flex min-w-0 flex-col gap-3 lg:sticky lg:top-7 ${next ? "lg:row-span-2" : "lg:order-last"}`}
    >
      <LookPreview publicKey={bot?.public_key ?? ""} look={preview} showPoweredBy={showPoweredBy} />
      <p className="text-small text-ink-muted">{note}</p>
    </section>
  );
  const businessName = (
    <TextInput
      label="Business name"
      name="storeName"
      autoComplete="off"
      value={typed.storeName}
      onChange={(event) => changeStoreName(event.target.value)}
      hint={
        left(typed.storeName, limits.storeName, 15) ??
        (next
          ? "Visitors see it in the chat."
          : "The chat shows its first letters when there is no logo. Our emails to you use it too.")
      }
      error={errors.storeName}
    />
  );
  const colour = (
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
              onChange={(event) => change("color", { color: event.target.value.toUpperCase() })}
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
  );
  const end = (
    <>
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
            This was changed somewhere else, so yours isn't saved. Look at what is saved now, then
            make your changes again.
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
      <Button
        ref={saveButton}
        type="submit"
        size={next ? "lg" : "md"}
        disabled={isSending}
        className={next ? "w-full" : saveStays ? "" : "scroll-mb-20"}
      >
        {isSending
          ? "Waiting for your logo…"
          : isBusy
            ? "Saving…"
            : next
              ? "Next: add to your website"
              : "Save"}
      </Button>
    </>
  );

  return (
    <form
      onSubmit={save}
      onBlur={takeNames}
      noValidate
      className={`flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_376px] lg:items-start lg:gap-6 ${next ? "" : aboveSaveBar}`}
    >
      {!next && showsPreview}
      <Card>
        <fieldset disabled={isBusy} className="flex min-w-0 flex-col gap-6">
          {next ? (
            <>
              {businessName}
              <fieldset className="flex min-w-0 flex-col gap-4">
                <legend className="mb-1 font-heading text-h3">How can visitors reach you?</legend>
                <p className="text-small text-ink-muted">
                  They see this when your bot doesn't know an answer. One of the two is enough.
                </p>
                <ContactBoxes typed={contact} change={changeContact} errors={errors} />
              </fieldset>
              {colour}
            </>
          ) : (
            <>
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

              {colour}
              <LogoPicker
                botId={bot?.id ?? ""}
                logoUrl={typed.logoUrl}
                storeName={typed.storeName}
                name={typed.name}
                color={preview.color}
                onChange={(logoUrl) => change("logoUrl", { logoUrl })}
                onSending={setIsSending}
              />

              {businessName}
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

              <SaveBar stays={saveStays}>{end}</SaveBar>
            </>
          )}
        </fieldset>
      </Card>
      {/* On a phone the owner fills in, looks at it, and goes on. */}
      {next && showsPreview}
      {next && (
        <fieldset disabled={isBusy} className="flex min-w-0 flex-col items-start gap-3">
          {end}
        </fieldset>
      )}
    </form>
  );
}
