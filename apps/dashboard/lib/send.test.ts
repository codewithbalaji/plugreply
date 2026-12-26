import { afterEach, expect, test, vi } from "vitest";
import { leave } from "./leave";
import { ask } from "./send";

vi.mock("./leave", () => ({ leave: vi.fn() }));
const answer = (response: Response) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(response);
afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(leave).mockClear();
});

test("only a missing answer is about the internet", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("offline"));
  expect((await ask("POST", "/api/x")).error).toMatch(/Check your internet/);
  answer(new Response("<h1>Bad gateway</h1>", { status: 502 }));
  expect((await ask("POST", "/api/x")).error).toBe("Something went wrong. Please try again.");
  answer(Response.json({ fine: true }));
  expect(await ask("POST", "/api/x")).toEqual({ data: { fine: true } });
  expect(leave).not.toHaveBeenCalled();
});

test("somebody who isn't signed in any more goes to sign-in", async () => {
  const error = { code: "UNAUTHORIZED", message: "Please sign in again." };
  answer(Response.json({ error }, { status: 401 }));
  expect((await ask("POST", "/api/x")).error).toBe(error.message);
  expect(leave).toHaveBeenCalledExactlyOnceWith("/signin");
});
