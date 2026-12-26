import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import {
  ask,
  askBot,
  checkScreen,
  direct,
  newOwner,
  openChat,
  picture,
  reachesFile,
  visitor,
  watchForBlocked,
} from "./helpers";

const pink = "rgb(190, 24, 93)";

test("an owner changes the design, the colour and the name, and a visitor sees all three", async ({
  browser,
}, { project }) => {
  test.setTimeout(240_000);
  const page = await newOwner(browser);
  const nothingBlocked = watchForBlocked(page);
  // Straight in the database: this screen needs a bot, not a website that was read.
  const [account] = (await direct(page, "accounts?select=id")).body;
  const bot = {
    account_id: account.id,
    name: "Look Help",
    store_name: "Asha Sarees",
    website_url: "https://look.example",
    allowed_domains: ["look.example"],
    look: { later: { kept: true } },
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);
  const { id, public_key: publicKey } = made.body[0];
  const path = `bots?id=eq.${id}`;
  const saved = async () => (await direct(page, `${path}&select=name,store_name,look`)).body[0];

  await page.goto("/app/bot");
  await page.getByRole("link", { name: "Look", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Look" })).toBeVisible();
  const preview = page.locator("iframe[title='Preview of your chat']").contentFrame();
  await expect(preview.getByRole("heading", { name: "Look Help" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText(/hasn't learned anything yet/)).toBeVisible();
  await checkScreen(page, "look", project.name);

  // The preview follows, in the same window: what stands in its box stays.
  await preview.getByLabel("Type your question").fill("half a question");
  await page.getByText("Pink", { exact: true }).click();
  await expect(preview.locator("header")).toHaveCSS("background-color", pink);
  await page.getByLabel("Bot name").fill("Asha");
  await expect(preview.getByRole("heading", { name: "Asha", exact: true })).toBeVisible();
  await expect(page.getByLabel("Bot name")).toBeFocused();
  await expect(preview.getByLabel("Type your question")).toHaveValue("half a question");

  // A photo that is wider than high, and called something else. The preview has it before Save, and Save waits for it.
  const photo = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 600;
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    pen.fillStyle = "#1D4ED8";
    pen.fillRect(0, 0, 1200, 600);
    return canvas.toDataURL("image/jpeg").split(",")[1] ?? "";
  });
  const logoInput = page.getByLabel("Choose a picture for your logo");
  const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>");
  await logoInput.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: svg });
  await expect(page.getByText(/^We can't use this file/)).toBeVisible();
  const buffer = Buffer.from(photo, "base64");
  await logoInput.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer });
  await expect(page.getByText("The preview shows your new logo.")).toBeVisible({ timeout: 20_000 });
  await expect(preview.locator(".mark.logo")).toBeVisible();
  const logoUrl = await preview.locator(".mark img").getAttribute("src");
  expect((await saved()).look).toEqual({ later: { kept: true } });

  await page.getByLabel("Text on the button").fill("Ask us");
  await expect(
    page.getByRole("img", { name: "The button on your website: Pink, “Ask us”, bottom right" }),
  ).toBeVisible();
  expect((await saved()).name).toBe("Look Help");

  // Each design with its button, in light and in dark, for a person to look at. The last one stays chosen.
  const both = page.getByRole("region", { name: "Preview" });
  for (const theme of ["Dark", "Light"]) {
    await page.getByText(theme, { exact: true }).click();
    for (const design of ["Classic", "Clean", "Friendly", "Bold"]) {
      await page.getByText(design, { exact: true }).click();
      const chat = preview.locator("html");
      await expect(chat).toHaveAttribute("data-design", design.toLowerCase());
      await expect(chat).toHaveAttribute("data-theme", theme.toLowerCase());
      await both.evaluate((element) => element.scrollIntoView());
      const name = `${project.name}-design-${design}-${theme}`.toLowerCase();
      await picture(page, { path: `e2e/screens/${name}.png` });
    }
  }
  await expect(preview.getByLabel("Type your question")).toHaveValue("half a question");

  await page.getByText("My own colour", { exact: true }).click();
  await page.getByLabel("Colour code").fill("pink");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByLabel("Colour code")).toBeFocused();
  await checkScreen(page, "look-error", project.name);
  for (const part of await page
    .locator("main")
    .locator("label:has(input[type=radio]), input:not([type=radio], [type=file]), textarea, button")
    .all()) {
    expect((await part.boundingBox())?.height, await part.innerHTML()).toBeGreaterThanOrEqual(48);
  }

  await page.getByText("Pink", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. Your website shows it within a minute.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
  await checkScreen(page, "look-saved", project.name);
  const now = await saved();
  expect(now).toMatchObject({
    name: "Asha",
    store_name: "Asha Sarees",
    look: {
      design: "bold",
      theme: "light",
      color: "#BE185D",
      buttonText: "Ask us",
      logoUrl,
      later: { kept: true },
    },
  });

  // The owner's website. The chat worker on this computer knows it as localhost.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    const script = `<script src="http://localhost:8787/v1/loader.js" data-bot="${publicKey}" async></script>`;
    response.end(`<!doctype html>${phone}<title>Asha Sarees</title><h1>Asha Sarees</h1>${script}`);
  }).listen(0);
  try {
    await once(site, "listening");
    const guest = await visitor(browser);
    await guest.goto(`http://localhost:${(site.address() as AddressInfo).port}/`);
    const button = guest.getByRole("button", { name: "Open chat: Ask us" });
    await expect(button).toHaveCSS("background-color", pink);
    await expect(button).toHaveCSS("border-radius", "6px"); // Bold
    const chat = await openChat(guest);
    await expect(chat.getByRole("heading", { name: "Asha", exact: true })).toBeVisible();
    await expect(chat.locator("html")).toHaveAttribute("data-design", "bold");
    await expect(chat.locator(".mark.logo img")).toHaveAttribute("src", logoUrl ?? "");
    await expect(chat.locator("header")).toHaveCSS("border-bottom-color", pink);
    await guest.screenshot({ path: `e2e/screens/${project.name}-look-visitor.png` });
  } finally {
    site.close();
    site.closeAllConnections();
  }

  // Another phone of the same owner saves while this screen is open.
  const blue = { ...now.look, color: "#1D4ED8" };
  await direct(page, path, { method: "PATCH", body: { look: blue } });
  await page.getByLabel("Bot name").fill("Mine");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/^This was changed somewhere else/)).toBeVisible();
  expect(await saved()).toEqual({ ...now, look: blue });
  await checkScreen(page, "look-changed", project.name);
  await page.getByRole("button", { name: "Show what is saved now" }).click();
  await expect(page.getByRole("radio", { name: "Blue" })).toBeChecked();
  await expect(page.getByLabel("Bot name")).toHaveValue("Asha");

  // The other screens have the new name without loading the page again.
  await page.getByRole("main").getByRole("link", { name: "Your bot", exact: true }).click();
  await expect(page.getByRole("definition").filter({ hasText: /^Asha$/ })).toBeVisible();

  // Another owner, calling the Supabase API directly with their own sign-in
  const other = await newOwner(browser);
  const png = await fetch(`http://localhost:8787${logoUrl}`);
  expect(png.headers.get("content-type")).toBe("image/png");
  const evil = { botId: id, png: Buffer.from(await png.arrayBuffer()).toString("base64") };
  expect(await ask(other, "POST", "/api/uploads/logo", evil)).toBe(404);
  expect(
    await reachesFile(other, "GET", `${logoUrl?.slice("/logo/".length)}`, undefined, "logos"),
  ).toBe(false);
  const change = { method: "PATCH", body: { name: "Evil", look: {} } };
  expect((await direct(other, path, change)).body).toEqual([]);
  expect((await saved()).name).toBe("Asha");
  nothingBlocked();
});

