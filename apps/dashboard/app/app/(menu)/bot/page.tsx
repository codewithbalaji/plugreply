"use client";

import { Button } from "@plugreply/ui/button";
import { useState } from "react";
import { DeleteBox, KeepEnquiries } from "../../../../components/DeleteBox";
import { LinkRow, rowsClass } from "../../../../components/LinkRow";
import { useOwner } from "../../../../components/Owner";
import { canDelete } from "../../../../lib/deleting";

/** Each is named like the title of its screen. */
const screens = [
  { href: "/app/bot/try", title: "Try your bot", text: "Ask what visitors ask" },
  { href: "/app/bot/knows", title: "What it knows", text: "Pages, PDFs, answers" },
  {
    href: "/app/bot/rules",
    title: "How your bot answers",
    text: "Contact, topics to avoid, enquiries",
  },
  { href: "/app/bot/look", title: "Look", text: "Colour, logo, first words" },
  {
    href: "/app/bot/install",
    title: "Add to your website",
    text: "So that visitors can chat with it",
  },
];

export default function YourBot() {
  const { bot, botDeleted } = useOwner();
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <h1 className="font-heading text-h1">Your bot</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 wrap-anywhere">
        <dt className="text-ink-muted">Bot name</dt>
        <dd className="font-semibold">{bot?.name}</dd>
        <dt className="text-ink-muted">Website</dt>
        <dd className="font-semibold">{bot?.website_url}</dd>
      </dl>
      <ul className={rowsClass}>
        {screens.map((screen) => (
          <LinkRow key={screen.href} {...screen} />
        ))}
      </ul>
      {canDelete() && (
        <Button variant="ghost" className="self-start" onClick={() => setDeleting(true)}>
          Delete this bot
        </Button>
      )}
      {deleting && bot && (
        <DeleteBox
          what="bot"
          method="DELETE"
          path={`/api/bots/${bot.id}`}
          done={botDeleted}
          close={() => setDeleting(false)}
        >
          <p>
            The chat leaves your website within a minute. What your bot learned, its chats and its
            enquiries are deleted. You can't get them back.
          </p>
          <KeepEnquiries> Your plan stays, and used messages stay used.</KeepEnquiries>
        </DeleteBox>
      )}
    </>
  );
}
