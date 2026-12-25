import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { PlanProvider } from "../../../../components/PlanNotice";
import { answers } from "../../../../test/fake-db";
import { PlanCards } from "./PlanCards";
import PlanAndBilling from "./page";

vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));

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
};
const row = (id: string, name: string, price: number, numbers: number[], more = {}) => {
  const [messages, day, pages, pdfs, faqs, days] = numbers;
  return {
    id,
    name,
    price_inr_paise: price,
    messages_per_month: messages,
    max_ai_a_day: day,
    max_pages: pages,
    max_pdfs: pdfs,
    max_faqs: faqs,
    history_days: days,
    languages: ["en", "hi", "ta"],
    show_powered_by: false,
    ...more,
  };
};
// As in the table `plans`.
const all = [
  row("free", "Free", 0, [100, 50, 50, 2, 50, 14], { languages: ["en"], show_powered_by: true }),
  row("starter", "Starter", 99_900, [2000, 150, 500, 20, 500, 90]),
  row("growth", "Growth", 249_900, [6000, 300, 2000, 100, 2000, 365]),
];
const myPlan = vi.fn();
const plans = vi.fn();
const open = () =>
  render(
    <PlanProvider>
      <PlanAndBilling />
    </PlanProvider>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  myPlan.mockReturnValue({ data: free });
  plans.mockReturnValue({ data: all });
  answers.my_plan = myPlan;
  answers.plans = plans;
});

test("the plan, what is left of it, and three plans to compare", async () => {
  open();
  expect(await screen.findByText("You're on the Free plan")).toBeDefined();
  expect(screen.getByText("Messages left this month: 61 of 100")).toBeDefined();
  expect(screen.getByText("You can't buy a plan yet.")).toBeDefined();
  const cards = await screen.findAllByRole("heading", { level: 3 });
  expect(cards.map((name) => name.textContent)).toEqual(["Free", "Starter", "Growth"]);
  const [first, , last] = screen.getAllByRole("listitem");
  const values = (card?: HTMLElement) =>
    [...(card?.querySelectorAll("dl > div") ?? [])].map((line) =>
      [...line.children].map((part) => part.textContent),
    );
  expect(values(first)).toEqual([
    ["Messages a month", "100"],
    ["At most in 24 hours", "50"],
    ["Pages", "50"],
    ["PDFs", "2"],
    ["Answers", "50"],
    ["Chats are kept", "14 days"],
    ["The bot answers in", "English"],
    ["“Powered by PlugReply”", "Shown"],
  ]);
  expect(values(last).map(([, value]) => value)).toEqual([
    "6,000",
    "300",
    "2,000",
    "100",
    "2,000",
    "1 year",
    "The visitor's language",
    "Not shown",
  ]);
  expect(last?.textContent).toMatch(/₹2,499 a month/);
  expect(within(first as HTMLElement).getByText("Your plan")).toBeDefined();
  expect(screen.getAllByText("Your plan")).toHaveLength(1);
  expect(screen.queryByRole("button")).toBeNull(); // nothing to buy
});

test("a beta business sees until when it is free, and nothing to choose", async () => {
  const beta = { plan_id: "growth", plan_name: "Growth", plan_source: "beta", msg_limit: 6000 };
  const ends = { ends_at: "2027-05-01T10:00:00Z", ends_because: "beta" };
  myPlan.mockReturnValue({ data: { ...free, ...beta, ...ends } });
  open();
  expect(await screen.findByText(/^You have Growth for free until 1 May/)).toBeDefined();
  expect(screen.getByText("Then you move to the Free plan.")).toBeDefined();
  expect(screen.getByText("Messages left this month: 5,961 of 6,000")).toBeDefined();
  expect(screen.queryByText("All plans")).toBeNull();
  expect(plans).not.toHaveBeenCalled();
});

test("while it loads it says so, and when it can't the owner tries again", async () => {
  myPlan.mockReturnValueOnce({ error: {} });
  open();
  expect(screen.getByRole("status").textContent).toBe("One moment…");
  expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't load your plan/);
  plans.mockReturnValueOnce({ error: {} });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
  // Now the plan is there, but not the cards.
  expect(await screen.findByText("You're on the Free plan")).toBeDefined();
  expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't load the plans/);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Starter" })).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("each card has a place for what can be done with it", async () => {
  const action = ({ id }: { id: string }) => id !== "starter" && <p>Choose {id}</p>;
  render(<PlanCards current="starter" action={action} />);
  expect(await screen.findByText("Choose growth")).toBeDefined();
  expect(screen.queryByText("Choose starter")).toBeNull();
});
