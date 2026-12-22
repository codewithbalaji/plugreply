import AxeBuilder from "@axe-core/playwright";
import { test } from "@playwright/test";

test("probe", async ({ page }) => {
  const mode = process.env.MODE;
  await page.addInitScript(() => {
    const w = window as unknown as { heard: number };
    w.heard = 0;
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => w.heard++);
  });
  await page.goto("/signin");
  await page.emulateMedia({ colorScheme: "light" });
  if (mode !== "alone") {
    await new AxeBuilder({ page })
      .exclude("iframe")
      .setLegacyMode(mode === "legacy")
      .analyze();
  }
  if (mode === "front") await page.bringToFront();
  await page.screenshot({ fullPage: true });
  await page.emulateMedia({ colorScheme: "dark" });
  const look = () =>
    page.evaluate(async () => ({
      drawn: await new Promise((resolve) => {
        let frames = 0;
        const count = () => {
          frames++;
          requestAnimationFrame(count);
        };
        requestAnimationFrame(count);
        setTimeout(() => resolve(frames), 400);
      }),
      theme: document.documentElement.dataset.theme,
      knows: matchMedia("(prefers-color-scheme: dark)").matches,
      heard: (window as unknown as { heard: number }).heard,
      visible: document.visibilityState,
    }));
  const result: unknown[] = [];
  for (const wait of [300, 1500]) {
    await page.waitForTimeout(wait);
    result.push(await look());
  }
  await page.screenshot(); // does a picture wake it up?
  result.push("after a picture", await look());
  const last = result[1] as { theme: string };
  if (last.theme !== "dark") {
    await page.bringToFront();
    await page.waitForTimeout(500);
    result.push("after bringToFront", await look());
    await page.emulateMedia({ colorScheme: "light" });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(500);
    result.push("after switching again", await look());
  }
  console.log(`PROBE ${mode} ${last.theme === "dark" ? "ok" : "STUCK"} ${JSON.stringify(result)}`);
});