/** What is wrong with the open chat in this design, with its text as it is or twice as big. */
function problems(html: HTMLElement, { design, big }: { design: string; big: boolean }) {
  html.dataset.design = design; // all that main.tsx does with it, so one chat is enough for all four
  const parts = [...document.body.querySelectorAll<HTMLElement>("*")];
  for (const { style } of parts) {
    style.fontSize = "";
    style.lineHeight = "";
  }
  if (big) {
    const sizes = parts.map((part) => {
      const { fontSize, lineHeight } = getComputedStyle(part);
      return { fontSize, lineHeight };
    });
    parts.forEach(({ style }, i) => {
      style.fontSize = `calc(2 * ${sizes[i]?.fontSize})`;
      style.lineHeight = `calc(2 * ${sizes[i]?.lineHeight})`;
    });
  }
  const found: string[] = [];
  const get = (part: string) => document.querySelector(part) as HTMLElement;
  if (innerWidth !== 320) found.push(`the window is ${innerWidth} wide`);
  const letters = Number.parseFloat(getComputedStyle(get(".welcome")).fontSize);
  if (big !== letters >= 30) found.push(`the welcome has ${letters} px`);
  for (const part of [html, get(".log")]) {
    if (part.scrollWidth > part.clientWidth) found.push(`${part.localName} scrolls sideways`);
  }
  const messages = get(".log").clientHeight;
  if (messages < 60) found.push(`only ${messages} px of messages are left`);
  for (const part of ["textarea", ".send"]) {
    const { left, top, right, bottom } = get(part).getBoundingClientRect();
    if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight || bottom - top < 48) {
      found.push(`${part} isn't whole on the screen`);
    }
  }
  return found;
}

