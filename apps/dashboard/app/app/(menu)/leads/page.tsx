import { Card } from "@plugreply/ui/card";
import { EmptyState } from "@plugreply/ui/empty-state";
import { Users } from "lucide-react";

export default function Leads() {
  return (
    <>
      <h1 className="font-heading text-h1">Enquiries</h1>
      <Card>
        <EmptyState icon={<Users size={32} aria-hidden />} title="No enquiries yet">
          When visitors share their phone or email, you'll see it here.
        </EmptyState>
      </Card>
    </>
  );
}
