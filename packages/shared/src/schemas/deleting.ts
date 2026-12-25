import * as z from "zod";

export const confirmWord = "delete";

/** DELETE /api/bots/:botId and POST /api/account/delete: the word that the owner typed, in big or small letters. */
export const deleteRequest = z.strictObject({
  confirm: z.string().trim().toLowerCase().pipe(z.literal(confirmWord)),
});

/** Since when the account is deleted. The same moment when it was deleted before. */
export type DeleteAccountResponse = { deletedAt: string };
/** POST /api/account/keep. `wasPaid`: there was a paid plan, so the account is on Free now. */
export type KeepAccountResponse = { wasPaid: boolean };
