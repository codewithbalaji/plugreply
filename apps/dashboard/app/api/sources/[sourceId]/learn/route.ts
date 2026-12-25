import { retryFaq, retryPdf } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { clearFiles, inPdfWords } from "../../../../../lib/files";
import { inAnswerWords, learnAnswer, learnPdf, secretDb } from "../../../../../lib/learning";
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
    const { id: accountId } = await ownAccount(supabase);
    if (!data) {
      await clearFiles(accountId); // a PDF removed while it was sent: its file has arrived since
      throw new AppError("NOT_FOUND", "We couldn't find that. It may have been removed.");
    }
    // The database refuses one of another account, and a page.
    if (data.type === "pdf") {
      const isSent = await retryPdf(secretDb(), { accountId, sourceId }).catch(inPdfWords);
      if (isSent) await learnPdf(sourceId);
    } else {
      const isSent = await retryFaq(secretDb(), { accountId, sourceId }).catch(inAnswerWords);
      if (isSent) await learnAnswer(sourceId);
    }
    return {};
  });
}
