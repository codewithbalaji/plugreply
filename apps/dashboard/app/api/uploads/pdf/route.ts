import { addPdf, DbError, deleteSource } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { createFiles, newPdfKey } from "@plugreply/shared/files";
import { type PdfResponse, pdfRequest } from "@plugreply/shared/schemas/pdfs";
import { clearFiles } from "../../../../lib/files";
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
    const fileKey = newPdfKey(accountId);
    const pdf = { accountId, botId, title: typed.name, fileKey, fileSize: typed.size };
    const sourceId = await addPdf(db, pdf).catch((error) => {
      if (!(error instanceof DbError) || error.code !== "LIMIT_REACHED") throw error;
      throw new AppError("LIMIT_REACHED", "Your plan is full. Remove a PDF to add a new one.");
    });
    await clearFiles(accountId);
    try {
      return { sourceId, uploadUrl: await createFiles(db).uploadAddress(fileKey) };
    } catch (error) {
      await deleteSource(db, { accountId, sourceId }); // or it would hold a place for nothing
      throw error;
    }
  });
}
