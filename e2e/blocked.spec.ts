import { expect, test } from "@playwright/test";
import { picture, watchForBlocked } from "./helpers";

// watchForBlocked lets one style of Playwright's own through (see picture). This proves that it finds all others.
test("a style that the chat window's safety rules block is found, also during a picture", async ({
  page,
}) => {
  await page.route("**/a-page", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<h1>A page</h1><iframe src="http://localhost:8787/w/test"></iframe>',
    }),
  );
  await page.route("**/w/test", (route) =>
    route.fulfill({
      contentType: "text/html",
      headers: { "Content-Security-Policy": "default-src 'none'; style-src 'self'" },
      body: "<p>Chat</p>",
    }),
  );
  await page.goto("/a-page");
  const chat = page.frame({ url: /\/w\/test$/ });
  const addStyle = () =>
    chat?.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = "p { color: red }";
      document.head.append(style);
    });

  const pictures = watchForBlocked(page);
  await picture(page);
  await picture(page, { fullPage: true });
  pictures();

  const outside = watchForBlocked(page);
  await addStyle();
  await expect(async () => expect(outside).toThrow()).toPass({ timeout: 5000 });

  const during = watchForBlocked(page);
  await Promise.all([picture(page), addStyle()]);
  await expect(async () => expect(during).toThrow()).toPass({ timeout: 5000 });
});
