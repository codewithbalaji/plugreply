import type { MyPlan } from "@plugreply/shared/schemas/plan";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../components/Owner";
import { answers, getSession, settled, signOut } from "../../test/fake-db";
import YourBot from "./(menu)/bot/page";
import MenuLayout from "./(menu)/layout";
import Settings from "./(menu)/settings/page";
import Setup from "./setup/page";

let path = "/app";
const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => path }));
vi.mock("../../lib/supabase", () => import("../../test/fake-db"));

const bot = { id: "bot-1", name: "Asha", website_url: "https://asha.example" };
// 1 January, 11 at night in London: the 2nd in India.
const deletedAt = "2027-01-01T23:00:00+00:00";
const free: MyPlan = {
  plan_id: "free",
  plan_name: "Free",
  plan_source: "default",
  used: 3,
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
let bots: object[];
let account: typeof settled;
let plan: MyPlan;
const door = vi.fn();

const page = (content: ReactNode) => (
  <OwnerGate>
    <MenuLayout>{content}</MenuLayout>
  </OwnerGate>
);
const open = (at: string, content: ReactNode) => {
  path = at;
  return render(page(content));
};
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name));
const type = (word: string) =>
  fireEvent.change(screen.getByLabelText("To go on, type: delete"), { target: { value: word } });
const words = (part: HTMLElement) => part.textContent?.replace(/\s+/g, " ");

beforeAll(() => {
  // jsdom doesn't know <dialog>.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => {
  router.replace.mockReset();
  signOut.mockReset().mockResolvedValue({ error: null });
  getSession.mockResolvedValue({ data: { session: { user: { email: "asha@example.com" } } } });
  bots = [bot];
  account = { ...settled, deleted_at: null };
  plan = free;
  answers.bots = () => ({ data: bots });
  answers.accounts = () => ({ data: account });
  answers.my_plan = () => ({ data: plan });
  answers.jobs = () => ({ data: [] });
  answers.sources = () => ({ data: [], count: 0 });
  door.mockReset().mockImplementation(async () => Response.json({}));
  vi.stubGlobal("fetch", door);
  vi.stubEnv("NEXT_PUBLIC_DELETING", "on");
});

test.each([
  ["Settings", "/app/settings", <Settings key="s" />, "Delete my account"],
  ["Your bot", "/app/bot", <YourBot key="b" />, "Delete this bot"],
])("%s has the button only where deleting is switched on", async (title, at, content, name) => {
  for (const setting of [undefined, "off"]) {
    vi.stubEnv("NEXT_PUBLIC_DELETING", setting);
    const { unmount } = open(at, content);
    await screen.findByRole("heading", { name: title });
    expect(screen.queryByRole("button", { name })).toBeNull();
    unmount();
  }
  vi.stubEnv("NEXT_PUBLIC_DELETING", "on");
  open(at, content);
  expect(await screen.findByRole("button", { name })).toBeDefined();
});

test("deleting a bot: the words, a wrong word, and then the first setup screen", async () => {
  const { rerender } = open("/app/bot", <YourBot />);
  await screen.findByText("Asha");
  press("Delete this bot");
  const box = screen.getByRole("dialog", { name: "Delete your bot?" });
  // Read before typing: the title has the focus, not the field.
  expect(document.activeElement).toBe(within(box).getByRole("heading"));
  expect(words(box)).toBe(
    "Delete your bot?The chat leaves your website within a minute. What your bot learned, its chats and its enquiries are deleted. You can't get them back.Want to keep your enquiries? Download them first. Your plan stays, and used messages stay used.To go on, type: deleteKeep my botDelete bot",
  );
  expect(screen.getByRole("link", { name: "Download them first." }).getAttribute("href")).toBe(
    "/app/leads",
  );
  press("Delete bot");
  expect(screen.getByRole("alert").textContent).toBe("Please type the word delete.");
  type("remove");
  expect(screen.queryByRole("alert")).toBeNull();
  press("Delete bot");
  expect(screen.getByRole("alert")).toBeDefined();
  expect(door).not.toHaveBeenCalled();

  bots = [];
  type("Delete ");
  fireEvent.submit(screen.getByLabelText("To go on, type: delete"));
  expect((button("Deleting…") as HTMLButtonElement).disabled).toBe(true);
  expect((button("Keep my bot") as HTMLButtonElement).disabled).toBe(true);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup"));
  expect(door.mock.calls.map(([url, init]) => [url, init.method, init.body])).toEqual([
    ["/api/bots/bot-1", "DELETE", '{"confirm":"Delete "}'],
  ]);
  path = "/app/setup";
  rerender(page(<Setup />));
  const note = await screen.findByText(
    "Your bot is deleted. You can take our line out of your website. If it stays there, it does nothing.",
  );
  await waitFor(() => expect(document.activeElement).toBe(note));
  expect(screen.getByText("What's your website address?")).toBeDefined();
});

