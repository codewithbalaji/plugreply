import { expect, test } from "vitest";
import { pageText } from "./page-text";

test("the title and description stay, the rest of the top goes", () => {
  const top =
    '---\ntitle: "Lamps | Shop"\ndescription: Brass lamps.\nimage: https://x.in/a.png\n---\n';
  expect(pageText(`${top}\n# Lamps\n\nHand made.`)).toBe(
    "# Lamps | Shop\nBrass lamps.\n# Lamps\nHand made.",
  );
});

test("a menu goes", () => {
  const menu =
    "[Skip to content](#main)\n[Home](/) | [About us](/about) | [**Cart**](/cart)\n- [Log in](/login)\n- [ ](/logo)";
  expect(pageText(menu)).toBe("");
});

test("product names stay next to their prices", () => {
  const grid = [
    "[![Kanchi](https://x.in/a.jpg)](/p)",
    "[Kanchi Silk Saree](/p)",
    "[Quick view](/p)",
    "₹ 4,999",
    "[Saree Rs1299](/a)",
    "[Saree 1299/-](/b)",
    "[Saree Rs.1299](/c)",
  ];
  expect(pageText(grid.join("\n")).split("\n")).toEqual([
    "Kanchi Silk Saree",
    "₹ 4,999",
    "Saree Rs1299",
    "Saree 1299/-",
    "Saree Rs.1299",
  ]);
});

test("a list of services that are all links stays", () => {
  expect(pageText("- [Hair spa](/h)\n- [Bridal makeup](/b)\n- [Facial](/f)")).toBe(
    "- Hair spa\n- Bridal makeup\n- Facial",
  );
  expect(pageText("[Hair spa](/h) | [Bridal makeup](/b) | [Facial](/f)")).toBe(
    "Hair spa | Bridal makeup | Facial",
  );
});

test("pictures and links go; text, links in a sentence and prices stay", () => {
  const page = [
    "[Home](/) | [Shop](/shop) | [Contact](/contact)",
    "",
    "- [ ![Logo](https://x.in/logo(1).png) ](/)",
    "* * *",
    "# **Silk** sarees",
    "![A red saree](data:image/png;base64,AAAA)",
    "Read our [returns page](/returns) first\\.",
    "- [Kanjivaram ₹ 9,999](/k)",
    "- [Banarasi Rs. 7,499](/b)",
    "- [Cotton ₹ 899](/c)",
    "Sale price",
    "₹",
    "",
    "1,299",
    "[Ask us](/contact)",
  ].join("\r\n");
  expect(pageText(page).split("\n")).toEqual([
    "# Silk sarees",
    "Read our returns page first.",
    "- Kanjivaram ₹ 9,999",
    "- Banarasi Rs. 7,499",
    "- Cotton ₹ 899",
    "Sale price",
    "₹ 1,299",
    "Ask us",
  ]);
});

test("phone numbers and emails are not a menu", () => {
  const page =
    "[90000 00001](tel:+919000000001)\n[hi@x.in](mailto:hi@x.in)\n[90000 00002](tel:+919000000002)";
  expect(pageText(page)).toBe("90000 00001\nhi@x.in\n90000 00002");
});

test("hidden product data becomes words, and what changes daily is left out", () => {
  const size = (name: string, price: number) => ({
    "@type": "Product",
    name,
    offers: {
      "@type": "Offer",
      price,
      priceCurrency: "INR",
      priceValidUntil: "2027-12-22",
      availability: "https://schema.org/InStock",
      url: "https://x.in/p",
    },
  });
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProductGroup",
        name: "Lamp",
        image: "https://x.in/a.png",
        hasVariant: [size("Small", 999), size("Big", 999)],
      },
    ],
  };
  const lines = [
    "name: Lamp",
    "name: Small, price: INR 999, availability: InStock",
    "name: Big, price: INR 999, availability: InStock",
  ];
  const json = JSON.stringify(data);
  expect(pageText(`Hello\n\`\`\`json\n${json}\n\`\`\`\nBye`).split("\n")).toEqual([
    "Hello",
    ...lines,
    "Bye",
  ]);
  expect(pageText(json).split("\n")).toEqual(lines);
});

test("broken data and unclosed blocks lose nothing", () => {
  expect(pageText('```json\n{"price": "₹ 1,299",}\n```\nBye')).toBe('{"price": "₹ 1,299",}\nBye');
  expect(pageText("```\nOpen 9 to 5")).toBe("Open 9 to 5");
});

test("a table keeps its rows, also when its first row is links", () => {
  const table = "| Home | Search |\n| --- | --- |\n| S | ₹ 499 |";
  expect(pageText(table)).toBe(table);
  expect(pageText(table.replace("Home | Search", "[Home](/) | [Search](/s)"))).toBe(table);
});

test("an empty page is empty", () => {
  expect(pageText("")).toBe("");
});

test("what Postgres refuses is taken out", () => {
  const data = '{"@type":"Product","name":"Red\\u0000 saree \\ud83d"}';
  expect(pageText(`A\0 lamp \ud83d 🪔 \udc00\n${data}`)).toBe("A lamp  🪔 \nname: Red saree ");
});

test("very deep or very long hidden data is no problem", () => {
  const deep = `${'{"a":'.repeat(5000)}1${"}".repeat(5000)}`;
  const long = JSON.stringify({ a: Array.from({ length: 400_000 }, (_, i) => ({ name: i })) });
  const start = performance.now();
  expect(pageText(`\`\`\`json\n${deep}\n\`\`\`\nHello`)).toBe("Hello");
  expect(pageText(`\`\`\`json\n${long}\n\`\`\``)).toMatch(/name: 399999$/);
  expect(pageText(`\`\`\`\n${"a\n".repeat(400_000)}`)).toHaveLength(799_999);
  expect(performance.now() - start).toBeLessThan(3000);
});

test("a phone number or email behind a button stays", () => {
  expect(pageText("[Call us](tel:+919000000001) [](tel:+919000000002)")).toBe(
    "Call us +919000000001 +919000000002",
  );
  expect(pageText("[Email us](mailto:hi@x.in?subject=Hello)")).toBe("Email us hi@x.in");
  expect(pageText("[90000 00001](tel:+919000000001)")).toBe("90000 00001");
});

test("several blocks of hidden data on one line, however they are joined", () => {
  const shop = '{"@context":"https://schema.org","@type":"Store","name":"Lamps } \\" ["}';
  const faq =
    '{"@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Open on Sunday?","acceptedAnswer":{"@type":"Answer","text":"No."}}]}';
  for (const between of [" ", "", "\n"]) {
    const text = pageText(`Hello\n${shop}${between}${faq}`);
    expect(text).toContain('name: Lamps } " [');
    expect(text).toContain("Open on Sunday?");
    expect(text).toContain("No.");
    expect(text).not.toMatch(/@type|schema\.org|\{"/);
  }
  // Something else on the line: nothing gets lost.
  expect(pageText(`${shop} Call us`)).toContain("Call us");
});

test("text made to be slow is still quick", () => {
  for (const text of [
    "[",
    "![](",
    "[](()",
    "**",
    "₹\n",
    "```\n",
    "---\n",
    '{"@',
    "[a](b",
    "[a](tel:",
  ]) {
    const start = performance.now();
    pageText(text.repeat(100_000));
    expect(performance.now() - start).toBeLessThan(2000);
  }
  const start = performance.now();
  pageText(`---\ntitle:${" ".repeat(100_000)}\u2028x\n---\nHello`);
  expect(performance.now() - start).toBeLessThan(500);
});
