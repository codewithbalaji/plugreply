import { Card } from "@plugreply/ui/card";
import { EmptyState } from "@plugreply/ui/empty-state";
import { MessageCircle } from "lucide-react";

export default function Chats() {
  return (
    <>
      <h1 className="font-heading text-h1">Chats</h1>
      <Card>
        <EmptyState icon={<MessageCircle size={32} aria-hidden />} title="No chats yet">
          Once your bot is on your website, every chat shows up here.
        </EmptyState>
      </Card>
    </>
  );
}
