import { afterEach, expect, test, vi } from "vitest";
import { DailyLimitError, restAi, workersAi } from "./index";

const vector = (first: number) => [first, ...Array(1023).fill(0)];
const page = {
  name: "page.html",
  type: "text/html",
  bytes: new TextEncoder().encode("<p>secret text</p>").buffer as ArrayBuffer,
};

function binding(run: (texts: string[]) => unknown) {
  return {
    run: vi.fn(async (_model: string, { text }: { text: string[] }) => run(text)),
    toMarkdown: vi.fn(async () => ({ format: "markdown", data: "# Hello" }) as never),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a call that hangs fails after 2 minutes, so the queue goes on", async () => {
  vi.useFakeTimers();
  const never = () => new Promise<never>(() => {});
  const ai = workersAi({ run: never, toMarkdown: never });
  const failed = Promise.all(
    [ai.embed(["a"]), ai.toMarkdown(page)].map((work) => work.catch((error) => error.message)),
  );
  await vi.advanceTimersByTimeAsync(120_000);
  expect(await failed).toEqual(["Workers AI is too slow", "Workers AI is too slow"]);
});

test("many texts go in several calls and come back in order", async () => {
  const fake = binding((texts) => ({ data: texts.map((t) => vector(Number(t))) }));
  const vectors = await workersAi(fake).embed(Array.from({ length: 120 }, (_, i) => `${i}`));
  expect(vectors.map((v) => v[0])).toEqual(Array.from({ length: 120 }, (_, i) => i));
  expect(fake.run).toHaveBeenCalledTimes(3);
  expect(await workersAi(fake).embed([])).toEqual([]);
  expect(fake.run).toHaveBeenCalledTimes(3);
});

test("long texts go in smaller calls", async () => {
  const fake = binding((texts) => ({ data: texts.map((t) => vector(t.length)) }));
  const texts = Array.from({ length: 50 }, (_, i) => "x".repeat(8000 + i));
  const vectors = await workersAi(fake).embed(["x".repeat(200_000), ...texts]);
  expect(vectors.map((v) => v[0])).toEqual([200_000, ...texts.map((t) => t.length)]);
  const sizes = fake.run.mock.calls.map(([, { text }]) => text.join("").length);
  expect(sizes[0]).toBe(200_000); // too long on its own still goes, alone
  expect(Math.max(...sizes.slice(1))).toBeLessThanOrEqual(100_000);
});

test.each([
  ["too few", { data: [vector(1)] }],
  ["too short", { data: [vector(1), [1, 2]] }],
  ["none", {}],
])("%s embeddings are refused", async (_name, answer) => {
  await expect(workersAi(binding(() => answer)).embed(["a", "b"])).rejects.toThrow("wrong number");
});

test.each([
  "3036: You have used up your daily free allocation of 10,000 neurons.",
  "AiError: 3036: no more",
  "4006: you have used up your daily free allocation of 10,000 neurons",
])("the daily limit is its own error: %s", async (message) => {
  const ai = workersAi(
    binding(() => {
      throw new Error(message);
    }),
  );
  await expect(ai.embed(["a"])).rejects.toBeInstanceOf(DailyLimitError);
});

test("another error keeps its code and never the text", async () => {
  const ai = workersAi(
    binding(() => {
      throw new Error("AiError: 3040: could not read 'secret text'");
    }),
  );
  const error = await ai.embed(["secret text"]).catch((e) => e);
  expect(error).not.toBeInstanceOf(DailyLimitError);
  expect(error.message).toBe("Workers AI failed (3040)");
  expect(error.cause).toBeUndefined();
});

test("a page becomes text, and a refused file is an error", async () => {
  const fake = binding(() => undefined);
  // Cast to the real binding's type, so the type check proves that it fits.
  expect(await workersAi(fake as unknown as Ai).toMarkdown(page)).toBe("# Hello");
  expect(fake.toMarkdown).toHaveBeenLastCalledWith(
    expect.anything(),
    // Without a selector Cloudflare leaves out the header and footer. An empty one could mean more.
    { conversionOptions: expect.objectContaining({ html: { images: { convert: false } } }) },
  );
  await workersAi(fake).toMarkdown({ ...page, only: "header, footer" });
  expect(fake.toMarkdown).toHaveBeenLastCalledWith(expect.anything(), {
    conversionOptions: expect.objectContaining({
      html: { images: { convert: false }, cssSelector: "header, footer" },
    }),
  });
  fake.toMarkdown.mockResolvedValue({ format: "error", error: "secret text" } as never);
  const error = await workersAi(fake)
    .toMarkdown(page)
    .catch((e) => e);
  expect(error.message).toBe("Workers AI couldn't turn the file into text");
});

test("over the web: the same answers and the same errors", async () => {
  const web = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", web);
  const ai = restAi("account", "token");

  web.mockResolvedValueOnce(Response.json({ success: true, result: { data: [vector(7)] } }));
  expect((await ai.embed(["a"]))[0]?.[0]).toBe(7);

  web.mockResolvedValueOnce(
    Response.json({ success: true, result: [{ format: "markdown", data: "# Hi" }] }),
  );
  expect(await ai.toMarkdown(page)).toBe("# Hi");
  const form = web.mock.calls[1]?.[1]?.body as FormData;
  expect((form.get("files") as File).name).toBe("page.html");

  web.mockResolvedValueOnce(
    Response.json({ success: false, errors: [{ code: 3036, message: "x" }] }, { status: 429 }),
  );
  await expect(ai.embed(["a"])).rejects.toBeInstanceOf(DailyLimitError);

  web.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
  await expect(ai.embed(["a"])).rejects.toThrow("Workers AI failed (502)");
});
