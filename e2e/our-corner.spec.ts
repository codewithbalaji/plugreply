import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, type Locator, test } from "@playwright/test";
import { direct, newOwner, openChat, picture, visitor } from "./helpers";

/** As two real websites have it: a WhatsApp button in our corner, and on phones a bar over the whole width. */
const theirs = `<a id="theirs" href="#">WhatsApp</a>
<style>
  #theirs { position: fixed; right: 24px; bottom: 24px; width: 60px; height: 60px; background: #25d366 }
  @media (max-width: 600px) { #theirs { right: 0; left: 0; bottom: 0; width: auto; height: 64px } }
</style>`;

async function edges(part: Locator) {
  const box = await part.boundingBox();
  if (!box) throw new Error("It isn't on the screen");
  return { top: box.y, bottom: box.y + box.height };
}

test("data-bottom keeps our button and window off the website's own, and all four designs lead to the privacy page", async ({
  browser,
}, { project }) => {
  test.setTimeout(180_000);
  const page = await newOwner(browser);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Corner Help",
    store_name: "Asha Sarees",
    website_url: "https://corner.example",
    allowed_domains: ["corner.example"],
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);

  // The owner's website. The chat worker on this computer knows it as localhost.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    const script = `<script src="http://localhost:8787/v1/loader.js" data-bot="${made.body[0].public_key}" data-bottom="96" async></script>`;
    response.end(
      `<!doctype html>${phone}<title>Asha Sarees</title><h1>Asha</h1>${theirs}${script}`,
    );
  }).listen(0);
  try {
    await once(site, "listening");
    const guest = await visitor(browser);
    const isPhone = project.name === "phone";
    const height = isPhone ? 844 : 520; // a low screen on a computer
    if (!isPhone) await guest.setViewportSize({ width: 1280, height });
    await guest.goto(`http://localhost:${(site.address() as AddressInfo).port}/`);
    const other = await edges(guest.locator("#theirs"));
    const button = guest.getByRole("button", { name: "Open chat" });
    await expect(button).toBeVisible({ timeout: 20_000 });
    const ours = await edges(button);
    expect(ours.bottom).toBeCloseTo(height - 96, 0);
    expect(ours.bottom).toBeLessThan(other.top);
    await picture(guest, { path: `e2e/screens/${project.name}-corner.png` });

    const chat = await openChat(guest);
    const open = await edges(guest.locator("bellreply-chat iframe"));
    expect(open.top).toBeGreaterThanOrEqual(0);
    if (isPhone) expect(open).toEqual({ top: 0, bottom: height });
    else expect(open.bottom).toBeLessThan(other.top);

    const link = chat.getByRole("link", { name: "Privacy" });
    for (const design of ["classic", "clean", "friendly", "bold"]) {
      // All that main.tsx does with it, so one chat is enough for all four.
      await chat.locator("html").evaluate((html, name) => {
        html.dataset.design = name;
      }, design);
      await expect(link).toBeInViewport({ ratio: 1 });
      // Only the messages scroll, never the whole window.
      expect(
        await chat.locator("html").evaluate((html) => html.scrollHeight - html.clientHeight),
      ).toBe(0);
      await picture(guest, { path: `e2e/screens/${project.name}-corner-${design}.png` });
      const [tab] = await Promise.all([guest.context().waitForEvent("page"), link.click()]);
      await expect(tab).toHaveURL("http://localhost:3000/privacy");
      await expect(tab.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
      expect(await tab.evaluate(() => window.opener)).toBeNull();
      await tab.close();
    }
  } finally {
    site.close();
    site.closeAllConnections();
  }
});
