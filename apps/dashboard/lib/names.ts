import { limits } from "@bellreply/shared/limits";

const help = " Help";

/** The name a bot gets from its business's name: "Kaveri Crafts Help". name_business in the database does the same. */
export const botNameFor = (storeName: string) =>
  Array.from(storeName)
    .slice(0, limits.botName - help.length)
    .join("")
    .replace(/ +$/, "") + help;

/** The names of a new bot. The address of its website stands in until learning finds the business's name. */
export function startNames(website: string) {
  const storeName = website.replace(/^(https:\/\/)?(www\.)?/, "").slice(0, limits.storeName);
  return { name: botNameFor(storeName), storeName };
}
