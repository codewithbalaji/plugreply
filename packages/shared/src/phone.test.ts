import { expect, test } from "vitest";
import { indianMobile, readablePhone } from "./phone";

test.each([
  "9876543210",
  "+91 98765 43210",
  "+91-98765-43210",
  "098765 43210",
  "91 9876543210",
  "0091 98765 43210",
  "091 98765 43210",
  "(+91) 98765.43210",
  "\u202a+91 98765\u00a043210\u202c", // copied from a phone's contacts
  "९८७६५ ४३२१०", // Hindi
  "௯௮௭௬௫ ௪௩௨௧௦", // Tamil
  "＋９１ ９８７６５ ４３２１０", // full-width
  "wa.me/919876543210",
  "https://wa.me/919876543210?text=Hi%205",
])("%j is a mobile number", (typed) => {
  expect(indianMobile(typed)).toBe("+919876543210");
});

test("a number that starts with 91 keeps all its digits", () => {
  expect(indianMobile("9198765432")).toBe("+919198765432");
});

test.each([
  "",
  "  ",
  "98765",
  "98765 4321",
  "98765 432100",
  "5876543210", // no mobile number starts with 5
  "044 2345 6789", // a landline
  "+1 415 555 0100",
  "+44 7911 123456",
  "98765 43210 Priya",
  "98765 43210 / 98765 43211",
  "98765 43210 ٥", // a digit we don't read
  "98765+43210",
  "wa.me/919876543210 98765",
  "=9876543210+1",
])("%j isn't", (typed) => {
  expect(indianMobile(typed)).toBeNull();
});

test("a saved number is shown in two halves, and anything else as it is", () => {
  expect(readablePhone("+919876543210")).toBe("98765 43210");
  expect(readablePhone("+14155550100")).toBe("+14155550100");
});
