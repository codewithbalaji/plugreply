"use client";

import { readablePhone } from "@bellreply/shared/phone";
import { Button, buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { EmptyState } from "@bellreply/ui/empty-state";
import { Mail, MessageCircle, MessagesSquare, Phone, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useOwner } from "../../../../components/Owner";
import { ListView } from "../bot/knows/list";
import { DeleteBox } from "./DeleteBox";
import { Download } from "./Download";
import { type Lead, useEnquiries } from "./enquiries";
import { dateAndTime } from "./file";

const nameOf = ({ name, phone, email }: Lead) => name ?? (phone ? readablePhone(phone) : email);

export default function Leads() {
  const { bot } = useOwner();
  const botId = bot?.id ?? "";
  const box = useRef<HTMLDivElement>(null);
  const enquiries = useEnquiries(
    botId,
    () => box.current?.querySelector("ul")?.getBoundingClientRect().top,
  );
  const { list, reload, news } = enquiries;
  const [deleting, setDeleting] = useState<Lead>();
  const [deleted, setDeleted] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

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
      <p role="status" className="sr-only">
        {news}
      </p>
      <div
        ref={box}
        className="relative flex flex-col gap-5"
        onClickCapture={(event) => {
          const isRow = event.target instanceof Element && event.target.closest("li");
          if (!isRow || event.detail === 0 || !enquiries.justMoved()) return; // 0: a key
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {list && list.total > 0 && (
          <>
            <p className="absolute top-0 flex h-12 items-center text-small text-ink-muted">
              Newest first
            </p>
            {/* Over the list, so that it moves nothing when it comes. */}
            <div className="pointer-events-none sticky top-2 z-10 -my-3 flex h-12 shrink-0 justify-center">
              {news && (
                <Button
                  className="pointer-events-auto rounded-full shadow-md"
                  onClick={() => {
                    enquiries.showNews();
                    heading.current?.focus({ preventScroll: true }); // this button goes
                    scrollTo(0, 0);
                  }}
                >
                  {news}
                </Button>
              )}
            </div>
          </>
        )}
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
      </div>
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
