import { vi } from "vitest";
import { from } from "./fake-db";

export const getUser = vi.fn();
export const queueSend = vi.fn();
/** What the database's functions answer: a value, or an Error with the code they raise. */
export const functions: Record<string, unknown> = {};
const fetched = vi.fn();
/** Every call made with the secret key, in order: a function of the database, or "POST" or "DELETE" for files. */
export const called = () =>
  fetched.mock.calls.map(([url, init]) => [
    String(url).split("/rpc/")[1] ??
      `${init.method} ${String(url).split("/storage/v1/object/")[1]}`,
    init.body instanceof Uint8Array ? init.body : JSON.parse(String(init.body)),
  ]);
/** How many of the next calls to the place for files fail, or the ones whose address ends so, and the names in the folder it lists. */
export const storage: { broken?: number; breaks?: string; names?: string[] } = {};

export const ssr = { createServerClient: () => ({ auth: { getUser }, from }) };
export const nextHeaders = { cookies: async () => ({ getAll: () => [], set: () => {} }) };
export const cloudflare = {
  getCloudflareContext: () => ({ env: { LEARN_QUEUE: { send: queueSend } } }),
};

export const secretKey = "sb_secret_only_for_tests";

/** A signed-in owner, a working queue and a database that says yes. */
export function startServer() {
  vi.stubEnv("APP_URL", "https://app.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", secretKey);
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "owner-a" } } });
  queueSend.mockReset().mockResolvedValue(undefined);
  for (const name of Object.keys(functions)) delete functions[name];
  Object.assign(functions, {
    create_job: "job-1",
    fail_job: null,
    confirm_website: null,
    files_to_remove: [],
  });
  Object.assign(storage, { broken: 0, breaks: undefined, names: [] });
  fetched.mockReset().mockImplementation(async (url: string) => {
    const file = String(url).split("/storage/v1")[1];
    if (file) {
      if (storage.broken && storage.broken-- > 0)
        return Response.json({ message: `${file} broke` }, { status: 500 });
      if (storage.breaks && file.endsWith(storage.breaks))
        return Response.json({ message: `${file} broke` }, { status: 500 });
      if (file.startsWith("/object/list/"))
        return Response.json((storage.names ?? []).map((name) => ({ name })));
      return Response.json({ url: `${file}?token=t` });
    }
    const answer = functions[String(url).split("/rpc/")[1] ?? ""];
    if (!(answer instanceof Error)) return Response.json(answer ?? null);
    return Response.json({ code: "P0001", message: answer.message }, { status: 400 });
  });
  vi.stubGlobal("fetch", fetched);
}

export const problem = async (response: Response) => [
  response.status,
  (await response.json()).error,
];
