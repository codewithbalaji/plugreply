import { Button } from "@plugreply/ui/button";
import { Card } from "@plugreply/ui/card";
import type { Learning } from "../../../../../components/Learning";
import { useOwner } from "../../../../../components/Owner";
import { useUntil } from "../../../../../lib/until";
import { LookForm } from "./LookForm";
import { loadLook } from "./saved";

type Props = {
  /** In setup: the step after this one. The form is shorter then. */
  next?: string;
  /** In setup: the run that its card shows. */
  learning?: Learning;
};

/** The form with its preview, once the bot's row is there. */
export function LookScreen({ next, learning }: Props) {
  const { bot } = useOwner();
  const botId = bot?.id ?? "";
  // It asks again until the bot has learned something, for the words under the preview. The card in setup already asks
  // how far learning is. So there it asks again only when that brings something new: the business's name, which is there
  // before the number of pages is, the first page, or another address.
  const news = learning && [!!learning.job?.total, !!learning.known, bot?.website_url];
  const { data, failed, again } = useUntil(
    `${botId} ${news}`,
    () => loadLook(botId),
    ({ learned }) => learned || !!learning,
  );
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
