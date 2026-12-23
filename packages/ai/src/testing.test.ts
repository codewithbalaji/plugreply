import { expect, test } from "vitest";
import { fakeAi } from "./testing";

test("similar texts get similar numbers, every time", async () => {
  const [question = [], near = [], far = []] = await fakeAi().embed([
    "delivery to Chennai",
    "Delivery takes 3 days to Chennai",
    "Brass lamps need polish",
  ]);
  const alike = (a: number[], b: number[]) => a.reduce((sum, n, i) => sum + n * (b[i] ?? 0), 0);
  expect(question).toHaveLength(1024);
  expect(alike(question, question)).toBeCloseTo(1);
  expect(alike(question, near)).toBeGreaterThan(alike(question, far));
  expect(await fakeAi().embed(["delivery to Chennai"])).toEqual([question]);
});

test("a page becomes text without its header and footer", async () => {
  const html = `<html><head><title>Lamps | Shop</title>
    <script type="application/ld+json">{"@type":"Product","name":"Lamp"}</script></head><body>
    <header><a href="/">Home</a></header><main><h1>Lamps</h1><p>Only &#8377; 1,299</p>
    <ul><li>Brass</li></ul><table><tr><th>Size</th><td>10 cm</td></tr></table></main>
    <footer>Bye</footer></body></html>`;
  const bytes = new TextEncoder().encode(html).buffer as ArrayBuffer;
  const text = await fakeAi().toMarkdown({ name: "lamps.html", type: "text/html", bytes });
  expect(text).toContain("title: Lamps | Shop");
  expect(text).toContain("# Lamps\n");
  expect(text).toContain("Only ₹ 1,299");
  expect(text).toContain("- Brass");
  expect(text).toContain("| Size | 10 cm |");
  expect(text).toContain('```json\n{"@type":"Product","name":"Lamp"}\n```');
  expect(text).not.toMatch(/Home|Bye|<\w/);
});

test("the top and bottom of a page can be read on their own", async () => {
  const html =
    "<title>Lamps</title><header><a href='/'>Home</a></header><p>Middle</p><footer>Call 90000 00001</footer>";
  const bytes = new TextEncoder().encode(html).buffer as ArrayBuffer;
  const only = "header, footer";
  const text = await fakeAi().toMarkdown({ name: "x.html", type: "text/html", bytes, only });
  expect(text).toContain("Call 90000 00001");
  expect(text).not.toMatch(/Middle|title|<\w/);
});
