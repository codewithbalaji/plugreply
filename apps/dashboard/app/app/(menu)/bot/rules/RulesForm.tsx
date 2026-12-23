import { limits } from "@plugreply/shared/limits";
import type { BotRules } from "@plugreply/shared/schemas/bot-settings";
import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { TextArea, TextInput } from "@plugreply/ui/text-input";
import { Lock, Trash2 } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { left } from "../knows/AnswerBox";
import { type ShownRules, saveRules, shownRules } from "./saved";

const tones = [
  { id: "friendly", name: "Friendly", about: "Warm, in simple everyday words" },
  { id: "formal", name: "Formal", about: "Polite and formal" },
] as const;

/** The boxes as they are filled in. `topic` is the one being typed, not on the list yet. */
const fill = (rules: BotRules) => ({
  tone: rules.tone,
  avoidTopics: rules.avoidTopics,
  topic: "",
  unknownReply: rules.unknownReply,
  whatsappNumber: rules.whatsappNumber?.replace("+91", "") ?? "",
  contactEmail: rules.contactEmail ?? "",
});

/** Owners paste their number in many ways: +91 98765 43210, 098765-43210. Phones add marks nobody can see. */
function toWhatsApp(typed: string): string | null {
  const number = typed.replace(/[^\p{L}\d+]/gu, "").replace(/^((\+|00)?91)?0?(?=\d{10}$)/, "");
  return typed.trim() ? `+91${number}` : null;
}

export function RulesForm({ botId, start }: { botId: string; start: BotRules }) {
  const { email } = useOwner();
  const [typed, setTyped] = useState(() => fill(start));
  const [errors, setErrors] = useState<Partial<Record<keyof ShownRules, string>>>({});
  const [state, setState] = useState<"typing" | "saving" | "saved" | "failed">("typing");
  /** What the owner changed since it was saved. Only this is saved. */
  const changed = useRef(new Set<string>());
  const count = useRef<HTMLParagraphElement>(null);
  const emailBox = useRef<HTMLInputElement>(null);

  function change(field: keyof ShownRules, values: Partial<typeof typed>) {
    changed.current.add(field);
    setTyped({ ...typed, ...values });
    setErrors({ ...errors, [field]: undefined });
    setState("typing");
  }

  const withTopic = [...new Set([...typed.avoidTopics, typed.topic.trim()])];
  function addTopic() {
    const { data, error } = shownRules.shape.avoidTopics.safeParse(withTopic);
    if (data) change("avoidTopics", { avoidTopics: data, topic: "" });
    else setErrors({ ...errors, avoidTopics: error?.issues[0]?.message });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = shownRules.safeParse({
      tone: typed.tone,
      avoidTopics: typed.topic.trim() ? withTopic : typed.avoidTopics,
      unknownReply: typed.unknownReply,
      whatsappNumber: toWhatsApp(typed.whatsappNumber),
      contactEmail: typed.contactEmail.trim() || null,
    });
    const issues = checked.error?.issues ?? [];
    setErrors(Object.fromEntries(issues.map((issue) => [issue.path[0], issue.message])));
    if (!checked.success) {
      setState("typing");
      // The first wrong box can be far above the button.
      const wrong = event.currentTarget.elements.namedItem(String(issues[0]?.path[0]));
      if (wrong instanceof HTMLElement) wrong.focus();
      return;
    }
    setState("saving");
    const changes = Object.entries(checked.data).filter(([field]) => changed.current.has(field));
    try {
      setTyped(fill(await saveRules(botId, Object.fromEntries(changes))));
      changed.current.clear();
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
              <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3 py-1.5">
                <input
                  type="radio"
                  name="tone"
                  checked={typed.tone === id}
                  onChange={() => change("tone", { tone: id })}
                  className="size-6 shrink-0 cursor-pointer rounded-full accent-action outline-none focus-visible:shadow-focus"
                />
                <span>
                  {name}
                  <span className="block text-small text-ink-muted">{about}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="flex flex-col items-start gap-3">
            <div className="w-full">
              <TextInput
                label="Topics to avoid"
                name="avoidTopics"
                autoComplete="off"
                value={typed.topic}
                onChange={(event) => change("avoidTopics", { topic: event.target.value })}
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
            <p ref={count} tabIndex={-1} className="text-small text-ink-muted outline-none">
              {typed.avoidTopics.length} of {limits.avoidTopics} topics
            </p>
            {typed.avoidTopics.length > 0 && (
              <ul className="flex w-full flex-col gap-2">
                {typed.avoidTopics.map((topic) => (
                  <li
                    key={topic}
                    className="flex items-center justify-between gap-3 rounded-md border border-border pl-3.5"
                  >
                    <span className="min-w-0 break-words">{topic}</span>
                    <Button
                      variant="ghost"
                      className="shrink-0 px-3.5"
                      aria-label={`Remove ${topic}`}
                      onClick={() => {
                        const rest = typed.avoidTopics.filter((other) => other !== topic);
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
            <Button type="submit">{state === "saving" ? "Saving…" : "Save"}</Button>
            {state === "failed" && (
              <p role="alert" className="text-small font-semibold text-error">
                We couldn't save your changes. Check your internet and try again.
              </p>
            )}
            <p role="status">
              {state === "saved" && "Saved. Visitors get the new answers within a minute."}
            </p>
          </div>
        </fieldset>
      </form>
    </Card>
  );
}
