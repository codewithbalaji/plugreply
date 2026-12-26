import { expect, test } from "vitest";
import { phoneNumber, readablePhone } from "./phone";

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
  expect(phoneNumber(typed)).toBe("+919876543210");
});

test.each([
  ["+1 (415) 555-0100", "+14155550100"],
  ["001 415 555 0100", "+14155550100"],
  ["+44 7911 123456", "+447911123456"],
  ["+44 (0)20 7946 0958", "+442079460958"],
  ["+65 9123 4567", "+6591234567"], // 10 digits with its code, and not from India
  ["+971 50 123 4567", "+971501234567"],
  ["+683 4002 1", "+68340021"], // 8 digits, the shortest
  ["＋１ ４１５ ５５５ ０１００", "+14155550100"],
  ["wa.me/14155550100", "+14155550100"],
  ["https://wa.me/6591234567", "+6591234567"],
])("%j is a number of another country", (typed, saved) => {
  expect(phoneNumber(typed)).toBe(saved);
});

test("a link without the country code is Indian, as without the link", () => {
  expect(phoneNumber("wa.me/9876543210")).toBe("+919876543210");
});

test("a number that starts with 91 keeps all its digits", () => {
  expect(phoneNumber("9198765432")).toBe("+919198765432");
});

test.each([
  "",
  "  ",
  "98765",
  "98765 4321",
  "98765 432100",
  "5876543210", // no mobile number starts with 5
  "044 2345 6789", // a landline
  "415 555 0100", // another country without its code
  "+91 98765 4321", // India, and a digit is missing
  "+91 98765 432100",
  "+91 44 2345 6789", // a landline in India
  "+1 415 555",
  "+1234567890123456", // 16 digits
  "+0123456789",
  "+1 415 555 0100 Priya",
  "+1 415 555 0100 / +1 415 555 0101",
  "98765 43210 Priya",
  "98765 43210 / 98765 43211",
  "98765 43210 ٥", // a digit we don't read
  "98765+43210",
  "wa.me/919876543210 98765",
  "=9876543210+1",
])("%j isn't", (typed) => {
  expect(phoneNumber(typed)).toBeNull();
});

test("a saved number is shown in two halves, and anything else as it is", () => {
  expect(readablePhone("+919876543210")).toBe("98765 43210");
  expect(readablePhone("+14155550100")).toBe("+14155550100");
});
