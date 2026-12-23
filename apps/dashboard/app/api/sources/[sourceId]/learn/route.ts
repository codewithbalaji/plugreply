import { retryFaq, retryPdf } from "@plugreply/db/functions";
import { learnAnswer, learnPdf, secretDb } from "../../../../../lib/learning";
import { idFrom, ownAccount, ownerRoute } from "../../../../../lib/owner-route";

/** Tries again to learn an answer, with the text we have, or a PDF. The first time too, when its file has arrived. */
export function POST(request: Request, { params }: { params: Promise<{ sourceId: string }> }) {
  return ownerRoute(request, async (supabase) => {
    const sourceId = idFrom((await params).sourceId);
    const { data, error } = await supabase
      .from("sources")
      .select("type")
      .eq("id", sourceId)
      .maybeSingle();
    if (error) throw error;
    const isPdf = data?.type === "pdf";
    // The database refuses one of another account, and a page.
    const retry = isPdf ? retryPdf : retryFaq;
    if (await retry(secretDb(), { accountId: await ownAccount(supabase), sourceId })) {
      await (isPdf ? learnPdf : learnAnswer)(sourceId);
    }
    return {};
  });
}
