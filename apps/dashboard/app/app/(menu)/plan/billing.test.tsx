import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { PlanNotice, PlanProvider } from "../../../../components/PlanNotice";
import { leave } from "../../../../lib/leave";
import { answers } from "../../../../test/fake-db";
import PlanAndBilling from "./page";
import { planWords } from "./words";

let path = "/app/plan";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));
vi.mock("../../../../lib/leave", () => ({ leave: vi.fn() }));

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
const at = "2027-01-14T10:00:00Z";
const starter: MyPlan = {
  ...free,
  plan_id: "starter",
  plan_name: "Starter",
  plan_source: "subscription",
  msg_limit: 2000,
  pays_next_at: at,
  has_bills: true,
};
const growth: MyPlan = { ...starter, plan_id: "growth", plan_name: "Growth", msg_limit: 6000 };
const ending: MyPlan = { ...starter, ends_at: at, ends_because: "cancelled", pays_next_at: null };
const smaller: MyPlan = { ...growth, next_plan_id: "starter", next_plan_at: at };
const unpaid: MyPlan = {
  ...starter,
  is_unpaid: true,
  ends_at: "2027-01-17T10:00:00Z",
  ends_because: "unpaid",
  pays_next_at: null,
};

// As in the table `plans`.
const row = (id: string, name: string, price: number, messages: number, days: number) => ({
  id,
  name,
  price_inr_paise: price,
  messages_per_month: messages,
  max_ai_a_day: 50,
  max_pages: 50,
  max_pdfs: 2,
  max_faqs: 50,
  history_days: days,
  languages: id === "free" ? ["en"] : ["en", "hi", "ta"],
  show_powered_by: id === "free",
});
const all = [
  row("free", "Free", 0, 100, 14),
  row("starter", "Starter", 99_900, 2000, 90),
  row("growth", "Growth", 249_900, 6000, 365),
];

let mine: MyPlan;
const door = vi.fn();
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const open = async (plan: MyPlan, address = "/app/plan") => {
  mine = plan;
  history.replaceState(null, "", address);
  render(
    <PlanProvider>
      <PlanNotice />
      <PlanAndBilling />
    </PlanProvider>,
  );
  await pass(0);
};
const button = (name: string) => screen.getByRole("button", { name });
const press = async (name: string, inside = screen.queryByRole("dialog")) => {
  const place = inside ? within(inside) : screen;
  await act(async () => fireEvent.click(place.getByRole("button", { name })));
};
const buttons = () => screen.queryAllByRole("button").map(({ textContent }) => textContent);
const asked = () => door.mock.calls.map(([url, init]) => [url, init.body && JSON.parse(init.body)]);
const says = (status: number, body: unknown) => async () => Response.json(body, { status });
const refuses = (message: string) => says(409, { error: { code: "HAS_PLAN", message } });

beforeAll(() => {
  // jsdom doesn't have these two.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close() {},
  });
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-25T10:00:00Z") });
  vi.stubGlobal("fetch", door);
  door.mockImplementation(says(200, {}));
  localStorage.clear();
  path = "/app/plan";
  answers.my_plan = () => ({ data: mine });
  answers.plans = () => ({ data: all });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

test("a first plan: what changes, the price, then the payment page", async () => {
  door.mockImplementation(says(200, { url: "https://pay.test/1" }));
  await open(free);
  await press("Choose Starter");
  const box = screen.getByRole("dialog", { name: "Choose Starter" });
  expect(box.textContent).toMatch(/₹999 a month, with GST/);
  expect(box.textContent).toMatch(/Messages a month2,000 \(now 100\)/);
  expect(box.textContent).toMatch(/Chats are kept90 days \(now 14 days\)/);
  expect(box.textContent).not.toMatch(/PDFs/); // the same in this test's plans
  expect(box.textContent).not.toMatch(/old month/);
  await press("Continue to payment");
  expect(asked()).toEqual([["/api/billing/checkout", { planId: "starter" }]]);
  expect(leave).toHaveBeenCalledExactlyOnceWith("https://pay.test/1");
  // Until the page is gone nothing can be pressed again.
  expect(button("Opening…")).toHaveProperty("disabled", true);
  expect(button("Not now")).toHaveProperty("disabled", true);
  fireEvent(box, new Event("cancel", { cancelable: true }));
  expect(screen.getByRole("dialog")).toBeDefined();
  // The phone's own "back" shows the page as it was left.
  act(() => void window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })));
  expect(button("Continue to payment")).toHaveProperty("disabled", false);
});

