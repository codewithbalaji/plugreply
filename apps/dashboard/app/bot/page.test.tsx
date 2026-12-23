import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import AboutPlugReplyBot from "./page";

test("says how to keep our page reader out, and how to reach us", () => {
  const { container } = render(<AboutPlugReplyBot />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("PlugReplyBot");
  expect(container.querySelector("pre")?.textContent).toBe("User-agent: PlugReplyBot\nDisallow: /");
  expect(screen.getByRole("link", { name: /hello@/ }).getAttribute("href")).toBe(
    "mailto:hello@plugreply.bkads.in",
  );
});
