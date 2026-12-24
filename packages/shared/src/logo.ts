import { limits } from "./limits";

const id = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
/**
 * bots.look.logoUrl: the logo's path on the chat server, /logo/<bot>/<random>.png. Nothing else is ever a logo. What
 * follows /logo/ is the file's name in the store, so this must stay exact.
 */
export const logoPath = new RegExp(`^/logo/${id}/${id}\\.png$`);

/** Null for whatever isn't such a path. */
export const safeLogo = (path: unknown): string | null =>
  typeof path === "string" && logoPath.test(path) ? path : null;

/**
 * Whether these bytes are a small PNG, whatever they are called. The owner's browser draws every picture into one, so
 * nothing else comes from our own page. The size is read here, because a small file can unfold into a huge picture.
 */
export function isLogoPng(bytes: Uint8Array): boolean {
  const { length } = bytes;
  if (length < 45 || length > limits.logoBytes) return false; // 45: the first and the last part alone
  const view = new DataView(bytes.buffer, bytes.byteOffset, length);
  const has = (at: number, ...numbers: number[]) =>
    numbers.every((number, i) => view.getUint32(at + i * 4) === number);
  const fits = (at: number) => view.getUint32(at) >= 1 && view.getUint32(at) <= limits.logoPixels;
  return (
    has(0, 0x89504e47, 0x0d0a1a0a) && // PNG's first 8 bytes
    has(8, 13, 0x49484452) && // IHDR, always 13 bytes long
    fits(16) &&
    fits(20) &&
    has(length - 12, 0, 0x49454e44, 0xae426082) // IEND: nothing is cut off, and nothing comes after it
  );
}
