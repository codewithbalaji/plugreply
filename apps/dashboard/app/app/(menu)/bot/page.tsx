"use client";

import { Button, buttonClass } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import Link from "next/link";
import { useState } from "react";
import { DeleteBox, KeepEnquiries } from "../../../../components/DeleteBox";
import { SeePages } from "../../../../components/Learning";
import { useOwner } from "../../../../components/Owner";
import { canDelete } from "../../../../lib/deleting";

export default function YourBot() {
  const { bot, botDeleted } = useOwner();
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <h1 className="font-heading text-h1">Your bot</h1>
      <Card>
        <dl className="flex flex-col gap-4 break-words">
          <div>
            <dt className="text-small text-ink-muted">Bot name</dt>
            <dd className="font-semibold">{bot?.name}</dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Website</dt>
            <dd className="font-semibold">{bot?.website_url}</dd>
          </div>
        </dl>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Link href="/app/bot/try" className={buttonClass()}>
          Try your bot
        </Link>
        <Link href="/app/bot/install" className={buttonClass({ variant: "secondary" })}>
          Add to your website
        </Link>
        <Link href="/app/bot/look" className={buttonClass({ variant: "secondary" })}>
          Look
        </Link>
        <SeePages />
        <Link href="/app/bot/rules" className={buttonClass({ variant: "secondary" })}>
          How your bot answers
        </Link>
      </div>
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