test("from Starter to Growth it says that a new month starts", async () => {
  door.mockImplementation(says(200, { url: "https://pay.test/2" }));
  await open(starter);
  expect(screen.getByText("Next payment on 14 Jan")).toBeDefined();
  await press("Choose Growth");
  expect(screen.getByRole("dialog").textContent).toMatch(
    /new month starts today.*old month is taken off/,
  );
  await press("Continue to payment");
  expect(asked()).toEqual([["/api/billing/change", { planId: "growth" }]]);
});

test("a refused payment page shows the door's words, and the box doesn't become another one", async () => {
  door.mockImplementation(refuses("You already have a plan. Open Plan and billing again."));
  await open(free);
  await press("Choose Starter");
  mine = growth; // bought on another phone
  await press("Continue to payment");
  await pass(0);
  expect(screen.getByText("You're on the Growth plan")).toBeDefined();
  const box = screen.getByRole("dialog", { name: "Choose Starter" });
  expect(within(box).getByRole("alert").textContent).toMatch(/^You already have a plan/);
  expect(leave).not.toHaveBeenCalled();
  await press("Not now");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("back from paying: only the plan itself says that it is paid", async () => {
  localStorage.setItem("plan-before-paying", "free");
  await open(free, "/app/plan?paid=1&status=active&email=a%40b.in&subscription_id=sub_1");
  expect(location.search).toBe("?paid=1"); // the email is gone, and a refresh waits again
  const note = screen.getByText("Confirming your payment…").closest("div") as HTMLElement;
  expect(document.activeElement).toBe(note);
  expect(screen.queryByText(/You're on Starter now/)).toBeNull();
  expect(buttons()).toEqual([]); // nothing to pay a second time
  mine = starter;
  await pass(5000);
  expect(note.textContent).toBe("You're on Starter now");
  expect(location.search).toBe("");
  expect(screen.getByText("Messages left this month: 1,961 of 2,000")).toBeDefined();
  expect(buttons()).toContain("Choose Growth");
});

test("after 2 minutes it says that it takes longer, and still notices the plan", async () => {
  localStorage.setItem("plan-before-paying", "starter");
  await open(starter, "/app/plan?paid=1");
  await pass(119_000);
  expect(screen.getByText("Confirming your payment…")).toBeDefined();
  await pass(1000);
  expect(screen.getByText("This is taking longer than usual.")).toBeDefined();
  // The same words as the door for paying (api/billing/payments.ts): it can refuse for 30 minutes.
  expect(
    screen.getByText(
      /choose the same plan again\. If that doesn't work yet, try again in 30 minutes\.$/,
    ),
  ).toBeDefined();
  expect(screen.getByText(/You don't need to pay again/)).toBeDefined();
  expect(buttons()).toContain("Choose Growth"); // for somebody who didn't pay
  mine = growth;
  await pass(60_000);
  expect(screen.getByText("You're on Growth now")).toBeDefined();
});

test("the plan before paying is forgotten when it is over, so an old one can't mislead", async () => {
  const before = () => localStorage.getItem("plan-before-paying");
  localStorage.setItem("plan-before-paying", "free");
  await open(starter, "/app/plan?paid=1");
  expect(screen.getByText("You're on Starter now")).toBeDefined();
  expect(before()).toBeNull();
  cleanup();
  localStorage.setItem("plan-before-paying", "free");
  await open(free, "/app/plan?paid=1&status=failed");
  expect(before()).toBeNull();
  cleanup();
  localStorage.setItem("plan-before-paying", "free");
  await open(free); // back without paying
  expect(before()).toBeNull();
  cleanup();
  localStorage.setItem("plan-before-paying", "free");
  await open(free, "/app/plan?paid=1");
  await pass(130_000);
  expect(before()).toBe("free"); // still open: a refresh must know it
});

test("paying works in a browser that keeps nothing", async () => {
  vi.stubGlobal("localStorage", undefined);
  door.mockImplementation(says(200, { url: "https://pay.test/1" }));
  await open(free);
  await press("Choose Starter");
  await press("Continue to payment");
  expect(leave).toHaveBeenCalledExactlyOnceWith("https://pay.test/1");
  cleanup();
  await open(free, "/app/plan?paid=1");
  expect(screen.getByText("Confirming your payment…")).toBeDefined();
});

test("the email is off the address before the app has loaded", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {} }));
  const file = "../../../../public/theme.js";
  const load = async (address: string) => {
    history.replaceState(null, "", address);
    vi.resetModules();
    await import(/* @vite-ignore */ file);
    return location.pathname + location.search;
  };
  const all = "paid=1&subscription_id=sub_1&status=active&email=a%40b.in";
  expect(await load(`/app/plan?${all}`)).toBe("/app/plan?paid=1&status=active");
  expect(await load("/app/plan?email=a%40b.in")).toBe("/app/plan");
  expect(await load("/app/chats/one?id=1")).toBe("/app/chats/one?id=1");
});

test("a payment that was refused claims nothing", async () => {
  await open(free, "/app/plan?paid=1&status=failed");
  expect(screen.getByText("The payment didn't go through")).toBeDefined();
  expect(buttons()).toContain("Choose Starter");
  expect(location.search).toBe("");
});

test("back in another browser it can't know the plan before, and says so", async () => {
  await open(starter, "/app/plan?paid=1");
  expect(screen.getByText("You're on Starter now")).toBeDefined();
  expect(screen.getByText(/If you just paid for another plan/)).toBeDefined();
});

test("cancelling says what stays, what goes and when, and is seen when the plan shows it", async () => {
  await open(starter);
  await press("Cancel plan");
  const box = screen.getByRole("dialog", { name: "Cancel your plan?" });
  expect(box.textContent).toMatch(/Your Starter plan stays until 14 Jan/);
  expect(box.textContent).toMatch(/Messages a month100 \(now 2,000\)/);
  expect(box.textContent).toMatch(/chats older than 14 days.*30 more days.*can't download/);
  await press("Keep my plan");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(door).not.toHaveBeenCalled();

  await press("Choose Free"); // the same question
  await press("Cancel plan", screen.getByRole("dialog", { name: "Cancel your plan?" }));
  expect(asked()).toEqual([["/api/billing/cancel", undefined]]);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("One moment. We're saving your change…")).toBeDefined();
  expect(buttons()).toEqual(["Bills and payment method"]);
  mine = ending;
  await pass(5000);
  expect(screen.getByText("Your plan is cancelled. You won't be charged again.")).toBeDefined();
  expect(screen.getByText("Your plan ends on 14 Jan")).toBeDefined();
  // Dodo refuses changes now, so they aren't offered.
  expect(buttons()).toEqual(["Keep my plan", "Bills and payment method"]);
  expect(screen.getByText(/To change it, choose “Keep my plan” first/)).toBeDefined();
});

test("a cancelled plan can be kept", async () => {
  door.mockImplementationOnce(refuses("This plan has ended. Open Plan and billing again."));
  await open(ending);
  await press("Keep my plan");
  expect(screen.getByRole("alert").textContent).toMatch(/^This plan has ended/);
  await press("Keep my plan");
  expect(asked()[1]).toEqual(["/api/billing/keep", undefined]);
  expect(buttons()).not.toContain("Keep my plan");
  mine = starter;
  await pass(5000);
  expect(screen.getByText("You keep your plan")).toBeDefined();
  expect(screen.getByText("Next payment on 14 Jan")).toBeDefined();
});

test("a smaller plan is planned for the next payment, and can still be cancelled or kept", async () => {
  door.mockImplementation(says(200, { url: null }));
  await open(growth);
  await press("Choose Starter");
  const box = screen.getByRole("dialog", { name: "Move to Starter?" });
  expect(box.textContent).toMatch(
    /stays until 14 Jan\. Then you move to Starter, for ₹999 a month/,
  );
  await press("Move to Starter");
  expect(asked()).toEqual([["/api/billing/change", { planId: "starter" }]]);
  expect(leave).not.toHaveBeenCalled();
  mine = smaller;
  await pass(5000);
  expect(screen.getByText("Your plan becomes Starter on 14 Jan")).toBeDefined();
  expect(screen.getByText("Starts on 14 Jan")).toBeDefined();
  const now = ["Keep my plan", "Choose Free", "Bills and payment method", "Cancel plan"];
  expect(buttons()).toEqual(now);
});

test("when it isn't sure that a cancellation worked, the box stays and the plan is loaded again", async () => {
  door.mockRejectedValue(new Error("offline"));
  await open(starter);
  await press("Cancel plan");
  await press("Cancel plan");
  expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toMatch(/internet/);
  mine = ending;
  await press("Keep my plan");
  await pass(60_000);
  expect(screen.getByText("Your plan ends on 14 Jan")).toBeDefined();
});

test("it can be cancelled even when the cards don't load", async () => {
  answers.plans = () => ({ error: {} });
  await open(starter);
  await press("Cancel plan");
  await press("Cancel plan");
  expect(asked()).toEqual([["/api/billing/cancel", undefined]]);
});

test("a payment that failed: pay it, or cancel and choose again", async () => {
  door.mockImplementation(says(200, { url: "https://pay.test/bills" }));
  await open(unpaid);
  expect(screen.getByText("Your plan stays until 17 Jan.")).toBeDefined(); // the banner
  const now = ["Update payment", "Cancel it and choose again", "Bills and payment method"];
  expect(buttons()).toEqual(now);
  await press("Update payment");
  expect(asked()).toEqual([["/api/billing/portal", undefined]]);
  expect(leave).toHaveBeenCalledExactlyOnceWith("https://pay.test/bills");

  door.mockImplementation(says(200, {}));
  await press("Cancel it and choose again");
  const box = screen.getByRole("dialog", { name: "Cancel the unpaid plan?" });
  expect(box.textContent).toMatch(/Your Starter plan ends now/);
  await press("Cancel plan");
  mine = { ...free, has_bills: true };
  await pass(5000);
  expect(screen.getByText("The unpaid plan is cancelled")).toBeDefined();
  // The old bills are still there.
  expect(buttons()).toEqual(["Choose Starter", "Choose Growth", "Bills and payment method"]);
});

test("paid at the last moment: it says so, and that the plan ends", async () => {
  await open(unpaid);
  await press("Cancel it and choose again");
  await press("Cancel plan");
  mine = starter; // the message about the payment comes first
  await pass(5000);
  expect(screen.getByText("One moment. We're saving your change…")).toBeDefined();
  mine = { ...ending, ends_at: "2027-01-25T10:00:00Z" };
  await pass(5000);
  expect(screen.getByText("Your payment came after all")).toBeDefined();
  expect(screen.getByText(/^So your plan runs until 25 Jan/)).toBeDefined();
  expect(screen.queryByText(/choose a plan again/)).toBeNull();
  expect(buttons()).toEqual(["Keep my plan", "Bills and payment method"]);
});

test("while a monthly payment is being confirmed there are no old dates and nothing to change", async () => {
  await open({
    ...smaller,
    pays_next_at: "2026-12-23T10:00:00Z",
    next_plan_at: "2026-12-23T10:00:00Z",
  });
  expect(screen.getByText(/^Your payment is being confirmed/)).toBeDefined();
  expect(document.body.textContent).not.toMatch(/23 Dec/);
  expect(buttons()).toEqual(["Bills and payment method"]);
});

test("without news for 4 days the owner can cancel again, and sees no old date", async () => {
  await open({ ...starter, pays_next_at: "2026-12-21T10:00:01Z" });
  expect(buttons()).not.toContain("Cancel plan");
  cleanup();
  await open({ ...starter, pays_next_at: "2026-12-21T10:00:00Z" });
  expect(screen.getByText("We haven't heard about your last payment yet.")).toBeDefined();
  expect(buttons()).toContain("Choose Growth");
  await press("Cancel plan");
  expect(screen.getByRole("dialog").textContent).toMatch(/until the end of the month you paid for/);
  expect(document.body.textContent).not.toMatch(/21 Dec/);
  await press("Cancel plan");
  expect(asked()).toEqual([["/api/billing/cancel", undefined]]);
});

test("a plan that is over, before the night has moved it", async () => {
  const over = { ...ending, ends_at: "2026-12-25T09:00:00Z" };
  await open(over);
  expect(
    screen.getByText("Your plan has ended. You move to the Free plan within a day."),
  ).toBeDefined();
  expect(document.body.textContent).not.toMatch(/25 Dec/);
  expect(buttons()).toEqual(["Bills and payment method"]);
  expect(planWords(over)).toBe("You're on the Starter plan");
});

test("the way out is still there when the plan has become Free because of it", async () => {
  await open({ ...free, is_unpaid: true, has_bills: true });
  expect(screen.getByText(/to get your plan back/)).toBeDefined();
  expect(buttons()).not.toContain("Choose Starter"); // refused until then
  await press("Cancel it and choose again");
  const box = screen.getByRole("dialog");
  expect(box.textContent).toMatch(/You're on the Free plan already/);
  expect(within(box).getByRole("button", { name: "Not now" })).toBeDefined();
});

test("on other screens the banner opens the payment page, or says why it can't", async () => {
  path = "/app";
  mine = unpaid;
  door.mockImplementation(refuses("We couldn't open your bills. Please try again."));
  render(
    <PlanProvider>
      <PlanNotice />
    </PlanProvider>,
  );
  await pass(0);
  await press("Update payment");
  expect(asked()).toEqual([["/api/billing/portal", undefined]]);
  expect(screen.getByRole("alert").textContent).toMatch(/couldn't open your bills/);
  expect(screen.queryByText("See plans")).toBeNull();
});

test("a beta business that paid before still finds its bills", async () => {
  await open({ ...growth, plan_source: "beta", pays_next_at: null });
  expect(buttons()).toEqual(["Bills and payment method"]);
});

test("Settings says until when a cancelled plan runs", () => {
  expect(planWords(starter)).toBe("You're on the Starter plan");
  expect(planWords(ending)).toBe("You're on the Starter plan until 14 Jan");
  expect(planWords(unpaid)).toBe("You're on the Starter plan");
});
