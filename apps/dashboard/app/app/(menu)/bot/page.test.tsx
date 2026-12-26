import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import BotLayout from "./layout";
import YourBot from "./page";

let path = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => path,
}));
vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));

test("Your bot is a list. Each row says what is behind it, and no button is filled", () => {
  path = "/app/bot";
  render(
    <BotLayout>
      <YourBot />
    </BotLayout>,
  );
  const rows = [
    ["Try your bot", "Ask what visitors ask", "/app/bot/try"],
    ["What it knows", "Pages, PDFs, answers", "/app/bot/knows"],
    ["How your bot answers", "Contact, topics to avoid, enquiries", "/app/bot/rules"],
    ["Look", "Colour, logo, first words", "/app/bot/look"],
    ["Add to your website", "So that visitors can chat with it", "/app/bot/install"],
  ];
  // The name is all that the row says. A browser puts a space between the two lines, jsdom doesn't.
  for (const [title, text, href] of rows) {
    const name = new RegExp(`^${title} ?${text}$`);
    expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
  }
  expect(screen.getAllByRole("link")).toHaveLength(rows.length); // so no way back to itself
  expect(document.querySelector(".bg-action")).toBeNull();
});

test.each(["try", "knows", "rules", "look", "install"])(
  "/app/bot/%s has a way back",
  (screenName) => {
    path = `/app/bot/${screenName}`;
    render(<BotLayout>its screen</BotLayout>);
    expect(screen.getByRole("link", { name: "Your bot" }).getAttribute("href")).toBe("/app/bot");
    expect(screen.getByText("its screen")).toBeDefined();
  },
);
