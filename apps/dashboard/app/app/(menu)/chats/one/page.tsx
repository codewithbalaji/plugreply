"use client";

import { richParts } from "@bellreply/shared/links";
import { readablePhone } from "@bellreply/shared/phone";
import { Badge } from "@bellreply/ui/badge";
import { Button, buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { Modal } from "@bellreply/ui/modal";
import { ArrowLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { SeePlans } from "../../../../../components/PlanNotice";
import { supabase } from "../../../../../lib/supabase";
import { AnswerBox, type AnswerText } from "../../bot/knows/AnswerBox";
import { Correct, Saved } from "../../bot/try/Correct";
import { Time, useKept, usePoll } from "../kept";
import { withoutContact } from "./question";

const quietMs = 24 * 60 * 60_000;
const late = () => AbortSignal.timeout(20_000);

/** `chat` is null when it was deleted, isn't the owner's, or never was. */
async function read(botId: string, id: string) {
  const db = supabase();
  const signal = late();
  // First, so that an answer that is saved after this is new, and never missed.
  const chat = await db
    .from("conversations")
    .select("last_message_at")
    .eq("id", id)
    .eq("bot_id", botId)
    .eq("is_preview", false)
    .abortSignal(signal)
    .maybeSingle();
  const [messages, lead, account, answers] = await Promise.all([
    db
      .from("messages")
      .select("id, role, content, outcome, question_id, source_ids, created_at")
      .eq("conversation_id", id)
      .order("id")
      .abortSignal(signal),
    db
      .from("leads")
      .select("name, phone, email, created_at")
      .eq("conversation_id", id)
      .abortSignal(signal)
      .maybeSingle(),
    db.from("accounts").select("plans(history_days, max_faqs)").abortSignal(signal).single(),
    // The plan counts the answers of all the owner's bots. Row-level security keeps it to theirs.
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("type", "faq")
      .abortSignal(signal),
  ]);
  if (account.error) throw account.error;
  const { history_days: days, max_faqs: max } = account.data.plans;
  // 22P02: the address has something else than an id
  if (chat.error?.code === "22P02" || (!chat.error && !chat.data)) return { days, chat: null };
  if (!chat.data || messages.error || lead.error || answers.error) throw new Error("Couldn't load");

  const ids = [...new Set(messages.data.flatMap(({ source_ids }) => source_ids))];
  const parts = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) =>
    db
      .from("sources")
      .select("id, title, faq_question, url, status_reason")
      .in("id", ids.slice(i * 100, (i + 1) * 100)) // an address can't be endless
      .abortSignal(signal),
  );
  const titles = new Map<string, string>();
  for (const { data, error } of await Promise.all(parts)) {
    if (error) throw error;
    for (const { id, title, faq_question, url, status_reason } of data) {
      const name = title || faq_question || url; // as the visitor sees it
      if (status_reason !== "removed" && name) titles.set(id, name);
    }
  }
  return {
    days,
    isFull: (answers.count ?? 0) >= max,
    chat: { lastAt: chat.data.last_message_at, lead: lead.data, titles, messages: messages.data },
  };
}
type Chat = NonNullable<Awaited<ReturnType<typeof read>>["chat"]>;

/** The chat's last question, answer or enquiry. Undefined: it isn't there any more. */
async function lastUse(id: string) {
  const { data, error } = await supabase()
    .from("conversations")
    .select("last_message_at")
    .eq("id", id)
    .abortSignal(late())
    .maybeSingle();
  if (error) throw error;
  return data?.last_message_at;
}

export default function OneChat() {
  return (
    <>
      <Link
        href="/app/chats"
        scroll={false} // the list goes to where the owner was
        className={`${buttonClass({ variant: "ghost" })} -mb-3 -ml-3 self-start px-3`}
      >
        <ArrowLeft size={20} aria-hidden />
        All chats
      </Link>
      <h1 className="font-heading text-h1">Chat</h1>
      {/* The address is only known in the browser, and the page is made before. */}
      <Suspense>
        <ById />
      </Suspense>
    </>
  );
}

function ById() {
  const id = useSearchParams().get("id") ?? "";
  return <Loaded key={id} id={id} />;
}

