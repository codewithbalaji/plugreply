import { test } from "@playwright/test";
import { switchTo } from "./helpers";

test("probe", async ({ page }) => {
  await page.goto("/signin");
  await switchTo(page, "light");
  await page.screenshot({ fullPage: true });
  const start = Date.now();
  await switchTo(page, "dark");
  console.log(`PROBE fixed ok ${Date.now() - start}`);
});
