import { parseEnv } from "@bellreply/shared/env";
import { expect, test, vi } from "vitest";
import { settings } from "../src/env";
import worker from "../src/index";
import config from "../wrangler.jsonc?raw";

const dev = {
  APP_ENV: "dev",
  APP_URL: "https://app.example",
  SUPABASE_URL: "https://db.example",
  SUPABASE_SECRET_KEY: "fake",
  AI_EMBED_MODEL: "@cf/baai/bge-m3",
  EMAIL_FROM: "BellReply <hello@app.example>",
};

test("the fake AI and the made-up shop are impossible outside a computer or CI", () => {
  expect(parseEnv(settings, dev)).toEqual(dev);
  for (const APP_ENV of ["dev", "prod"]) {
    const env = { ...dev, APP_ENV };
    expect(() => parseEnv(settings, { ...env, AI_EMBED_MODEL: "fake" })).toThrow("AI_EMBED_MODEL");
    expect(() => parseEnv(settings, { ...env, TEST_SITE_ORIGIN: "http://127.0.0.1:8799" })).toThrow(
      "TEST_SITE_ORIGIN",
    );
  }
  expect(() =>
    parseEnv(settings, { ...dev, APP_ENV: "anything", AI_EMBED_MODEL: "fake" }),
  ).toThrow();
});

test("dev and production use the real AI and no test server", () => {
  const own = config.slice(config.indexOf('"env": {'));
  for (const name of ["dev", "prod"]) expect(own).toContain(`"APP_ENV": "${name}"`);
  expect(own).not.toMatch(/fake|TEST_SITE_ORIGIN|127\.0\.0\.1/);
});

test("the Worker also starts without an address for the morning email", () => {
  expect(parseEnv(settings, { ...dev, MORNING_EMAIL_TO: "" }).MORNING_EMAIL_TO).toBe("");
  const typed = { ...dev, MORNING_EMAIL_TO: " me@operator.example\n" };
  expect(parseEnv(settings, typed).MORNING_EMAIL_TO).toBe("me@operator.example");
});

test("the address for replies may be missing or empty, but not wrong", () => {
  expect(parseEnv(settings, { ...dev, CONTACT_EMAIL: "" })).toMatchObject({ CONTACT_EMAIL: "" });
  const typed = { ...dev, CONTACT_EMAIL: " help@app.example\n" };
  expect(parseEnv(settings, typed)).toMatchObject({ CONTACT_EMAIL: "help@app.example" });
  expect(() => parseEnv(settings, { ...dev, CONTACT_EMAIL: "9876543210" })).toThrow(
    "CONTACT_EMAIL",
  );
});

test("the Worker starts with the settings for a computer", async () => {
  const message = { body: "nonsense", attempts: 1, ack: vi.fn(), retry: vi.fn() };
  const batch = { queue: "learn-pages", messages: [message] } as unknown as MessageBatch;
  await worker.queue(batch, {} as Bindings);
  expect(message.ack).toHaveBeenCalledOnce();
});