function Loaded({ id }: { id: string }) {
  const botId = useOwner().bot?.id ?? "";
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed) return;
    let stale = false;
    read(botId, id).then(
      (found) => !stale && setData(found),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [botId, id, failed]);

  // A visitor can still be writing.
  usePoll(
    id,
    async () => {
      if (!data?.chat) return;
      const last = await lastUse(id);
      if (last && last !== data.chat.lastAt) return read(botId, id);
    },
    (found) => found.chat && setData(found),
  );

  if (failed) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <p role="alert">We couldn't load this chat. Check your internet and try again.</p>
        <Button onClick={() => setFailed(false)}>Try again</Button>
      </Card>
    );
  }
  if (!data) {
    return (
      <p role="status" className="text-ink-muted">
        One moment…
      </p>
    );
  }
  if (!data.chat) {
    return (
      <Card>
        <p role="alert">
          We couldn't find this chat. Old chats are deleted after {data.days} days.
        </p>
      </Card>
    );
  }
  const { lead, messages, titles, lastAt } = data.chat;
  return (
    <div className="flex w-full max-w-3xl flex-col gap-5">
      {lead && <Enquiry lead={lead} />}
      <Messages messages={messages} titles={titles} isFull={!!data.isFull} />
      <Delete id={id} lastAt={lastAt} hasLead={!!lead} />
    </div>
  );
}

function Enquiry({ lead }: { lead: NonNullable<Chat["lead"]> }) {
  const { name, phone, email } = lead;
  const link = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <Card className="flex flex-col items-start gap-4">
      <div className="flex w-full flex-col gap-1 wrap-anywhere">
        <h2 className="font-heading text-h3">Enquiry</h2>
        <p className="font-semibold">{name ?? "No name"}</p>
        {phone && <p>{readablePhone(phone)}</p>}
        {email && <p>{email}</p>}
        <p className="text-small text-ink-muted">
          <Time at={lead.created_at} />
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {phone && (
          <a href={`https://wa.me/${phone.slice(1)}`} className={buttonClass()} {...link}>
            Reply on WhatsApp
          </a>
        )}
        {email && (
          <a
            // A "?" in it would begin a subject and a text.
            href={`mailto:${encodeURIComponent(email).replace("%40", "@")}`}
            className={buttonClass({ variant: phone ? "secondary" : "primary" })}
          >
            Send an email
          </a>
        )}
      </div>
    </Card>
  );
}

/** The bot's bold words, and the rest as letters. Links too: here they are only for reading. */
function BotText({ text }: { text: string }) {
  return text.split(richParts).map((piece, i) => {
    const bold = i % 2 === 1 && /^\*\*(.+)\*\*$/.exec(piece)?.[1];
    const [, name, address] = (i % 2 === 1 && /^\[(.+)\]\((.+)\)$/.exec(piece)) || [];
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a text never change places
      <Fragment key={i}>
        {bold ? <strong>{bold}</strong> : name ? `${name} (${address})` : piece}
      </Fragment>
    );
  });
}

