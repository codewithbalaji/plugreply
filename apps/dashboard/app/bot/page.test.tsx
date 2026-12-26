import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AboutPlugReplyBot from "./page";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test("says how to keep our page reader out, and how to reach us", () => {
  const { container } = render(<AboutPlugReplyBot />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("PlugReplyBot");
  expect(container.querySelector("pre")?.textContent).toBe("User-agent: PlugReplyBot\nDisallow: /");
  expect(screen.getByRole("link", { name: /hello@/ }).getAttribute("href")).toBe(
    "mailto:hello@plugreply.bkads.in",
  );
});

test.each([
  ["", "hello@plugreply.bkads.in"], // what GitHub gives for a variable that isn't there
  [" someone@example.com\n", "someone@example.com"],
])("the setting %j makes every page say: write to %s", async (setting, address) => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", setting);
  const { AskForInvitation } = await import("../../components/ByInvitation");
  const pages = [
    AskForInvitation,
    (await import("./page")).default,
    (await import("../privacy/page")).default,
    (await import("../terms/page")).default,
    (await import("../help/page")).default,
  ];
  for (const Page of pages) {
    const { unmount } = render(<Page />);
    const links = screen.getAllByRole("link", { name: /@/ });
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      [address, `mailto:${address}`],
    ]);
    unmount();
  }
});

test("a setting that isn't an email stops the build", async () => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", "9876543210");
  await expect(import("./page")).rejects.toThrow("NEXT_PUBLIC_CONTACT_EMAIL");
});
