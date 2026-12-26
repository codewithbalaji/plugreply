import type { MyPlan } from "@bellreply/shared/schemas/plan";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import MenuLayout from "../app/app/(menu)/layout";
import Home from "../app/app/(menu)/page";
import Settings from "../app/app/(menu)/settings/page";
import { env } from "../env";
import { answers, step } from "../test/fake-db";
import { day, inPlan, noticeOf, PlanIsFull } from "./PlanNotice";

let path = "/app";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => path,
}));
vi.mock("../lib/supabase", () => import("../test/fake-db"));

const free: MyPlan = {
  plan_id: "free",
  plan_name: "Free",
  plan_source: "default",
  used: 39,
  msg_limit: 100,
  resets_on: "2027-01-14",
  chats_go_on: null,
  ends_at: null,
  ends_because: null,
  is_unpaid: false,
  pays_next_at: null,
  next_plan_id: null,
  next_plan_at: null,
  has_bills: false,
};
let mine: MyPlan;
const myPlan = vi.fn();
let hidden = false;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const open = async (children = <Home />) => {
  const { rerender } = render(<MenuLayout>{children}</MenuLayout>);
  await pass(0);
  return (next: typeof children) => rerender(<MenuLayout>{next}</MenuLayout>);
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-25T10:00:00Z") });
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  hidden = false;
  path = "/app";
  mine = free;
  myPlan.mockImplementation(() => ({ data: mine }));
  answers.my_plan = myPlan;
  answers.jobs = () => ({ data: [] });
  answers.sources = () => ({ data: [], count: 0 });
  answers.bots = () => ({ data: { allowed_domains: ["a.in"], last_seen_at: "2026-12-24" } });
});
afterEach(() => {
  vi.useRealTimers();
  env.NEXT_PUBLIC_CAN_BUY = "yes";
});

test("Home says how many messages are left and when new ones come", async () => {
  await open();
  screen.getByRole("heading", { name: "Messages left this month: 61 of 100" });
  screen.getByText("New messages on 14 Jan");
  expect(screen.queryByText("See plans")).toBeNull(); // no banner
  expect(step(myPlan.mock.calls[0]?.[0], "single")).toEqual([]);
});

test("only the most urgent thing is said", () => {
  const late = { ...free, chats_go_on: "2027-01-20" };
  const title = (more: Partial<MyPlan>) => noticeOf({ ...late, ...more })?.title;
  expect(title({ used: 100, is_unpaid: true })).toBe("Your payment didn't go through");
  expect(title({ used: 100 })).toBe("This month's messages are used up");
  expect(title({ used: 99 })).toBe("Some of your old chats will be deleted");
  const beta = {
    plan_name: "Growth",
    ends_because: "beta",
    ends_at: "2026-12-30T10:00:00Z",
  } as const;
  expect(title({ used: 99, ...beta })).toBe("Some of your old chats will be deleted");
  expect(title({ used: 99, chats_go_on: null, ...beta })).toBe(
    "Your free Growth plan ends on 30 Dec",
  );
  expect(title({ used: 80, chats_go_on: null })).toBe("You're running low on messages");
  expect(title({ used: 79, chats_go_on: null })).toBeUndefined();
});

test("a free offer warns in its last 7 days, until the night has ended it", () => {
  const offer = { ...free, plan_id: "growth", plan_name: "Growth", plan_source: "beta" } as const;
  const notice = (ends_at: string | null, ends_because: MyPlan["ends_because"] = "beta") =>
    noticeOf({ ...offer, ends_at, ends_because });
  expect(notice("2027-01-01T10:00:00Z")).toEqual({
    tone: "warning",
    title: "Your free Growth plan ends on 1 Jan",
    text: "After that you're on the Free plan. Your bot keeps what it has learned.",
  });
  expect(notice("2027-01-01T10:00:01Z")).toBeUndefined();
  expect(notice("2026-12-25T09:00:00Z")?.title).toBe("Your free Growth plan ends on 25 Dec");
  expect(notice(null, null)).toBeUndefined(); // without an end
  expect(notice("2026-12-30T10:00:00Z", "cancelled")).toBeUndefined();
});

test("when the messages are used up, the words lead to where the contact is added", async () => {
  mine = { ...free, used: 100 };
  await open(<p>Some screen</p>);
  const link = screen.getByRole("link", { name: "a WhatsApp number or email" });
  expect(link.getAttribute("href")).toBe("/app/bot/rules");
  expect(link.parentElement?.textContent).toBe(
    "Your bot can't answer until 14 Jan. Visitors see your contact buttons, if you added a WhatsApp number or email.",
  );
});

