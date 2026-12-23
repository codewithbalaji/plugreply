import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env as bindings } from "cloudflare:workers";
import { vi } from "vitest";
import { createApp } from "../src/app";
import { env as local, type Settings } from "../src/env";
import type { SpeedLimits } from "../src/speed-limits";

/** The settings of dev, with made-up secrets: there localhost is nobody's website. */
export const dev: Settings = {
  ...local,
  APP_ENV: "dev",
  APP_URL: "https://app.example",
  CHAT_URL: "https://chat.example",
  SUPABASE_URL: "https://db.example",
  TURNSTILE_SITE_KEY: "0xSITEKEY",
};

export const ids = {
  bot: "11111111-1111-4111-8111-111111111111",
  account: "22222222-2222-4222-8222-222222222222",
  chat: "33333333-3333-4333-8333-333333333333",
  visitor: "44444444-4444-4444-8444-444444444444",
};

/** A key of its own for every test, because answers are saved for a minute. */
export const newKey = () => `pk_${crypto.randomUUID().replaceAll("-", "")}abcd`;
/** The same for the speed limits. */
export const newIp = () => `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 256)).join(".")}`;

export const botRow = {
  bot_id: ids.bot,
  account_id: ids.account,
  name: "Asha",
  store_name: "Kaveri Crafts",
  allowed_domains: ["yourshop.in", "blog.yourshop.in"],
  look: { color: "#112233", welcome: "Vanakkam!" },
  rules: { whatsappNumber: "+919876543210", contactEmail: "owner@yourshop.in" },
  languages: ["en"],
  status: "ready",
  show_powered_by: true,
};

/** What Supabase and Turnstile answer, by the end of the address. A test changes what it needs. */
export function fakeEdge(
  changes: Record<string, (body: never) => Response | Promise<Response>> = {},
) {
  const answers: typeof changes = {
    resolve_bot: () => Response.json([botRow]),
    mark_bot_seen: () => new Response(null, { status: 204 }),
    start_conversation: () => Response.json([{ conversation_id: ids.chat, history: [] }]),
    my_account_id: () => Response.json(ids.account),
    user: () => Response.json({ id: "owner" }),
    siteverify: () => Response.json({ success: true, hostname: "chat.example" }),
    ...changes,
  };
  const calls: {
    name: string;
    url: string;
    headers: Headers;
    body: Record<string, unknown>;
    signal?: AbortSignal | null;
  }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const name = url.split("/").at(-1) ?? "";
    const body = init.body ? JSON.parse(String(init.body)) : {};
    calls.push({ name, url, headers: new Headers(init.headers), body, signal: init.signal });
    const answer = answers[name];
    if (!answer) throw new Error(`Nobody expected ${url}`);
    return answer(body as never);
  });
  return { calls, to: (name: string) => calls.filter((call) => call.name === name) };
}

/** Sends one request and waits for what runs after the answer. */
export async function send(
  path: string,
  init: { headers?: Record<string, string>; body?: unknown; ip?: string } = {},
  { settings = dev, limits = bindings as SpeedLimits } = {},
) {
  const context = createExecutionContext();
  const request = new Request(`https://chat.example${path}`, {
    method: init.body === undefined ? "GET" : "POST",
    headers: { "cf-connecting-ip": init.ip ?? newIp(), ...init.headers },
    body:
      typeof init.body === "string" || init.body === undefined
        ? init.body
        : JSON.stringify(init.body),
  });
  const response = await createApp(settings).fetch(request, limits, context);
  await waitOnExecutionContext(context);
  return response;
}
export const errorCode = async (response: Response) =>
  (await response.json<{ error: { code: string } }>()).error.code;
