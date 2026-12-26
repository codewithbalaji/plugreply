import { parseEnv } from "@bellreply/shared/env";
import { expect, test } from "vitest";
import dashboard from "../../../apps/dashboard/wrangler.jsonc?raw";
import fileHeaders from "../_headers?raw";
import { settings } from "../src/env";
import config from "../wrangler.jsonc?raw";
import { dev } from "./fakes";

test("the Worker refuses to start without each setting, and names it without its value", () => {
  expect(parseEnv(settings, dev)).toEqual(dev);
  for (const name of Object.keys(dev)) {
    expect(() => parseEnv(settings, { ...dev, [name]: undefined })).toThrow(name);
    expect(() => parseEnv(settings, { ...dev, [name]: "" })).toThrow(name); // an empty GitHub secret
  }
  for (const wrong of ["not base64!!", "a", btoa("too short"), btoa("x".repeat(33))]) {
    const key = { ...dev, SESSION_SIGNING_KEY: wrong };
    expect(() => parseEnv(settings, key)).toThrow(
      /^Missing or invalid settings: SESSION_SIGNING_KEY$/,
    );
  }
});

test("the free stand-in for the AI works only on a computer or in CI", () => {
  const fake = { ...dev, AI_ANSWER_MODEL: "fake" };
  expect(parseEnv(settings, { ...fake, APP_ENV: "local" }).AI_ANSWER_MODEL).toBe("fake");
  for (const APP_ENV of ["dev", "prod"]) {
    expect(() => parseEnv(settings, { ...fake, APP_ENV })).toThrow(/: AI_ANSWER_MODEL$/);
  }
  expect(() => parseEnv(settings, { ...dev, AI_ANSWER_MODEL: "@cf/a/b" })).toThrow(
    "AI_ANSWER_MODEL",
  );
  const [, model] = /"AI_ANSWER_MODEL": "(@cf[^"]*)"/.exec(config) ?? [];
  expect(parseEnv(settings, { ...dev, AI_ANSWER_MODEL: model }).AI_ANSWER_MODEL).toBe(model);
});

test("a slash at the end of an address doesn't matter", () => {
  const typed = { ...dev, APP_URL: "https://app.example/" };
  expect(parseEnv(settings, typed).APP_URL).toBe("https://app.example");
});

test("the settings of dev and production have no address of a computer and no test key", () => {
  const own = config.slice(config.indexOf('"env": {'));
  for (const name of ["dev", "prod"]) expect(own).toContain(`"APP_ENV": "${name}"`);
  expect(own).not.toMatch(/localhost|127\.0\.0\.1|1x0000/);
});

test("Cloudflare's own line for each request is off, here and in the dashboard", () => {
  for (const file of [config, dashboard]) expect(file).toContain('"invocation_logs": false');
});

test("Cloudflare sends the button and the window itself, for free", () => {
  expect(config).toContain('"assets": { "directory": "../../apps/widget/dist" }');
  expect(config).not.toMatch(/"run_worker_first"|"cache"/); // then every file would count as a request
  expect(fileHeaders).toMatch(/\/v1\/loader\.js\n {2}Cache-Control: public, max-age=300\n/);
});