test("each banner says what happens and when", () => {
  const text = (more: Partial<MyPlan>) => noticeOf({ ...free, ...more })?.text;
  const until = { is_unpaid: true, ends_at: "2027-01-17T10:00:00Z" };
  expect(text(until)).toBe("Your plan stays until 17 Jan.");
  expect(text({ is_unpaid: true })).toBe("You're on the Free plan now.");
  expect(text({ is_unpaid: true, ends_at: "2026-12-25T09:00:00Z" })).toMatch(/plan has ended/);
  expect(text({ used: 100 })).toBe("Your bot can't answer until 14 Jan.");
  expect(text({ chats_go_on: "2027-01-20" })).toMatch(
    /^Chats that are older than your plan keeps will be deleted from 20 Jan\. You can't download/,
  );
  expect(text({ used: 4800, msg_limit: 6000 })).toBe(
    "1,200 of 6,000 left this month. New messages on 14 Jan.",
  );
});

test("the banner is on every screen of the menu, and leads to the plans except from there", async () => {
  mine = { ...free, used: 100 };
  const go = await open(<p>One screen</p>);
  // Only the title: the count in the text would be read out every minute.
  expect(screen.getByRole("status").textContent).toBe("This month's messages are used up");
  expect(screen.getByRole("link", { name: "See plans" }).getAttribute("href")).toBe("/app/plan");
  path = "/app/plan";
  go(<Settings />);
  expect(screen.getByRole("status").textContent).toMatch(/used up/);
  expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
  expect(myPlan).toHaveBeenCalledTimes(1); // a click doesn't load it again
});

test("while nobody can buy, the banner says so and how to reach us, and leads to no plans", async () => {
  env.NEXT_PUBLIC_CAN_BUY = "no";
  mine = { ...free, used: 100 };
  await open(<p>One screen</p>);
  const words = screen.getByText(/^Paid plans aren't open yet\. Need more\? Write to us:/);
  expect(words.querySelector("a")?.href).toBe(`mailto:${env.NEXT_PUBLIC_CONTACT_EMAIL}`);
  expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
});

test("it keeps up with the visitors, but not while nobody looks", async () => {
  await open();
  mine = { ...free, used: 100 };
  await pass(60_000);
  screen.getByRole("heading", { name: "Messages left this month: 0 of 100" });
  screen.getByText("This month's messages are used up");

  hidden = true;
  mine = free;
  await pass(10 * 60_000);
  expect(myPlan).toHaveBeenCalledTimes(2);
  hidden = false;
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  await pass(0);
  screen.getByRole("heading", { name: "Messages left this month: 61 of 100" });
  expect(screen.queryByText("This month's messages are used up")).toBeNull();
});

test("when the plan can't load, the rest of the screen works, and later it comes by itself", async () => {
  myPlan.mockImplementationOnce(() => ({ error: {} }));
  await open();
  screen.getByRole("heading", { name: "Learn your website" });
  expect(screen.queryByText(/Messages left/)).toBeNull();
  await pass(5000);
  screen.getByRole("heading", { name: "Messages left this month: 61 of 100" });
  // What it had stays when a later try fails.
  myPlan.mockImplementation(() => ({ error: {} }));
  await pass(60_000);
  screen.getByRole("heading", { name: "Messages left this month: 61 of 100" });
});

test("a date is the day in India, with its year when it is far away", () => {
  expect(day("2027-01-14")).toBe("14 Jan");
  expect(day("2027-01-13T20:00:00Z")).toBe("14 Jan");
  expect(day("2027-12-01")).toBe("1 Dec 2027");
});

test("counts over the limit read well after a smaller plan", () => {
  expect(inPlan(40, 50, "pages")).toBe("40 of the 50 pages in your plan");
  expect(inPlan(2000, 50, "pages")).toBe(
    "You have 2,000 pages, and your plan has room for 50. Your bot keeps what it has learned.",
  );
  const { container, rerender } = render(<PlanIsFull used={2} max={2} one="a PDF" many="PDFs" />);
  expect(container.textContent).toBe("Your plan is full. Remove a PDF to add a new one.");
  rerender(<PlanIsFull used={20} max={2} one="a PDF" many="PDFs" />);
  expect(container.textContent).toBe(
    "Your plan is full. You can add a new one when you have fewer than 2 PDFs.",
  );
});
