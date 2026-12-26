import { limits } from "@bellreply/shared/limits";

/** The first bytes of PNG, JPEG and WebP. */
const kinds = [/^89504e470d0a1a0a/, /^ffd8ff/, /^52494646.{8}57454250/];
const start = "data:image/png;base64,";

/** Small already while it is opened, where the browser can: a photo of 12 megapixels takes 48 MB. */
const open = (file: File) =>
  createImageBitmap(file, { resizeWidth: limits.logoPixels * 4, resizeQuality: "high" }).catch(() =>
    createImageBitmap(file),
  );

/**
 * Draws the picked picture into a small PNG, in this browser: whole, in the middle, see-through around it. A photo that
 * was taken on its side stands up, because browsers turn it when they open it. What else was in the file, like the
 * place of a photo, stays here. `error` holds the words to show.
 */
export async function smallLogo(
  file: File,
): Promise<{ png: string; error?: undefined } | { png?: undefined; error: string }> {
  if (file.size > limits.logoFileBytes) {
    return {
      error: `This picture is too big. Choose one of ${limits.logoFileBytes / 1024 ** 2} MB or less.`,
    };
  }
  let picture: ImageBitmap | undefined;
  const canvas = document.createElement("canvas");
  try {
    // Never by its name. An SVG can carry scripts, and an iPhone's own format opens only on iPhones.
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const first = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (!kinds.some((kind) => kind.test(first))) {
      return { error: "We can't use this file. Choose a PNG, JPEG or WebP picture." };
    }
    picture = await open(file);
    const { width, height } = picture;
    const size = limits.logoPixels;
    canvas.width = size;
    canvas.height = size;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("No canvas");
    pen.imageSmoothingQuality = "high";
    const scale = size / Math.max(width, height);
    const [w, h] = [Math.max(1, width * scale), Math.max(1, height * scale)];
    pen.drawImage(picture, (size - w) / 2, (size - h) / 2, w, h);
    const address = canvas.toDataURL("image/png");
    if (!address.startsWith(start)) throw new Error("No PNG");
    return { png: address.slice(start.length) };
  } catch {
    return { error: "We couldn't open this picture. Please choose another one." };
  } finally {
    picture?.close();
    canvas.width = 0; // older iPhones keep the memory otherwise
  }
}
