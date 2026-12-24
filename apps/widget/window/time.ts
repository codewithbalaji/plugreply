/** 10:42 am in the visitor's own time, and the day too when it wasn't today: a chat goes on for 24 hours. */
export function timeOf(createdAt: string): string {
  const date = new Date(createdAt || Number.NaN);
  if (Number.isNaN(date.getTime())) return "";
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString("en-IN", {
    ...(!today && { day: "numeric", month: "short" }),
    hour: "numeric",
    minute: "2-digit",
  });
}
