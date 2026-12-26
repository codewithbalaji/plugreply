import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { env } from "../env";
import { loadAgain } from "../lib/leave";
import NotLoaded from "./error";
import GlobalError from "./global-error";
import Help from "./help/page";
import NotFound from "./not-found";

vi.mock("../lib/leave");
// These pages must work when the sign-in, the database and the owner's data don't.
vi.mock("../lib/supabase", () => ({
  supabase: () => {
    throw new Error("loads something");
  },
}));

const cookie = "sb-abc-auth-token";
const signedIn = (name = cookie) => {
  // biome-ignore lint/suspicious/noDocumentCookie: as Supabase's library writes it
  document.cookie = `${name}=x`;
};
/** Every way on in the page itself: what it says, and where it leads. The bar on top has a test of its own. */
const ways = () =>
  within(screen.getByRole("main"))
    .getAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);
const filled = () => [...document.querySelectorAll(".bg-action")].map((part) => part.textContent);

const number = env.NEXT_PUBLIC_FEEDBACK_WHATSAPP;
const clear = () => {
  env.NEXT_PUBLIC_FEEDBACK_WHATSAPP = number;
  for (const name of [cookie, `${cookie}.0`, `${cookie}-code-verifier`]) {
    // biome-ignore lint/suspicious/noDocumentCookie: as above
    document.cookie = `${name}=; max-age=0`;
  }
};
beforeEach(() => void vi.mocked(loadAgain).mockReset());
afterEach(clear);

test("a screen that breaks says so, and leads an owner to try again, Home or Help", () => {
  signedIn();
  render(<NotLoaded />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("This page didn't load");
  expect(screen.getByRole("alert").textContent).toBe("It's our mistake, not yours.");
  expect(ways()).toEqual([
    ["Go to Home", "/app"],
    ["Help", "/help"],
  ]);
  expect(filled()).toEqual(["Try again"]);
  expect(loadAgain).not.toHaveBeenCalled(); // never by itself, so it can't go round and round
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(loadAgain).toHaveBeenCalledTimes(1);
});

test("a visitor's way out of a screen that breaks is the first page", () => {
  render(<NotLoaded />);
  expect(ways()).toEqual([
    ["Go to the first page", "/"],
    ["Help", "/help"],
  ]);
});

test("the page for when everything breaks is whole, with its words, before our code runs", () => {
  const page = renderToString(<GlobalError />);
  for (const part of ['<html lang="en-IN"', "/theme.js", "This page didn", "Try again", "/help"]) {
    expect(page).toContain(part);
  }
});

test.each([
  [cookie, true],
  [`${cookie}.0`, true], // a long sign-in is kept in parts
  [`${cookie}-code-verifier`, false], // Google was opened, and nobody has come back
  ["", false],
])("an unknown address, with the cookie %j: signed in is %s", (name, isOwner) => {
  if (name) signedIn(name);
  render(<NotFound />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("This page doesn't exist");
  expect(ways()).toEqual(
    isOwner
      ? [
          ["Go to Home", "/app"],
          ["Help", "/help"],
        ]
      : [
          ["Go to the first page", "/"],
          ["Sign in", "/signin"],
          ["Help", "/help"],
        ],
  );
  expect(filled()).toHaveLength(1);
});

test("Help opens for everybody, with an email, and WhatsApp only when there is a number", () => {
  render(<Help />);
  expect(ways()).toEqual([
    [env.NEXT_PUBLIC_CONTACT_EMAIL, `mailto:${env.NEXT_PUBLIC_CONTACT_EMAIL}`],
    ["Go to the first page", "/"],
  ]);
  expect(document.querySelector("details[open]")).toBeNull();
  // We promise no time (docs/decisions/product.md, 26 Dec 2026).
  expect(document.body.textContent).not.toMatch(/within \d+ (hours|days)|get an answer/i);
  cleanup();

  signedIn();
  env.NEXT_PUBLIC_FEEDBACK_WHATSAPP = "919876543210";
  render(<Help />);
  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Write on WhatsApp" });
  const url = new URL(link.href);
  expect(url.origin + url.pathname).toBe("https://wa.me/919876543210");
  expect(url.searchParams.get("text")).toBe("Hi! I need help with BellReply: ");
  expect(ways().at(-1)).toEqual(["Go to Home", "/app"]);
});

test("what Help names is called so on the screens", () => {
  const menu = "app/app/(menu)";
  const where: Record<string, string> = {
    "Your bot": "components/Menu.tsx",
    Chats: "components/Menu.tsx",
    "Add to your website": `${menu}/bot/page.tsx`,
    "Try your bot": `${menu}/bot/page.tsx`,
    "What it knows": `${menu}/bot/page.tsx`,
    "How your bot answers": `${menu}/bot/page.tsx`,
    "Somebody else": "components/Install.tsx",
    "I do it myself": "components/Install.tsx",
    Live: `${menu}/page.tsx`,
    "Correct this answer": `${menu}/bot/try/Correct.tsx`,
    "Learn again": "components/Learning.tsx",
    "Add an answer": `${menu}/chats/one/page.tsx`,
    "Website addresses": "components/Addresses.tsx",
    "Send me a sign-in link": "app/signin/SignInForm.tsx",
  };
  const { container } = render(<Help />);
  const named = [...container.querySelectorAll("b")].map((b) => b.textContent.replace(/:$/, ""));
  expect(new Set(named)).toEqual(new Set(Object.keys(where)));
  for (const [name, file] of Object.entries(where)) {
    expect(readFileSync(`${import.meta.dirname}/../${file}`, "utf8"), name).toContain(name);
  }
});
