"use client";

import type { BotRules } from "@bellreply/shared/schemas/bot-settings";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { useEffect, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { RulesForm } from "./RulesForm";
import { loadRules } from "./saved";

export default function Rules() {
  const botId = useOwner().bot?.id ?? "";
  const [rules, setRules] = useState<BotRules>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt loads again
  useEffect(() => {
    let stale = false;
    loadRules(botId).then(
      (found) => !stale && setRules(found),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [botId, attempt]);

  return (
    <>
      <h1 className="font-heading text-h1">How your bot answers</h1>
      {rules && <RulesForm botId={botId} start={rules} />}
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load this. Check your internet and try again.</p>
          <Button
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </Card>
      )}
      {!rules && !failed && (
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      )}
    </>
  );
}