test("on a small phone with big letters, long Hindi and Tamil words fit into all four designs, the form too", async ({
  browser,
}, { project }) => {
  const page = await newOwner(browser);
  const [account] = (await direct(page, "accounts?select=id")).body;
  const tamil = "பட்டுப்புடவைவிற்பனையாளர்களுக்காக";
  const hindi = "अंतरराष्ट्रीयकरणसम्बन्धी";
  const welcome = `${tamil} ${hindi}`;
  const reply = `${hindi} ${tamil}`;
  const bot = {
    account_id: account.id,
    name: tamil,
    store_name: `${hindi} Sarees`,
    website_url: "https://long.example",
    allowed_domains: ["long.example"],
    look: { welcome, suggestions: [`${tamil}?`, `${hindi}?`] },
    rules: { unknownReply: reply }, // it has learned nothing, so this is its answer, and then the form comes
  };
  const made = await direct(page, "bots", { method: "POST", body: bot });
  expect(made.status).toBe(201);

  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    const phone = '<meta name="viewport" content="width=device-width">';
    const script = `<script src="http://localhost:8787/v1/loader.js" data-bot="${made.body[0].public_key}" async></script>`;
    response.end(`<!doctype html>${phone}<title>Long words</title><h1>Long words</h1>${script}`);
  }).listen(0);
  try {
    await once(site, "listening");
    const guest = await visitor(browser);
    await guest.setViewportSize({ width: 320, height: 568 });
    await guest.goto(`http://localhost:${(site.address() as AddressInfo).port}/`);
    const chat = await openChat(guest, welcome);
    const designs = ["classic", "clean", "friendly", "bold"];
    const allFit = async () => {
      for (const design of designs) {
        for (const big of [true, false]) {
          const found = await chat.locator("html").evaluate(problems, { design, big });
          expect(found, `${design}${big ? ", big letters" : ""}`).toEqual([]);
        }
      }
    };
    await expect(chat.getByRole("button", { name: `${tamil}?` })).toBeVisible();
    await allFit();
    await askBot(chat, "Do you deliver to Ladakh?", reply);
    await expect(chat.getByRole("button", { name: "Send my details" })).toBeVisible();
    await allFit();
    // The form in each design, for a person to look at.
    for (const design of designs) {
      await chat.locator("html").evaluate(problems, { design, big: false });
      await picture(guest, { path: `e2e/screens/${project.name}-form-${design}.png` });
    }
  } finally {
    site.close();
    site.closeAllConnections();
  }
});
