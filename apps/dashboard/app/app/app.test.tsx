import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../components/Owner";
import { env } from "../../env";
import { answers, getSession, type Query, signOut, tell } from "../../test/fake-db";
import YourBot from "./(menu)/bot/page";
import MenuLayout from "./(menu)/layout";
import Home from "./(menu)/page";
import Settings from "./(menu)/settings/page";
import Setup from "./setup/page";
import Reading from "./setup/reading/page";

let path = "/app";
const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => path }));
const bots = vi.fn();
vi.mock("../../lib/supabase", () => import("../../test/fake-db"));

const bot = {
  id: "bot-1",
  name: "<img src=x onerror=alert(1)>",
  store_name: "priyasarees.in",
  website_url: "https://priyasarees.in",
  confirmed_url: "https://priyasarees.in",
};
const open = (at: string, screen: ReactNode) => {
  path = at;
  render(<OwnerGate>{screen}</OwnerGate>);
};

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  bots.mockReturnValue({ data: [bot], error: null });
  answers.bots = bots;
  answers.jobs = () => ({ data: [] });
  answers.sources = () => ({ data: [], count: 0 });
});

test("a signed-out visitor goes to sign-in and sees nothing", async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  open("/app", <Home />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signin"));
  expect(screen.queryByText("Home")).toBeNull();
  expect(bots).not.toHaveBeenCalled();
});

test("without internet a signed-in owner stays, and Try again shows at once that it tries", async () => {
  const error = new AuthRetryableFetchError("offline", 0);
  getSession.mockResolvedValue({ data: { session: null }, error });
  open("/app", <Home />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/Check your internet/);
  expect(router.replace).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByRole("status").textContent).toBe("One moment…");
  expect(await screen.findByRole("alert")).toBeDefined();
});

test("an owner without a bot goes to setup, and with one never sees setup", async () => {
  bots.mockReturnValue({ data: [], error: null });
  open("/app", <Home />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup"));
  bots.mockReturnValue({ data: [bot], error: null });
  open("/app/setup", <Setup />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup/reading"));
  expect(screen.queryByLabelText("Website address")).toBeNull();
});

test("when loading fails the owner can try again", async () => {
  bots.mockReturnValueOnce({ data: null, error: {} });
  open("/app", <Home />);
  expect(screen.getByRole("status").textContent).toBe("One moment…");
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/read the pages of https:..priyasarees.in/)).toBeDefined();
});

test("the menu shows where you are", async () => {
  open("/app/chats", <MenuLayout>{null}</MenuLayout>);
  const here = await screen.findByRole("link", { current: "page" });
  expect(here.textContent).toBe("Chats");
  expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Home",
    "Chats",
    "Enquiries",
    "Your bot",
    "Settings",
  ]);
});

test("a screen inside a place still shows that place, and only that one", async () => {
  open("/app/bot/knows", <MenuLayout>{null}</MenuLayout>);
  const here = await screen.findAllByRole("link", { current: "page" });
  expect(here.map((link) => link.textContent)).toEqual(["Your bot"]);
});

test("the plan's screen belongs to Settings, which leads there", async () => {
  open(
    "/app/plan",
    <MenuLayout>
      <Settings />
    </MenuLayout>,
  );
  const here = await screen.findAllByRole("link", { current: "page" });
  expect(here.map((link) => link.textContent)).toEqual(["Settings"]);
  const link = screen.getByRole("link", { name: "See your plan" });
  expect(link.getAttribute("href")).toBe("/app/plan");
});

test("owner text stays text", async () => {
  open("/app/bot", <YourBot />);
  expect(await screen.findByText(bot.name)).toBeDefined();
  expect(document.querySelector("img[src=x]")).toBeNull();
});

test.each([
  ["919876543210", true],
  ["", false],
  ["+91 98765 43210", false],
  ["wa.me/919876543210", false],
  ["09876543210", false],
  ["12", false],
])(
  "with the number %j Settings has the button for what owners think: %s",
  async (number, shown) => {
    const before = env.NEXT_PUBLIC_FEEDBACK_WHATSAPP;
    env.NEXT_PUBLIC_FEEDBACK_WHATSAPP = number;
    try {
      open("/app/settings", <Settings />);
      expect((await screen.findByRole("link", { name: "Privacy" })).getAttribute("href")).toBe(
        "/privacy",
      );
      expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe("/terms");
      expect(screen.getByRole("link", { name: "Open Help" }).getAttribute("href")).toBe("/help");
      const link = screen.queryByRole<HTMLAnchorElement>("link", {
        name: "Tell us what you think",
      });
      expect(!!link).toBe(shown);
      if (!link) return;
      const url = new URL(link.href);
      expect(url.origin + url.pathname).toBe("https://wa.me/919876543210");
      expect(url.searchParams.get("text")).toBe("Hi! I use BellReply, and this is what I think: ");
      expect([link.target, link.rel]).toEqual(["_blank", "noreferrer"]);
    } finally {
      env.NEXT_PUBLIC_FEEDBACK_WHATSAPP = before;
    }
  },
);

