import { z } from "zod";
import { limits } from "../limits";
import { noButton, noButtonPlace, websiteHost } from "../website";

/** What the owner typed. It comes out as a host, with its www: some websites open only with it. */
export const website = z.string().transform((typed, context) => {
  const host = websiteHost(typed);
  const place = host && noButtonPlace(host);
  if (host && !place) return host;
  context.addIssue({
    code: "custom",
    message: place ? noButton[place] : "Enter a website like yourbusiness.in",
  });
  return z.NEVER;
});

/** One website address where the button may work, with its www form too. */
export const websiteAddress = website.transform((host) => host.replace(/^www\./, ""));

/** How many a bot has (bots.allowed_domains). The owner saves them from the browser, and the database checks again. */
export const websiteCount = z
  .array(z.string())
  .min(1, "Your bot needs at least one website address.")
  .max(limits.websites, `You can add up to ${limits.websites} website addresses.`);

/** What the owner reads when the tick box is missing: on the screen, or on a page opened before we had it. */
export const mayUseWords = {
  tick: "Please tick the box first. We only read a website that is yours, or that you're allowed to use.",
  reload: "We have a new question about your website. Please open this page again.",
};
/** "This is my website, or I'm allowed to use it for my bot." */
const mayUse = z.literal(true, {
  error: ({ input }) => (input === undefined ? mayUseWords.reload : mayUseWords.tick),
});

/** POST /api/bots */
export const createBotRequest = z.strictObject({ website, mayUse });

/** `jobId` is null when the bot is saved but learning couldn't start. */
export type CreateBotResponse = { botId: string; publicKey: string; jobId: string | null };

/**
 * POST /api/bots/:botId/learn. A website changes the address first, and always asks if we may use it.
 * Without one, only a bot that never said so needs `mayUse`: the database refuses it. `address` is then
 * the website the owner saw beside the box, so an old page can't say yes for another one.
 */
export const learnRequest = z
  .strictObject({
    website: website.optional(),
    mayUse: mayUse.optional(),
    address: z.string().optional(),
  })
  .refine((body) => !body.website || body.mayUse, { path: ["mayUse"], error: mayUseWords.reload });

export type LearnResponse = { jobId: string };
