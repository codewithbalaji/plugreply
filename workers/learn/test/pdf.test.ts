import { DailyLimitError } from "@plugreply/ai/index";
import { afterEach, expect, test, vi } from "vitest";
import { setUp } from "./fakes";

const sourceId = "66666666-6666-4666-8666-666666666666";
const message = { type: "pdf", sourceId };
const words = "We repair bicycles on Mondays. A new tyre costs ₹450, and we need two days for it.";
const bytes = (text: string) => new TextEncoder().encode(text);

/** A Worker and one PDF that waits. The reader gives back `text`, or throws it. */
function withPdf(text: string | Error = words, file = "%PDF-1.7 ...") {
  const world = setUp({});
  world.pdfs.set(sourceId, { title: "Price list", status: "pending", reason: null, chunks: [] });
  world.stored.set(sourceId, bytes(file));
  const toMarkdown = vi.spyOn(world.deps.ai, "toMarkdown").mockImplementation(async () => {
    if (text instanceof Error) throw text;
    return text;
  });
  const embed = vi.spyOn(world.deps.ai, "embed");
  return { ...world, toMarkdown, embed, now: () => world.pdfs.get(sourceId) };
}
afterEach(() => vi.restoreAllMocks());

test("a PDF is learned, with its name where a piece has no heading of its own", async () => {
  const log = vi.spyOn(console, "log");
  const world = withPdf(
    `# file.pdf\n## Contents\n### Page 1\n${words}\n\n### Page 2\n## Opening hours\nFrom ten to six, also on Sundays and holidays.`,
  );
  expect(await world.deliver(message)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "learned", reason: null });
  const [first, ...more] = world.now()?.chunks ?? [];
  expect(first).toMatchObject({ heading: "Price list", embedding: { length: 1024 } });
  expect([first, ...more].map((chunk) => chunk?.content).join("\n")).toContain("₹450");
  // Our own file name and the page numbers aren't the owner's words.
  expect(JSON.stringify(world.now())).not.toMatch(/file\.pdf|Contents|Page \d/);
  expect(world.embed.mock.calls[0]?.[0][0]).toMatch(/^Price list\n/);
  expect(world.toMarkdown.mock.calls[0]?.[0]).toMatchObject({ type: "application/pdf" });
  expect(world.stored.has(sourceId)).toBe(true);
  expect(world.internet.requests).toBe(0);
  const logged = JSON.stringify(log.mock.calls);
  expect(logged).toContain(sourceId);
  expect(logged).not.toMatch(/Price|tyre/);
});

test("a message that comes twice, or for a PDF that is gone, costs nothing", async () => {
  const world = withPdf();
  await world.deliver(message);
  await world.deliver(message);
  world.pdfs.clear();
  expect(await world.deliver(message)).toBe("closed");
  expect(world.toMarkdown).toHaveBeenCalledOnce();
});

test("a PDF the owner removes while it is read doesn't come back", async () => {
  const world = withPdf();
  world.embed.mockImplementationOnce(async (texts) => {
    world.pdfs.clear();
    return texts.map(() => Array(1024).fill(0));
  });
  expect(await world.deliver(message)).toBe("closed");
  expect(world.pdfs.size).toBe(0);
});

test("an upload that never arrived is said, and nothing is read", async () => {
  const world = withPdf();
  world.stored.clear();
  expect(await world.deliver(message)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "failed", reason: "not_uploaded" });
  expect(world.toMarkdown).not.toHaveBeenCalled();
});

test("a file that isn't a PDF is deleted before anything reads it", async () => {
  for (const file of ["\u0089PNG\r\n picture", "", "a %PDF- further on", "%PDX-1.7"]) {
    const world = withPdf(words, file);
    expect(await world.deliver(message)).toBe("closed");
    expect(world.now()).toMatchObject({ status: "failed", reason: "not_a_pdf" });
    expect(world.stored.size).toBe(0);
    expect(world.toMarkdown).not.toHaveBeenCalled();
  }
  // Some programs put an empty line or a byte order mark in front.
  for (const file of ["\r\n%PDF-1.4", "\ufeff%PDF-1.4"]) {
    const world = withPdf(words, file);
    await world.deliver(message);
    expect(world.now()?.status).toBe("learned");
  }
});

test("when the file can't be deleted we try again, so it isn't left behind", async () => {
  const world = withPdf(words, "a picture");
  vi.mocked(world.deps.files.remove).mockRejectedValueOnce(new Error("no answer"));
  expect(await world.deliver(message)).toBe("again");
  expect(world.now()?.status).toBe("pending");
  expect(await world.deliver(message, 2)).toBe("closed");
  expect(world.stored.size).toBe(0);
});

test("a PDF with only pictures, or with a password, says so", async () => {
  const empty = withPdf("# file.pdf\n## Contents\n### Page 1\n\n### Page 2\n\n### Page 13\n");
  await empty.deliver(message);
  expect(empty.now()).toMatchObject({ status: "failed", reason: "no_text" });
  expect(empty.embed).not.toHaveBeenCalled();

  const locked = `%PDF-1.7\n${"x".repeat(20_000)}\ntrailer << /Encrypt 5 0 R >>`;
  for (const answer of ["", new Error("Workers AI couldn't turn the file into text")]) {
    const world = withPdf(answer, locked);
    expect(await world.deliver(message)).toBe("closed"); // at once: trying again can't help
    expect(world.now()).toMatchObject({ status: "failed", reason: "locked" });
  }
  // It only can't be printed. We can read it, so nothing is wrong.
  const printing = withPdf(words, locked);
  await printing.deliver(message);
  expect(printing.now()?.status).toBe("learned");
});

test("a damaged PDF is tried 4 times, because the reader may have a bad day", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const world = withPdf(new Error("Workers AI couldn't turn the file into text"));
  for (const attempt of [1, 2, 3]) expect(await world.deliver(message, attempt)).toBe("again");
  expect(world.now()?.status).toBe("pending");
  expect(await world.deliver(message, 4)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "failed", reason: "unreadable" });
});

test("of a very long PDF the first part is learned, and the owner is told", async () => {
  const page = `${"This page says something about bicycles. ".repeat(60)}\n\n`;
  const world = withPdf(
    Array.from({ length: 500 }, (_, i) => `### Page ${i + 1}\n${page}`).join(""),
  );
  await world.deliver(message);
  expect(world.now()).toMatchObject({ status: "learned", reason: "cut_short" });
  expect(world.now()?.chunks.length).toBeLessThanOrEqual(100);
  expect(world.now()?.chunks.length).toBeGreaterThan(50);
});

test("a PDF in Tamil is learned", async () => {
  const world = withPdf("எங்கள் கடை தினமும் காலை பத்து மணி முதல் மாலை ஆறு மணி வரை திறந்திருக்கும்.");
  await world.deliver(message);
  expect(world.now()?.status).toBe("learned");
});

test("when the day's free AI is used up the owner reads that", async () => {
  const world = withPdf();
  world.embed.mockRejectedValue(new DailyLimitError());
  expect(await world.deliver(message)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "failed", reason: "daily_limit" });
});

test("a message that failed every time closes the PDF, but never one that is learned", async () => {
  const world = withPdf();
  await world.deliver(message, 1, "learn-dlq");
  expect(world.now()).toMatchObject({ status: "failed", reason: "stopped" });
  await world.deliver(message);
  await world.deliver(message, 1, "learn-dlq");
  expect(world.now()?.status).toBe("learned");
});
