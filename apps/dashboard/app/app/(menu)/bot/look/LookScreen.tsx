import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import { useOwner } from "../../../../../components/Owner";
import { useUntil } from "../../../../../lib/until";
import { LookForm } from "./LookForm";
import { loadLook } from "./saved";

/** The form with its preview, once the bot's row is there. In setup it is shorter, and `next` is the step after it. */
export function LookScreen({ next }: { next?: string }) {
  const { bot } = useOwner();
  // It asks again until the bot has learned something: for the words under the preview, and for the business's name,
  // which learning finds before that.
  const { data, failed, again } = useUntil(bot?.id ?? "", loadLook, ({ learned }) => learned);
  return (
    <>
      {failed && (
        <Card className="flex flex-col items-start gap-4">
          <p role="alert">We couldn't load this. Check your internet and try again.</p>
          <Button onClick={again}>Try again</Button>
        </Card>
      )}
      {!data && !failed && (
        <p role="status" className="text-ink-muted">
          One moment…
        </p>
      )}
      {data && (
        <LookForm
          row={data.row}
          next={next}
          showPoweredBy={data.showPoweredBy}
          note={
            data.learned
              ? `You can ask something here too. This doesn't use up your messages for the month, but it counts for the ${data.aDay} answers your plan gives in 24 hours.`
              : "Your bot hasn't learned anything yet, so it can't answer questions here. You can already choose how it looks."
          }
        />
      )}
    </>
  );
}
