import type { ChatIds } from "@plugreply/db/functions";
import { AppError } from "@plugreply/shared/errors";
import { sign, verify } from "hono/jwt";

/** What a visitor's window may do: this bot, this chat. Always take the ids from here, never from the request. */
export type Pass = ChatIds & {
  visitorId: string;
  origin: string;
  isPreview: boolean;
  /** The sentence of the form that this window was given. Left out: it was given none. */
  consentText?: string;
};

/** docs/04, POST /api/v1/session */
type Claims = {
  bid: string;
  aid: string;
  cid: string;
  vid: string;
  org: string;
  prv: boolean;
  con?: string;
  exp: number;
};

const seconds = 30 * 60;

/** Makes and checks the passes. `secret` is SESSION_SIGNING_KEY. */
export function sessionPasses(secret: string) {
  let saved: CryptoKey | undefined;
  const key = async () => {
    saved ??= await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(atob(secret), (letter) => letter.charCodeAt(0)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
    return saved;
  };

  return {
    async make(pass: Pass): Promise<{ token: string; expiresAt: string }> {
      const exp = Math.floor(Date.now() / 1000) + seconds;
      const claims: Claims = {
        bid: pass.botId,
        aid: pass.accountId,
        cid: pass.conversationId,
        vid: pass.visitorId,
        org: pass.origin,
        prv: pass.isPreview,
        con: pass.consentText,
        exp,
      };
      const token = await sign(claims, await key(), "HS256");
      return { token, expiresAt: new Date(exp * 1000).toISOString() };
    },

    /** From the Authorization header. Throws SESSION_EXPIRED when it is missing, false or old. */
    async read(authorization: string | undefined): Promise<Pass> {
      try {
        const token = authorization?.replace(/^Bearer /, "") ?? "";
        // Only HS256, whatever the pass itself says.
        const claims = (await verify(token, await key(), "HS256")) as Claims;
        return {
          botId: claims.bid,
          accountId: claims.aid,
          conversationId: claims.cid,
          visitorId: claims.vid,
          origin: claims.org,
          isPreview: claims.prv,
          consentText: claims.con,
        };
      } catch {
        // The library's own error repeats the pass, so it stops here.
        throw new AppError("SESSION_EXPIRED", "Please open the chat again.");
      }
    },
  };
}
