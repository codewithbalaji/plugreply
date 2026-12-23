"use client";

import { LearningCard, SeePages, useLearning } from "../../../components/Learning";

export default function Home() {
  const learning = useLearning();
  return (
    <>
      <h1 className="font-heading text-h1">Home</h1>
      <LearningCard learning={learning} action={<SeePages />} />
      <p className="text-ink-muted">
        Your bot can't talk to visitors yet. We're still building that part.
      </p>
    </>
  );
}
