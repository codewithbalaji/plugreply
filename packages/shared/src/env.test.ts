import { expect, test } from "vitest";
import { z } from "zod";
import { parseEnv } from "./env";

const schema = z.object({ APP_ENV: z.enum(["local", "dev", "prod"]), SUPABASE_URL: z.url() });

test("returns the settings when they are all there", () => {
  const env = { APP_ENV: "local", SUPABASE_URL: "http://localhost:54621" };
  expect(parseEnv(schema, env)).toEqual(env);
});

test("names every bad setting and never shows its value", () => {
  const read = () => parseEnv(schema, { SUPABASE_URL: "secret-value" });
  expect(read).toThrow("Missing or invalid settings: APP_ENV, SUPABASE_URL");
  expect(read).not.toThrow("secret-value");
});
