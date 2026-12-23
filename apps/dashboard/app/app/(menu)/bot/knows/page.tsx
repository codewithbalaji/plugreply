"use client";

import { Tabs } from "@plugreply/ui/tabs";
import { useEffect, useState } from "react";
import { LearningCard, useLearning } from "../../../../../components/Learning";
import type { AnswerText } from "./AnswerBox";
import { Answers } from "./Answers";
import { Pages } from "./Pages";

const tabs: { id: "pages" | "answers"; name: string }[] = [
  { id: "pages", name: "Pages" },
  { id: "answers", name: "Answers" },
];

export default function Knows() {
  const learning = useLearning();
  const [tab, setTab] = useState<"pages" | "answers">("pages");
  const [typing, setTyping] = useState<AnswerText>();
  const addAnswer = () => {
    setTab("answers");
    setTyping({ question: "", answer: "" });
  };

  // "Add an answer" on another screen leads here.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the screen opens
  useEffect(() => {
    if (location.hash !== "#add-answer") return;
    history.replaceState(null, "", location.pathname); // a refresh shouldn't open it again
    addAnswer();
  }, []);

  return (
    <>
      <h1 className="font-heading text-h1">What it knows</h1>
      <LearningCard learning={learning} addAnswer={addAnswer} />
      <Tabs label="What it knows" tabs={tabs} open={tab} onOpen={setTab}>
        {tab === "pages" ? (
          <Pages learning={learning} addAnswer={addAnswer} />
        ) : (
          <Answers typing={typing} setTyping={setTyping} />
        )}
      </Tabs>
    </>
  );
}
