"use client";

import { readablePhone } from "@plugreply/shared/phone";
import { Button, buttonClass } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { EmptyState } from "@plugreply/ui/empty-state";
import { Mail, MessageCircle, MessagesSquare, Phone, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useOwner } from "../../../../components/Owner";
import { supabase } from "../../../../lib/supabase";
import { useUntil } from "../../../../lib/until";
import { ListView, pageSize, useList } from "../bot/knows/list";
import { DeleteBox } from "./DeleteBox";
import { Download } from "./Download";
import { dateAndTime } from "./file";

const patience = () => AbortSignal.timeout(20_000);

/** How many there are, and when somebody last sent the form. Both change what the list shows. */
async function newest(botId: string) {
  const { data, count, error } = await supabase()
    .from("leads")
    .select("consent_at", { count: "exact" })
    .eq("bot_id", botId)
    .order("consent_at", { ascending: false })
    .limit(1)
    .abortSignal(patience());
  if (error) throw error;
  return { count, at: data[0]?.consent_at };
}
const markOf = (count: number | null, at = "") => `${count ?? 0} ${at}`;

async function read(botId: string, from: number) {
  const [list, last] = await Promise.all([
    supabase()
      .from("leads")
      .select("id, conversation_id, name, phone, email, created_at", { count: "exact" })
      .eq("bot_id", botId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + pageSize - 1)
      .abortSignal(patience()),
    newest(botId),
  ]);
  // 416: past the end
  if (from > 0 && (list.status === 416 || list.data?.length === 0)) return;
  if (list.error) throw list.error;
  return { from, rows: list.data, total: list.count ?? 0, mark: markOf(list.count, last.at) };
}
type Lead = NonNullable<Awaited<ReturnType<typeof read>>>["rows"][number];

const nameOf = ({ name, phone, email }: Lead) => name ?? (phone ? readablePhone(phone) : email);

export default function Leads() {
  const { bot } = useOwner();
  const botId = bot?.id ?? "";
  const enquiries = useList((from) => read(botId, from), {});
  const { list, reload } = enquiries;
  const [deleting, setDeleting] = useState<Lead>();
  const [deleted, setDeleted] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  // Asks for what is new, and loads the list only when something is. It starts with what the list shows.
  const news = useUntil(
    list?.mark ?? "",
    async (shown) => {
      if (!shown) return {};
      const { count, at } = await newest(botId);
      return { mark: markOf(count, at) };
    },
    () => false,
  );
  const loading = useRef<string>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when an answer comes
  useEffect(() => {
    const mark = news.data?.mark;
    // Once for each change: on a slow phone, starting again would stop the loading that is going on.
    if (!mark || mark === list?.mark || mark === loading.current) return;
    loading.current = mark;
    reload();
  }, [news.data]);

  // The button that opened the box goes away with its enquiry, so the keyboard would lose its place.
  useEffect(() => {
    if (deleted > 0) heading.current?.focus();
  }, [deleted]);

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="font-heading text-h1 outline-none">
        Enquiries
      </h1>
      {list && list.total > 0 && <Download botId={botId} count={list.total} />}
      <ListView
        of={enquiries}
        what="enquiries"
        empty={
          <Card>
            <EmptyState
              icon={<Users size={32} aria-hidden />}
              title="No enquiries yet"
              action={
                <Link href="/app/bot/rules#ask" className={buttonClass()}>
                  Enquiry settings
                </Link>
              }
            >
              When visitors share their phone or email, you'll see it here.
            </EmptyState>
          </Card>
        }
      >
        {list?.rows.map((lead) => (
          <LeadRow key={lead.id} lead={lead} remove={() => setDeleting(lead)} />
        ))}
      </ListView>
      {deleting && (
        <DeleteBox
          id={deleting.id}
          who={nameOf(deleting) ?? ""}
          hasChat={!!deleting.conversation_id}
          close={(changed) => {
            setDeleting(undefined);
            if (!changed) return;
            setDeleted((n) => n + 1);
            reload();
          }}
        />
      )}
    </>
  );
}

const linkClass =
  "inline-flex min-h-12 max-w-full items-center gap-2 rounded-md font-bold text-action-text outline-none hover:underline focus-visible:shadow-focus";

/** A way to answer. The words can be as long as an email, so they may break anywhere. */
const Contact = (props: { href: string; label: string; icon: ReactNode; children: ReactNode }) => (
  <a
    href={props.href}
    aria-label={props.label}
    // The two others open an app and leave the page where it is.
    {...(props.href.startsWith("https:") && { target: "_blank", rel: "noreferrer" })}
    className={linkClass}
  >
    {props.icon}
    <span className="min-w-0 break-all">{props.children}</span>
  </a>
);

function LeadRow({ lead, remove }: { lead: Lead; remove: () => void }) {
  const { phone, email } = lead;
  const who = nameOf(lead);
  return (
    <li className="rounded-lg border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{lead.name ?? "No name"}</p>
          <p className="text-small text-ink-muted">{dateAndTime(lead.created_at)}</p>
        </div>
        <Button variant="ghost" className="px-3" aria-label={`Delete ${who}`} onClick={remove}>
          <Trash2 size={20} aria-hidden />
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-6">
        {phone && (
          <>
            <Contact
              href={`tel:${phone}`}
              label={`Call ${readablePhone(phone)}`}
              icon={<Phone size={20} aria-hidden />}
            >
              {readablePhone(phone)}
            </Contact>
            <Contact
              href={`https://wa.me/${phone.slice(1)}`}
              label={`WhatsApp: ${who}`}
              icon={<MessageCircle size={20} aria-hidden />}
            >
              WhatsApp
            </Contact>
          </>
        )}
        {email && (
          <Contact
            // Strangers typed it: nothing in it may add a second address or a text.
            href={`mailto:${encodeURIComponent(email).replace("%40", "@")}`}
            label={`Email ${email}`}
            icon={<Mail size={20} className="shrink-0" aria-hidden />}
          >
            {email}
          </Contact>
        )}
        {lead.conversation_id ? (
          <Link
            href={`/app/chats/one?id=${lead.conversation_id}`}
            aria-label={`Open chat: ${who}`}
            className={linkClass}
          >
            <MessagesSquare size={20} aria-hidden />
            Open chat
          </Link>
        ) : (
          <p className="flex min-h-12 items-center text-ink-muted">The chat is deleted</p>
        )}
      </div>
    </li>
  );
}