function Messages(props: Pick<Chat, "messages" | "titles"> & { isFull: boolean }) {
  const { messages, titles } = props;
  const [typing, setTyping] = useState<{ messageId: number; start: AnswerText }>();
  /** Closed without saving. They are here until the owner leaves the chat. */
  const [drafts, setDrafts] = useState<Record<number, AnswerText>>({});
  const [saved, setSaved] = useState<number[]>([]);
  const questions = new Map(messages.map(({ id, content }) => [id, content]));

  function addAnswer(messageId: number, question: string) {
    const filled = { isNew: true, question: withoutContact(question), answer: "" };
    setTyping({ messageId, start: drafts[messageId] ?? { id: crypto.randomUUID(), ...filled } });
  }

  if (messages.length === 0) return <p>This visitor didn't ask anything.</p>;
  return (
    <>
      <ol aria-label="Questions and answers" data-owner-words className="flex flex-col gap-4">
        {messages.map(({ id, role, content, outcome, question_id, source_ids, created_at }) => {
          const isVisitor = role === "visitor";
          const from = source_ids.flatMap((source) => titles.get(source) ?? []).slice(0, 3);
          const question = questions.get(question_id ?? 0);
          return (
            <li
              key={id}
              className={`flex max-w-[88%] flex-col gap-1.5 ${isVisitor ? "items-end self-end" : "items-start self-start"}`}
            >
              <p className="text-small text-ink-muted">
                {isVisitor ? "Visitor" : "Your bot"}, <Time at={created_at} />
              </p>
              <p
                className={`max-w-full rounded-lg px-4 py-3 whitespace-pre-line wrap-anywhere ${isVisitor ? "bg-brand-tint text-brand-tint-ink" : "border border-border bg-surface"}`}
              >
                {isVisitor ? content : <BotText text={content} />}
              </p>
              {from.map((title, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two pages can have the same title
                <p key={i} className="max-w-full text-small text-ink-muted wrap-anywhere">
                  From: {title}
                </p>
              ))}
              {outcome === "not_found" && (
                <>
                  <Badge tone="error">Couldn't answer</Badge>
                  {saved.includes(id) && (
                    <Saved>
                      <p>Saved. Your bot will use this answer within a minute.</p>
                    </Saved>
                  )}
                  {!saved.includes(id) && question && !props.isFull && (
                    <Button
                      variant="secondary"
                      aria-label={`Add an answer: ${question}`}
                      onClick={() => addAnswer(id, question)}
                    >
                      Add an answer
                    </Button>
                  )}
                  {!saved.includes(id) && props.isFull && (
                    <>
                      <p className="text-small">
                        Your plan is full. To add an answer, first make room in What it knows.
                      </p>
                      <SeePlans />
                    </>
                  )}
                </>
              )}
              {outcome === "answered" && question && (
                <Correct
                  asked={question}
                  quiet
                  note="Your new answer isn't sent to the visitor in this chat. It is for the next visitors, and they can see this question. Take out names and numbers."
                  saved={
                    <p>
                      Saved for the next visitors. Your bot learns it within a minute. It isn't sent
                      to the visitor in this chat.
                    </p>
                  }
                />
              )}
            </li>
          );
        })}
      </ol>
      {typing && (
        <AnswerBox
          start={typing.start}
          note="Other visitors can see this question. Take out names and numbers."
          close={(unsaved) => {
            const { messageId } = typing;
            setTyping(undefined);
            if (unsaved) setDrafts({ ...drafts, [messageId]: unsaved });
            else setSaved([...saved, messageId]);
          }}
        />
      )}
    </>
  );
}

function Delete({ id, lastAt, hasLead }: { id: string; lastAt: string; hasLead: boolean }) {
  const router = useRouter();
  const [, setKept] = useKept();
  const [asking, setAsking] = useState(false);
  const [tooNew, setTooNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  function start() {
    const isNew = Date.now() - Date.parse(lastAt) < quietMs;
    setTooNew(isNew);
    setFailed(false);
    setAsking(!isNew);
  }

  async function remove() {
    setBusy(true);
    setFailed(false);
    try {
      const { data, error } = await supabase()
        .from("conversations")
        .delete()
        .eq("id", id)
        .select("id")
        .abortSignal(late());
      if (error) throw error;
      // Nothing deleted: the visitor wrote again meanwhile, or it was gone already.
      if (data.length === 0 && (await lastUse(id))) {
        setAsking(false);
        setTooNew(true);
      } else {
        setKept((kept) => ({
          ...kept,
          deleted: true,
          list: kept.list && {
            ...kept.list,
            chats: kept.list.chats.filter((chat) => chat.id !== id),
          },
        }));
        router.replace("/app/chats", { scroll: false });
      }
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }
  // Once it is being deleted, it's too late to keep it.
  const keep = () => {
    if (!busy) setAsking(false);
  };

  return (
    <div className="flex flex-col items-start gap-2 border-t border-border pt-5">
      <Button variant="secondary" onClick={start}>
        <Trash2 size={20} aria-hidden />
        Delete this chat
      </Button>
      <p role="status">{tooNew && "You can delete this chat 24 hours after its last message."}</p>
      {asking && (
        <Modal
          title="Delete this chat?"
          onClose={keep}
          actions={
            <>
              <Button disabled={busy} onClick={keep}>
                Keep it
              </Button>
              <Button variant="secondary" disabled={busy} onClick={remove}>
                {busy ? "Deleting…" : "Delete chat"}
              </Button>
            </>
          }
        >
          <p>
            All its questions and answers will be gone. You can't get them back.
            {hasLead && " The enquiry stays in Enquiries."}
          </p>
          {failed && (
            <p role="alert" className="mt-3 text-small font-semibold text-error">
              That didn't work. Check your internet and try again.
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
