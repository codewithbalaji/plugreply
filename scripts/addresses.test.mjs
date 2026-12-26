import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { addresses, inLines, keepsOldLines, parse } from "./addresses.mjs";

const config = (name, dev, prod, main = dev[0]) => {
  const env = (hosts, first) => ({
    routes: hosts.map((pattern) => ({ pattern, custom_domain: true })),
    vars: { [name]: `https://${first}` },
  });
  return { env: { dev: env(dev, main), prod: env(prod, prod[0]) } };
};

test("dev can have its old and its new address, and says which is the main one", () => {
  const dashboard = config("APP_URL", ["old.in", "new.in"], ["old.in"]);
  const chat = config("CHAT_URL", ["chat.old.in", "chat.new.in"], ["chat.old.in"], "chat.new.in");
  expect(addresses(dashboard, chat, "dev")).toEqual({
    CHAT_URL: "https://chat.new.in",
    DASHBOARDS: "https://old.in https://new.in",
    CHATS: "https://chat.old.in https://chat.new.in",
  });
});

test("production can't be deployed while dev still has one of its addresses", () => {
  const dashboard = config("APP_URL", ["new.in"], ["old.in"]);
  const moved = config("CHAT_URL", ["chat.new.in"], ["chat.old.in"]);
  const both = config("CHAT_URL", ["chat.new.in", "chat.old.in"], ["chat.old.in"]);
  expect(() => addresses(dashboard, both, "prod")).toThrow("Dev still has chat.old.in.");
  expect(addresses(dashboard, moved, "prod")).toEqual({
    CHAT_URL: "https://chat.old.in",
    DASHBOARDS: "https://old.in",
    CHATS: "https://chat.old.in",
  });
});

test("a main address that isn't one of its own, or no address at all, is refused", () => {
  const dashboard = config("APP_URL", ["new.in"], ["old.in"], "old.in");
  const chat = config("CHAT_URL", ["chat.new.in"], ["chat.old.in"]);
  expect(() => addresses(dashboard, chat, "dev")).toThrow("APP_URL isn't one of its routes.");
  expect(() => addresses(dashboard, chat, "staging")).toThrow("No address for staging.");
});

const read = (folder) =>
  parse(readFileSync(new URL(`../${folder}/wrangler.jsonc`, import.meta.url), "utf8"));
const workers = {
  dashboard: read("apps/dashboard"),
  chat: read("workers/chat-api"),
  learn: read("workers/learn"),
};

test.each(["dev", "prod"])("%s has the old address of the chat while websites do", (env) => {
  // Red here? Put the address back into its routes. After the last step (docs/bellreply.md) it is in neither.
  expect(() => keepsOldLines(workers.chat, env)).not.toThrow();
});

test("the lock: an address that is still in lines can't be left out, and after the last step it can", () => {
  const list = { prod: ["chat.old.in", "Shops have it."] };
  const [without, both] = [["chat.new.in"], ["chat.old.in", "chat.new.in"]].map((prod) =>
    config("CHAT_URL", ["chat-dev.new.in"], prod),
  );
  expect(() => keepsOldLines(both, "prod", list)).not.toThrow();
  expect(() => keepsOldLines(without, "prod", list)).toThrow(
    "chat.old.in is missing in workers/chat-api/wrangler.jsonc. Shops have it. Without it their chat is gone.",
  );
  expect(() => keepsOldLines(without, "dev", list)).not.toThrow();
  expect(() => keepsOldLines(without, "prod", {})).not.toThrow();
});

test("an old address of the dashboard lives as long as the chat's", () => {
  for (const env of ["dev", "prod"]) {
    const old = workers.dashboard.env[env].routes.some(({ pattern }) => /bkads/.test(pattern));
    expect([env, old]).toEqual([env, Boolean(inLines[env])]);
  }
});

test("the three Workers agree on the addresses, and each has its own name", () => {
  const { dashboard, chat, learn } = workers;
  for (const env of ["dev", "prod"]) {
    const app = dashboard.env[env].vars.APP_URL;
    expect([chat.env[env].vars.APP_URL, learn.env[env].vars.APP_URL]).toEqual([app, app]);
    expect(dashboard.env[env].vars.CHAT_URL).toBeUndefined(); // the deploy adds it
  }
  // Without --env, a deploy must never reach production.
  for (const [name, worker] of Object.entries(workers)) {
    expect([worker.name, worker.env.dev.name, worker.env.prod.name]).toEqual([
      `bellreply-${name}-local`,
      `bellreply-${name}-dev`,
      `bellreply-${name}`,
    ]);
  }
});

test("dev and production share no queue, and nobody can buy on production", () => {
  const { dashboard, chat, learn } = workers;
  const queues = (env) =>
    [dashboard, chat, learn].flatMap((worker) => {
      const { producers = [], consumers = [] } = worker.env[env].queues;
      return [...producers, ...consumers].flatMap((one) => [one.queue, one.dead_letter_queue]);
    });
  const prod = queues("prod").filter(Boolean);
  expect(new Set(prod)).toEqual(new Set(["learn-pages", "learn-dlq"]));
  expect(queues("dev").filter((queue) => prod.includes(queue))).toEqual([]);
  expect(Object.keys(dashboard.env.prod.vars)).toEqual(["APP_ENV", "APP_URL", "OPEN_TO_GOOGLE"]);
});
