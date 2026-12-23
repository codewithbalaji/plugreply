"use client";

import { Card } from "@plugreply/ui/card";
import { SeePages } from "../../../../components/Learning";
import { useOwner } from "../../../../components/Owner";

export default function YourBot() {
  const { bot } = useOwner();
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
      <div>
        <SeePages />
      </div>
    </>
  );
}
