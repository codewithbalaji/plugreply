import { expect, test } from "vitest";
import { contactText, nameContact, pageText } from "./page-text";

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
    "```json\nx\n",
    "[a](mailto:a@",
    "[a](/cdn-cgi/l/email-protection#5432",
  ]) {
    for (const read of [pageText, contactText]) {
      const start = performance.now();
      read(text.repeat(100_000));
      expect(performance.now() - start).toBeLessThan(2000);
    }
  }
  const start = performance.now();
  pageText(`---\ntitle:${" ".repeat(100_000)}\u2028x\n---\nHello`);
  expect(performance.now() - start).toBeLessThan(500);
});

test("a WhatsApp link keeps its number", () => {
  expect(pageText("[Chat with us](https://wa.me/919000000001?text=Hi)")).toBe(
    "Chat with us 919000000001",
  );
  expect(pageText("[](https://api.whatsapp.com/send?phone=+919000000001&text=Hi)")).toBe(
    "WhatsApp 919000000001",
  );
  expect(pageText("[Chat with us](https://wa.me/message/ABC123)")).toBe("Chat with us");
});

test.each([
  ["[Chat](https://api.whatsapp.com/send?text=Hi&phone=919876543210)", "Chat 919876543210"],
  ["[Chat](https://wa.me/919876543210?text=Hi%20(from%20site))", "Chat 919876543210"],
  ["[Chat](https://wa.me/91-98765-43210)", "Chat 919876543210"],
  ["[Chat](https://wa.me/91%2098765%2043210)", "Chat 919876543210"],
  ["[Chat](whatsapp://send?phone=919876543210)", "Chat 919876543210"],
  ["[98765 43210](https://wa.me/919876543210)", "98765 43210"],
  ["[९८७६५ ४३२१०](tel:+919876543210)", "९८७६५ ४३२१०"],
  ["[Office](tel:%28044%29 2345 6789)", "Office (044) 2345 6789"],
  ["[Since 1998](tel:+91%2098765%2043210)", "Since 1998 +91 98765 43210"],
  ["[Call](callto:9876543210)[Shop](/s)", "Call 9876543210 Shop"],
  ["[50% off](tel:%)", "50% off"],
  ["[Hi](javascript:alert(1))", "Hi"],
])("the number behind %s", (markdown, text) => {
  expect(pageText(markdown)).toBe(text);
});

test("an email that Cloudflare hides is read, and is the same on every visit", () => {
  const hide = (key: number) =>
    [key, ...[..."hi@priya.in"].map((letter) => letter.charCodeAt(0) ^ key)]
      .map((code) => code.toString(16).padStart(2, "0"))
      .join("");
  for (const key of [0x54, 0x7a]) {
    // As Cloudflare's converter writes it.
    const link = `[\\[email protected\\]](/cdn-cgi/l/email-protection#${hide(key)})`;
    expect(pageText(`Email: ${link}`)).toBe("Email: hi@priya.in");
    expect(contactText(link)).toBe("hi@priya.in");
  }
  expect(pageText("[\\[email protected\\]](/cdn-cgi/l/email-protection)")).toBe("");
});

test("the top and bottom of a page keep what says how to reach the business", () => {
  // What Cloudflare really answered for a made-up page on 23 Dec 2026, with the hidden data added.
  const markdown = `---
description: Tailors in Salem
---

Priya Tailors

[Call us](tel:+919000000001)

[Home](/)[Blouses](/blouses)[Contact](/contact)

### Visit us

12 Car Street, Salem 636001

Phone: 90000 00002

[Write to us](mailto:hello@priya.example)

### Quick links

* [Privacy Policy](/privacy)
* [Bridal blouses](/bridal)

[12 Car Street, near the bus stand](https://maps.app.goo.gl/x)

© 2026 Priya Tailors
\`\`\`json
{"@type":"Store","name":"Priya Tailors"}
\`\`\``;
  expect(contactText(markdown).split("\n")).toEqual([
    "Priya Tailors",
    "Call us +919000000001",
    "### Visit us",
    "12 Car Street, Salem 636001",
    "Phone: 90000 00002",
    "Write to us hello@priya.example",
    "### Quick links",
    "12 Car Street, near the bus stand",
  ]);
});

test("a big menu doesn't come along", () => {
  const menu = Array.from({ length: 200 }, (_, i) => `* [Sarees number ${i}](/c/${i})`).join("\n");
  expect(contactText(`${menu}\n[![logo](/l.png)](/)\nPhone 90000 00004\n${menu}`)).toBe(
    "Phone 90000 00004",
  );
});

