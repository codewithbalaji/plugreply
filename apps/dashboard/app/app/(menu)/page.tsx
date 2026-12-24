"use client";

import { LearningCard, SeePages, takesButton, useLearning } from "../../../components/Learning";
import { LiveHome } from "../../../components/Live";

export default function Home() {
  const learning = useLearning();
  return (
    <>
      <h1 className="font-heading text-h1">Home</h1>
      {takesButton(learning) && <LiveHome />}
      <LearningCard learning={learning} action={<SeePages />} />
    </>
  );
}
