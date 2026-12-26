import { setYes } from "@plugreply/db/functions";
import { type YesResponse, yesRequest } from "@plugreply/shared/schemas/welcome";
import { yesWords } from "@plugreply/shared/yes-words";
import { secretDb } from "../../../../lib/learning";
import { ownAccount, ownerRoute } from "../../../../lib/owner-route";
import { tooOften } from "../too-often";

/** The owner switches news by email or on WhatsApp on or off. The words that are saved are ours. */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<YesResponse> => {
    const yes = yesRequest.parse(await request.json().catch(() => null));
    const { id: accountId } = await ownAccount(supabase);
    const { what, on } = yes;
    const words = yesWords[what];
    const number = "whatsapp" in yes ? { number: yes.whatsapp } : {};
    const since = await setYes(secretDb(), { accountId, what, on, words, ...number }).catch(
      tooOften,
    );
    return { since };
  });
}