test.each([
  ["nothing", ""],
  ["a name", "Priya Tailors"],
  ["a copyright line", "Priya Tailors\n© 2019-2026 Priya Tailors. All rights reserved."],
  ["a newsletter", "Subscribe to our newsletter for offers and news about our shop"],
  ["a menu in plain words", "Trusted since 1998\nMenu\nHome\nWe use cookies. Accept"],
  ["years in Hindi", "© २०१९-२०२६ प्रिया"],
  ["a map button", "[Find us](https://maps.app.goo.gl/x)"],
  ["the date of a post", "## [Silk](/blog/a)\nPosted on 12 December 2026 by admin"],
])("%s at the bottom says nothing new", (_, markdown) => {
  expect(contactText(markdown)).toBe("");
});

// Each line says what a visitor asks for, wherever it stands.
test.each([
  ["a heading", "Priya\n\n### +91 98765 43210", "Priya\n### +91 98765 43210"],
  [
    "headings that are links",
    "### [98765 43210](tel:+919876543210)\n### [hi@priya.in](mailto:hi@priya.in)\n### Follow us\n[Facebook](/f)",
    "98765 43210\nhi@priya.in",
  ],
  [
    "links that lead nowhere",
    "* [+91 98765 43210](#)\n* [12 Car Street, Salem 636001](#)",
    "+91 98765 43210\n12 Car Street, Salem 636001",
  ],
  ["a link to a page", "[Call 98765 43210](/contact)", "Call 98765 43210"],
  [
    "a menu line",
    "[Home](/)[Sarees](/s)[Lamps](/l)[Call us](tel:+919876543210)",
    "Call us +919876543210",
  ],
  [
    "a map link",
    "[Car Street, near the bus stand](https://goo.gl/maps/x)",
    "Car Street, near the bus stand",
  ],
  ["another map link", "[Car Street, Salem](https://g.page/priya)", "Car Street, Salem"],
  ["an email", "Write to hi@priya.in", "Write to hi@priya.in"],
  ["opening hours", "Open Monday to Saturday, 9am to 6pm", "Open Monday to Saturday, 9am to 6pm"],
  ["opening hours in Tamil", "காலை 9 மணி முதல்", "காலை 9 மணி முதல்"],
  ["opening hours in Hindi", "सुबह ९ बजे से", "सुबह ९ बजे से"],
  [
    "a landline beside the copyright",
    "Salem. Phone 0427 234 5678. © 2026",
    "Salem. Phone 0427 234 5678. © 2026",
  ],
  ["an email beside the copyright", "© 2026 Priya | hi@priya.in", "© 2026 Priya | hi@priya.in"],
  ["a Hindi number", "© २०२६ प्रिया | ९८७६५ ४३२१०", "© २०२६ प्रिया | ९८७६५ ४३२१०"],
  ["a Tamil address", "© 2026 பிரியா, சேலம் 636 001", "© 2026 பிரியா, சேலம் 636 001"],
  [
    "between two lines across the page",
    "Priya\n\n---\n\nPhone 98765 43210\n\n---\n\nBye",
    "Priya\nPhone 98765 43210\nBye",
  ],
  ["below a line at the very top", "---\nPhone 98765 43210\n---\nBye", "Phone 98765 43210\nBye"],
  [
    "in a name of three lines",
    "Car Street,  \nSalem  \nPhone: 98765 43210",
    "Car Street,\nSalem\nPhone: 98765 43210",
  ],
])("at the bottom, %s stays", (_, markdown, text) => {
  expect(contactText(markdown)).toBe(text);
});

test.each([
  ["Shop phone: 90000 00007", "Contact, phone number"],
  ["फोन ९८७६५ ४३२१०", "Contact, phone number"],
  ["(044) 2345-6789", "Contact, phone number"],
  [
    "12 Car Street, Salem 636001\n+91 98765 43210\nhi@priya.in\nகாலை 9 மணி முதல்",
    "Contact, phone number, email, address, opening hours",
  ],
  ["सेलम 636 001\n© 2012-2024", "Contact, address"], // neither a pincode nor years are a phone number
  ["Open 10:00 - 18:00", "Contact, opening hours"],
  ["Car Street, Salem", "Contact"],
])("the contact piece's heading names only what it holds: %s", (text, heading) => {
  expect(nameContact(text)).toBe(`# ${heading}\n${text}`);
});

test("a heading at the top of a page doesn't replace the contact piece's", () => {
  expect(nameContact("# Priya\n+91 98765 43210")).toBe(
    "# Contact, phone number\n## Priya\n+91 98765 43210",
  );
});
