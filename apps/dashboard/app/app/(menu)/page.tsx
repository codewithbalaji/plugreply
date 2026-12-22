"use client";

import { Card } from "@plugreply/ui/card";
import { useOwner } from "../../../components/Owner";

export default function Home() {
  const { bot } = useOwner();
  return (
    <>
      <h1 className="font-heading text-h1">Home</h1>
      <Card className="flex flex-col gap-2">
        <h2 className="font-heading text-h3 break-words">
          Your bot for {bot?.store_name} is saved
        </h2>
        <p>
          Next, it will learn your website, so it can answer questions about your products, delivery
          and returns. That part isn't ready yet. There's nothing you need to do now.
        </p>
      </Card>
    </>
  );
}
