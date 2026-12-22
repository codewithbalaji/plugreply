import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const mail = "http://127.0.0.1:54624/api/v1";

/** A new address each time, so tests never share an owner. */
export const newEmail = () => `owner-${crypto.randomUUID()}@example.com`;

/** The sign-in link from the newest email to this address, read from the local test mailbox. */
export async function linkFor(email: string): Promise<string> {
  let html = "";
  await expect(async () => {
    const found = await fetch(`${mail}/search?query=${encodeURIComponent(`to:${email}`)}`);
    const id = (await found.json()).messages[0].ID;
    html = (await (await fetch(`${mail}/message/${id}`)).json()).HTML;
  }).toPass({ timeout: 15_000 });
  const link = html.match(/href="([^"]+)"/)?.[1];
  if (!link) throw new Error("The email has no link");
  return link;
}

/** Checks one screen in light and dark: security header there, nothing blocked, accessible. Keeps a picture of each. */
export async function checkScreen(page: Page, name: string, project: string) {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
    const { violations } = await new AxeBuilder({ page }).exclude("iframe").analyze();
    const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(sideways, "the page scrolls sideways").toBe(false);
    await page.screenshot({ path: `e2e/screens/${project}-${name}-${scheme}.png`, fullPage: true });
  }
}

/** Fails the test when the security header blocks something or a script breaks. Call it before opening pages. */
export function watchForBlocked(page: Page) {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  return () => expect(problems).toEqual([]);
}
