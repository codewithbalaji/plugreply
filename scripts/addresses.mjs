// Usage: node scripts/addresses.mjs <dev|prod>
// Prints where the dashboard and the chat live, as lines for GITHUB_ENV. They are written in one place only: the
// two wrangler.jsonc files.
//   CHAT_URL=https://...     the chat's own address, which goes into the line on every website
//   DASHBOARDS=https://...   all addresses of the dashboard, with spaces between them
//   CHATS=https://...        all addresses of the chat
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Takes the comments out. A // inside an address comes after a colon, a comment never does. */
export const parse = (text) => JSON.parse(text.replace(/(^|[^:])\/\/.*$/gm, "$1"));

const hosts = (config, env) => (config.env[env]?.routes ?? []).map(({ pattern }) => pattern);

/**
 * The chat's addresses from before our new name that still stand in the line on websites. A deploy takes away every
 * address that isn't in the settings, so while one is written here, it refuses settings without it.
 *
 * The last step (docs/bellreply.md): when no website has it any more, take its row out here first. From then on
 * old-name.test.mjs shows everything else that has to go.
 */
export const inLines = {
  dev: ["chat-dev.plugreply.bkads.in", "Our test page may still have it in its line."],
  prod: ["chat.plugreply.bkads.in", "Businesses have it in the line on their websites."],
};

/** Throws when an address is missing that websites need. */
export function keepsOldLines(chat, env, list = inLines) {
  if (!list[env]) return;
  const [host, why] = list[env];
  if (!hosts(chat, env).includes(host)) {
    throw new Error(
      `${host} is missing in workers/chat-api/wrangler.jsonc. ${why} Without it their chat is gone.`,
    );
  }
}

export function addresses(dashboard, chat, env) {
  const other = env === "prod" ? "dev" : "prod";
  for (const config of [dashboard, chat]) {
    const mine = hosts(config, env);
    if (mine.length === 0) throw new Error(`No address for ${env}.`);
    // A deploy on GitHub takes an address away from another Worker without asking. With one address under both,
    // production and dev would steal it from each other at every deploy.
    const both = mine.filter((host) => hosts(config, other).includes(host));
    if (env === "prod" && both.length > 0) {
      throw new Error(`Dev still has ${both}. docs/07, "An address belongs to one Worker".`);
    }
  }
  for (const [name, config] of [
    ["APP_URL", dashboard],
    ["CHAT_URL", chat],
  ]) {
    const { hostname } = new URL(config.env[env].vars[name]);
    if (!hosts(config, env).includes(hostname)) throw new Error(`${name} isn't one of its routes.`);
  }
  const urls = (config) => hosts(config, env).map((host) => `https://${host}`);
  return {
    CHAT_URL: chat.env[env].vars.CHAT_URL,
    DASHBOARDS: urls(dashboard).join(" "),
    CHATS: urls(chat).join(" "),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const read = (folder) =>
    parse(readFileSync(new URL(`../${folder}/wrangler.jsonc`, import.meta.url), "utf8"));
  try {
    const [dashboard, chat, env] = [
      read("apps/dashboard"),
      read("workers/chat-api"),
      process.argv[2],
    ];
    const found = addresses(dashboard, chat, env);
    keepsOldLines(chat, env);
    for (const [name, value] of Object.entries(found)) console.log(`${name}=${value}`);
  } catch ({ message }) {
    console.error(message);
    process.exitCode = 1;
  }
}