test("a new owner reads nothing about a deleted bot in setup, and finds Settings", async () => {
  bots = [];
  path = "/app/setup";
  render(
    <OwnerGate>
      <Setup />
    </OwnerGate>,
  );
  const link = await screen.findByRole("link", { name: "Settings" });
  expect(link.getAttribute("href")).toBe("/app/settings");
  expect(screen.queryByText(/Your bot is deleted/)).toBeNull();
});

test("the bot stays when it didn't work, and the box says why", async () => {
  door.mockRejectedValue(new TypeError("offline"));
  open("/app/bot", <YourBot />);
  await screen.findByText("Asha");
  press("Delete this bot");
  type("delete");
  press("Delete bot");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "That didn't work. Check your internet and try again.",
  );
  press("Keep my bot");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(router.replace).not.toHaveBeenCalled();
});

test("it was deleted, but the answer got lost: the screens find out by themselves", async () => {
  door.mockImplementation(async () => {
    account = { ...settled, deleted_at: deletedAt };
    bots = [];
    throw new TypeError("offline");
  });
  open("/app/settings", <Settings />);
  await screen.findByText("asha@example.com");
  press("Delete my account");
  type("delete");
  press("Delete account");
  expect(await screen.findByText(/^Your account will be deleted after/)).toBeDefined();
});

const box = "Delete your account?";
const start =
  "Your bot leaves your website within a minute. After 7 days we delete your bot, chats, enquiries and your sign-in. Until then you can sign in and change your mind.";
const starter: MyPlan = {
  ...free,
  plan_id: "starter",
  plan_name: "Starter",
  plan_source: "subscription",
};
const ends = "You won't pay again, and there is no money back for the rest of the month.";
test.each([
  ["Free", free, true, `${start}Want to keep your enquiries? Download them first.`],
  ["free for the beta", { ...starter, plan_source: "beta" as const }, false, start],
  [
    "paid",
    starter,
    true,
    `${start}Your Starter plan ends now. ${ends}Want to keep your enquiries? Download them first.`,
  ],
])("the box for the account, %s", async (_, mine, hasBot, text) => {
  plan = mine;
  if (!hasBot) bots = [];
  open("/app/settings", <Settings />);
  await screen.findByText(mine === free ? "You're on the Free plan." : /Starter/);
  press("Delete my account");
  expect(words(screen.getByRole("dialog", { name: box }))).toBe(
    `${box}${text}To go on, type: deleteKeep my accountDelete account`,
  );
});

test("while the plan can't be loaded, the box says it for any paid plan", async () => {
  answers.my_plan = () => ({ error: {} });
  open("/app/settings", <Settings />);
  await screen.findByText("asha@example.com");
  press("Delete my account");
  expect(words(screen.getByRole("dialog"))).toContain(
    `If you have a paid plan, it ends now. ${ends}`,
  );
});

test("Dodo doesn't answer: the box stays, with our server's words", async () => {
  const message =
    "We couldn't end your plan, so we deleted nothing. Please try again in a few minutes.";
  const error = { code: "PAYMENTS_DOWN", message };
  door.mockResolvedValue(Response.json({ error }, { status: 502 }));
  open("/app/settings", <Settings />);
  await screen.findByText("asha@example.com");
  press("Delete my account");
  type("delete");
  press("Delete account");
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect((button("Delete account") as HTMLButtonElement).disabled).toBe(false);
});

