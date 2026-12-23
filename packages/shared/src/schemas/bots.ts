import { z } from "zod";
import { websiteHost } from "../website";

/** What the owner typed. It comes out as a bare host. */
const website = z.string().transform((typed, context) => {
  const host = websiteHost(typed);
  // Every business there shares one address, and our chat button can't be put on such a website.
  const isFree = /^(www\.)?sites\.google\.com$|\.wixsite\.com$/.test(host ?? "");
  if (host && !isFree) return host;
  context.addIssue({
    code: "custom",
    message: isFree
      ? "PlugReply doesn't work with free Google Sites or Wix addresses yet. You need a web address of your own, like yourbusiness.in."
      : "Enter a website like yourbusiness.in",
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
