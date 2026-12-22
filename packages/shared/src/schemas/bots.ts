import { z } from "zod";
import { websiteHost } from "../website";

/** POST /api/bots. The website comes out as a bare host. */
export const createBotRequest = z.strictObject({
  website: z.string().transform((typed, context) => {
    const host = websiteHost(typed);
    if (host) return host;
    context.addIssue({
      code: "custom",
      message: "That doesn't look like a website address. Try yourbusiness.in",
    });
    return z.NEVER;
  }),
});

export type CreateBotResponse = { botId: string; publicKey: string };
