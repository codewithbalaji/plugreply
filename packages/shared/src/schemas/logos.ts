import { z } from "zod";
import { limits } from "../limits";

export const notALogo = "We can't use this picture. Please choose another one.";

/** POST /api/uploads/logo. The browser has made the picture a small PNG first (canvas.toDataURL gives base64). */
export const logoRequest = z.strictObject({
  botId: z.uuid(),
  png: z
    .string()
    .max(Math.ceil(limits.logoBytes / 3) * 4, notALogo)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, notALogo),
});

/** For bots.look.logoUrl. The bot shows it only once the owner saves it there. */
export type LogoResponse = { logoUrl: string };