test("signing out ends it everywhere and goes to sign-in, or says it failed", async () => {
  signOut.mockResolvedValueOnce({ error: {} }).mockResolvedValue({ error: null });
  open("/app/settings", <Settings />);
  expect(await screen.findByText("priya@example.com")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't sign you out/);
  fireEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
  await waitFor(() => expect(signOut).toHaveBeenLastCalledWith({ scope: "global" }));
  tell("SIGNED_OUT");
  expect(router.replace).toHaveBeenCalledWith("/signin");
});

const add = (website: string) => {
  fireEvent.change(screen.getByLabelText("Website address"), { target: { value: website } });
  const box = screen.getByRole("checkbox", { name: /^This is my website/ }) as HTMLInputElement;
  if (!box.checked) fireEvent.click(box);
  fireEvent.click(screen.getByRole("button", { name: "Start learning" }));
};

test("setup saves the website and goes on to its progress", async () => {
  bots.mockReturnValue({ data: [], error: null });
  const post = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ botId: "1" }));
  open("/app/setup", <Setup />);
  await screen.findByLabelText("Website address");
  add("my shop");
  expect(screen.getByRole("alert").textContent).toMatch(/like yourbusiness.in/);
  expect(post).not.toHaveBeenCalled();

  bots.mockReturnValue({ data: [bot], error: null });
  add("priyasarees.in");
  expect((screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup/reading"));
  expect(post.mock.calls[0]?.[1]?.body).toBe('{"website":"priyasarees.in","mayUse":true}');
});

test("setup starts nothing before the owner says that we may use the website", async () => {
  bots.mockReturnValue({ data: [], error: null });
  const post = vi.spyOn(globalThis, "fetch");
  open("/app/setup", <Setup />);
  const field = await screen.findByLabelText("Website address");
  fireEvent.change(field, { target: { value: "priyasarees.in" } });
  fireEvent.click(screen.getByRole("button", { name: "Start learning" }));
  const box = screen.getByRole("checkbox", { description: /^Please tick the box first/ });
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(box);
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(box); // and off again
  fireEvent.click(screen.getByRole("button", { name: "Start learning" }));
  expect(screen.getByRole("alert").textContent).toMatch(/^Please tick the box first/);
  expect(post).not.toHaveBeenCalled();
});

test("setup says what went wrong, from the server or without internet", async () => {
  bots.mockReturnValue({ data: [], error: null });
  const error = { code: "LIMIT_REACHED", message: "Your plan doesn't allow more bots." };
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ error }, { status: 409 }))
    .mockRejectedValueOnce(new TypeError("offline"));
  open("/app/setup", <Setup />);
  await screen.findByLabelText("Website address");
  add("priyasarees.in");
  expect(await screen.findByText(error.message)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Start learning" }));
  expect(await screen.findByText(/Check your internet/)).toBeDefined();
  // It looked for a bot each time, found none, and kept what was typed.
  await waitFor(() => expect(bots).toHaveBeenCalledTimes(3));
  const field = screen.getByLabelText("Website address") as HTMLInputElement;
  expect(field.value).toBe("priyasarees.in");
  expect(screen.getByText(/Check your internet/)).toBeDefined();
});

test("setup goes on when the bot was made but the answer got lost", async () => {
  bots.mockReturnValue({ data: [], error: null });
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
  open("/app/setup", <Setup />);
  await screen.findByLabelText("Website address");
  bots.mockReturnValue({ data: [bot], error: null });
  add("priyasarees.in");
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup/reading"));
});

test("the progress screen names the newest pages as text, and the owner can leave", async () => {
  const title = "<img src=x onerror=alert(1)>";
  const sources = vi.fn((_: Query) => ({
    data: [{ id: "p1", title, url: "https://a.in/" }],
    count: 1,
  }));
  answers.sources = sources;
  open("/app/setup/reading", <Reading />);
  expect(await screen.findByText(title)).toBeDefined();
  expect(document.querySelector("img[src=x]")).toBeNull();
  expect(sources.mock.lastCall?.[0].steps).toEqual([
    ["select", "id, title, url"],
    ["eq", "bot_id", "bot-1"],
    ["eq", "type", "page"],
    ["eq", "status", "learned"],
    ["order", "last_learned_at", { ascending: false }],
    ["limit", 5],
  ]);
  const to = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
  expect(to("Next: make it yours")).toBe("/app/setup/look");
  expect(to("Try your bot")).toBe("/app/bot/try");
  expect(to("Go to Home")).toBe("/app");
});

test("a bot that knows nothing yet isn't offered to try after setup", async () => {
  open("/app/setup/reading", <Reading />);
  expect(await screen.findByRole("link", { name: "Next: make it yours" })).toBeDefined();
  expect(screen.queryByRole("link", { name: "Try your bot" })).toBeNull();
});

test("the progress screen has one filled button: the card's, when learning went wrong", async () => {
  const filled = () => [...document.querySelectorAll(".bg-action")].map((part) => part.textContent);
  const job = { status: "running", total: 2, done: 1, skipped: 0, failed: 0, left_out: 0 };
  const updated_at = new Date().toISOString();
  answers.jobs = () => ({ data: [{ ...job, updated_at }] });
  open("/app/setup/reading", <Reading />);
  await screen.findByRole("heading", { name: "Reading your website: 1 of 2 pages" });
  expect(filled()).toEqual(["Next: make it yours"]);
  cleanup();
  answers.jobs = () => ({ data: [{ ...job, status: "failed", error: "timed_out", updated_at }] });
  open("/app/setup/reading", <Reading />);
  await screen.findByRole("button", { name: "Try again" });
  expect(filled()).toEqual(["Try again"]);
});

test("a website that can't have our button has no next step in setup", async () => {
  const job = { status: "failed", error: "google_site", updated_at: "2026-12-24T10:00:00Z" };
  answers.jobs = () => ({ data: [job] });
  open("/app/setup/reading", <Reading />);
  expect(await screen.findByText(/doesn't work on websites made with Google Sites/)).toBeDefined();
  expect(screen.queryByRole("link", { name: /^Next/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Go to Home" })).toBeDefined();
});
