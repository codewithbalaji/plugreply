"use client";

import { Card } from "@plugreply/ui/card";
import { LearningCard, SeePages, takesButton, useLearning } from "../../../components/Learning";
import { LiveHome } from "../../../components/Live";
import { usePlan } from "../../../components/PlanNotice";
import { MessagesLeft } from "./plan/MessagesLeft";

export default function Home() {
  const learning = useLearning();
  const { plan } = usePlan();
  return (
    <>
      <h1 className="font-heading text-h1">Home</h1>
      {takesButton(learning) && <LiveHome />}
      <LearningCard learning={learning} action={<SeePages />} />
      {plan && (
        <Card>
          <MessagesLeft plan={plan} />
        </Card>
      )}
    </>
  );
}
