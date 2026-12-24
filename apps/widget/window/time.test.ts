import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { timeOf } from "./time";

const zone = process.env.TZ;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T06:30:00Z") });
  process.env.TZ = "Asia/Kolkata";
});
afterEach(() => {
  vi.useRealTimers();
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});
/** Some browsers put a narrow space before am. */
const seen = (at: string) => timeOf(at).replace(/\s/g, " ");

test("the time is the visitor's own", () => {
  expect(seen("2026-12-24T05:12:00Z")).toBe("10:42 am");
  process.env.TZ = "America/New_York";
  expect(seen("2026-12-24T05:12:00Z")).toBe("12:12 am");
});

test("a message from another day says which one", () => {
  expect(seen("2026-12-23T18:29:00Z")).toBe("23 Dec, 11:59 pm");
  expect(seen("2026-12-23T18:30:00Z")).toBe("12:00 am"); // midnight in India
});

test.each(["", "soon", undefined, null])("%s: no time, not a wrong one", (at) => {
  expect(timeOf(at as string)).toBe("");
});
