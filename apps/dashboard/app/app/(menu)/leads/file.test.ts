import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Enquiry, fileName, fileText } from "./file";

const zone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterEach(() => {
  vi.useRealTimers();
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const agreed = "By sharing, you agree that Priya Sarees may contact you about your question.";
const enquiry = (more: Partial<Enquiry> = {}): Enquiry => ({
  id: "1",
  name: "Priya",
  phone: "+919876543210",
  email: null,
  consent_text: agreed,
  consent_at: "2026-12-05T09:41:00+00:00",
  created_at: "2026-12-05T09:40:00+00:00",
  ...more,
});
const bytes = (text: string) => Buffer.from(text, "utf8").toString("hex");
/** The bytes of one name in the file. */
function nameIn(name: string) {
  const file = bytes(fileText([enquiry({ name })]));
  const before = bytes('at 3:10 pm",');
  const start = file.indexOf(before) + before.length;
  return file.slice(start, file.indexOf(bytes(',"98765 43210"')));
}

test("the whole file: a mark for Excel, a line for each enquiry, and the owner's own time", () => {
  const second = enquiry({
    name: null,
    phone: null,
    email: "a@b.in",
    created_at: "2026-12-31T19:00:00Z", // already the next year in India
  });
  const text = fileText([enquiry(), second]);
  expect(bytes(text).startsWith("efbbbf22")).toBe(true);
  expect(text).toBe(
    `\ufeff"Date","Name","Phone","Email","What they agreed to","When they agreed"\r\n` +
      `"5 Dec 2026 at 3:10 pm","Priya","98765 43210","","${agreed}","5 Dec 2026 at 3:11 pm"\r\n` +
      `"1 Jan 2027 at 12:30 am","","","a@b.in","${agreed}","5 Dec 2026 at 3:11 pm"\r\n`,
  );
});

test.each([
  ["Hindi", "प्रिया", "22e0a4aae0a58de0a4b0e0a4bfe0a4afe0a4be22"],
  ["Tamil", "பிரியா", "22e0aeaae0aebfe0aeb0e0aebfe0aeafe0aebe22"],
  ["a comma", "Rao, K", "2252616f2c204b22"],
  ["a quote", 'A "B"', "224120222242222222"],
  ["a line break", "A\nB", "22410a4222"],
  ["a line break of Windows", "A\r\nB", "22410a4222"],
  ["=1+1", "=1+1", "22273d312b3122"],
  ["+91...", "+919876543210", "22272b39313938373635343332313022"],
  ["-1", "-1", "22272d3122"],
  ["@SUM", "@SUM(1)", "22274053554d28312922"],
  ["a tab", "\t=1", "2227093d3122"],
  ["a carriage return", "\r=1", "22270a3d3122"],
  ["a full-width =", "＝1", "2227efbc9d3122"],
  ["= later on", "a=1", "22613d3122"],
])("the exact bytes of a name with %s", (_, name, hex) => {
  expect(nameIn(name)).toBe(hex);
});

test("an email can't run anything either", () => {
  expect(fileText([enquiry({ email: "+cmd@b.in" })])).toContain(`,"'+cmd@b.in",`);
  expect(fileText([enquiry({ email: '=HYPERLINK("x")' })])).toContain(`,"'=HYPERLINK(""x"")",`);
});

test("the name of the file has the day where the owner is", () => {
  vi.useFakeTimers({ now: new Date("2026-12-23T20:00:00Z") });
  expect(fileName()).toBe("enquiries-2026-12-24.csv");
});
