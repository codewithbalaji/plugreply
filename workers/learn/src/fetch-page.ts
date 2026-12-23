import type { SourceReason } from "@plugreply/shared/schemas/learning";
import { websiteHost } from "@plugreply/shared/website";

const maxBytes = 2 * 1024 * 1024;
const maxRedirects = 3;
const gapMs = 500; // at most 2 visits a second
const testHost = "kaveri-crafts.example";

/** Any type for robots.txt: a website's rules count, however its server labels the file. */
const allowedTypes = {
  page: ["text/html", "application/xhtml+xml"],
  robots: ["*/*"],
  sitemap: ["application/xml", "text/xml", "text/plain"],
};

type Refused = {
  ok: false;
  reason: SourceReason;
  retry: boolean;
  host?: string;
  /** Nobody answered, as when a website has no working https. */
  silent?: true;
};
/** The body of a page is always UTF-8. */
export type Opened = { ok: true; url: URL; body: ArrayBuffer } | Refused;

const refused = (reason: SourceReason): Refused => ({ ok: false, reason, retry: false });
export const tryLater: Refused = { ok: false, reason: "could_not_open", retry: true };
const noAnswer: Refused = { ...tryLater, silent: true };

export type VisitorOptions = {
  fetch: typeof fetch;
  /** The bot's website, as a bare host. */
  site: string;
  /** Our own address, so website owners can look us up. */
  appUrl: string;
  /** Outside requests allowed in this run: visits, redirects and DNS lookups. */
  requests: number;
  /** Where the made-up shop really is. env.ts allows it only on a computer or in CI. */
  testOrigin?: string;
  timeoutMs?: number;
  wait?: (ms: number) => Promise<unknown>;
};

export const bareHost = (host: string) => host.replace(/^www\./, "");

/** Opens addresses of one website. The only code that opens an address somebody typed. */
export function createVisitor({
  fetch,
  site,
  appUrl,
  requests,
  testOrigin,
  timeoutMs = 10_000,
  wait = (ms) => new Promise((done) => setTimeout(done, ms)),
}: VisitorOptions) {
  let left = requests;
  let visited = false;
  const publicHosts = new Map<string, boolean>();

  function send(address: string, init: RequestInit) {
    if (left === 0) throw new Error("No requests left");
    left--;
    return fetch(address, { ...init, redirect: "manual" });
  }

  async function lookUp(host: string, type: "A" | "AAAA", signal: AbortSignal) {
    const response = await send(`https://cloudflare-dns.com/dns-query?name=${host}&type=${type}`, {
      headers: { accept: "application/dns-json" },
      signal,
    });
    const answer = await response.json<{
      Status: number;
      Answer?: { type: number; data: string }[];
    }>();
    // 3: there is no such name. Anything else is a failed lookup.
    if (!response.ok || ![0, 3].includes(answer.Status))
      throw Object.assign(new Error("DNS lookup failed"), { name: "DnsError" });
    const records = answer.Answer ?? [];
    return records.filter((r) => r.type === 1 || r.type === 28).map((r) => r.data);
  }

  // fetch() looks the name up again, so the answer could change in between. Workers can't reach
  // private networks at all, so this check is the second lock, not the only one.
  async function isPublicHost(host: string, signal: AbortSignal) {
    const known = publicHosts.get(host);
    if (known !== undefined) return known;
    const found = await Promise.all([lookUp(host, "A", signal), lookUp(host, "AAAA", signal)]);
    const addresses = found.flat();
    const isPublic = addresses.length > 0 && addresses.every(isPublicAddress);
    publicHosts.set(host, isPublic);
    return isPublic;
  }

  async function visit(address: string, kind: keyof typeof allowedTypes, signal: AbortSignal) {
    if (!URL.canParse(address)) return refused("could_not_open");
    let url = new URL(address);
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const host = websiteHost(url.href);
      if (!host) return refused("could_not_open");
      if (bareHost(host) !== bareHost(site)) return { ...refused("other_site"), host };
      const isTest = testOrigin !== undefined && host === testHost;
      if (!isTest && !(await isPublicHost(host, signal))) return refused("could_not_open");

      if (visited) await wait(gapMs);
      visited = true;
      const target = isTest ? new URL(url.pathname + url.search, testOrigin) : url;
      const response = await send(target.href, {
        headers: {
          "user-agent": `PlugReplyBot/1.0 (+${new URL("/bot", appUrl)})`,
          accept: allowedTypes[kind].join(", "),
        },
        signal,
      });
      const { status } = response;
      const location = response.headers.get("location");
      if ([301, 302, 303, 307, 308].includes(status) && location) {
        await response.body?.cancel();
        if (!URL.canParse(location, url)) return refused("could_not_open");
        url = new URL(location, url);
        continue;
      }
      if (!response.ok) {
        // The number says why a website keeps us out: 429 is "too many visits", 403 is "no".
        console.warn({ event: "visit_refused", kind, status });
        await response.body?.cancel();
        if (status === 404 || status === 410) return refused("gone");
        if (status >= 520) return noAnswer; // Cloudflare's own codes: it couldn't reach the website
        return status >= 500 || status === 429 || status === 408
          ? tryLater
          : refused("could_not_open");
      }
      const contentType = response.headers.get("content-type") ?? "";
      const type = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
      if (kind !== "robots" && !allowedTypes[kind].includes(type)) {
        await response.body?.cancel();
        return refused("not_a_page");
      }
      // The start of a sitemap is still a list of pages.
      const body = await readBody(response, kind === "sitemap");
      if (!body) return refused("too_big");
      return { ok: true as const, url, body: kind === "page" ? toUtf8(body, contentType) : body };
    }
    return refused("could_not_open"); // too many redirects
  }

  return {
    get left() {
      return left;
    },
    /** One time limit covers the lookups, the redirects and the whole body. */
    open(address: string, kind: keyof typeof allowedTypes): Promise<Opened> {
      const signal = AbortSignal.timeout(timeoutMs);
      const late = new Promise<Opened>((resolve) => {
        signal.addEventListener("abort", () => resolve(noAnswer));
      });
      return Promise.race([
        visit(address, kind, signal).catch((error: unknown) => {
          // Only the kind of error: its text can hold the address.
          console.warn({ event: "visit_failed", kind, name: (error as Error).name });
          return noAnswer;
        }),
        late,
      ]);
    },
  };
}

