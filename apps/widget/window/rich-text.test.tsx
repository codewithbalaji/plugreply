import { render } from "@testing-library/preact";
import { expect, test } from "vitest";
import { RichText } from "./rich-text";

const html = (text: string) =>
  render(<RichText text={text} ownHost="www.kaveri.example" />).container.innerHTML.replaceAll(
    ' target="_blank" rel="noopener noreferrer nofollow ugc"',
    "",
  );

test.each([
  ["One.\nTwo.\n\nThree.", "<p>One.<br>Two.</p><p>Three.</p>"],
  ["From **₹900** only", "<p>From <strong>₹900</strong> only</p>"],
  ["- Cotton\n* Silk\n\nBye", "<ul><li>Cotton</li><li>Silk</li></ul><p>Bye</p>"],
  ["2. Pay\n3. Wait", '<ol start="2"><li>Pay</li><li>Wait</li></ol>'],
  [
    "See https://kaveri.example/a_b?c=1.",
    '<p>See <a href="https://kaveri.example/a_b?c=1">https://kaveri.example/a_b?c=1</a>.</p>',
  ],
  ["[Shop](https://kaveri.example/shop)", '<p><a href="https://kaveri.example/shop">Shop</a></p>'],
  // A name can lie about where a link goes
  [
    "[Your bank](https://evil.example/login)",
    '<p><a href="https://evil.example/login">Your bank</a> (evil.example)</p>',
  ],
])("%j", (text, expected) => {
  expect(html(text)).toBe(expected);
});

test.each([
  "<img src=x onerror=alert(1)><script>alert(1)</script>",
  "[Click](javascript:alert(1))",
  "[Click](JaVaScRiPt:alert`1`)",
  "[Click](data:text/html,<script>alert(1)</script>)",
  "[Click](http://a.example)",
  "[Click](//evil.example)",
  "[Click](https://kaveri.example@evil.example/)",
  "https://",
  '**bold" onclick="alert(1)',
])("stays letters: %s", (text) => {
  const { container } = render(<RichText text={text} ownHost="kaveri.example" />);
  expect(container.textContent).toBe(text);
  expect(container.querySelectorAll("p").length).toBe(container.querySelectorAll("*").length);
});

test("a very long line of brackets doesn't hang the phone", () => {
  const start = performance.now();
  html("[".repeat(20_000) + "**".repeat(20_000));
  expect(performance.now() - start).toBeLessThan(500);
});
