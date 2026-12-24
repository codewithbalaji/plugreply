import type { Database } from "@plugreply/db/types";
import { readablePhone } from "@plugreply/shared/phone";

type Row = Database["public"]["Tables"]["leads"]["Row"];
export type Enquiry = Pick<
  Row,
  "id" | "name" | "phone" | "email" | "consent_text" | "consent_at" | "created_at"
>;

/**
 * 24 Dec 2026 at 3:10 pm, in the owner's own time. With the month as a word nobody takes the day for the month, and
 * with "at" Excel leaves it alone. A date it knows, it would write its own way, or as ##### in a narrow column.
 */
export function dateAndTime(at: string) {
  const time = new Date(at);
  const day = time.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const clock = time.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return `${day} at ${clock}`.replace(/\s/g, " "); // some browsers put a special space before "pm"
}

/** Strangers typed what is in here. With a ' in front, Excel and Google Sheets show it and never run it. */
function cell(text: string) {
  const safe = /^[=+\-@\t\r\n＝＋－＠]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/\r\n?/g, "\n").replaceAll('"', '""')}"`;
}

/** The enquiries as a CSV file. The mark at the start tells Excel that it is UTF-8, so Hindi and Tamil stay right. */
export function fileText(enquiries: Enquiry[]) {
  const rows = enquiries.map((one) => [
    dateAndTime(one.created_at),
    one.name ?? "",
    readablePhone(one.phone ?? ""), // with its space it isn't a number to Excel
    one.email ?? "",
    one.consent_text,
    dateAndTime(one.consent_at),
  ]);
  const head = ["Date", "Name", "Phone", "Email", "What they agreed to", "When they agreed"];
  return `\ufeff${[head, ...rows].map((row) => `${row.map(cell).join(",")}\r\n`).join("")}`;
}

/** enquiries-2026-12-24.csv, with today's date where the owner is. Swedish writes a date that way. */
export const fileName = () => `enquiries-${new Date().toLocaleDateString("sv-SE")}.csv`;
