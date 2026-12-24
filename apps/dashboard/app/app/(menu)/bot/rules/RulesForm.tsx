import { limits } from "@plugreply/shared/limits";
import { indianMobile } from "@plugreply/shared/phone";
import type { BotRules } from "@plugreply/shared/schemas/bot-settings";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { Radio } from "@plugreply/ui/radio";
import { TextArea, TextInput } from "@plugreply/ui/text-input";
import { Lock, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { left } from "../knows/AnswerBox";
import { type ShownRules, saveRules, shownRules } from "./saved";

const tones = [
  { id: "friendly", name: "Friendly", about: "Warm, in simple everyday words" },
  { id: "formal", name: "Formal", about: "Polite and formal" },
] as const;

/** When the chat shows the form for a name and phone. */
const leadModes = [
  { id: "when_stuck", name: "Only when it can't answer" },
  { id: "start", name: "At the start" },
  { id: "after_3", name: "After 3 messages" },
  { id: "off", name: "Never" },
] as const;

/** The boxes as they are filled in. `topic` is the one being typed, not on the list yet. */
const fill = (rules: BotRules) => ({
  tone: rules.tone,
  avoidTopics: rules.avoidTopics,
  topic: "",
  unknownReply: rules.unknownReply,
  whatsappNumber: rules.whatsappNumber?.replace("+91", "") ?? "",
  contactEmail: rules.contactEmail ?? "",
  leadMode: rules.leadMode,
});

type Issue = NonNullable<ReturnType<typeof shownRules.safeParse>["error"]>["issues"][number];
/** What is wrong with a box. Two need other words here than the shared ones. */
function wordsFor(issue: Issue): string {
  if (issue.path[0] === "whatsappNumber") return "Enter a 10-digit mobile number.";
  if (issue.path[0] === "contactEmail" && issue.code === "too_big") {
    return `Use ${issue.maximum} letters or fewer.`;
  }
  return issue.message;
}

const notSaved = <p className="text-small font-semibold">Not saved yet. Press Save.</p>;

export function RulesForm({ botId, start }: { botId: string; start: BotRules }) {
  const { email } = useOwner();
  const [typed, setTyped] = useState(() => fill(start));
  const [errors, setErrors] = useState<Partial<Record<keyof ShownRules, string>>>({});
  const [state, setState] = useState<"typing" | "saving" | "saved" | "failed">("typing");
  /** What the owner changed since it was saved. Only this is saved. */
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  /** What became of the topic that was added last. */
  const [added, setAdded] = useState("");
  const count = useRef<HTMLParagraphElement>(null);
  const topicBox = useRef<HTMLInputElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const emailBox = useRef<HTMLInputElement>(null);
  const askChoice = useRef<HTMLFieldSetElement>(null);

  // "Enquiry settings" on the Enquiries screen leads here. The browser looked for it before the form was there.
  useEffect(() => {
    if (location.hash !== "#ask") return;
    askChoice.current?.scrollIntoView();
    askChoice.current?.focus({ preventScroll: true });
  }, []);

  // The boxes are off while saving, and that takes the focus away. The message is right above the button.
  useEffect(() => {
    if (state === "saved" || state === "failed") saveButton.current?.focus();
  }, [state]);

  function show(field: keyof ShownRules, values: Partial<typeof typed>) {
    setTyped({ ...typed, ...values });
    setErrors({ ...errors, [field]: undefined });
    setAdded("");
    setState("typing");
  }
  function change(field: keyof ShownRules, values: Partial<typeof typed>) {
    setChanged(new Set([...changed, field]));
    show(field, values);
  }

  const topic = typed.topic.trim();
  const isListed = typed.avoidTopics.some((other) => other.toLowerCase() === topic.toLowerCase());
  const withTopic = isListed ? typed.avoidTopics : [...typed.avoidTopics, topic];
  const isUnsaved = state !== "saving" && (changed.size > 0 || topic !== "");
  function addTopic() {
    topicBox.current?.focus();
    const { data, error } = shownRules.shape.avoidTopics.safeParse(withTopic);
    if (!data) return setErrors({ ...errors, avoidTopics: error?.issues[0]?.message });
    if (isListed) show("avoidTopics", { topic: "" });
    else change("avoidTopics", { avoidTopics: data, topic: "" });
    setAdded(isListed ? `“${topic}” is already on your list.` : `Added “${topic}”.`);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = shownRules.safeParse({
      tone: typed.tone,
      avoidTopics: topic ? withTopic : typed.avoidTopics,
      unknownReply: typed.unknownReply,
      // What isn't a number is refused as it was typed.
      whatsappNumber: indianMobile(typed.whatsappNumber) ?? (typed.whatsappNumber.trim() || null),
      contactEmail: typed.contactEmail.trim() || null,
      leadMode: typed.leadMode,
    });
    const issues = checked.error?.issues ?? [];
    setErrors(Object.fromEntries(issues.map((issue) => [issue.path[0], wordsFor(issue)])));
    if (!checked.success) {
      setState("typing");
      // The first wrong box can be far above the button.
      const wrong = event.currentTarget.elements.namedItem(String(issues[0]?.path[0]));
      if (wrong instanceof HTMLElement) wrong.focus();
      return;
    }
    setState("saving");
    // Kept when saving fails: the reply can be lost after it was saved.
    const fields = new Set([...changed, ...(topic && !isListed ? ["avoidTopics"] : [])]);
    setChanged(fields);
    const changes = Object.entries(checked.data).filter(([field]) => fields.has(field));
    try {
      setTyped(fill(await saveRules(botId, Object.fromEntries(changes))));
      setChanged(new Set());
      setAdded("");
      setState("saved");
    } catch {
      setState("failed");
    }
  }

  return (
    <Card className="max-w-2xl">
      <form onSubmit={save} noValidate>
        <fieldset disabled={state === "saving"} className="flex min-w-0 flex-col gap-6">
          <fieldset className="min-w-0">
            <legend className="text-label">How it talks</legend>
            {tones.map(({ id, name, about }) => (
              <Radio
                key={id}
                name="tone"
                about={about}
                checked={typed.tone === id}
                onChange={() => change("tone", { tone: id })}
              >
                {name}
              </Radio>
            ))}
          </fieldset>

          <div className="flex flex-col items-start gap-3">
            <div className="w-full">
              <TextInput
                ref={topicBox}
                label="Topics to avoid"
                name="avoidTopics"
                autoComplete="off"
                value={typed.topic}
                onChange={(event) => show("avoidTopics", { topic: event.target.value })}
                onKeyDown={(event) => {
                  // Not while a Hindi or Tamil keyboard is still making the word.
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  addTopic();
                }}
                hint={
                  left(typed.topic, limits.avoidTopic, 15) ??
                  "Your bot won't talk about these. Add one at a time, like “politics”."
                }
                error={errors.avoidTopics}
              />
            </div>
            <Button variant="secondary" onClick={addTopic}>
              Add topic
            </Button>
            <div className="text-small text-ink-muted">
              <p role="status">{added}</p>
              <p ref={count} tabIndex={-1} className="outline-none">
                {typed.avoidTopics.length} of {limits.avoidTopics} topics
              </p>
            </div>
            {typed.avoidTopics.length > 0 && (
              <ul className="flex w-full flex-col gap-2">
                {typed.avoidTopics.map((listed) => (
                  <li
                    key={listed}
                    className="flex items-center justify-between gap-3 rounded-md border border-border pl-3.5"
                  >
                    <span className="min-w-0 break-words">{listed}</span>
                    <Button
                      variant="ghost"
                      className="shrink-0 px-3.5"
                      aria-label={`Remove ${listed}`}
                      onClick={() => {
                        const rest = typed.avoidTopics.filter((other) => other !== listed);
                        change("avoidTopics", { avoidTopics: rest });
                        count.current?.focus();
                      }}
                    >
                      <Trash2 size={20} aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {isUnsaved && changed.has("avoidTopics") && notSaved}
          </div>

          <TextArea
            label="When it doesn't know"
            name="unknownReply"
            rows={3}
            value={typed.unknownReply}
            onChange={(event) => change("unknownReply", { unknownReply: event.target.value })}
            hint={
              left(typed.unknownReply, limits.unknownReply, 50) ??
              "Your bot says this when it can't find the answer."
            }
            error={errors.unknownReply}
          />

          <TextInput
            label="WhatsApp number"
            name="whatsappNumber"
            type="tel"
            autoComplete="off"
            placeholder="98765 43210"
            value={typed.whatsappNumber}
            onChange={(event) => change("whatsappNumber", { whatsappNumber: event.target.value })}
            hint="Your 10-digit mobile number. Visitors will see it and can message you."
            error={errors.whatsappNumber}
          />

          <div className="flex flex-col items-start gap-3">
            <div className="w-full">
              <TextInput
                ref={emailBox}
                label="Business email"
                name="contactEmail"
                type="email"
                autoComplete="off"
                value={typed.contactEmail}
                onChange={(event) => change("contactEmail", { contactEmail: event.target.value })}
                hint="Visitors will see this email and can write to you."
                error={errors.contactEmail}
              />
            </div>
            {email && !typed.contactEmail && (
              <Button
                variant="secondary"
                className="max-w-full"
                onClick={() => {
                  change("contactEmail", { contactEmail: email });
                  emailBox.current?.focus();
                }}
              >
                <span className="truncate">Use {email}</span>
              </Button>
            )}
          </div>

          {!typed.whatsappNumber.trim() && !typed.contactEmail.trim() && (
            <p className="rounded-md bg-info-tint p-3.5 text-info">
              Add a WhatsApp number or an email, so visitors can reach you. Without them, visitors
              see only your words when your bot doesn't know.
            </p>
          )}

          <fieldset
            ref={askChoice}
            tabIndex={-1}
            aria-describedby="ask-about"
            className="min-w-0 scroll-mt-20 outline-none"
          >
            <legend className="text-label">Ask for name and phone</legend>
            <p id="ask-about" className="text-small text-ink-muted">
              A small form in the chat, for a name, and a phone or email. Visitors can always skip
              it. What they send shows in Enquiries.
            </p>
            {leadModes.map(({ id, name }) => (
              <Radio
                key={id}
                name="leadMode"
                checked={typed.leadMode === id}
                onChange={() => change("leadMode", { leadMode: id })}
              >
                {name}
              </Radio>
            ))}
          </fieldset>

          <div className="flex items-start gap-3">
            <Lock size={20} aria-hidden className="mt-0.5 shrink-0 text-ink-muted" />
            <p>
              Never make up prices, stock or discounts
              <span className="block text-small text-ink-muted">
                Always on. You can't turn this off.
              </span>
            </p>
          </div>

          <div className="flex flex-col items-start gap-3">
            {isUnsaved && state !== "failed" && notSaved}
            {state === "failed" && (
              <p role="alert" className="text-small font-semibold text-error">
                We couldn't save your changes. Please try again.
              </p>
            )}
            <p role="status">
              {state === "saved" && "Saved. Visitors get the new answers within a minute."}
            </p>
            <Button ref={saveButton} type="submit" className="scroll-mb-20">
              {state === "saving" ? "Saving…" : "Save"}
            </Button>
          </div>
        </fieldset>
      </form>
    </Card>
  );
}
