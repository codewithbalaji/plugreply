import { AppError } from "@plugreply/shared/errors";
import { createLogos } from "@plugreply/shared/files";
import { limits } from "@plugreply/shared/limits";
import { isLogoPng } from "@plugreply/shared/logo";
import { readLook } from "@plugreply/shared/schemas/bot-settings";
import { type LogoResponse, logoRequest, notALogo } from "@plugreply/shared/schemas/logos";
import { secretDb } from "../../../../lib/learning";
import { ownBot, ownerRoute } from "../../../../lib/owner-route";

/** The body as JSON, never reading much more than a logo needs. Counts what arrives: Content-Length can lie. */
async function readBody(request: Request): Promise<unknown> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.byteLength;
    if (size > limits.logoBytes * 1.5) throw new AppError("VALIDATION_FAILED", notALogo);
    parts.push(part);
  }
  return new Response(new Blob(parts)).json().catch(() => null);
}

/**
 * Keeps a logo and gives its path. The bot doesn't change: the owner's Save puts the path in bots.look. No limit on
 * how often: each upload clears away the ones before it, so a bot never fills the space that all businesses share.
 */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<LogoResponse> => {
    const typed = logoRequest.parse(await readBody(request));
    const { botId } = await ownBot(supabase, typed.botId);
    const png = Buffer.from(typed.png, "base64");
    if (!isLogoPng(png)) throw new AppError("VALIDATION_FAILED", notALogo);
    const logos = createLogos(secretDb());
    const logoUrl = await logos.save(botId, png);
    try {
      // Only older ones: of two uploads at the same moment, the later one always stays.
      // The newest of them stays too: when our answer gets lost, the form still has that one and can save it.
      const older = (await logos.olderThan(botId, logoUrl)).slice(1);
      if (older.length > 0) {
        // Read last, so a logo that was saved just now stays too.
        const { data, error } = await supabase.from("bots").select("look").eq("id", botId).single();
        if (error) throw error;
        const saved = readLook(data.look).logoUrl;
        const unused = older.filter((path) => path !== saved);
        if (unused.length > 0) await logos.remove(unused);
      }
    } catch (error) {
      // The new logo is there all the same. The next upload clears away what is left.
      const { name, code } = error as { name?: string; code?: string };
      console.error(JSON.stringify({ event: "logos_not_removed", name, code }));
    }
    return { logoUrl };
  });
}