const metaCharset = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i;

/** Some old websites don't use UTF-8. A page that does is left as it is. */
function toUtf8(body: ArrayBuffer, contentType: string): ArrayBuffer {
  const headSize = 2048;
  const charset =
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1] ??
    metaCharset.exec(new TextDecoder().decode(body.slice(0, headSize)))?.[1];
  if (!charset || /^utf-?8$/i.test(charset)) return body;
  let text: string;
  try {
    text = new TextDecoder(charset).decode(body);
  } catch {
    return body; // a name nobody knows
  }
  // The page must not go on naming its old charset to whoever reads it next.
  const head = text
    .slice(0, headSize)
    .replace(metaCharset, (tag, name) => `${tag.slice(0, -name.length)}utf-8`);
  return new TextEncoder().encode(head + text.slice(headSize)).buffer as ArrayBuffer;
}

/** The body, or undefined (or only its start) when it is over the limit. Counts what arrives: Content-Length can lie. */
async function readBody(response: Response, keepStart: boolean): Promise<ArrayBuffer | undefined> {
  const reader = response.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      if (!keepStart) return;
      parts.push(value.subarray(0, value.byteLength - (size - maxBytes)));
      break;
    }
    parts.push(value);
  }
  return new Blob(parts).arrayBuffer();
}

const specialIpv4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // shared by internet providers
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3], // multicast and reserved
] as const;

const ipv4Number = (ip: string) =>
  ip.split(".").reduce((total, part) => total * 256 + Number(part), 0);

/** True only for an address on the open internet. */
export function isPublicAddress(ip: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const number = ipv4Number(ip);
    return !specialIpv4.some(([start, bits]) => {
      const size = 2 ** (32 - bits);
      return Math.floor(number / size) === ipv4Number(start) / size;
    });
  }
  // Public IPv6 is 2000::/3. Everything else (loopback, private, link-local, IPv4 inside IPv6) is out.
  const [first = 0, second = 0] = ip.split(":").map((part) => Number.parseInt(part || "0", 16));
  if (!ip.includes(":") || !(first >= 0x2000 && first <= 0x3fff)) return false;
  if (first === 0x2001) return second >= 0x200 && second !== 0xdb8; // special uses, examples
  return first !== 0x2002 && !(first === 0x3fff && second < 0x1000); // IPv4 inside IPv6, examples
}
