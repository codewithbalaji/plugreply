"use client";

import { Tabs } from "@plugreply/ui/tabs";
import { useEffect, useState } from "react";
import { LearningCard, useLearning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import type { AnswerText } from "./AnswerBox";
import { Answers } from "./Answers";
import { Pages } from "./Pages";
import { Pdfs } from "./Pdfs";
import { useUpload } from "./upload";

type Tab = "pages" | "pdfs" | "answers";
const tabs: { id: Tab; name: string }[] = [
  { id: "pages", name: "Pages" },
  { id: "pdfs", name: "PDFs" },
  { id: "answers", name: "Answers" },
];

export default function Knows() {
  const learning = useLearning();
  const [tab, setTab] = useState<Tab>("pages");
  const [adding, setAdding] = useState(false);
  const upload = useUpload(useOwner().bot?.id ?? "");
  // Here, so that it outlives the box and the tab.
  const [draft, setDraft] = useState<AnswerText>();
  const addAnswer = () => {
    setTab("answers");
    setAdding(true);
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
        {tab === "pages" && <Pages learning={learning} addAnswer={addAnswer} />}
        {tab === "pdfs" && <Pdfs upload={upload} />}
        {tab === "answers" && (
          <Answers adding={adding} setAdding={setAdding} draft={draft} setDraft={setDraft} />
        )}
      </Tabs>
    </>
  );
}
