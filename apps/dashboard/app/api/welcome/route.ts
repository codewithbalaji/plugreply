import { saveWelcome } from "@plugreply/db/functions";
import type { Database } from "@plugreply/db/types";
import { AppError } from "@plugreply/shared/errors";
import {
  answersRequest,
  type WelcomeResponse,
  welcomeRequest,
  welcomeWords,
} from "@plugreply/shared/schemas/welcome";
import { termsVersion, yesWords } from "@plugreply/shared/yes-words";
import type { SupabaseClient } from "@supabase/supabase-js";
import { secretDb } from "../../../lib/learning";
import { ownAccount, ownerRoute } from "../../../lib/owner-route";
import { tooOften } from "../account/too-often";

/** The host that the owner typed, null for "I don't have one yet". Left out: the one of their bot. */
async function websiteOf(supabase: SupabaseClient<Database>, typed: string | null | undefined) {
  if (typed !== undefined) return typed;
  const { data, error } = await supabase
    .from("bots")
    .select("website_url")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (data) return new URL(data.website_url).hostname;
  const { website } = welcomeWords;
  throw new AppError("VALIDATION_FAILED", website, { website });
}

/** The welcome page. The words of each yes are ours: the browser only says which boxes are ticked. */
export function POST(request: Request) {
  return ownerRoute(request, async (supabase): Promise<WelcomeResponse> => {
    const welcome = welcomeRequest.parse(await request.json().catch(() => null));
    const { id: accountId } = await ownAccount(supabase);
    const { kind, heardFrom, newsByEmail, newsByWhatsapp: number } = welcome;
    await saveWelcome(secretDb(), {
      accountId,
      website: await websiteOf(supabase, welcome.website),
      kind,
      heardFrom,
      yeses: {
        terms: { words: yesWords.terms, version: termsVersion },
        email: newsByEmail ? yesWords.email : null,
        whatsapp: number ? { words: yesWords.whatsapp, number } : null,
      },
    }).catch(tooOften);
    return { saved: true };
  });
}

/** "Change my answers", while the owner waits. */
export function PUT(request: Request) {
  return ownerRoute(request, async (supabase): Promise<WelcomeResponse> => {
    const answers = answersRequest.parse(await request.json().catch(() => null));
    const { id: accountId } = await ownAccount(supabase);
    const website = await websiteOf(supabase, answers.website);
    const { kind, heardFrom } = answers;
    await saveWelcome(secretDb(), { accountId, website, kind, heardFrom }).catch(tooOften);
    return { saved: true };
  });
}
