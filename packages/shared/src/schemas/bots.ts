import { z } from "zod";
import { noButton, noButtonPlace, websiteHost } from "../website";

/** What the owner typed. It comes out as a bare host. */
const website = z.string().transform((typed, context) => {
  const host = websiteHost(typed);
  const place = host && noButtonPlace(host);
  if (host && !place) return host;
  context.addIssue({
    code: "custom",
    message: place ? noButton[place] : "Enter a website like yourbusiness.in",
  });
  return z.NEVER;
});

/** POST /api/bots */
export const createBotRequest = z.strictObject({ website });

/** `jobId` is null when the bot is saved but learning couldn't start. */
export type CreateBotResponse = { botId: string; publicKey: string; jobId: string | null };

/** POST /api/bots/:botId/learn. A website changes the address first. */
export const learnRequest = z.strictObject({ website: website.optional() });

export type LearnResponse = { jobId: string };
