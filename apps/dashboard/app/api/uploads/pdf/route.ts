import { addPdf, deleteSource } from "@plugreply/db/functions";
import { createFiles, newPdfKey } from "@plugreply/shared/files";
import { type PdfResponse, pdfRequest } from "@plugreply/shared/schemas/pdfs";
import { clearFiles, inPdfWords } from "../../../../lib/files";
import { secretDb } from "../../../../lib/learning";
import { ownBot, ownerRoute } from "../../../../lib/owner-route";

/**
 * Makes room for a PDF and gives an address to send it to. The file never comes here: 10 MB would use too much
 * of our CPU time. When it has arrived, the browser calls /api/sources/:sourceId/learn.
 */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<PdfResponse> => {
    const typed = pdfRequest.parse(await request.json().catch(() => null));
    const { botId, accountId } = await ownBot(supabase, typed.botId);
    const db = secretDb();
    const { sourceId, name: title, size: fileSize } = typed;
    const fileKey = await addPdf(db, {
      accountId,
      botId,
      sourceId,
      title,
      fileKey: newPdfKey(accountId),
      fileSize,
    }).catch(inPdfWords);
    await clearFiles(accountId);
    try {
      return { uploadUrl: await createFiles(db).uploadAddress(fileKey) };
    } catch (error) {
      await deleteSource(db, { accountId, sourceId }); // or it would hold a place for nothing
      throw error;
    }
  });
}