test("deleting the account, keeping it, and going on", async () => {
  door.mockResolvedValueOnce(Response.json({ deletedAt }));
  open("/app/settings", <Settings />);
  await screen.findByText("asha@example.com");
  press("Delete my account");
  type("delete");
  press("Delete account");
  const title = await screen.findByRole("heading", {
    name: "Your account will be deleted after 9 January.",
  });
  await waitFor(() => expect(document.activeElement).toBe(title));
  expect(screen.getByText("Your bot is off your website. Changed your mind?")).toBeDefined();
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(screen.getAllByRole("button").map((one) => one.textContent)).toEqual([
    "Keep my account",
    "Sign out everywhere",
  ]);
  const [url, init] = door.mock.lastCall ?? [];
  expect([url, init.method, init.body]).toEqual([
    "/api/account/delete",
    "POST",
    '{"confirm":"delete"}',
  ]);

  door.mockResolvedValueOnce(Response.json({ wasPaid: true }));
  press("Keep my account");
  expect(await screen.findByRole("heading", { name: "Your account is back." })).toBeDefined();
  expect(door.mock.lastCall?.[0]).toBe("/api/account/keep");
  expect(screen.getByText("Your bot shows on your website again within a minute.")).toBeDefined();
  expect(screen.getByText("You're on the Free plan now.")).toBeDefined();
  press("Open PlugReply");
  expect(router.replace).toHaveBeenLastCalledWith("/app");
  expect(await screen.findByRole("navigation")).toBeDefined();
});

test.each(["/app", "/app/setup", "/app/plan", "/app/chats"])(
  "at each sign-in on %s a deleted account opens nothing else",
  async (at) => {
    account = { ...settled, deleted_at: deletedAt };
    bots = [];
    open(at, <p>Secret</p>);
    await screen.findByText(/^Your account will be deleted after/);
    expect(screen.queryByText("Secret")).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
    press("Sign out everywhere");
    expect(signOut).toHaveBeenCalledWith({ scope: "global" });
  },
);

test("keeping without a bot or a paid plan says no more than is true, and too late says so", async () => {
  account = { ...settled, deleted_at: deletedAt };
  bots = [];
  open("/app/settings", <Settings />);
  await screen.findByText(/^Your account will be deleted after/);
  const error = { code: "TOO_LATE", message: "The 7 days are over." };
  door.mockResolvedValueOnce(Response.json({ error }, { status: 409 }));
  press("Keep my account");
  expect((await screen.findByRole("alert")).textContent).toBe("The 7 days are over.");

  door.mockImplementationOnce(async () => {
    account = { ...settled, deleted_at: null };
    return Response.json({ wasPaid: false });
  });
  press("Keep my account");
  await screen.findByRole("heading", { name: "Your account is back." });
  expect(screen.queryByText(/shows on your website/)).toBeNull();
  expect(screen.queryByText(/Free plan/)).toBeNull();
});

test("Settings and the plan open without a bot, the other screens lead to setup", async () => {
  bots = [];
  for (const at of ["/app/settings", "/app/plan"]) {
    const { unmount } = open(at, <p>Here</p>);
    expect(await screen.findByText("Here")).toBeDefined();
    expect(router.replace).not.toHaveBeenCalled();
    unmount();
  }
  for (const at of ["/app", "/app/bot", "/app/leads", "/app/settings/more"]) {
    router.replace.mockReset();
    const { unmount } = open(at, <p>Here</p>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup"));
    expect(screen.queryByText("Here")).toBeNull();
    unmount();
  }
  await act(async () => {});
});

test("when the account can't be loaded, nothing is shown as if it were fine", async () => {
  answers.accounts = () => ({ error: {} });
  open("/app/settings", <Settings />);
  expect(await screen.findByRole("button", { name: "Try again" })).toBeDefined();
  expect(screen.queryByText("asha@example.com")).toBeNull();
});
