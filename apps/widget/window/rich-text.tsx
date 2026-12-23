import type { ComponentChildren } from "preact";

const pieces = /(\*\*[^*\n]+\*\*|\[[^[\]\n]+\]\([^()\s]+\)|https:\/\/[^\s<>"*]+)/;
const listItem = /^\s*(?:[-*•]|(\d{1,3})[.)])\s+(.+)$/;
const bareHost = (host: string) => host.replace(/^www\./, "");

/** Only https, and no name or password before the host. */
export function safeUrl(address: string): URL | null {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

type LinkProps = { href: string; class?: string; children: ComponentChildren };
export function Link({ children, ...rest }: LinkProps) {
  return (
    <a {...rest} target="_blank" rel="noopener noreferrer nofollow ugc">
      {children}
    </a>
  );
}

/** Bold and links in one line. Everything else stays letters. */
function inline(text: string, ownHost: string): ComponentChildren[] {
  return text.split(pieces).map((piece, i) => {
    if (i % 2 === 0) return piece; // between two matches
    if (/^\*\*.+\*\*$/.test(piece)) return <strong>{inline(piece.slice(2, -2), ownHost)}</strong>;
    const named = /^\[(.+)\]\((.+)\)$/.exec(piece);
    // A full stop after an address belongs to the sentence.
    const end = named ? "" : (/[.,;:!?)\]'’]+$/.exec(piece)?.[0] ?? "");
    const address = named?.[2] ?? piece.slice(0, piece.length - end.length);
    const url = safeUrl(address);
    if (!url) return piece;
    const other = named && bareHost(url.host) !== bareHost(ownHost);
    return (
      <>
        <Link href={url.href}>{named?.[1] ?? address}</Link>
        {other && ` (${url.host})`}
        {end}
      </>
    );
  });
}

/** The bot's text with bold, lists and https links. A link to another website also shows where it goes. */
export function RichText({ text, ownHost }: { text: string; ownHost: string }) {
  const blocks: { list: "ul" | "ol" | null; start: number; lines: string[] }[] = [];
  let open = false;
  for (const line of text.split("\n")) {
    const item = listItem.exec(line);
    const list = item ? (item[1] ? "ol" : "ul") : null;
    const last = blocks[blocks.length - 1];
    if (!line.trim()) open = false;
    else if (open && last?.list === list) last.lines.push(item?.[2] ?? line);
    else {
      blocks.push({ list, start: Number(item?.[1] ?? 1), lines: [item?.[2] ?? line] });
      open = true;
    }
  }
  return (
    <>
      {blocks.map(({ list, start, lines }) => {
        const items = lines.map((line) => <li>{inline(line, ownHost)}</li>);
        if (list === "ul") return <ul>{items}</ul>;
        if (list === "ol") return <ol start={start}>{items}</ol>;
        return <p>{lines.flatMap((line, i) => [i > 0 && <br />, ...inline(line, ownHost)])}</p>;
      })}
    </>
  );
}
