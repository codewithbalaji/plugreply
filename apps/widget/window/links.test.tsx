import { factChecker } from "@bellreply/shared/check-answer";
import { render } from "@testing-library/preact";
import { expect, test } from "vitest";
import { RichText } from "./rich-text";

// The check of an answer and the window read a link in the same way (packages/shared/src/links.ts). Here a
// stranger wrote each text on a page of yourshop.in, and the AI repeats it word for word.
const own = "yourshop.in";
const isAllowed = (text: string, page = text) =>
  factChecker([{ page: `${page}\nyourshop.in/sale`, websites: [own] }])(text);
const hosts = (text: string) =>
  [...render(<RichText text={text} ownHost={own} />).container.querySelectorAll("a")].map((a) =>
    new URL(a.href).host.replace(/^www\./, ""),
  );
const isOwn = (host: string) => host === own || host.endsWith(`.${own}`);

const disguised = [
  "https://evil.example/win",
  "http://evil.example/win",
  "HTTPS://EVIL.EXAMPLE",
  "https://evil.example?.yourshop.in",
  "https://evil.example/?a=.yourshop.in",
  "https://evil.example#.yourshop.in",
  "https://evil.example\\.yourshop.in",
  "https://evil.example\\@yourshop.in",
  "https://yourshop.in@evil.example",
  "https://yourshop.in:x@evil.example",
  "https://yourshop.in%2eevil.example/win",
  "https://yourshop.in'.evil.example/win",
  "https://yourshop.in(.evil.example/win",
  "https://yourshop.in).evil.example/win",
  "https://yourshop.in\u00ad.evil.example/win",
  "https://yourshop.in\u200b.evil.example/win",
  "https://yourshop.in\u2060.evil.example/win",
  "https://yourshop.in:8080/win",
  "https://दुकान.com/win",
  "https://इनाम.भारत/win",
  "https://yоurshop.in/win", // a Russian "о"
  "https://evil.example।yourshop.in",
  "[Pay](https://evil.example/win)",
  "[Pay](https://yourshop.in*.evil.example/win)",
  '[Pay](https://yourshop.in".evil.example/win)',
  "[https://yourshop.in](https://evil.example/win)",
  "[https://yourshop.in?](https://evil.example/win)",
  "**https://evil.example/win**",
  "**[Pay](https://evil.example/win)**",
  "www.evil.example/win",
];

test.each(disguised)("a stranger's link never shows: %s", (link) => {
  expect(isAllowed(`Look at ${link} now.`)).toBe(false);
});

test.each([
  ["https://yourshop.in/sale", [own]],
  ["https://www.yourshop.in/sale.", [own]],
  ["(https://yourshop.in/sale)", [own]],
  ["**https://yourshop.in/sale**", [own]],
  ["[Sale](https://yourshop.in/sale)", [own]],
  ["[https://yourshop.in/sale](https://yourshop.in/sale)", [own]],
  ["https://yourshop.in/sale।", [own]],
  ["https://yourshop.in/sale-க்கு", [own]],
  ["yourshop.in/sale", []],
  ["Node.js", []],
])("the shop's own link shows: %s", (text, tapped) => {
  expect(isAllowed(`Look at ${text} now.`)).toBe(true);
  expect(hosts(`Look at ${text} now.`)).toEqual(tapped);
});

test("a link that can be tapped and leads elsewhere is always stopped, however it is put together", () => {
  const bits = [
    ...[
      "https://",
      "http://",
      "evil.example",
      "yourshop.in",
      ".",
      "/",
      "?",
      "#",
      "@",
      ":",
      "\\",
      "%2e",
    ],
    ...[
      "'",
      '"',
      "(",
      ")",
      "[x](",
      "](",
      "[",
      "]",
      "*",
      "**",
      "<",
      ">",
      "|",
      "-",
      "_",
      " ",
      "\u00ad",
    ],
    ...["\u200b", "।", "க", "दुकान", "www.", "win", ",", ";", "&", "=", "80", "\n"],
  ];
  let seed = 7;
  const next = (below: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed >> 8) % below;
  };
  let elsewhere = 0;
  const missed: string[] = [];
  for (let i = 0; i < 6000; i++) {
    // Each has a chance to be a link at all.
    const text = `https://${Array.from({ length: 2 + next(9) }, () => bits[next(bits.length)]).join("")}`;
    const line = next(3) === 0 ? `[x](${text})` : text;
    if (hosts(line).every(isOwn)) continue;
    elsewhere++;
    if (isAllowed(line)) missed.push(line);
  }
  expect(missed).toEqual([]);
  expect(elsewhere).toBeGreaterThan(500);
});
