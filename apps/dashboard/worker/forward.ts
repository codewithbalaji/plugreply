/**
 * Leads a page that is opened at another address of ours to the main one, the same page. For now (302): browsers
 * remember a "for ever". What comes after # never reaches us, and the browser keeps it, because our address has none.
 * Not /api: programs call it, like Dodo, and a page that is still open at the other address. Neither follows us.
 */
export function forward(request: Request, appUrl: string): Response | undefined {
  const main = new URL(appUrl);
  const { host, pathname, search } = new URL(request.url);
  if (host === main.host || pathname.startsWith("/api/")) return;
  if (request.method !== "GET" && request.method !== "HEAD") return;
  // Put together as text: new URL("//evil.com", main) would lead to evil.com.
  const Location = `${main.origin}${pathname}${search}`;
  return new Response(null, { status: 302, headers: { Location, "Cache-Control": "no-store" } });
}
