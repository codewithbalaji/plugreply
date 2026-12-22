"use client";

import { Card } from "@plugreply/ui/card";
import { useOwner } from "../../../components/Owner";

export default function Home() {
  const { bot } = useOwner();
  return (
    <>
      <h1 className="font-heading text-h1">Home</h1>
      <Card className="flex flex-col gap-2">
        <h2 className="font-heading text-h3 break-words">{bot?.store_name} is saved</h2>
        <p>We're still building the next part. You don't need to do anything now.</p>
      </Card>
    </>
  );
}
