import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../components/Owner";
import { answers, getSession, settled, signOut } from "../../../test/fake-db";
import Setup from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/app/setup" }));
const router = { replace: vi.fn() };
vi.mock("../../../lib/supabase", () => import("../../../test/fake-db"));

const post = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", post);
  getSession.mockResolvedValue({ data: { session: { user: { email: "priya@example.com" } } } });
  const welcome_answers = { ...settled.welcome_answers, website: "kaveri.example" };
  answers.accounts = () => ({ data: { ...settled, welcome_answers } });
  answers.bots = () => ({ data: [] });
});
afterEach(() => vi.unstubAllGlobals());

const open = async () => {
  render(
    <OwnerGate>
      <Setup />
    </OwnerGate>,
  );
  await screen.findByRole("heading", { name: "What's your website address?" });
};

test("the address is filled in from the welcome page, but the box is empty and nothing starts without it", async () => {
  await open();
  const address = screen.getByRole<HTMLInputElement>("textbox", { name: "Website address" });
  expect(address.value).toBe("kaveri.example");
  const box = screen.getByRole<HTMLInputElement>("checkbox", { name: /^This is my website/ });
  expect(box.checked).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Start learning" }));
  expect(screen.getByRole("alert").textContent).toMatch(/^Please tick the box first/);
  expect(box.checked).toBe(false);
  expect(post).not.toHaveBeenCalled();
});

test("it says which step this is and who is signed in, and somebody else can sign out", async () => {
  signOut.mockResolvedValue({ error: null });
  await open();
  expect(screen.getByText("Step 1 of 3")).toBeDefined();
  expect(screen.getByText("priya@example.com").parentElement?.textContent).toBe(
    "You're signed in as priya@example.com. Not you?",
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
  await waitFor(() => expect(signOut).toHaveBeenCalled());
});
