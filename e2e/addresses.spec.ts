import { expect, test } from "@playwright/test";

// On production the old address leads to the new one. Here 127.0.0.1 is the other address, and localhost the main one.
test("a link to our other address opens the same page at the main one, its code included", async ({
  page,
  request,
}) => {
  const place = "/signin/confirm?a=1#token_hash=abc";
  await page.goto(`http://127.0.0.1:3000${place}`);
  await expect(page).toHaveURL(`http://localhost:3000${place}`);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

  // Dodo's messages stay there. Without its signature this one is refused, not sent on.
  const message = await request.post("http://127.0.0.1:3000/api/webhooks/dodo", {
    data: {},
    maxRedirects: 0,
  });
  expect(message.status()).toBeGreaterThanOrEqual(400);
});
