import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../components/Owner";
import YourBot from "./(menu)/bot/page";
import Chats from "./(menu)/chats/page";
import MenuLayout from "./(menu)/layout";
import Leads from "./(menu)/leads/page";
import Home from "./(menu)/page";
import Settings from "./(menu)/settings/page";
import Setup from "./setup/page";

let path = "/app";
const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => path }));
const getSession = vi.fn();
const signOut = vi.fn();
const bots = vi.fn();
let tell: (event: string) => void;
vi.mock("../../lib/supabase", () => ({
  supabase: () => ({
    auth: {
      getSession,
      signOut,
      onAuthStateChange: (listener: typeof tell) => {
        tell = listener;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
    from: () => ({ select: () => ({ order: () => ({ limit: async () => bots() }) }) }),
  }),
}));

const bot = {
  name: "<img src=x onerror=alert(1)>",
  store_name: "priyasarees.in",
  website_url: "https://priyasarees.in",
};
const open = (at: string, screen: ReactNode) => {
  path = at;
  render(<OwnerGate>{screen}</OwnerGate>);
};

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  bots.mockReturnValue({ data: [bot], error: null });
});

test("a signed-out visitor goes to sign-in and sees nothing", async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  open("/app", <Home />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signin"));
  expect(screen.queryByText("Home")).toBeNull();
  expect(bots).not.toHaveBeenCalled();
});

test("an owner without a bot goes to setup, and with one never sees setup", async () => {
  bots.mockReturnValue({ data: [], error: null });
  open("/app", <Home />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup"));
  bots.mockReturnValue({ data: [bot], error: null });
  open("/app/setup", <Setup />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
  expect(screen.queryByLabelText("Website address")).toBeNull();
});

test("when loading fails the owner can try again", async () => {
  bots.mockReturnValueOnce({ data: null, error: {} });
  open("/app", <Home />);
  expect(screen.getByRole("status").textContent).toBe("One moment…");
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/priyasarees.in is saved/)).toBeDefined();
});

test("the menu shows where you are", async () => {
  open(
    "/app/chats",
    <MenuLayout>
      <Chats />
    </MenuLayout>,
  );
  const here = await screen.findByRole("link", { current: "page" });
  expect(here.textContent).toBe("Chats");
  expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Home",
    "Chats",
    "Leads",
    "Your bot",
    "Settings",
  ]);
  expect(screen.getByText("No chats yet")).toBeDefined();
});

test("leads are empty too, and owner text stays text", async () => {
  open("/app/leads", <Leads />);
  expect(await screen.findByText("No leads yet")).toBeDefined();
  open("/app/bot", <YourBot />);
  expect(await screen.findByText(bot.name)).toBeDefined();
  expect(document.querySelector("img[src=x]")).toBeNull();
});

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
  fireEvent.click(screen.getByRole("button", { name: "Add my website" }));
};

test("setup saves the website and goes on to Home", async () => {
  bots.mockReturnValue({ data: [], error: null });
  const post = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ botId: "1" }));
  open("/app/setup", <Setup />);
  await screen.findByLabelText("Website address");
  add("my shop");
  expect(screen.getByRole("alert").textContent).toMatch(/Try yourbusiness.in/);
  expect(post).not.toHaveBeenCalled();

  bots.mockReturnValue({ data: [bot], error: null });
  add("priyasarees.in");
  expect((screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
  expect(post.mock.calls[0]?.[1]?.body).toBe('{"website":"priyasarees.in"}');
});

test("setup says what went wrong, from the server or without internet", async () => {
  bots.mockReturnValue({ data: [], error: null });
  const error = { code: "LIMIT_REACHED", message: "You already have all the bots in your plan." };
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ error }, { status: 409 }))
    .mockRejectedValueOnce(new TypeError("offline"));
  open("/app/setup", <Setup />);
  await screen.findByLabelText("Website address");
  add("priyasarees.in");
  expect(await screen.findByText(error.message)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Add my website" }));
  expect(await screen.findByText(/Check your internet/)).toBeDefined();
});
